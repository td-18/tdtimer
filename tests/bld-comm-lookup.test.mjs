// 三循环字母对查找：直查 / 反向取逆 / setup 共轭，以及练习编码拆对。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { invertAlg } from "../src/algInverse.js";
import { applyAlgToFacelets, SOLVED_FACELETS } from "../src/cubeThumb.js";
import {
    CORNER_FACELET_MAP,
    EDGE_FACELET_MAP,
    CORNER_LETTER_BY_FACELET,
    EDGE_LETTER_BY_FACELET,
    randomPermutationState,
    computeMemo,
    permutationParity,
} from "../src/bld/letterScheme.js";

function loadDb() {
    const source = readFileSync(new URL("../data/cuberoot/cuberoot-bld.js", import.meta.url), "utf8");
    const sandbox = { window: {} };
    new Function("window", source)(sandbox.window);
    return sandbox.window.CubeRootBLD;
}

globalThis.window = { CubeRootBLD: loadDb() };
const {
    findCommByPair,
    pairsFromSequence,
    formulasForSequence,
    validateCommPair,
    BLD_COMM_FORMULAS,
} = await import("../src/bld/commFormulas.js");

function stickerImage(alg, facelet) {
    const base = SOLVED_FACELETS.split("");
    base[facelet] = "#";
    return applyAlgToFacelets(alg, base.join("")).indexOf("#");
}

function assertCyclesBufferPair(type, pair, alg) {
    const isCorner = type === "corner";
    const buffer = isCorner ? CORNER_FACELET_MAP[0][0] : EDGE_FACELET_MAP[1][0];
    const letters = isCorner ? CORNER_LETTER_BY_FACELET : EDGE_LETTER_BY_FACELET;
    const p1 = stickerImage(alg, buffer);
    const p2 = stickerImage(alg, p1);
    assert.equal(stickerImage(alg, p2), buffer, `不是三循环：${pair} / ${alg}`);
    const derived = [letters[buffer], letters[p2], letters[p1]].join("");
    // CubeRoot 键 = 缓冲字母 + 目标对；推导顺序为 [buffer, p2, p1]
    assert.equal(derived, (isCorner ? "J" : "A") + pair, `${pair} → ${derived}`);
}

test("pairsFromSequence 按双字母拆对并保留奇数剩余", () => {
    assert.deepEqual(pairsFromSequence("DAGC"), { pairs: ["DA", "GC"], leftover: "" });
    assert.deepEqual(pairsFromSequence("DAG"), { pairs: ["DA"], leftover: "G" });
    assert.deepEqual(pairsFromSequence(""), { pairs: [], leftover: "" });
});

test("validateCommPair 拒绝同块与缓冲块其他贴纸", () => {
    assert.equal(validateCommPair("corner", "A", "B").ok, false);
    assert.equal(validateCommPair("corner", "K", "A").ok, false);
    assert.equal(validateCommPair("corner", "D", "A").ok, true);
    assert.equal(validateCommPair("edge", "B", "C").ok, false);
    assert.equal(validateCommPair("edge", "G", "C").ok, true);
});

test("findCommByPair 直查角 DA / 棱 GC", () => {
    const corner = findCommByPair("corner", "DA");
    assert.equal(corner.ok, true);
    assert.equal(corner.via, "direct");
    assert.equal(corner.matchedLetters, "JDA");
    assertCyclesBufferPair("corner", "DA", corner.alg);

    const edge = findCommByPair("edge", "GC");
    assert.equal(edge.ok, true);
    assert.equal(edge.via, "direct");
    assert.equal(edge.matchedLetters, "AGC");
    assertCyclesBufferPair("edge", "GC", edge.alg);
});

test("合法目标对均可直查（角 378 / 棱 440）", () => {
    assert.equal(BLD_COMM_FORMULAS.length, 378 + 440);
    for (const entry of BLD_COMM_FORMULAS) {
        const type = entry.kind === "comm-corner" ? "corner" : "edge";
        const pair = entry.letters.slice(1);
        const hit = findCommByPair(type, pair);
        assert.equal(hit.ok, true, `${entry.letters}`);
        assert.equal(hit.via, "direct");
        assert.equal(hit.alg, entry.alg);
    }
});

test("反向取逆：JAD 取逆与 JDA 同为字母对 DA 的三循环", () => {
    const jad = findCommByPair("corner", "AD");
    const jda = findCommByPair("corner", "DA");
    assert.equal(jad.ok && jda.ok, true);
    const reversed = invertAlg(jad.alg);
    assertCyclesBufferPair("corner", "DA", reversed);
    assertCyclesBufferPair("corner", "DA", jda.alg);
});

test("formulasForSequence 挂接练习编码串", () => {
    const resolved = formulasForSequence("corner", "DA");
    assert.equal(resolved.leftover, "");
    assert.equal(resolved.items.length, 1);
    assert.equal(resolved.items[0].ok, true);
    assert.equal(resolved.items[0].pair, "DA");
});

test("只练角 / 只练棱的随机态奇偶合法", () => {
    for (let i = 0; i < 80; i++) {
        const corners = randomPermutationState(Math.random, { corners: true, edges: false });
        assert.equal(permutationParity(corners.cp), 0);
        assert.equal(corners.ep.every((v, idx) => v === idx), true);
        assert.notEqual(corners.cp.every((v, idx) => v === idx), true);
        const memoC = computeMemo(corners);
        assert.equal(memoC.edge.letters, "");
        assert.match(memoC.corner.letters, /^[A-Z]+$/);

        const edges = randomPermutationState(Math.random, { corners: false, edges: true });
        assert.equal(permutationParity(edges.ep), 0);
        assert.equal(edges.cp.every((v, idx) => v === idx), true);
        assert.notEqual(edges.ep.every((v, idx) => v === idx), true);
        const memoE = computeMemo(edges);
        assert.equal(memoE.corner.letters, "");
        assert.match(memoE.edge.letters, /^[A-Z]+$/);
    }
});
