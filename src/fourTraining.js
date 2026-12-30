// 四阶（4x4 Yau 主线）训练纯逻辑：
// - Yau 六阶段分段计时指标与历史存储
// - 四类阶段专项出题（F2C / L4C / 3-2-3 组棱 / 3×3 + 奇偶）
// - 四阶奇偶识别与衔接计时题
//
// 不操作 DOM，随机源可注入，方便 node --test 直接覆盖。

import { invertAlg } from "./algInverse.js";
import { MOVE_NAMES } from "./scramble/wca/puzzles/444/alphabet.js";
import {
    FIRST_POOL_BASE64,
    FIRST_POOL_COUNT,
} from "./scramble/wca/puzzles/444/first-pool-data.js";
import { parseScrambleShard } from "./scramble/wca/puzzles/444/pool-format.js";
import { safeRandom } from "./state.js";
import { dispersionStats } from "./stats.js";
import { safeLS } from "./storage.js";

export const YAU_SPLIT_HISTORY_KEY = "td_444_yau_splits_v1";
export const MAX_SPLIT_HISTORY = 50;

export const YAU_STAGES = Object.freeze([
    Object.freeze({ id: "f2c", name: "前两中心", short: "F2C", targetRatio: 0.10 }),
    Object.freeze({ id: "cross3", name: "三条 Cross 棱", short: "Cross3", targetRatio: 0.14 }),
    Object.freeze({ id: "l4c", name: "后四中心", short: "L4C", targetRatio: 0.18 }),
    Object.freeze({ id: "lastCross", name: "末条 Cross 棱", short: "LastCross", targetRatio: 0.08 }),
    Object.freeze({ id: "edges", name: "3-2-3 组棱", short: "3-2-3", targetRatio: 0.18 }),
    Object.freeze({ id: "stage333", name: "3×3 + 奇偶", short: "3×3", targetRatio: 0.32 }),
]);

export const FOUR_DRILL_STAGES = Object.freeze([
    Object.freeze({
        id: "f2c",
        name: "F2C 前两中心",
        description: "完整四阶打乱，专注前两中心（通常先做白/黄对置中心）。",
    }),
    Object.freeze({
        id: "l4c",
        name: "L4C 后四中心",
        description: "宽层 + 外层组合的中心专项打乱，保持白/黄对置中心思路。",
    }),
    Object.freeze({
        id: "edges",
        name: "3-2-3 组棱 / L2E",
        description: "中心保持复原的组棱专项打乱，练习 3-2-3 与 L2E。",
    }),
    Object.freeze({
        id: "stage333",
        name: "3×3 + 奇偶",
        description: "16-20 步三阶风格打乱，按概率混入 OLL / PLL Parity。",
    }),
]);

export const PARITY_TYPES = Object.freeze([
    Object.freeze({
        id: "none",
        label: "无奇偶",
        hasOllParity: false,
        hasPllParity: false,
    }),
    Object.freeze({
        id: "oll",
        label: "仅 OLL Parity",
        hasOllParity: true,
        hasPllParity: false,
    }),
    Object.freeze({
        id: "pll",
        label: "仅 PLL Parity",
        hasOllParity: false,
        hasPllParity: true,
    }),
    Object.freeze({
        id: "double",
        label: "双奇偶 DP",
        hasOllParity: true,
        hasPllParity: true,
    }),
]);

export const OLL_PARITY_ALG = "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'";
export const PLL_PARITY_ALG = "2R2 U2 2R2 Uw2 2R2 Uw2";

const AUF_MOVES = Object.freeze(["", "U", "U2", "U'"]);

// 顶层基础状态：常见 OLL / PLL 与短顶层打乱，均为合法三阶面转记号。
const TOP_LAYER_ALGS = Object.freeze([
    "R U R' U R U2 R'",
    "R U2 R' U' R U' R'",
    "F R U R' U' F'",
    "R U R' U' R' F R F'",
    "R U R' U' R' F R2 U' R' U' R U R' F'",
    "R U' R U R U R U' R' U' R2",
    "R2 U R U R' U' R' U' R' U R'",
    "R2 U2 R U2 R2 U2 R2 U2 R U2 R2",
]);

const FACE_AXIS = Object.freeze({
    R: "x",
    L: "x",
    U: "y",
    D: "y",
    F: "z",
    B: "z",
});

const MODIFIERS = Object.freeze(["", "2", "'"]);

function buildMoveList(faces, wide = false) {
    const moves = [];
    for (const face of faces) {
        for (const modifier of MODIFIERS) {
            const token = `${face}${wide ? "w" : ""}${modifier}`;
            moves.push(Object.freeze({
                token,
                axis: FACE_AXIS[face],
                wide,
            }));
        }
    }
    return Object.freeze(moves);
}

const OUTER_MOVES = buildMoveList(["R", "L", "U", "D", "F", "B"], false);
const CENTER_DRILL_MOVES = Object.freeze([
    ...buildMoveList(["R", "L", "U", "D", "F", "B"], false),
    ...buildMoveList(["R", "L", "U", "D", "F", "B"], true),
]);
const CENTER_DRILL_LENGTH_MIN = 18;
const CENTER_DRILL_LENGTH_MAX = 22;
const STAGE333_LENGTH_MIN = 16;
const STAGE333_LENGTH_MAX = 20;

// L2E / 3-2-3 特殊组合均为中心保持序列；取逆后作为打乱，中心仍然保持复原。
const EDGE_DRILL_COMBOS = Object.freeze([
    "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2",
    "Rw2 F2 U2 Rw2 U2 F2 Rw2",
    "Rw U R' U' Rw'",
    "R U R' F R' F' R",
]);

function resolveRng(rng) {
    return typeof rng === "function" ? rng : Math.random;
}

function pickIndex(rng, length) {
    if (!Number.isInteger(length) || length <= 0) return 0;
    return Math.floor(safeRandom(rng) * length);
}

function pickFrom(rng, items) {
    return items[pickIndex(rng, items.length)];
}

// 角度 -> 轴 -> 面转的随机序列；默认禁止连续同轴重复。
function randomMoveSequence(rng, length, moves, avoidSameAxis = true) {
    const random = resolveRng(rng);
    const out = [];
    let lastAxis = "";
    for (let index = 0; index < length; index += 1) {
        const pool = avoidSameAxis
            ? moves.filter((move) => move.axis !== lastAxis)
            : moves;
        const picked = pickFrom(random, pool);
        out.push(picked.token);
        lastAxis = picked.axis;
    }
    return out;
}

function decodeFirstPool() {
    const binary = atob(FIRST_POOL_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
    }
    const parsed = parseScrambleShard(bytes, 0);
    if (parsed.count !== FIRST_POOL_COUNT) {
        throw new Error(`四阶首把池条目数不匹配: ${parsed.count} != ${FIRST_POOL_COUNT}`);
    }
    return Array.from({ length: parsed.count }, (_, entryIndex) => {
        const offset = parsed.entryOffsets[entryIndex];
        const length = parsed.entryLengths[entryIndex];
        const moves = new Array(length);
        for (let index = 0; index < length; index += 1) {
            moves[index] = MOVE_NAMES[parsed.bytes[offset + index]];
        }
        return moves.join(" ");
    });
}

let fourScramblePool = null;

function getFourScramblePool() {
    if (!fourScramblePool) fourScramblePool = decodeFirstPool();
    return fourScramblePool;
}

export function pickFourScramble(rng = Math.random) {
    const pool = getFourScramblePool();
    if (!pool.length) throw new Error("四阶首把池为空");
    return pool[pickIndex(resolveRng(rng), pool.length)];
}

export function computeSplitMetrics(stageTimesMs) {
    const source = Array.isArray(stageTimesMs) ? stageTimesMs : [];
    const times = YAU_STAGES.map((_, index) => {
        const value = source[index];
        return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
    });
    const totalMs = times.reduce((sum, value) => sum + value, 0);
    const stages = YAU_STAGES.map((stage, index) => {
        const ms = times[index];
        const ratio = totalMs > 0 ? ms / totalMs : 0;
        return {
            id: stage.id,
            name: stage.name,
            short: stage.short,
            ms,
            ratio,
            targetRatio: stage.targetRatio,
            deltaRatio: ratio - stage.targetRatio,
        };
    });
    let bottleneck = stages[0];
    for (const stage of stages) {
        if (stage.deltaRatio > bottleneck.deltaRatio) bottleneck = stage;
    }
    return { totalMs, stages, bottleneck };
}

function normalizeStageTimes(stageTimesMs) {
    if (!Array.isArray(stageTimesMs) || stageTimesMs.length !== YAU_STAGES.length) return null;
    const out = [];
    for (const value of stageTimesMs) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
        out.push(value);
    }
    return out;
}

function normalizeSplitRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record)) return null;
    const stageTimesMs = normalizeStageTimes(record.stageTimesMs);
    if (!stageTimesMs) return null;
    const totalMs = record.totalMs;
    if (typeof totalMs !== "number" || !Number.isFinite(totalMs) || totalMs <= 0) return null;
    if (typeof record.scramble !== "string") return null;
    if (typeof record.date !== "string" || !record.date.trim()) return null;
    return {
        totalMs,
        stageTimesMs,
        scramble: record.scramble,
        date: record.date,
    };
}

function sanitizeHistory(history) {
    if (!Array.isArray(history)) return [];
    const out = [];
    for (const row of history) {
        const normalized = normalizeSplitRecord(row);
        if (!normalized) continue;
        out.push(normalized);
        if (out.length >= MAX_SPLIT_HISTORY) break;
    }
    return out;
}

export function loadSplitHistory() {
    const raw = safeLS.get(YAU_SPLIT_HISTORY_KEY, []);
    return sanitizeHistory(raw);
}

export function saveSplitHistory(history) {
    return safeLS.set(YAU_SPLIT_HISTORY_KEY, sanitizeHistory(history));
}

export function appendSplitRecord(record) {
    const normalized = normalizeSplitRecord(record);
    if (!normalized) return false;
    const history = loadSplitHistory();
    const next = sanitizeHistory([normalized, ...history]);
    return safeLS.set(YAU_SPLIT_HISTORY_KEY, next);
}

export function clearSplitHistory() {
    return safeLS.remove(YAU_SPLIT_HISTORY_KEY);
}

function emptyStageSummary(stage) {
    return {
        id: stage.id,
        name: stage.name,
        short: stage.short,
        averageMs: null,
        avgMs: null,
        averageRatio: null,
        avgRatio: null,
        targetRatio: stage.targetRatio,
        deltaRatio: null,
    };
}

export function summarizeSplitHistory(history) {
    const rows = sanitizeHistory(history);
    if (!rows.length) {
        return {
            count: 0,
            averageTotalMs: null,
            avgTotalMs: null,
            bestTotalMs: null,
            worstTotalMs: null,
            stages: YAU_STAGES.map(emptyStageSummary),
            bottleneck: null,
        };
    }

    // 总时间平均 / 最佳 / 最差统一复用 stats.js 的有效成绩统计。
    const totalStats = dispersionStats(rows.map((row) => ({ time: row.totalMs })));
    const stages = YAU_STAGES.map((stage, index) => {
        let msSum = 0;
        let ratioSum = 0;
        for (const row of rows) {
            const ms = row.stageTimesMs[index];
            msSum += ms;
            ratioSum += ms / row.totalMs;
        }
        const averageMs = msSum / rows.length;
        const averageRatio = ratioSum / rows.length;
        return {
            id: stage.id,
            name: stage.name,
            short: stage.short,
            averageMs,
            avgMs: averageMs,
            averageRatio,
            avgRatio: averageRatio,
            targetRatio: stage.targetRatio,
            deltaRatio: averageRatio - stage.targetRatio,
        };
    });
    let bottleneck = stages[0];
    for (const stage of stages) {
        if (stage.deltaRatio > bottleneck.deltaRatio) bottleneck = stage;
    }
    return {
        count: totalStats.count,
        averageTotalMs: totalStats.mean,
        avgTotalMs: totalStats.mean,
        bestTotalMs: totalStats.bestMs,
        worstTotalMs: totalStats.worstMs,
        stages,
        bottleneck,
    };
}

function generateL4cDrill(random) {
    const length = CENTER_DRILL_LENGTH_MIN
        + pickIndex(random, CENTER_DRILL_LENGTH_MAX - CENTER_DRILL_LENGTH_MIN + 1);
    const tokens = randomMoveSequence(random, length, CENTER_DRILL_MOVES, true);
    if (!tokens.some((token) => token.includes("w"))) {
        tokens[0] = tokens[0].replace(/^([RLUDFB])/, "$1w");
    }
    if (!tokens.some((token) => !token.includes("w"))) {
        const last = tokens.length - 1;
        tokens[last] = tokens[last].replace("w", "");
    }
    return {
        stageId: "l4c",
        scramble: tokens.join(" "),
        hint: "中心专项打乱：保持白/黄对置中心的思路，先观察后四中心（L4C）的块色分布，再逐组复原。",
        hasOllParity: false,
        hasPllParity: false,
    };
}

function generateEdgesDrill(random) {
    const comboCount = 1 + pickIndex(random, 2);
    const firstIndex = pickIndex(random, EDGE_DRILL_COMBOS.length);
    const parts = [EDGE_DRILL_COMBOS[firstIndex]];
    if (comboCount === 2) {
        let secondIndex = pickIndex(random, EDGE_DRILL_COMBOS.length - 1);
        if (secondIndex >= firstIndex) secondIndex += 1;
        parts.push(EDGE_DRILL_COMBOS[secondIndex]);
    }
    const scramble = invertAlg(parts.join(" "));
    return {
        stageId: "edges",
        scramble,
        hint: "组棱专项打乱：中心保持复原，按 3-2-3 组棱或 L2E 思路配对棱块。",
        hasOllParity: false,
        hasPllParity: false,
    };
}

function parityTypeById(typeId) {
    return PARITY_TYPES.find((item) => item.id === typeId) || null;
}

function parityAlgFor(info) {
    const parts = [];
    if (info.hasOllParity) parts.push(OLL_PARITY_ALG);
    if (info.hasPllParity) parts.push(PLL_PARITY_ALG);
    return parts.join(" ");
}

function parityHintFor(info) {
    if (info.id === "none") {
        return "无奇偶：按普通 3×3 顶层解法完成即可。";
    }
    if (info.id === "oll") {
        return `仅 OLL Parity（单棱翻）：复原时使用 ${OLL_PARITY_ALG}。`;
    }
    if (info.id === "pll") {
        return `仅 PLL Parity（两棱换）：复原时使用 ${PLL_PARITY_ALG}。`;
    }
    return `双奇偶（DP）：先用 OLL Parity ${OLL_PARITY_ALG}，再用 PLL Parity ${PLL_PARITY_ALG}。`;
}

function generateStage333Drill(random) {
    const typeInfo = pickFrom(random, PARITY_TYPES);
    const length = STAGE333_LENGTH_MIN
        + pickIndex(random, STAGE333_LENGTH_MAX - STAGE333_LENGTH_MIN + 1);
    const base = randomMoveSequence(random, length, OUTER_MOVES, true).join(" ");
    const parityAlg = parityAlgFor(typeInfo);
    return {
        stageId: "stage333",
        scramble: parityAlg ? `${base} ${parityAlg}` : base,
        hint: `3×3 收尾${typeInfo.id === "none" ? "（无奇偶）" : `（${typeInfo.label}）`}：${parityHintFor(typeInfo)}`,
        hasOllParity: typeInfo.hasOllParity,
        hasPllParity: typeInfo.hasPllParity,
    };
}

export function generateStageDrill(stageId, rng = Math.random) {
    if (!FOUR_DRILL_STAGES.some((stage) => stage.id === stageId)) {
        throw new RangeError(`未知的四阶专项阶段: ${stageId}`);
    }
    const random = resolveRng(rng);
    if (stageId === "f2c") {
        return {
            stageId: "f2c",
            scramble: pickFourScramble(random),
            hint: "完整四阶打乱：先观察并复原前两中心（F2C，建议白/黄对置），再衔接三条 Cross 棱。",
            hasOllParity: false,
            hasPllParity: false,
        };
    }
    if (stageId === "l4c") return generateL4cDrill(random);
    if (stageId === "edges") return generateEdgesDrill(random);
    return generateStage333Drill(random);
}

function randomShortTopLayerScramble(random) {
    const length = 4 + pickIndex(random, 5);
    return randomMoveSequence(random, length, OUTER_MOVES, true).join(" ");
}

function randomTopLayerBase(random) {
    if (pickIndex(random, 4) === 0) return randomShortTopLayerScramble(random);
    return pickFrom(random, TOP_LAYER_ALGS);
}

function resolveAllowedTypes(options) {
    const requested = options && Array.isArray(options.allowedTypes)
        ? options.allowedTypes
        : PARITY_TYPES.map((item) => item.id);
    const allowed = [];
    for (const id of requested) {
        if (typeof id !== "string") continue;
        const info = parityTypeById(id);
        if (info && !allowed.some((item) => item.id === info.id)) allowed.push(info);
    }
    return allowed.length ? allowed : PARITY_TYPES.slice();
}

export function generateParityQuestion(options = {}, rng = Math.random) {
    const opts = typeof options === "function" ? {} : options;
    const random = resolveRng(typeof options === "function" ? options : rng);
    const allowed = resolveAllowedTypes(opts);
    const typeInfo = pickFrom(random, allowed);
    const auf = pickFrom(random, AUF_MOVES);
    const baseAlg = randomTopLayerBase(random);
    const parityAlg = parityAlgFor(typeInfo);
    // 复原序列 = AUF + 顶层基础状态 + 奇偶公式；打乱取逆，保证复原时正好遇到目标奇偶。
    const solveAlg = [auf, baseAlg, parityAlg].filter(Boolean).join(" ");
    const scramble = invertAlg(solveAlg);
    return {
        type: typeInfo.id,
        label: typeInfo.label,
        scramble,
        hasOllParity: typeInfo.hasOllParity,
        hasPllParity: typeInfo.hasPllParity,
        solutionHint: parityHintFor(typeInfo),
    };
}

export function checkParityAnswer(question, selectedType) {
    const expectedType = typeof question?.type === "string" ? question.type : "none";
    const info = parityTypeById(expectedType);
    const expectedLabel = typeof question?.label === "string" && question.label
        ? question.label
        : (info?.label || expectedType);
    const solutionHint = typeof question?.solutionHint === "string"
        ? question.solutionHint
        : parityHintFor(info || { id: "none" });
    return {
        correct: selectedType === expectedType,
        expectedType,
        expectedLabel,
        solutionHint,
    };
}
