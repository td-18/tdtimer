import test from "node:test";
import assert from "node:assert/strict";

import { invertAlg } from "../src/algInverse.js";
import {
    YAU_STAGES,
    FOUR_DRILL_STAGES,
    PARITY_TYPES,
    OLL_PARITY_ALG,
    PLL_PARITY_ALG,
    YAU_SPLIT_HISTORY_KEY,
    MAX_SPLIT_HISTORY,
    pickFourScramble,
    computeSplitMetrics,
    summarizeSplitHistory,
    loadSplitHistory,
    saveSplitHistory,
    appendSplitRecord,
    clearSplitHistory,
    generateStageDrill,
    generateParityQuestion,
    checkParityAnswer,
} from "../src/fourTraining.js";
import { MOVE_NAMES } from "../src/scramble/wca/puzzles/444/alphabet.js";
import {
    FIRST_POOL_BASE64,
    FIRST_POOL_COUNT,
} from "../src/scramble/wca/puzzles/444/first-pool-data.js";
import { parseScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";
import { validateScramble } from "../src/scramble/wca/rules.js";
import {
    applyAlg,
    createSolvedState,
    isSolved,
} from "../src/scramble/wca/puzzles/444/verify.js";

const AXIS_BY_FACE = {
    R: "x",
    L: "x",
    U: "y",
    D: "y",
    F: "z",
    B: "z",
};
const OUTER_MOVE_RE = /^[RLUDFB][2']?$/;
const FOUR_MOVE_RE = /^[RLUDFB]w?[2']?$/;
const FULL_4X4_MOVE_RE = /^[RLUDFB]w?[2']?$/;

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

function decodeFirstPool() {
    const binary = atob(FIRST_POOL_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
    }
    const parsed = parseScrambleShard(bytes, 0);
    return Array.from({ length: parsed.count }, (_, entryIndex) => {
        const offset = parsed.entryOffsets[entryIndex];
        const length = parsed.entryLengths[entryIndex];
        const moves = [];
        for (let index = 0; index < length; index += 1) {
            moves.push(MOVE_NAMES[parsed.bytes[offset + index]]);
        }
        return moves.join(" ");
    });
}

function centersSolved(state) {
    for (let face = 0; face < 6; face += 1) {
        for (let row = 1; row <= 2; row += 1) {
            for (let column = 1; column <= 2; column += 1) {
                if (state[face * 16 + row * 4 + column] !== face) return false;
            }
        }
    }
    return true;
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
        date: extra.date ?? "2026-12-18T12:00:00.000Z",
    };
}

test("YAU_STAGES 六阶段定义完整且目标占比之和为 1", () => {
    assert.equal(YAU_STAGES.length, 6);
    assert.deepEqual(
        YAU_STAGES.map((stage) => stage.id),
        ["f2c", "cross3", "l4c", "lastCross", "edges", "stage333"],
    );
    const expectedTargets = [0.10, 0.14, 0.18, 0.08, 0.18, 0.32];
    YAU_STAGES.forEach((stage, index) => {
        assert.equal(typeof stage.name, "string");
        assert.ok(stage.name.length > 0);
        assert.equal(typeof stage.short, "string");
        assert.ok(stage.short.length > 0);
        assert.equal(stage.targetRatio, expectedTargets[index]);
        assert.ok(Object.isFrozen(stage));
    });
    close(
        YAU_STAGES.reduce((sum, stage) => sum + stage.targetRatio, 0),
        1,
    );
});

test("computeSplitMetrics 计算总时长、各段占比与最大偏差瓶颈", () => {
    const times = [1000, 1400, 1800, 800, 4000, 3200];
    const total = times.reduce((sum, value) => sum + value, 0);
    const metrics = computeSplitMetrics(times);

    assert.equal(metrics.totalMs, total);
    assert.equal(metrics.stages.length, 6);
    assert.equal(metrics.bottleneck.id, "edges");
    assert.deepEqual(metrics.bottleneck, metrics.stages[4]);

    metrics.stages.forEach((stage, index) => {
        const meta = YAU_STAGES[index];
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

test("computeSplitMetrics 对空/非法耗时安全归一为零", () => {
    const empty = computeSplitMetrics(null);
    assert.equal(empty.totalMs, 0);
    assert.equal(empty.stages.length, 6);
    assert.ok(empty.stages.every((stage) => stage.ms === 0 && stage.ratio === 0));
    assert.equal(empty.bottleneck.id, "lastCross");

    const mixed = computeSplitMetrics([1000, -5, Number.NaN, 500, "100", 500]);
    assert.equal(mixed.totalMs, 2000);
    assert.equal(mixed.stages[0].ms, 1000);
    assert.equal(mixed.stages[1].ms, 0);
    assert.equal(mixed.stages[2].ms, 0);
    assert.equal(mixed.stages[3].ms, 500);
    assert.equal(mixed.stages[4].ms, 0);
    assert.equal(mixed.stages[5].ms, 500);
    assert.equal(mixed.bottleneck.id, "f2c");
});

test("summarizeSplitHistory 汇总平均耗时、平均占比与长期瓶颈", () => {
    const history = [
        makeRecord(10000, [1000, 1000, 1000, 1000, 5000, 1000]),
        makeRecord(12000, [3000, 1000, 1000, 1000, 5000, 1000]),
        null,
        { totalMs: 1000, stageTimesMs: [1, 2] },
    ];
    const summary = summarizeSplitHistory(history);

    assert.equal(summary.count, 2);
    assert.equal(summary.averageTotalMs, 11000);
    assert.equal(summary.avgTotalMs, 11000);
    assert.equal(summary.bestTotalMs, 10000);
    assert.equal(summary.worstTotalMs, 12000);
    assert.equal(summary.stages.length, 6);
    assert.equal(summary.bottleneck.id, "edges");
    assert.deepEqual(summary.bottleneck, summary.stages[4]);

    const f2c = summary.stages[0];
    assert.equal(f2c.id, "f2c");
    assert.equal(f2c.averageMs, 2000);
    assert.equal(f2c.avgMs, 2000);
    close(f2c.averageRatio, (0.1 + 0.25) / 2);
    close(f2c.avgRatio, f2c.averageRatio);
    assert.equal(f2c.targetRatio, 0.1);
    close(f2c.deltaRatio, f2c.averageRatio - 0.1);

    const edges = summary.stages[4];
    assert.equal(edges.averageMs, 5000);
    close(edges.averageRatio, (0.5 + 5000 / 12000) / 2);
    close(edges.deltaRatio, edges.averageRatio - 0.18);
    close(
        summary.stages.reduce((sum, stage) => sum + stage.averageRatio, 0),
        1,
    );
});

test("summarizeSplitHistory 空历史返回空统计与 6 段占位", () => {
    const summary = summarizeSplitHistory([]);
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
        && stage.targetRatio === YAU_STAGES.find((meta) => meta.id === stage.id).targetRatio
    )));

    const invalid = summarizeSplitHistory("not-an-array");
    assert.equal(invalid.count, 0);
});

test("分段历史 storage：读写、追加、50 条上限与清空", (t) => {
    installStorage(t);
    assert.deepEqual(loadSplitHistory(), []);
    assert.equal(clearSplitHistory(), true);

    const records = Array.from({ length: MAX_SPLIT_HISTORY + 7 }, (_, index) => (
        makeRecord(index + 1, [index + 1, 0, 0, 0, 0, 0], { date: `2026-12-18T00:00:${String(index).padStart(2, "0")}.000Z` })
    ));
    assert.equal(saveSplitHistory(records), true);
    const loaded = loadSplitHistory();
    assert.equal(loaded.length, MAX_SPLIT_HISTORY);
    assert.equal(loaded[0].totalMs, 1);
    assert.equal(loaded[MAX_SPLIT_HISTORY - 1].totalMs, MAX_SPLIT_HISTORY);

    assert.equal(clearSplitHistory(), true);
    assert.deepEqual(loadSplitHistory(), []);

    const first = makeRecord(5000, [500, 700, 900, 400, 900, 1600]);
    const second = makeRecord(6000, [600, 840, 1080, 480, 1080, 1920]);
    assert.equal(appendSplitRecord(first), true);
    assert.equal(appendSplitRecord(second), true);
    const appended = loadSplitHistory();
    assert.equal(appended.length, 2);
    assert.equal(appended[0].totalMs, 6000);
    assert.equal(appended[1].totalMs, 5000);

    for (let index = 0; index < 60; index += 1) {
        assert.equal(appendSplitRecord(makeRecord(7000 + index, [700 + index, 980, 1260, 560, 1260, 2240])), true);
    }
    const capped = loadSplitHistory();
    assert.equal(capped.length, MAX_SPLIT_HISTORY);
    assert.equal(capped[0].totalMs, 7059);

    assert.equal(appendSplitRecord({ totalMs: 1, stageTimesMs: [1] }), false);
    assert.equal(loadSplitHistory().length, MAX_SPLIT_HISTORY);
    assert.deepEqual(
        JSON.parse(globalThis.localStorage.getItem(YAU_SPLIT_HISTORY_KEY)),
        loadSplitHistory(),
    );
});

test("分段历史损坏时安全回退并过滤坏记录", (t) => {
    const storage = installStorage(t);
    storage.setItem(YAU_SPLIT_HISTORY_KEY, "{broken json");
    assert.deepEqual(loadSplitHistory(), []);

    storage.setItem(YAU_SPLIT_HISTORY_KEY, JSON.stringify({ not: "array" }));
    assert.deepEqual(loadSplitHistory(), []);

    const good = makeRecord(10000, [1000, 1400, 1800, 800, 1800, 3200]);
    storage.setItem(YAU_SPLIT_HISTORY_KEY, JSON.stringify([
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
    const loaded = loadSplitHistory();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].totalMs, 10000);

    // saveSplitHistory 同样过滤非法行，非数组按空历史写入。
    assert.equal(saveSplitHistory([good, { bad: true }]), true);
    assert.equal(loadSplitHistory().length, 1);
    assert.equal(appendSplitRecord({ totalMs: 5000, stageTimesMs: [500, 700, 900, 400, 900, 1600] }), false);
    assert.equal(saveSplitHistory("oops"), true);
    assert.deepEqual(loadSplitHistory(), []);
});

test("pickFourScramble 从首把池随机抽取且 rng 可确定性注入", () => {
    const pool = decodeFirstPool();
    assert.equal(pool.length, FIRST_POOL_COUNT);
    assert.equal(pool.length, 200);

    const first = pickFourScramble(() => 0);
    const last = pickFourScramble(() => 0.999999);
    assert.equal(first, pool[0]);
    assert.equal(last, pool[pool.length - 1]);
    assert.equal(pickFourScramble(() => 1), pool[pool.length - 1]);
    assert.ok(validateScramble("444", first).ok);
    assert.ok(validateScramble("444", last).ok);

    const seededA = pickFourScramble(mulberry32(20261218));
    const seededB = pickFourScramble(mulberry32(20261218));
    assert.equal(seededA, seededB);
    assert.ok(pool.includes(seededA));
    assert.ok(seededA.split(" ").every((token) => FULL_4X4_MOVE_RE.test(token)));
});

test("FOUR_DRILL_STAGES 定义四类专项阶段", () => {
    assert.equal(FOUR_DRILL_STAGES.length, 4);
    assert.deepEqual(
        FOUR_DRILL_STAGES.map((stage) => stage.id),
        ["f2c", "l4c", "edges", "stage333"],
    );
    assert.deepEqual(
        FOUR_DRILL_STAGES.map((stage) => stage.name),
        ["F2C 前两中心", "L4C 后四中心", "3-2-3 组棱 / L2E", "3×3 + 奇偶"],
    );
    for (const stage of FOUR_DRILL_STAGES) {
        assert.equal(typeof stage.description, "string");
        assert.ok(stage.description.length > 0);
    }
    assert.throws(() => generateStageDrill("unknown"), RangeError);
});

test("f2c 阶段复用完整四阶首把池打乱", () => {
    const drill = generateStageDrill("f2c", () => 0);
    assert.equal(drill.stageId, "f2c");
    assert.equal(drill.scramble, pickFourScramble(() => 0));
    assert.equal(drill.hasOllParity, false);
    assert.equal(drill.hasPllParity, false);
    assert.match(drill.hint, /F2C/);
    assert.ok(validateScramble("444", drill.scramble).ok);

    const repeatedA = generateStageDrill("f2c", mulberry32(99));
    const repeatedB = generateStageDrill("f2c", mulberry32(99));
    assert.deepEqual(repeatedA, repeatedB);
});

test("l4c 阶段生成 18-22 步宽层+外层中心打乱且无连续同轴重复", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
        const drill = generateStageDrill("l4c", mulberry32(seed));
        assert.equal(drill.stageId, "l4c");
        assert.equal(drill.hasOllParity, false);
        assert.equal(drill.hasPllParity, false);
        assert.match(drill.hint, /白\/黄/);
        assert.match(drill.hint, /对置/);

        const tokens = drill.scramble.split(" ");
        assert.ok(tokens.length >= 18 && tokens.length <= 22, `长度非法：${tokens.length}`);
        assert.ok(tokens.every((token) => FOUR_MOVE_RE.test(token)));
        assert.ok(tokens.some((token) => token.includes("w")), "至少包含宽层动作");
        assert.ok(tokens.some((token) => !token.includes("w")), "至少包含外层动作");
        for (let index = 1; index < tokens.length; index += 1) {
            const previousAxis = AXIS_BY_FACE[tokens[index - 1][0]];
            const currentAxis = AXIS_BY_FACE[tokens[index][0]];
            assert.notEqual(
                currentAxis,
                previousAxis,
                `连续同轴：${tokens[index - 1]} -> ${tokens[index]}`,
            );
        }
        const validation = validateScramble("444", drill.scramble);
        assert.equal(validation.ok, true, validation.errors.map((error) => error.message).join("; "));
    }

    const repeatedA = generateStageDrill("l4c", mulberry32(7));
    const repeatedB = generateStageDrill("l4c", mulberry32(7));
    assert.equal(repeatedA.scramble, repeatedB.scramble);
});

test("edges 阶段由中心保持组合求逆生成组棱专项打乱", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
        const drill = generateStageDrill("edges", mulberry32(seed));
        assert.equal(drill.stageId, "edges");
        assert.equal(drill.hasOllParity, false);
        assert.equal(drill.hasPllParity, false);
        assert.match(drill.hint, /中心/);
        assert.match(drill.hint, /3-2-3/);
        assert.ok(drill.scramble.length > 0);
        assert.ok(drill.scramble.split(" ").every((token) => FOUR_MOVE_RE.test(token)));
        assert.equal(validateScramble("444", drill.scramble).ok, true);

        const state = applyAlg(createSolvedState(), drill.scramble);
        assert.equal(centersSolved(state), true, `中心被打乱：${drill.scramble}`);
        assert.equal(isSolved(state), false);
        // 打乱确实在动棱：逆运算能还原，确保是合法四阶序列。
        assert.equal(isSolved(applyAlg(state, invertAlg(drill.scramble))), true);
    }

    const repeatedA = generateStageDrill("edges", mulberry32(11));
    const repeatedB = generateStageDrill("edges", mulberry32(11));
    assert.equal(repeatedA.scramble, repeatedB.scramble);
});

test("stage333 阶段生成 16-20 步三阶打乱并按概率混入奇偶公式", () => {
    const seenFlags = new Set();
    for (let seed = 1; seed <= 120; seed += 1) {
        const drill = generateStageDrill("stage333", mulberry32(seed));
        assert.equal(drill.stageId, "stage333");
        assert.equal(typeof drill.scramble, "string");
        assert.ok(drill.scramble.length > 0);
        assert.equal(typeof drill.hint, "string");
        assert.ok(drill.hint.length > 0);
        assert.equal(typeof drill.hasOllParity, "boolean");
        assert.equal(typeof drill.hasPllParity, "boolean");
        seenFlags.add(`${drill.hasOllParity}/${drill.hasPllParity}`);

        const validation = validateScramble("444", drill.scramble);
        assert.equal(validation.ok, true, validation.errors.map((error) => error.message).join("; "));

        const tokens = drill.scramble.split(" ");
        let baseCount = 0;
        while (baseCount < tokens.length && OUTER_MOVE_RE.test(tokens[baseCount])) baseCount += 1;
        assert.ok(baseCount >= 16 && baseCount <= 20, `基础步数非法：${baseCount}`);
        for (let index = 1; index < baseCount; index += 1) {
            assert.notEqual(
                AXIS_BY_FACE[tokens[index][0]],
                AXIS_BY_FACE[tokens[index - 1][0]],
            );
        }

        if (drill.hasOllParity) {
            assert.ok(drill.scramble.includes(OLL_PARITY_ALG));
        } else {
            assert.ok(!drill.scramble.includes(OLL_PARITY_ALG));
        }
        if (drill.hasPllParity) {
            assert.ok(drill.scramble.includes(PLL_PARITY_ALG));
        } else {
            assert.ok(!drill.scramble.includes(PLL_PARITY_ALG));
        }
        if (!drill.hasOllParity && !drill.hasPllParity) {
            assert.equal(tokens.length, baseCount);
            assert.ok(tokens.every((token) => OUTER_MOVE_RE.test(token)));
        }
    }
    assert.deepEqual(
        seenFlags,
        new Set(["false/false", "true/false", "false/true", "true/true"]),
    );

    const repeatedA = generateStageDrill("stage333", mulberry32(123));
    const repeatedB = generateStageDrill("stage333", mulberry32(123));
    assert.deepEqual(repeatedA, repeatedB);
});

test("PARITY_TYPES 与标准 OLL / PLL 奇偶公式常量", () => {
    assert.equal(
        OLL_PARITY_ALG,
        "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'",
    );
    assert.equal(PLL_PARITY_ALG, "2R2 U2 2R2 Uw2 2R2 Uw2");
    assert.deepEqual(
        PARITY_TYPES.map((item) => item.id),
        ["none", "oll", "pll", "double"],
    );
    const expected = {
        none: [false, false],
        oll: [true, false],
        pll: [false, true],
        double: [true, true],
    };
    for (const item of PARITY_TYPES) {
        assert.equal(typeof item.label, "string");
        assert.ok(item.label.length > 0);
        assert.deepEqual(
            [item.hasOllParity, item.hasPllParity],
            expected[item.id],
        );
        assert.ok(Object.isFrozen(item));
    }
    assert.ok(validateScramble("444", invertAlg(OLL_PARITY_ALG)).ok);
    assert.ok(validateScramble("444", invertAlg(PLL_PARITY_ALG)).ok);
});

test("generateParityQuestion 覆盖四类奇偶并用 invertAlg 构造打乱", () => {
    const seen = new Set();
    const validIds = new Set(PARITY_TYPES.map((item) => item.id));
    for (let seed = 1; seed <= 120; seed += 1) {
        const question = generateParityQuestion({}, mulberry32(seed));
        assert.ok(validIds.has(question.type));
        seen.add(question.type);

        const info = PARITY_TYPES.find((item) => item.id === question.type);
        assert.equal(question.label, info.label);
        assert.equal(question.hasOllParity, info.hasOllParity);
        assert.equal(question.hasPllParity, info.hasPllParity);
        assert.equal(typeof question.scramble, "string");
        assert.ok(question.scramble.length > 0);
        assert.equal(typeof question.solutionHint, "string");
        assert.ok(question.solutionHint.length > 0);
        assert.equal(validateScramble("444", question.scramble).ok, true);

        const solveAlg = invertAlg(question.scramble);
        if (question.hasOllParity) {
            assert.ok(solveAlg.includes(OLL_PARITY_ALG));
            assert.ok(question.solutionHint.includes(OLL_PARITY_ALG));
        } else {
            assert.ok(!solveAlg.includes(OLL_PARITY_ALG));
        }
        if (question.hasPllParity) {
            assert.ok(solveAlg.includes(PLL_PARITY_ALG));
            assert.ok(question.solutionHint.includes(PLL_PARITY_ALG));
        } else {
            assert.ok(!solveAlg.includes(PLL_PARITY_ALG));
        }
        if (question.type === "none") {
            assert.ok(!question.solutionHint.includes(OLL_PARITY_ALG));
            assert.ok(!question.solutionHint.includes(PLL_PARITY_ALG));
        }
    }
    assert.deepEqual(seen, new Set(["none", "oll", "pll", "double"]));
});

test("generateParityQuestion 支持 allowedTypes 筛选与确定性 rng", () => {
    const allowed = ["oll", "pll", "double"];
    for (let seed = 1; seed <= 80; seed += 1) {
        const question = generateParityQuestion({ allowedTypes: allowed }, mulberry32(seed));
        assert.ok(allowed.includes(question.type));
        assert.notEqual(question.type, "none");
    }

    const firstAllowed = generateParityQuestion({ allowedTypes: ["pll", "oll"] }, () => 0);
    assert.equal(firstAllowed.type, "pll");
    const onlyDouble = generateParityQuestion({ allowedTypes: ["double"] }, mulberry32(42));
    assert.equal(onlyDouble.type, "double");

    // 空 / 全是非法值回退到全部四类。
    const fallback = new Set();
    for (let seed = 1; seed <= 80; seed += 1) {
        const question = generateParityQuestion({ allowedTypes: ["invalid"] }, mulberry32(seed));
        fallback.add(question.type);
    }
    assert.deepEqual(fallback, new Set(["none", "oll", "pll", "double"]));

    const seedA = mulberry32(2026);
    const seedB = mulberry32(2026);
    const qa = generateParityQuestion({ allowedTypes: allowed }, seedA);
    const qb = generateParityQuestion({ allowedTypes: allowed }, seedB);
    assert.deepEqual(qa, qb);
});

test("checkParityAnswer 判分并返回期望类型与提示", () => {
    const question = generateParityQuestion({ allowedTypes: ["double"] }, mulberry32(3));
    assert.equal(question.type, "double");

    const right = checkParityAnswer(question, "double");
    assert.deepEqual(right, {
        correct: true,
        expectedType: "double",
        expectedLabel: question.label,
        solutionHint: question.solutionHint,
    });

    const wrong = checkParityAnswer(question, "oll");
    assert.deepEqual(wrong, {
        correct: false,
        expectedType: "double",
        expectedLabel: question.label,
        solutionHint: question.solutionHint,
    });

    assert.equal(checkParityAnswer(question, "unknown").correct, false);
    assert.equal(checkParityAnswer({ type: "none" }, "none").correct, true);
    assert.equal(checkParityAnswer({ type: "none" }, "none").expectedLabel, "无奇偶");
    assert.match(checkParityAnswer({ type: "none" }, "none").solutionHint, /无奇偶/);
});
