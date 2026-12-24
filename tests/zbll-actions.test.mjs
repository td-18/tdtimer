// 动作读法层：角码 / 棱码 ↔ 白话、类型、方向、箭头图，以及由码拼状态。
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
    buildFacelets, canonicalize, classRepFacelets, cornerPermOf, edgePermsFor,
    readState, stateOfCode,
    CLASS_ORDER, CORNER_LETTERS, EDGE_LETTERS,
} from "../src/zbll/code.js";
import { permutationParity } from "../src/scramble/wca/puzzles/lib/perm.js";
import {
    actionSVG, actionText, actionType, cycles, describeActions, direction, toMoves,
    CORNER_NAMES, CORNER_OFFICIAL, EDGE_NAMES, EDGE_OFFICIAL, TYPE_ORDER,
} from "../src/zbll/actions.js";

function loadDB() {
    const globalWindow = {};
    const code = fs.readFileSync(new URL("../data/zbll-codes.js", import.meta.url), "utf8");
    // data 文件只给浏览器用，测试里用独立的 window 承接
    new Function("window", code)(globalWindow);
    return globalWindow.ZBLLCodeDB;
}

const DB = loadDB();

test("动作读法：位置名与官方字母的顺序和贴纸表一致", () => {
    // 顺序对应 code.js 的角位 URF / UFL / ULB / UBR 与棱位 UR / UF / UL / UB
    assert.deepEqual(CORNER_NAMES, ["右前", "左前", "左后", "右后"]);
    assert.deepEqual(CORNER_OFFICIAL, ["URF", "UFL", "ULB", "UBR"]);
    assert.deepEqual(EDGE_NAMES, ["右", "前", "左", "后"]);
    assert.deepEqual(EDGE_OFFICIAL, ["UR", "UF", "UL", "UB"]);
});

test("动作读法：角码 24 个字母对应 24 种互不相同的动作", () => {
    const texts = new Set();
    const types = {};
    for (const letter of CORNER_LETTERS) {
        const perm = cornerPermOf(letter);
        const type = actionType(perm);
        types[type] = (types[type] || 0) + 1;
        texts.add(actionText(perm, CORNER_NAMES));
    }
    assert.equal(texts.size, 24);
    assert.deepEqual(types, { 不动: 1, 邻换: 4, 对换: 2, 三换: 8, 四换: 6, 双换: 3 });
    assert.deepEqual(TYPE_ORDER, ["不动", "邻换", "对换", "三换", "四换", "双换"]);
});

test("动作读法：棱码 12 个字母在每种奇偶下各对应 12 种互不相同的动作", () => {
    const cases = [
        { corner: "A", par: 0, types: { 不动: 1, 三换: 8, 双换: 3 } },
        { corner: "B", par: 1, types: { 邻换: 4, 对换: 2, 四换: 6 } },
    ];
    for (const item of cases) {
        const corner = cornerPermOf(item.corner);
        assert.equal(permutationParity(corner), item.par);
        const perms = edgePermsFor(corner);
        assert.equal(perms.length, 12);
        const texts = new Set();
        const types = {};
        for (const perm of perms) {
            assert.equal(permutationParity(perm), item.par, "棱排列必须和角排列同奇偶");
            types[actionType(perm)] = (types[actionType(perm)] || 0) + 1;
            texts.add(actionText(perm, EDGE_NAMES));
        }
        assert.equal(texts.size, 12);
        assert.deepEqual(types, item.types);
    }
});

test("动作读法：H-B-P 的白话与官方字母写法", () => {
    const item = DB.cases.find((c) => c.pattern === "H-B-P");
    assert.ok(item, "缺少 H-B-P");
    const actions = describeActions(item.state);
    assert.equal(actions.cornerType, "邻换");
    assert.equal(actions.cornerText, "左后 ↔ 右后");
    assert.equal(actions.cornerOfficial, "ULB ↔ UBR");
    assert.equal(actions.edgeType, "邻换");
    assert.equal(actions.edgeText, "前 ↔ 左");
    assert.equal(actions.edgeOfficial, "UF ↔ UL");
    assert.deepEqual(cycles(actions.cp), [[2, 3]]);
});

test("动作读法：白话按真实移动方向写（code.js 的 cp 是位置 → 块）", () => {
    // 角排列 [1,2,0,3]：右前位放着左前块、左前位放着左后块、左后位放着右前块
    // → 右前块到了左后，左前块到了右前，左后块到了左前
    const state = buildFacelets([1, 2, 1, 2], [1, 2, 0, 3], [0, 1, 2, 3]);
    const actions = describeActions(state);
    assert.equal(actions.cornerType, "三换");
    assert.equal(actions.cornerText, "右前 → 左后 → 左前 → 右前");
    assert.equal(actions.cornerOfficial, "URF → ULB → UFL → URF");
    assert.equal(actions.edgeText, "不动");
    // 互为逆排列：toMoves 之后按「原位 → 现在在哪」读
    assert.deepEqual(toMoves([1, 2, 0, 3]), [2, 0, 1, 3]);
});

test("动作读法：轮换方向只有顺 / 逆 / 混合三种", () => {
    assert.equal(direction(toMoves(cornerPermOf("I"))), "逆"); // 右前 → 左后 → 左前
    assert.equal(direction(toMoves(cornerPermOf("E"))), "顺"); // 左前 → 左后 → 右后
    assert.equal(direction(toMoves(cornerPermOf("K"))), "");   // 四换里两个顺移、两个跨对角
    assert.equal(direction(toMoves(cornerPermOf("B"))), "");   // 两两互换没有方向
    assert.equal(direction(toMoves(cornerPermOf("A"))), "");
});

test("动作读法：箭头图同时画出中文和官方字母两套标签，角块和棱块分开标记", () => {
    const svg = actionSVG([0, 1, 3, 2], [0, 2, 1, 3], 100);
    assert.ok(svg.includes("zbll-pos-zh") && svg.includes("zbll-pos-en"));
    assert.ok(svg.includes(">左后<") && svg.includes(">ULB<"));
    assert.ok(svg.includes(">前<") && svg.includes(">UF<"));
    assert.equal((svg.match(/zbll-act-line/g) || []).length, 2);
    assert.equal((svg.match(/zbll-act-line is-corner/g) || []).length, 1);
    assert.equal((svg.match(/zbll-act-line is-edge/g) || []).length, 1);
    assert.equal((svg.match(/zbll-act-slot is-corner/g) || []).length, 4);
    assert.equal((svg.match(/zbll-act-slot is-edge/g) || []).length, 4);
});

test("由码拼状态：472 条标准状态都能逐字还原", () => {
    for (const item of DB.cases) {
        const state = readState(item.state);
        const rebuilt = buildFacelets(state.co.slice(0, 4), state.cp.slice(0, 4), state.ep.slice(0, 4));
        assert.equal(rebuilt, item.state, item.name);
    }
});

test("由码拼状态：7 类标准朝向图归到本类", () => {
    for (const letter of CLASS_ORDER) {
        const info = canonicalize(classRepFacelets(letter));
        assert.ok(info, letter);
        assert.equal(info.pattern[0], letter);
    }
});

test("由码拼状态：7 × 24 × 12 种组合都能出码，收敛成 1872 条", () => {
    const known = new Set(DB.cases.map((c) => c.pattern).concat(Object.keys(DB.variants)));
    const produced = new Set();
    for (const cls of CLASS_ORDER) {
        for (const corner of CORNER_LETTERS) {
            for (const edge of EDGE_LETTERS) {
                const code = `${cls}-${corner}-${edge}`;
                const info = canonicalize(stateOfCode(cls, corner, edge));
                assert.ok(info, code);
                assert.ok(known.has(info.pattern), `${code} → ${info.pattern} 不在表内码或细码里`);
                produced.add(info.pattern);
            }
        }
    }
    // H 类有两种摆正方式，288 种组合收敛成 144 条
    assert.equal(produced.size, 1872);
});

test("由码拼状态：不认识的字母返回 null", () => {
    assert.equal(stateOfCode("X", "A", "O"), null);
    assert.equal(stateOfCode("H", "Y", "O"), null);
    assert.equal(stateOfCode("H", "A", "N"), null);
    assert.equal(classRepFacelets("X"), null);
    assert.equal(cornerPermOf("Y"), null);
});
