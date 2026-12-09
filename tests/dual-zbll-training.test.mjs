// 双面 ZBLL 专项训练测试：合成/打乱数学、三层约束、洗牌队列调度、存储与统计。
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
    applyAlgToFacelets,
    SOLVED_FACELETS,
} from "../src/cubeThumb.js";
import { canonicalize } from "../src/zbll/code.js";
import { invertAlg } from "../src/algInverse.js";
import { safeLS } from "../src/storage.js";
import {
    bottomInstallFacelets,
    buildCasePool,
    buildCaseRecord,
    buildDualZbllScramble,
    buildWeights,
    caseWeight,
    checkDualState,
    DUAL_ZBLL_CLASSES,
    DUAL_ZBLL_KEYS,
    effectiveMs,
    formatClock,
    formatRecordMs,
    groupRecordsByCase,
    mergeDualState,
    missingCases,
    normalizeRecords,
    scheduleDualPick,
    scrambleFromState,
    seenFromList,
    seenToList,
    shuffleNames,
    TIMING_FORMULA,
    TIMING_SCRAMBLE,
    U_LAYER_POS,
    E_LAYER_POS,
    D_LAYER_POS,
} from "../src/dualZbllTraining.js";

function loadDB() {
    const globalWindow = {};
    const code = fs.readFileSync(new URL("../data/zbll-codes.js", import.meta.url), "utf8");
    new Function("window", code)(globalWindow);
    return globalWindow.ZBLLCodeDB;
}

const DB = loadDB();

function installFakeLocalStorage() {
    const store = new Map();
    globalThis.localStorage = {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key),
    };
    return store;
}

test("U/E/D 层位置划分互不重叠且并集完整", () => {
    const all = [...U_LAYER_POS, ...E_LAYER_POS, ...D_LAYER_POS];
    assert.equal(all.length, 54);
    assert.equal(new Set(all).size, 54);
    assert.ok([...U_LAYER_POS].every((index) => index >= 0 && index <= 53));
});

test("底层安装：顶层与中层净还原，底层不含顶面色", () => {
    for (const item of DB.cases) {
        const installed = bottomInstallFacelets(item.alg);
        assert.equal(installed.slice(0, 9), "uuuuuuuuu", `${item.name} 顶面应保持还原`);
        const check = checkDualState(installed);
        assert.ok(check.dNoTopColor, `${item.name} 底层不应出现顶面色`);
        assert.ok(check.eSolved, `${item.name} 中层应保持还原`);
    }
});

test("合成状态与打乱公式应用结果逐贴纸一致", () => {
    // 覆盖各类公式形态：纯外层转、宽动作、中层转（M/S/E）、含转体（x/y）。
    const step = Math.max(1, Math.floor(DB.cases.length / 20));
    const samples = [DB.cases[0], DB.cases[DB.cases.length - 1]];
    for (let i = 0; i < DB.cases.length; i += step) samples.push(DB.cases[i]);
    for (const caseA of samples) {
        const caseB = DB.cases[(DB.cases.indexOf(caseA) + 7) % DB.cases.length];
        const built = buildDualZbllScramble(caseA, caseB);
        const applied = applyAlgToFacelets(built.scramble, SOLVED_FACELETS);
        assert.equal(applied, built.combinedState, `${caseA.name} × ${caseB.name} 打乱结果应与合成一致`);
    }
});

test("打乱由状态求解取逆：只含面转且还原出同一状态", () => {
    const code = fs.readFileSync(
        new URL("../vendor/cstimer-scramble/lib/min2phase.js", import.meta.url),
        "utf8"
    );
    const solver = new Function(code + "\n;return min2phase;")();
    assert.equal(scrambleFromState(SOLVED_FACELETS, null), "", "没有求解器时不生成打乱");

    const step = Math.max(1, Math.floor(DB.cases.length / 6));
    for (let i = 0; i < DB.cases.length; i += step) {
        const caseA = DB.cases[i];
        const caseB = DB.cases[(i + 137) % DB.cases.length];
        const built = buildDualZbllScramble(caseA, caseB, solver);
        assert.match(built.scramble, /^[URFDLB2' ]+$/, `${caseA.name} 打乱不应出现宽动作或中层转`);
        assert.equal(
            applyAlgToFacelets(built.scramble, SOLVED_FACELETS),
            built.combinedState,
            `${caseA.name} × ${caseB.name} 求解取逆后应还原出同一状态`
        );
    }
});

test("一把双面题满足三层约束", () => {
    const samples = [0, 100, 200, 300, 469].map((index) => DB.cases[index]);
    for (const caseA of samples) {
        const caseB = DB.cases[(DB.cases.indexOf(caseA) + 50) % DB.cases.length];
        const built = buildDualZbllScramble(caseA, caseB);
        const check = checkDualState(built.combinedState);
        assert.ok(check.uNoBottomColor, `${caseA.name} 顶层不应出现底面色`);
        assert.ok(check.dNoTopColor, `${caseB.name} 底层不应出现顶面色`);
        assert.ok(check.eSolved);
    }
});

test("两层安装态的结构与 case 身份", () => {
    const samples = [0, 61, 100, 200, 300, 469].map((index) => DB.cases[index]);
    for (const caseA of samples) {
        const caseB = DB.cases[(DB.cases.indexOf(caseA) + 113) % DB.cases.length];
        const built = buildDualZbllScramble(caseA, caseB);
        // 顶层安装态：标准朝向的合法 ZBLL 状态，复算编码等于原 case 编码（AUF 差异不影响编码）。
        const topInfo = canonicalize(built.topState);
        assert.ok(topInfo, `${caseA.name} 顶层安装态应可编码`);
        assert.equal(topInfo.pattern, caseA.pattern, `${caseA.name} 顶层身份`);
        assert.equal(built.topState.slice(27, 36), "ddddddddd", "顶层安装态底层应保持还原");
        // 底层翻面视角：顶层换成底层内容（底面色为主，无顶面色），底层换回还原态。
        assert.ok(!built.bottomView.slice(0, 9).includes("u"), `${caseB.name} 底面视角顶层不应含顶面色`);
        assert.equal(built.bottomView.slice(27, 36), "uuuuuuuuu", "底面视角的底面应保持还原");
        assert.ok(checkDualState(built.bottomState).eSolved, "底层安装态中层应还原");
    }
});

test("整把打乱可被自身逆公式还原", () => {
    const caseA = DB.cases[130];
    const caseB = DB.cases[360];
    const built = buildDualZbllScramble(caseA, caseB);
    const undone = applyAlgToFacelets(invertAlg(built.scramble), built.combinedState);
    assert.equal(undone, SOLVED_FACELETS);
});

test("洗牌队列：轮内不重复、抽完重洗、范围变化自动过滤", () => {
    const random = () => 0.42;
    const pool = ["a", "b", "c", "d", "e", "f"];
    let queue = [];
    const seenPairs = [];
    for (let i = 0; i < 6; i++) {
        const pick = scheduleDualPick(queue, pool, random);
        assert.notEqual(pick.top, pick.bottom, "同一把里顶层与底层不应同名");
        assert.ok(pool.includes(pick.top) && pool.includes(pick.bottom));
        seenPairs.push(pick.top);
        queue = pick.queue;
        assert.ok(queue.length <= pool.length - 2 + 1);
    }
    // 队列抽干后应自动重洗，继续出题不抛错。
    for (let i = 0; i < 20; i++) {
        const pick = scheduleDualPick(queue, pool, random);
        assert.notEqual(pick.top, pick.bottom);
        queue = pick.queue;
    }
    // 旧队列含已移除的 case 时应过滤掉。
    const filtered = scheduleDualPick(["x", "a", "b"], ["a", "b", "c"], random);
    assert.ok(filtered.top !== "x" && filtered.bottom !== "x");
});

test("洗牌队列：单 case 池可用且顶底同名", () => {
    const pick = scheduleDualPick([], ["solo"], () => 0.5);
    assert.equal(pick.top, "solo");
    assert.equal(pick.bottom, "solo");
});

test("shuffleNames 保持成员不变", () => {
    const pool = ["1", "2", "3", "4", "5"];
    const shuffled = shuffleNames(pool, () => 0.3);
    assert.deepEqual(shuffled.slice().sort(), pool.slice().sort());
    assert.deepEqual(pool, ["1", "2", "3", "4", "5"], "原数组不被修改");
});

test("buildCasePool：按大类过滤，空选择视为全选", () => {
    assert.equal(buildCasePool(DB).length, 470);
    const onlyT = buildCasePool(DB, ["T"]);
    assert.equal(onlyT.length, 72);
    assert.ok(onlyT.every((item) => item.cls === "T"));
    const union = buildCasePool(DB, ["H", "AS"]);
    assert.equal(union.length, 40 + 72);
});

test("missingCases：只报所选范围内没出过的 case", () => {
    const pool = buildCasePool(DB, ["H"]);
    const seen = { [pool[0].name]: 3 };
    const rest = missingCases(pool, seen);
    assert.equal(rest.length, pool.length - 1);
    assert.ok(rest.every((item) => item.name !== pool[0].name));
});

test("safeLS 数组协议：seen 往返、损坏回退与旧 key 不受扰", () => {
    const store = installFakeLocalStorage();

    const seen = { "ZBLL H 1": 2, "ZBLL Pi 3": 1 };
    safeLS.set(DUAL_ZBLL_KEYS.seen, seenToList(seen));
    assert.deepEqual(safeLS.get(DUAL_ZBLL_KEYS.seen), [["ZBLL H 1", 2], ["ZBLL Pi 3", 1]]);
    assert.deepEqual(seenFromList(safeLS.get(DUAL_ZBLL_KEYS.seen)), seen);
    assert.deepEqual(seenFromList("not-an-array"), {});

    safeLS.set(DUAL_ZBLL_KEYS.queue, ["ZBLL H 2"]);
    assert.deepEqual(safeLS.get(DUAL_ZBLL_KEYS.queue), ["ZBLL H 2"]);
    safeLS.set(DUAL_ZBLL_KEYS.timing, ["formula"]);
    assert.deepEqual(safeLS.get(DUAL_ZBLL_KEYS.timing), ["formula"]);
    safeLS.set(DUAL_ZBLL_KEYS.count, [7]);
    assert.deepEqual(safeLS.get(DUAL_ZBLL_KEYS.count), [7]);

    // 损坏数据回退为空数组（safeLS 自带容错）。
    store.set(DUAL_ZBLL_KEYS.seen, "{broken json");
    assert.deepEqual(safeLS.get(DUAL_ZBLL_KEYS.seen), []);
    store.set(DUAL_ZBLL_KEYS.count, "42");
    assert.deepEqual(safeLS.get(DUAL_ZBLL_KEYS.count), []);
    assert.deepEqual(safeLS.get("td_dualzbll_absent"), []);

    // 旧 key 不受影响：读写只发生在 td_dualzbll_ 前缀内。
    store.set("td_records_3x3", "[1]");
    safeLS.set(DUAL_ZBLL_KEYS.count, [7]);
    assert.equal(store.get("td_records_3x3"), "[1]");
});

test("formatClock：厘秒、进位与分钟格式", () => {
    assert.equal(formatClock(0), "0.00");
    assert.equal(formatClock(1234), "1.23");
    assert.equal(formatClock(59990), "59.99");
    assert.equal(formatClock(60000), "1:00.00");
    assert.equal(formatClock(125000), "2:05.00");
    assert.equal(formatClock(-5), "0.00");
    assert.equal(formatClock(NaN), "0.00");
});

test("buildCaseRecord：一条成绩只记一个 case，惩罚取整落盘", () => {
    const record = buildCaseRecord(1700000000000, TIMING_FORMULA, 1234.6, DB.cases[0], "p2");
    assert.equal(record.ts, 1700000000000);
    assert.equal(record.mode, TIMING_FORMULA);
    assert.equal(record.ms, 1235);
    assert.equal(record.name, DB.cases[0].name);
    assert.equal(record.pattern, DB.cases[0].pattern);
    assert.equal(record.penalty, "p2");
    assert.equal(buildCaseRecord(1, TIMING_FORMULA, 100, DB.cases[0], "nope").penalty, "");
});

test("effectiveMs：+2 加两秒，DNF 记为 Infinity", () => {
    const base = buildCaseRecord(1, TIMING_FORMULA, 10000, DB.cases[0]);
    assert.equal(effectiveMs(base), 10000);
    assert.equal(effectiveMs({ ...base, penalty: "p2" }), 12000);
    assert.equal(effectiveMs({ ...base, penalty: "dnf" }), Infinity);
    assert.equal(formatRecordMs(base), "10.00");
    assert.equal(formatRecordMs({ ...base, penalty: "p2" }), "12.00");
    assert.equal(formatRecordMs({ ...base, penalty: "dnf" }), "DNF");
    assert.equal(effectiveMs(null), 0);
});

test("groupRecordsByCase：按 case 汇总次数、最佳与 DNF", () => {
    const a = DB.cases[0];
    const b = DB.cases[1];
    const records = [
        buildCaseRecord(3, TIMING_FORMULA, 9000, a, "dnf"),
        buildCaseRecord(2, TIMING_FORMULA, 5000, a),
        buildCaseRecord(1, TIMING_FORMULA, 4000, b),
    ];
    const groups = groupRecordsByCase(records);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].name, a.name);
    assert.equal(groups[0].count, 2);
    assert.equal(groups[0].dnfCount, 1);
    assert.equal(groups[0].best, 5000, "DNF 不参与最佳");
    assert.equal(groups[0].latest.ms, 9000);
    assert.equal(groups[1].best, 4000);
    assert.deepEqual(groupRecordsByCase("bad"), []);
});

test("caseWeight：DNF 加 3，最近一次明显偏慢再加 1", () => {
    const item = DB.cases[0];
    const mk = (ms, penalty = "", ts = 0) => buildCaseRecord(ts, TIMING_FORMULA, ms, item, penalty);
    assert.equal(caseWeight([]), 1);
    assert.equal(caseWeight([mk(5000)]), 1);
    assert.equal(caseWeight([mk(5000, "dnf")]), 4);
    // 最近一次 8.00s，历史最佳 5.00s -> 超过 25%，加 1。
    assert.equal(caseWeight([mk(8000, "", 9), mk(5000, "", 8)]), 2);
    // 最近一次 5.50s，未超过 25%，不加。
    assert.equal(caseWeight([mk(5500, "", 9), mk(5000, "", 8)]), 1);
    assert.deepEqual(buildWeights([mk(5000, "dnf"), mk(5000)]), { [item.name]: 4 });
});

test("normalizeRecords：旧 slot / 整条打乱结构迁移成按 case 的成绩", () => {
    const a = DB.cases[0];
    const b = DB.cases[5];
    const legacy = [
        { ts: 2, mode: TIMING_SCRAMBLE, slot: "all", ms: 9000, top: a.pattern, bottom: b.pattern, topName: a.name, bottomName: b.name },
        { ts: 1, mode: TIMING_FORMULA, slot: "bottom", ms: 7000, top: a.pattern, bottom: b.pattern, topName: a.name, bottomName: b.name },
    ];
    const migrated = normalizeRecords(legacy);
    assert.equal(migrated.length, 3);
    assert.deepEqual(migrated.slice(0, 2).map((row) => row.name), [a.name, b.name]);
    assert.equal(migrated[2].name, b.name, "slot=bottom 归属底层 case");
    assert.equal(migrated[2].mode, TIMING_FORMULA);
    assert.equal(migrated[2].penalty, "");
    assert.deepEqual(normalizeRecords("bad"), []);
});

test("scheduleDualPick：加权后 DNF case 更容易先出", () => {
    const pool = ["a", "b", "c"];
    const weights = { a: 9 };
    let hits = 0;
    for (let i = 0; i < 200; i++) {
        const random = () => (i % 200) / 200;
        const pick = scheduleDualPick([], pool, random, weights);
        if (pick.top === "a") hits += 1;
    }
    assert.ok(hits > 200 / 3, `加权后 a 的出题次数应高于均值，实际 ${hits}`);
    const plain = scheduleDualPick([], pool, () => 0.5);
    assert.notEqual(plain.top, plain.bottom);
});

test("大类常量与编码表 classes 一致", () => {
    const letters = DB.classes.map((item) => item.name);
    assert.deepEqual(DUAL_ZBLL_CLASSES.slice().sort(), letters.slice().sort());
    assert.equal(E_LAYER_POS.length, 12);
    assert.equal(D_LAYER_POS.length, 21);
});

test("mergeDualState：E 层恒取还原态贴纸", () => {
    const topState = DB.cases[0].state;
    const bottomState = bottomInstallFacelets(DB.cases[9].alg);
    const merged = mergeDualState(topState, bottomState);
    E_LAYER_POS.forEach((index) => {
        assert.equal(merged[index], SOLVED_FACELETS[index]);
    });
    U_LAYER_POS.forEach((index) => {
        assert.equal(merged[index], topState[index]);
    });
    D_LAYER_POS.forEach((index) => {
        assert.equal(merged[index], bottomState[index]);
    });
});
