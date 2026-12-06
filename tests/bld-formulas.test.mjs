// 盲拧公式库回归测试：逐条实际执行 alg（cubeThumb 面片模型），
// 核对每条公式声称的三循环 / 对换 / 翻转效果与 letters 字母。
import test from "node:test";
import assert from "node:assert/strict";

import { BLD_FORMULAS, BLD_BASIC_FORMULAS } from "../src/bld/formulas.js";
import { CORNER_DEFS, EDGE_DEFS, CORNER_FACELET_MAP, EDGE_FACELET_MAP } from "../src/bld/letterScheme.js";
import { SOLVED_FACELETS, applyAlgToFacelets } from "../src/cubeThumb.js";

const CORNERS = CORNER_DEFS.map((d) => d.name);
const EDGES = EDGE_DEFS.map((d) => d.name);
// 彳亍字母（与 formulas.js 头注释一致）
const CORNER_LETTER = { URF: "J", UFL: "A", ULB: "D", UBR: "G", DFR: "X", DLF: "W", DBL: "O", DRB: "R" };
const EDGE_LETTER = { UR: "G", UF: "A", UL: "C", UB: "E", DR: "O", DF: "I", DL: "K", DB: "M", FR: "Q", FL: "S", BL: "W", BR: "Y" };

const TOKEN_RE = /^(R|L|U|D|F|B|M|E|S)(2|')?$/;

function assertNotation(alg) {
    const tokens = alg.trim().split(/\s+/);
    assert.ok(tokens.length > 0, "公式不应为空");
    for (const t of tokens) {
        // parseMove 对不认识的 token 会静默跳过，这里必须显式拦截
        assert.match(t, TOKEN_RE, `公式含不支持的记号: ${t}`);
    }
}

// 返回 { cp, ep, co, eo }：cp[i] 表示位置 i 上的块索引（约定 i → cp[i]）。
function effect(alg) {
    assertNotation(alg);
    const fd = applyAlgToFacelets(alg, SOLVED_FACELETS);
    const solved = SOLVED_FACELETS.toUpperCase();
    const face = fd.toUpperCase();
    const cp = [];
    const co = [];
    outerCorner: for (let i = 0; i < 8; i++) {
        const idxs = CORNER_FACELET_MAP[i];
        const colors = idxs.map((k) => face[k]);
        for (let p = 0; p < 8; p++) {
            const ci = CORNER_FACELET_MAP[p];
            for (let t = 0; t < 3; t++) {
                const pc = [ci[t % 3], ci[(t + 1) % 3], ci[(t + 2) % 3]].map((k) => solved[k]);
                if (pc[0] === colors[0] && pc[1] === colors[1] && pc[2] === colors[2]) {
                    cp.push(p);
                    co.push(t);
                    continue outerCorner;
                }
            }
        }
        throw new Error(`无法识别角块: ${alg}`);
    }
    const ep = [];
    const eo = [];
    outerEdge: for (let i = 0; i < 12; i++) {
        const idxs = EDGE_FACELET_MAP[i];
        const colors = idxs.map((k) => face[k]);
        for (let p = 0; p < 12; p++) {
            const ci = EDGE_FACELET_MAP[p];
            if (solved[ci[0]] === colors[0] && solved[ci[1]] === colors[1]) {
                ep.push(p); eo.push(0); continue outerEdge;
            }
            if (solved[ci[1]] === colors[0] && solved[ci[0]] === colors[1]) {
                ep.push(p); eo.push(1); continue outerEdge;
            }
        }
        throw new Error(`无法识别棱块: ${alg}`);
    }
    return { cp, ep, co, eo };
}

function cyclesOf(perm, names) {
    const seen = new Array(perm.length).fill(false);
    const cycles = [];
    for (let i = 0; i < perm.length; i++) {
        if (seen[i] || perm[i] === i) continue;
        const cyc = [];
        let cur = i;
        while (!seen[cur]) { seen[cur] = true; cyc.push(names[cur]); cur = perm[cur]; }
        cycles.push(cyc);
    }
    return cycles;
}

// 把“缓冲在前”的字母三循环还原成期望循环集合。
function expectedCycle(letters, letterMap) {
    const nameOf = Object.fromEntries(Object.entries(letterMap).map(([k, v]) => [v, k]));
    const cyc = letters.split("").map((l) => nameOf[l]);
    return new Set([cyc.join("→"), cyc.slice(1).concat(cyc[0]).join("→"), cyc.slice(2).concat(cyc.slice(0, 2)).join("→")]);
}

const ID8 = [0, 1, 2, 3, 4, 5, 6, 7];
const ID12 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const BASIC_EXPECT = {
    tperm: { cornerCycles: [["URF", "UBR"]], edgeCycles: [["UR", "UL"]] },
    yperm: { cornerCycles: [["URF", "ULB"]], edgeCycles: [["UL", "UB"]] },
    "edge-flip": { edgesFlip: ["UF", "UB"] },
    "corner-twist": { cornersTwist: ["UFL", "ULB"] },
    aperm: { cornerCycles: [["URF", "UBR", "ULB"]], edgeCycles: [] },
    uperm: { cornerCycles: [], edgeCycles: [["UR", "UF", "UL"]] },
};

test("公式库结构：id 唯一、字段齐全、基础集为 6 条", () => {
    assert.equal(BLD_BASIC_FORMULAS.length, 6);
    const ids = new Set();
    for (const item of BLD_FORMULAS) {
        assert.ok(!ids.has(item.id), `id 重复: ${item.id}`);
        ids.add(item.id);
        for (const key of ["id", "name", "tag", "kind", "alg", "note"]) {
            assert.ok(typeof item[key] === "string" && item[key].length > 0, `${item.id} 缺字段 ${key}`);
        }
        if (item.kind !== "basic") {
            assert.match(item.letters, /^[A-Z]{3}$/, `${item.id} letters 应为 3 个字母`);
        }
    }
});

test("基础公式效果与冻结集实测一致", () => {
    for (const item of BLD_BASIC_FORMULAS) {
        const exp = BASIC_EXPECT[item.id];
        const { cp, ep, co, eo } = effect(item.alg);
        if (exp.cornerCycles) {
            assert.deepEqual(cyclesOf(cp, CORNERS).map((c) => c.join("→")).sort(),
                exp.cornerCycles.map((c) => c.join("→")).sort(), `${item.id} 角块循环不符`);
            assert.deepEqual(co.map(String).join(), ID8.map(() => "0").join(), `${item.id} 不应扭角`);
        } else {
            assert.deepEqual(cp, ID8, `${item.id} 角块排列应不变`);
            if (exp.cornersTwist) {
                const twisted = CORNERS.filter((_, i) => co[i] !== 0);
                assert.deepEqual(twisted, exp.cornersTwist, `${item.id} 扭角位置不符`);
                assert.equal(co.reduce((a, b) => a + b, 0) % 3, 0, `${item.id} 扭角和应为 3 的倍数`);
            }
        }
        if (exp.edgeCycles) {
            assert.deepEqual(cyclesOf(ep, EDGES).map((c) => c.join("→")).sort(),
                exp.edgeCycles.map((c) => c.join("→")).sort(), `${item.id} 棱块循环不符`);
            assert.deepEqual(eo, ID12.map(() => 0), `${item.id} 不应翻棱`);
        } else {
            assert.deepEqual(ep, ID12, `${item.id} 棱块排列应不变`);
            if (exp.edgesFlip) {
                const flipped = EDGES.filter((_, i) => eo[i] !== 0);
                assert.deepEqual(flipped, exp.edgesFlip, `${item.id} 翻棱位置不符`);
            }
        }
    }
});

test("角彳亍：棱块全程恒等，角块为含缓冲 D 的三循环且字母匹配", () => {
    const items = BLD_FORMULAS.filter((i) => i.kind === "comm-corner");
    assert.ok(items.length >= 18, "应至少收录 18 条角彳亍");
    for (const item of items) {
        const { cp, ep, co, eo } = effect(item.alg);
        assert.deepEqual(ep, ID12, `${item.id} 棱块排列应不变`);
        assert.deepEqual(eo, ID12.map(() => 0), `${item.id} 不应翻棱`);
        const cycles = cyclesOf(cp, CORNERS);
        assert.equal(cycles.length, 1, `${item.id} 角块应恰为一个三循环`);
        assert.equal(cycles[0].length, 3, `${item.id} 角块应为三循环`);
        const cyc = cycles[0];
        assert.ok(cyc.includes("ULB"), `${item.id} 三循环应包含缓冲 ULB`);
        const start = cyc.indexOf("ULB");
        const rotated = cyc.slice(start).concat(cyc.slice(0, start));
        const letters = rotated.map((n) => CORNER_LETTER[n]).join("");
        const wanted = expectedCycle(item.letters, CORNER_LETTER);
        assert.ok(wanted.has(rotated.join("→")),
            `${item.id} 声明循环 ${item.letters} 与实测 ${letters} 不符`);
        assert.equal(co.reduce((a, b) => a + b, 0) % 3, 0, `${item.id} 扭角和应为 3 的倍数`);
    }
});

test("棱彳亍：角块全程恒等，棱块为含缓冲 A 的纯三循环且字母匹配", () => {
    const items = BLD_FORMULAS.filter((i) => i.kind === "comm-edge");
    assert.ok(items.length >= 12, "应至少收录 12 条棱彳亍");
    for (const item of items) {
        const { cp, ep, co, eo } = effect(item.alg);
        assert.deepEqual(cp, ID8, `${item.id} 角块排列应不变`);
        assert.deepEqual(co, ID8.map(() => 0), `${item.id} 不应扭角`);
        const cycles = cyclesOf(ep, EDGES);
        assert.equal(cycles.length, 1, `${item.id} 棱块应恰为一个三循环`);
        const cyc = cycles[0];
        assert.ok(cyc.includes("UF"), `${item.id} 三循环应包含缓冲 UF`);
        const start = cyc.indexOf("UF");
        const rotated = cyc.slice(start).concat(cyc.slice(0, start));
        const letters = rotated.map((n) => EDGE_LETTER[n]).join("");
        const wanted = expectedCycle(item.letters, EDGE_LETTER);
        assert.ok(wanted.has(rotated.join("→")),
            `${item.id} 声明循环 ${item.letters} 与实测 ${letters} 不符`);
        assert.deepEqual(eo, ID12.map(() => 0), `${item.id} 棱彳亍必须零翻棱`);
    }
});
