import test from "node:test";
import assert from "node:assert/strict";

import { invertAlg } from "../src/algInverse.js";
import {
    FIVE_REDUX_STAGES,
    FIVE_DRILL_STAGES,
    FIVE_ENDGAME_TYPES,
    FIVE_ENDGAME_MODES,
    FIVE_EDGE_PARITY_ALG,
    FIVE_WING_SWAP_ALG,
    FIVE_SPLIT_HISTORY_KEY,
    FIVE_MAX_SPLIT_HISTORY,
    pickFiveScramble,
    computeFiveSplitMetrics,
    summarizeFiveSplitHistory,
    loadFiveSplitHistory,
    saveFiveSplitHistory,
    appendFiveSplitRecord,
    clearFiveSplitHistory,
    generateFiveStageDrill,
    generateFiveEndgameQuestion,
    checkFiveEndgameAnswer,
} from "../src/fiveTraining.js";
import { getBigCubeConfig } from "../src/scramble/wca/puzzles/bigcube/random.js";
import { validateScramble } from "../src/scramble/wca/rules.js";
import {
    applyAlgToFacelets,
    applyAlgToFaceletsForPuzzle,
} from "../src/cubeThumb.js";

const AXIS_BY_FACE = {
    R: "x",
    L: "x",
    U: "y",
    D: "y",
    F: "z",
    B: "z",
};
const OUTER_MOVE_RE = /^[RLUDFB][2']?$/;
const FIVE_MOVE_RE = /^[RLUDFB]w?[2']?$/;
const FIVE_LAYER_MOVE_RE = /^(?:\d+)?[RLUDFB]w?[2']?$/;
const SOLVED_5X5 = "u".repeat(25) + "r".repeat(25) + "f".repeat(25)
    + "d".repeat(25) + "l".repeat(25) + "b".repeat(25);

function mulberry32(seed) {
    let state = seed >>> 0;
    return function random() {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function close(actual, expected, epsilon = 1e-9) {
    assert.ok(
        Math.abs(actual - expected) <= epsilon,
        `期望 ${actual} ≈ ${expected}（容差 ${epsilon}）`,
    );
}

function centersSolved(facelets) {
    const expected = "urfdlb";
    const n = 5;
    for (let face = 0; face < 6; face += 1) {
        for (let row = 1; row <= 3; row += 1) {
            for (let column = 1; column <= 3; column += 1) {
                if (facelets[face * n * n + row * n + column] !== expected[face]) return false;
            }
        }
    }
    return true;
}

function checkNoConsecutiveSameAxis(tokens) {
    for (let index = 1; index < tokens.length; index += 1) {
        assert.notEqual(
            AXIS_BY_FACE[tokens[index][0]],
            AXIS_BY_FACE[tokens[index - 1][0]],
            `连续同轴：${tokens[index - 1]} -> ${tokens[index]}`,
        );
    }
}

function createMemoryStorage() {
    const map = new Map();
    return {
        get length() {
            return map.size;
        },
        key(index) {
            return Array.from(map.keys())[index] ?? null;
        },
        getItem(key) {
            return map.has(key) ? map.get(key) : null;
        },
        setItem(key, value) {
            map.set(String(key), String(value));
        },
        removeItem(key) {
            map.delete(key);
        },
        clear() {
            map.clear();
        },
    };
}

function installStorage(t) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        writable: true,
        value: storage,
    });
    t.after(() => {
        if (previous) Object.defineProperty(globalThis, "localStorage", previous);
        else delete globalThis.localStorage;
    });
    return storage;
}

function makeRecord(totalMs, stageTimesMs, extra = {}) {
    return {
        totalMs,
        stageTimesMs,
        scramble: extra.scramble ?? "Rw U R' U'",
        date: extra.date ?? "2026-12-20T12:00:00.000Z",
    };
}

test("FIVE_REDUX_STAGES 六阶段定义完整且目标占比之和为 1", () => {
    assert.equal(FIVE_REDUX_STAGES.length, 6);
    assert.deepEqual(
        FIVE_REDUX_STAGES.map((stage) => stage.id),
        ["f2c", "l4c", "f8e", "l4e", "l2e", "stage333"],
    );
    const expectedTargets = [0.12, 0.22, 0.24, 0.14, 0.08, 0.20];
    FIVE_REDUX_STAGES.forEach((stage, index) => {
        assert.equal(typeof stage.name, "string");
        assert.ok(stage.name.length > 0);
        assert.equal(typeof stage.short, "string");
        assert.ok(stage.short.length > 0);
        assert.equal(stage.targetRatio, expectedTargets[index]);
        assert.ok(Object.isFrozen(stage));
    });
    close(
        FIVE_REDUX_STAGES.reduce((sum, stage) => sum + stage.targetRatio, 0),
        1,
    );
});

test("computeFiveSplitMetrics 计算总时长、各段占比与最大偏差瓶颈", () => {
    const times = [1200, 2200, 3000, 1400, 800, 1400];
    const total = times.reduce((sum, value) => sum + value, 0);
    const metrics = computeFiveSplitMetrics(times);

    assert.equal(metrics.totalMs, total);
    assert.equal(metrics.stages.length, 6);
    assert.equal(metrics.bottleneck.id, "f8e");
    assert.deepEqual(metrics.bottleneck, metrics.stages[2]);

    metrics.stages.forEach((stage, index) => {
        const meta = FIVE_REDUX_STAGES[index];
        assert.equal(stage.id, meta.id);
        assert.equal(stage.name, meta.name);
        assert.equal(stage.short, meta.short);
        assert.equal(stage.ms, times[index]);
        close(stage.ratio, times[index] / total);
        assert.equal(stage.targetRatio, meta.targetRatio);
        close(stage.deltaRatio, stage.ratio - meta.targetRatio);
    });
    close(
        metrics.stages.reduce((sum, stage) => sum + stage.ratio, 0),
        1,
    );
});

test("computeFiveSplitMetrics 对空/非法耗时安全归一为零", () => {
    const empty = computeFiveSplitMetrics(null);
    assert.equal(empty.totalMs, 0);
    assert.equal(empty.stages.length, 6);
    assert.ok(empty.stages.every((stage) => stage.ms === 0 && stage.ratio === 0));
    assert.equal(empty.bottleneck.id, "l2e");

    const mixed = computeFiveSplitMetrics([1000, -5, Number.NaN, 500, "100", 500]);
    assert.equal(mixed.totalMs, 2000);
    assert.equal(mixed.stages[0].ms, 1000);
    assert.equal(mixed.stages[1].ms, 0);
    assert.equal(mixed.stages[2].ms, 0);
    assert.equal(mixed.stages[3].ms, 500);
    assert.equal(mixed.stages[4].ms, 0);
    assert.equal(mixed.stages[5].ms, 500);
    assert.equal(mixed.bottleneck.id, "f2c");
});

test("summarizeFiveSplitHistory 汇总平均耗时、平均占比与长期瓶颈", () => {
    const history = [
        makeRecord(10000, [1200, 2200, 2400, 1400, 800, 2000]),
        makeRecord(12000, [1200, 2200, 3600, 1400, 800, 2800]),
        null,
        { totalMs: 1000, stageTimesMs: [1, 2] },
    ];
    const summary = summarizeFiveSplitHistory(history);

    assert.equal(summary.count, 2);
    assert.equal(summary.averageTotalMs, 11000);
    assert.equal(summary.avgTotalMs, 11000);
    assert.equal(summary.bestTotalMs, 10000);
    assert.equal(summary.worstTotalMs, 12000);
    assert.equal(summary.stages.length, 6);
    assert.equal(summary.bottleneck.id, "f8e");
    assert.deepEqual(summary.bottleneck, summary.stages[2]);

    const f2c = summary.stages[0];
    assert.equal(f2c.id, "f2c");
    assert.equal(f2c.averageMs, 1200);
    assert.equal(f2c.avgMs, 1200);
    close(f2c.averageRatio, (0.12 + 0.1) / 2);
    close(f2c.avgRatio, f2c.averageRatio);
    assert.equal(f2c.targetRatio, 0.12);
    close(f2c.deltaRatio, f2c.averageRatio - 0.12);

    const f8e = summary.stages[2];
    assert.equal(f8e.averageMs, 3000);
    close(f8e.averageRatio, (0.24 + 0.3) / 2);
    close(f8e.deltaRatio, f8e.averageRatio - 0.24);
    close(
        summary.stages.reduce((sum, stage) => sum + stage.averageRatio, 0),
        1,
    );
});

test("summarizeFiveSplitHistory 空历史返回空统计与 6 段占位", () => {
    const summary = summarizeFiveSplitHistory([]);
    assert.equal(summary.count, 0);
    assert.equal(summary.averageTotalMs, null);
    assert.equal(summary.bestTotalMs, null);
    assert.equal(summary.worstTotalMs, null);
    assert.equal(summary.bottleneck, null);
    assert.equal(summary.stages.length, 6);
    assert.ok(summary.stages.every((stage) => (
        stage.averageMs === null
        && stage.averageRatio === null
        && stage.deltaRatio === null
        && stage.targetRatio === FIVE_REDUX_STAGES.find((meta) => meta.id === stage.id).targetRatio
    )));

    const invalid = summarizeFiveSplitHistory("not-an-array");
    assert.equal(invalid.count, 0);
});

test("分段历史 storage：读写、追加、50 条上限与清空", (t) => {
    installStorage(t);
    assert.equal(FIVE_SPLIT_HISTORY_KEY, "td_555_redux_splits_v1");
    assert.deepEqual(loadFiveSplitHistory(), []);
    assert.equal(clearFiveSplitHistory(), true);

    const records = Array.from({ length: FIVE_MAX_SPLIT_HISTORY + 7 }, (_, index) => (
        makeRecord(index + 1, [index + 1, 0, 0, 0, 0, 0], {
            date: `2026-12-20T00:00:${String(index).padStart(2, "0")}.000Z`,
        })
    ));
    assert.equal(saveFiveSplitHistory(records), true);
    const loaded = loadFiveSplitHistory();
    assert.equal(loaded.length, FIVE_MAX_SPLIT_HISTORY);
    assert.equal(loaded[0].totalMs, 1);
    assert.equal(loaded[FIVE_MAX_SPLIT_HISTORY - 1].totalMs, FIVE_MAX_SPLIT_HISTORY);

    assert.equal(clearFiveSplitHistory(), true);
    assert.deepEqual(loadFiveSplitHistory(), []);

    const first = makeRecord(5000, [600, 1100, 1200, 700, 400, 1000]);
    const second = makeRecord(6000, [720, 1320, 1440, 840, 480, 1200]);
    assert.equal(appendFiveSplitRecord(first), true);
    assert.equal(appendFiveSplitRecord(second), true);
    const appended = loadFiveSplitHistory();
    assert.equal(appended.length, 2);
    assert.equal(appended[0].totalMs, 6000);
    assert.equal(appended[1].totalMs, 5000);

    for (let index = 0; index < 60; index += 1) {
        assert.equal(
            appendFiveSplitRecord(makeRecord(
                7000 + index,
                [840 + index, 1540, 1680, 980, 560, 1400],
            )),
            true,
        );
    }
    const capped = loadFiveSplitHistory();
    assert.equal(capped.length, FIVE_MAX_SPLIT_HISTORY);
    assert.equal(capped[0].totalMs, 7059);

    assert.equal(appendFiveSplitRecord({ totalMs: 1, stageTimesMs: [1] }), false);
    assert.equal(loadFiveSplitHistory().length, FIVE_MAX_SPLIT_HISTORY);
    assert.deepEqual(
        JSON.parse(globalThis.localStorage.getItem(FIVE_SPLIT_HISTORY_KEY)),
        loadFiveSplitHistory(),
    );
});

test("分段历史损坏时安全回退并过滤坏记录", (t) => {
    const storage = installStorage(t);
    storage.setItem(FIVE_SPLIT_HISTORY_KEY, "{broken json");
    assert.deepEqual(loadFiveSplitHistory(), []);

    storage.setItem(FIVE_SPLIT_HISTORY_KEY, JSON.stringify({ not: "array" }));
    assert.deepEqual(loadFiveSplitHistory(), []);

    const good = makeRecord(10000, [1200, 2200, 2400, 1400, 800, 2000]);
    storage.setItem(FIVE_SPLIT_HISTORY_KEY, JSON.stringify([
        good,
        null,
        { ...good, stageTimesMs: [1, 2, 3] },
        { ...good, stageTimesMs: [1, "2", 3, 4, 5, 6] },
        { ...good, stageTimesMs: [1, 2, 3, 4, 5, -6] },
        { ...good, totalMs: 0 },
        { ...good, totalMs: "10000" },
        { ...good, scramble: 123 },
        { ...good, date: 123 },
        { ...good, totalMs: 12000, date: undefined, scramble: undefined },
        { ...good, totalMs: 12000, date: "" },
    ]));
    const loaded = loadFiveSplitHistory();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].totalMs, 10000);

    assert.equal(saveFiveSplitHistory([good, { bad: true }]), true);
    assert.equal(loadFiveSplitHistory().length, 1);
    assert.equal(
        appendFiveSplitRecord({
            totalMs: 5000,
            stageTimesMs: [600, 1100, 1200, 700, 400, 1000],
        }),
        false,
    );
    assert.equal(saveFiveSplitHistory("oops"), true);
    assert.deepEqual(loadFiveSplitHistory(), []);
});

test("pickFiveScramble 复用 bigcube 配置生成 60 步完整五阶打乱且 rng 可注入", () => {
    const config = getBigCubeConfig("555");
    assert.deepEqual(
        { size: config.size, moves: config.moves, maxLayers: config.maxLayers },
        { size: 5, moves: 60, maxLayers: 2 },
    );

    const seededA = pickFiveScramble(mulberry32(20261220));
    const seededB = pickFiveScramble(mulberry32(20261220));
    assert.equal(seededA, seededB);
    const tokens = seededA.split(" ");
    assert.equal(tokens.length, 60);
    assert.ok(tokens.every((token) => FIVE_MOVE_RE.test(token)));
    assert.ok(tokens.every((token) => !token.startsWith("3")));
    checkNoConsecutiveSameAxis(tokens);
    const validation = validateScramble("555", seededA);
    assert.equal(validation.ok, true, validation.errors.map((error) => error.message).join("; "));

    // 恒定随机源也不能卡死，仍返回合法 60 步。
    const constant = pickFiveScramble(() => 0);
    assert.equal(constant.split(" ").length, 60);
    assert.equal(validateScramble("555", constant).ok, true);
});

test("FIVE_DRILL_STAGES 定义四类专项阶段", () => {
    assert.equal(FIVE_DRILL_STAGES.length, 4);
    assert.deepEqual(
        FIVE_DRILL_STAGES.map((stage) => stage.id),
        ["f2c", "l4c", "edges", "stage333"],
    );
    assert.deepEqual(
        FIVE_DRILL_STAGES.map((stage) => stage.name),
        ["F2C 前两中心", "L4C 后四中心", "Freeslice / L4E 组棱", "3×3 阶段"],
    );
    for (const stage of FIVE_DRILL_STAGES) {
        assert.equal(typeof stage.description, "string");
        assert.ok(stage.description.length > 0);
    }
    assert.throws(() => generateFiveStageDrill("unknown"), RangeError);
});

test("f2c 阶段复用完整五阶 60 步打乱", () => {
    const drill = generateFiveStageDrill("f2c", mulberry32(99));
    assert.equal(drill.stageId, "f2c");
    assert.equal(drill.hasEdgeParity, false);
    assert.equal(drill.hasWingSwap, false);
    assert.match(drill.hint, /F2C/);
    assert.equal(drill.scramble, pickFiveScramble(mulberry32(99)));
    assert.equal(drill.scramble.split(" ").length, 60);
    assert.equal(validateScramble("555", drill.scramble).ok, true);

    const repeatedA = generateFiveStageDrill("f2c", mulberry32(99));
    const repeatedB = generateFiveStageDrill("f2c", mulberry32(99));
    assert.deepEqual(repeatedA, repeatedB);
});

test("l4c 阶段生成 18-22 步外层+双层宽转中心打乱且无连续同轴重复", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
        const drill = generateFiveStageDrill("l4c", mulberry32(seed));
        assert.equal(drill.stageId, "l4c");
        assert.equal(drill.hasEdgeParity, false);
        assert.equal(drill.hasWingSwap, false);
        assert.match(drill.hint, /白\/黄/);
        assert.match(drill.hint, /对置/);
        assert.match(drill.hint, /中心/);

        const tokens = drill.scramble.split(" ");
        assert.ok(tokens.length >= 18 && tokens.length <= 22, `长度非法：${tokens.length}`);
        assert.ok(tokens.every((token) => FIVE_MOVE_RE.test(token)));
        assert.ok(tokens.every((token) => !token.startsWith("3")));
        assert.ok(tokens.some((token) => token.includes("w")), "至少包含宽层动作");
        assert.ok(tokens.some((token) => !token.includes("w")), "至少包含外层动作");
        checkNoConsecutiveSameAxis(tokens);
        const validation = validateScramble("555", drill.scramble);
        assert.equal(validation.ok, true, validation.errors.map((error) => error.message).join("; "));
    }

    const repeatedA = generateFiveStageDrill("l4c", mulberry32(7));
    const repeatedB = generateFiveStageDrill("l4c", mulberry32(7));
    assert.equal(repeatedA.scramble, repeatedB.scramble);
});

test("edges 阶段由中心保持组合求逆生成组棱专项打乱", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
        const drill = generateFiveStageDrill("edges", mulberry32(seed));
        assert.equal(drill.stageId, "edges");
        assert.equal(drill.hasEdgeParity, false);
        assert.equal(drill.hasWingSwap, false);
        assert.match(drill.hint, /中心/);
        assert.match(drill.hint, /Freeslice/);
        assert.match(drill.hint, /L4E/);
        assert.ok(drill.scramble.length > 0);
        assert.ok(drill.scramble.split(" ").every((token) => FIVE_LAYER_MOVE_RE.test(token)));
        assert.equal(validateScramble("555", drill.scramble).ok, true);

        const facelets = applyAlgToFaceletsForPuzzle("5x5", drill.scramble);
        assert.equal(centersSolved(facelets), true, `中心被打乱：${drill.scramble}`);
        assert.notEqual(facelets, SOLVED_5X5);
        // 打乱确实在动棱：逆运算能还原，确保是合法五阶序列。
        assert.equal(applyAlgToFacelets(invertAlg(drill.scramble), facelets), SOLVED_5X5);
    }

    const repeatedA = generateFiveStageDrill("edges", mulberry32(11));
    const repeatedB = generateFiveStageDrill("edges", mulberry32(11));
    assert.equal(repeatedA.scramble, repeatedB.scramble);
});

test("stage333 阶段生成 16-20 步三阶外层打乱", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
        const drill = generateFiveStageDrill("stage333", mulberry32(seed));
        assert.equal(drill.stageId, "stage333");
        assert.equal(typeof drill.scramble, "string");
        assert.ok(drill.scramble.length > 0);
        assert.match(drill.hint, /3×3/);
        assert.equal(drill.hasEdgeParity, false);
        assert.equal(drill.hasWingSwap, false);

        const validation = validateScramble("555", drill.scramble);
        assert.equal(validation.ok, true, validation.errors.map((error) => error.message).join("; "));

        const tokens = drill.scramble.split(" ");
        assert.ok(tokens.length >= 16 && tokens.length <= 20, `步数非法：${tokens.length}`);
        assert.ok(tokens.every((token) => OUTER_MOVE_RE.test(token)));
        checkNoConsecutiveSameAxis(tokens);
    }

    const repeatedA = generateFiveStageDrill("stage333", mulberry32(123));
    const repeatedB = generateFiveStageDrill("stage333", mulberry32(123));
    assert.deepEqual(repeatedA, repeatedB);
});

test("FIVE_ENDGAME_TYPES / MODES 与五阶奇偶公式常量", () => {
    assert.equal(
        FIVE_EDGE_PARITY_ALG,
        "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 3Rw' U2 Rw U2 Rw' U2 Rw'",
    );
    assert.equal(FIVE_WING_SWAP_ALG, "Rw2 F2 U2 Rw2 U2 F2 Rw2");
    assert.deepEqual(
        FIVE_ENDGAME_TYPES.map((item) => item.id),
        ["none", "flip", "swap", "combo"],
    );
    assert.deepEqual(
        FIVE_ENDGAME_MODES.map((item) => item.id),
        ["recognize", "timed"],
    );
    const expected = {
        none: [false, false],
        flip: [true, false],
        swap: [false, true],
        combo: [true, true],
    };
    for (const item of FIVE_ENDGAME_TYPES) {
        assert.equal(typeof item.label, "string");
        assert.ok(item.label.length > 0);
        assert.deepEqual(
            [item.hasEdgeParity, item.hasWingSwap],
            expected[item.id],
        );
        assert.ok(Object.isFrozen(item));
    }
    assert.ok(Object.isFrozen(FIVE_ENDGAME_MODES[0]));

    for (const alg of [
        FIVE_EDGE_PARITY_ALG,
        FIVE_WING_SWAP_ALG,
        `${FIVE_EDGE_PARITY_ALG} ${FIVE_WING_SWAP_ALG}`,
    ]) {
        assert.equal(validateScramble("555", alg).ok, true);
        assert.equal(validateScramble("555", invertAlg(alg)).ok, true);
        const facelets = applyAlgToFaceletsForPuzzle("5x5", alg);
        assert.equal(centersSolved(facelets), true);
        assert.notEqual(facelets, SOLVED_5X5);
    }
});

test("generateFiveEndgameQuestion 覆盖四类末棱/奇偶并用 invertAlg 构造打乱", () => {
    const seen = new Set();
    const validIds = new Set(FIVE_ENDGAME_TYPES.map((item) => item.id));
    for (let seed = 1; seed <= 120; seed += 1) {
        const question = generateFiveEndgameQuestion({}, mulberry32(seed));
        assert.ok(validIds.has(question.type));
        seen.add(question.type);

        const info = FIVE_ENDGAME_TYPES.find((item) => item.id === question.type);
        assert.equal(question.label, info.label);
        assert.equal(question.hasEdgeParity, info.hasEdgeParity);
        assert.equal(question.hasWingSwap, info.hasWingSwap);
        assert.equal(typeof question.scramble, "string");
        assert.ok(question.scramble.length > 0);
        assert.equal(typeof question.solutionHint, "string");
        assert.ok(question.solutionHint.length > 0);
        assert.equal(validateScramble("555", question.scramble).ok, true);
        assert.equal(centersSolved(applyAlgToFaceletsForPuzzle("5x5", question.scramble)), true);

        const solveAlg = invertAlg(question.scramble);
        if (question.hasEdgeParity) {
            assert.ok(solveAlg.includes(FIVE_EDGE_PARITY_ALG));
            assert.ok(question.solutionHint.includes(FIVE_EDGE_PARITY_ALG));
        } else {
            assert.ok(!solveAlg.includes(FIVE_EDGE_PARITY_ALG));
        }
        if (question.hasWingSwap) {
            assert.ok(solveAlg.includes(FIVE_WING_SWAP_ALG));
            assert.ok(question.solutionHint.includes(FIVE_WING_SWAP_ALG));
        } else {
            assert.ok(!solveAlg.includes(FIVE_WING_SWAP_ALG));
        }
        if (question.type === "none") {
            assert.ok(!question.solutionHint.includes(FIVE_EDGE_PARITY_ALG));
            assert.ok(!question.solutionHint.includes(FIVE_WING_SWAP_ALG));
        }
    }
    assert.deepEqual(seen, new Set(["none", "flip", "swap", "combo"]));
});

test("generateFiveEndgameQuestion 支持 allowedTypes 筛选与确定性 rng", () => {
    const allowed = ["flip", "swap", "combo"];
    for (let seed = 1; seed <= 80; seed += 1) {
        const question = generateFiveEndgameQuestion(
            { allowedTypes: allowed },
            mulberry32(seed),
        );
        assert.ok(allowed.includes(question.type));
        assert.notEqual(question.type, "none");
    }

    const firstAllowed = generateFiveEndgameQuestion({ allowedTypes: ["swap", "flip"] }, () => 0);
    assert.equal(firstAllowed.type, "swap");
    const onlyCombo = generateFiveEndgameQuestion({ allowedTypes: ["combo"] }, mulberry32(42));
    assert.equal(onlyCombo.type, "combo");

    // 空 / 全是非法值回退到全部四类。
    const fallback = new Set();
    for (let seed = 1; seed <= 80; seed += 1) {
        const question = generateFiveEndgameQuestion(
            { allowedTypes: ["invalid"] },
            mulberry32(seed),
        );
        fallback.add(question.type);
    }
    assert.deepEqual(fallback, new Set(["none", "flip", "swap", "combo"]));

    const seedA = mulberry32(2026);
    const seedB = mulberry32(2026);
    const qa = generateFiveEndgameQuestion({ allowedTypes: allowed }, seedA);
    const qb = generateFiveEndgameQuestion({ allowedTypes: allowed }, seedB);
    assert.deepEqual(qa, qb);
});

test("checkFiveEndgameAnswer 判分并返回期望类型与提示", () => {
    const question = generateFiveEndgameQuestion({ allowedTypes: ["combo"] }, mulberry32(3));
    assert.equal(question.type, "combo");

    const right = checkFiveEndgameAnswer(question, "combo");
    assert.deepEqual(right, {
        correct: true,
        expectedType: "combo",
        expectedLabel: question.label,
        solutionHint: question.solutionHint,
    });

    const wrong = checkFiveEndgameAnswer(question, "flip");
    assert.deepEqual(wrong, {
        correct: false,
        expectedType: "combo",
        expectedLabel: question.label,
        solutionHint: question.solutionHint,
    });

    assert.equal(checkFiveEndgameAnswer(question, "unknown").correct, false);
    assert.equal(checkFiveEndgameAnswer({ type: "none" }, "none").correct, true);
    assert.equal(
        checkFiveEndgameAnswer({ type: "none" }, "none").expectedLabel,
        "常规 L2E（无奇偶）",
    );
    assert.match(
        checkFiveEndgameAnswer({ type: "none" }, "none").solutionHint,
        /常规 L2E/,
    );
});
