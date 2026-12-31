// 模拟比赛纯逻辑：项目赛制、时间/步数解析、ao5/mo3/bo3/bo1、多盲计分、历史归一化。
import { pList } from "./state.js";
import { effectiveTimeMs, calcWcaAverage, PENALTY_DNF } from "./stats.js";

export const FORMAT_AO5 = "ao5";
export const FORMAT_MO3 = "mo3";
export const FORMAT_BO3 = "bo3";
export const FORMAT_BO1 = "bo1";

export const UNIT_TIME = "time";
export const UNIT_MOVES = "moves";
export const UNIT_MBF = "mbf";

export const COMPETITION_HISTORY_LIMIT = 30;
/** 兼容旧测试与调用方：默认 ao5 次数。 */
export const COMPETITION_ATTEMPTS = 5;

export const MBF_CUBE_MIN = 2;
export const MBF_CUBE_MAX = 66;
export const MBF_CUBE_DEFAULT = 2;
const MBF_LIMIT_CAP_MS = 60 * 60 * 1000;
const MBF_LIMIT_PER_CUBE_MS = 10 * 60 * 1000;

// 覆盖全 WCA 官方项目，含 FTO；多盲为 bo1 + 颗数。
export const COMPETITION_PUZZLES = Object.freeze(pList.slice());

const FORMAT_BY_EVENT = Object.freeze({
    "333": FORMAT_AO5,
    "222": FORMAT_AO5,
    "444": FORMAT_AO5,
    "555": FORMAT_AO5,
    "666": FORMAT_MO3,
    "777": FORMAT_MO3,
    "333oh": FORMAT_AO5,
    "333bf": FORMAT_BO3,
    "333fm": FORMAT_MO3,
    "333mbf": FORMAT_BO1,
    "444bf": FORMAT_BO3,
    "555bf": FORMAT_BO3,
    clock: FORMAT_AO5,
    minx: FORMAT_AO5,
    pyra: FORMAT_AO5,
    skewb: FORMAT_AO5,
    sq1: FORMAT_AO5,
    fto: FORMAT_AO5,
});

const BLD_EVENTS = new Set(["333bf", "444bf", "555bf", "333mbf"]);

export function getCompetitionPuzzle(keyOrEvent) {
    const needle = String(keyOrEvent || "").trim();
    return COMPETITION_PUZZLES.find((puzzle) => (
        puzzle.key === needle || puzzle.eventId === needle
    )) || COMPETITION_PUZZLES[0];
}

export function competitionFormatFor(puzzleOrEventId) {
    const eventId = typeof puzzleOrEventId === "object"
        ? puzzleOrEventId.eventId
        : String(puzzleOrEventId || "");
    return FORMAT_BY_EVENT[eventId] || FORMAT_AO5;
}

export function competitionAttemptCount(format) {
    if (format === FORMAT_AO5) return 5;
    if (format === FORMAT_BO1) return 1;
    return 3;
}

export function competitionUnitFor(puzzleOrEventId) {
    const eventId = typeof puzzleOrEventId === "object"
        ? puzzleOrEventId.eventId
        : String(puzzleOrEventId || "");
    if (eventId === "333fm") return UNIT_MOVES;
    if (eventId === "333mbf") return UNIT_MBF;
    return UNIT_TIME;
}

export function competitionHasInspection(puzzleOrEventId) {
    const eventId = typeof puzzleOrEventId === "object"
        ? puzzleOrEventId.eventId
        : String(puzzleOrEventId || "");
    if (eventId === "333fm") return false;
    return !BLD_EVENTS.has(eventId);
}

export function competitionFormatLabel(format) {
    if (format === FORMAT_MO3) return "mo3";
    if (format === FORMAT_BO3 || format === FORMAT_BO1) return "best";
    return "ao5";
}

export function competitionRoundLabel(puzzle, format = competitionFormatFor(puzzle), cubeCount) {
    const name = puzzle?.name || "三阶";
    if (format === FORMAT_BO1) {
        const cubes = clampCompetitionMbfCubes(cubeCount);
        return `${name} · ${cubes} 颗 · 1 次`;
    }
    if (format === FORMAT_MO3) return `${name} · 3 次平均`;
    if (format === FORMAT_BO3) return `${name} · 3 次取最佳`;
    return `${name} · 5 次平均`;
}

export function clampCompetitionMbfCubes(value) {
    const n = Number(value);
    if (!Number.isInteger(n)) return MBF_CUBE_DEFAULT;
    return Math.min(MBF_CUBE_MAX, Math.max(MBF_CUBE_MIN, n));
}

export function competitionMbfTimeLimitMs(attempted) {
    const cubes = clampCompetitionMbfCubes(attempted);
    return Math.min(MBF_LIMIT_CAP_MS, cubes * MBF_LIMIT_PER_CUBE_MS);
}

export function competitionMbfPoints(solved, attempted) {
    const cubes = clampCompetitionMbfCubes(attempted);
    const ok = Number(solved);
    if (!Number.isInteger(ok) || ok < 0 || ok > cubes) return null;
    return 2 * ok - cubes;
}

export function isCompetitionMbfAttempt(attempt) {
    return Boolean(
        attempt
        && typeof attempt === "object"
        && Object.prototype.hasOwnProperty.call(attempt, "solved")
        && Object.prototype.hasOwnProperty.call(attempt, "attempted")
    );
}

export function competitionMbfIsDnf(attempt) {
    if (!isCompetitionMbfAttempt(attempt)) return true;
    if (attempt.penalty === PENALTY_DNF) return true;
    const attempted = clampCompetitionMbfCubes(attempt.attempted);
    const solved = Number(attempt.solved);
    if (!Number.isInteger(solved) || solved < 0 || solved > attempted) return true;
    const points = competitionMbfPoints(solved, attempted);
    if (points === null || points <= 0) return true;
    const time = Number(attempt.time);
    if (!Number.isFinite(time) || time <= 0) return true;
    if (time > competitionMbfTimeLimitMs(attempted)) return true;
    return false;
}

export function competitionHistoryKey(puzzleKey) {
    return `td_competition_${puzzleKey || "3x3x3"}`;
}

function penaltySeconds(value) {
    if (typeof value !== "string" || !/^\+[1-9]\d*$/.test(value)) return 0;
    const seconds = Number(value);
    return Number.isSafeInteger(seconds * 1000) && seconds % 2 === 0 ? seconds : 0;
}

// WCA A7b4：观察与其他独立罚时求和，原始计时不含罚时。
export function competitionPenalty(inspection, extra) {
    if (inspection === PENALTY_DNF || extra === PENALTY_DNF) return PENALTY_DNF;
    const total = penaltySeconds(inspection) + penaltySeconds(extra);
    return total ? `+${total}` : "";
}

export function effectiveAttemptMs(attempt) {
    if (!attempt) return null;
    if (isCompetitionMbfAttempt(attempt)) {
        // 多盲不能压成单一毫秒：排序用 compareCompetitionAttempts。
        return competitionMbfIsDnf(attempt) ? Infinity : Number(attempt.time);
    }
    if (Object.prototype.hasOwnProperty.call(attempt, "moves")) {
        if (attempt.penalty === PENALTY_DNF) return Infinity;
        const moves = Number(attempt.moves);
        if (!Number.isFinite(moves) || moves <= 0) return null;
        return moves;
    }
    const time = effectiveTimeMs(attempt.time, attempt.penalty === PENALTY_DNF ? PENALTY_DNF : "");
    return time === null ? null : time + penaltySeconds(attempt.penalty) * 1000;
}

// 多盲：分高优先；同分时间短优先；再比未复原少。非多盲：有效值越小越好。
export function compareCompetitionAttempts(a, b) {
    if (isCompetitionMbfAttempt(a) || isCompetitionMbfAttempt(b)) {
        const aDnf = competitionMbfIsDnf(a);
        const bDnf = competitionMbfIsDnf(b);
        if (aDnf && bDnf) return 0;
        if (aDnf) return 1;
        if (bDnf) return -1;
        const aPoints = competitionMbfPoints(a.solved, a.attempted);
        const bPoints = competitionMbfPoints(b.solved, b.attempted);
        if (aPoints !== bPoints) return bPoints - aPoints;
        if (a.time !== b.time) return a.time - b.time;
        const aUnsolved = a.attempted - a.solved;
        const bUnsolved = b.attempted - b.solved;
        return aUnsolved - bUnsolved;
    }
    const aValue = effectiveAttemptMs(a);
    const bValue = effectiveAttemptMs(b);
    if (aValue === null && bValue === null) return 0;
    if (aValue === null) return 1;
    if (bValue === null) return -1;
    if (aValue === bValue) return 0;
    return aValue < bValue ? -1 : 1;
}

// 显示到厘秒；超过一分钟显示 m:ss.xx，避免成绩卡出现 83.45 这种长秒数。
export function formatCompetitionTime(ms) {
    if (ms === Infinity) return "DNF";
    if (!Number.isFinite(ms) || ms < 0) return "—";
    const centis = Math.round(ms / 10);
    const remainder = centis % 100;
    const totalSeconds = Math.floor(centis / 100);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    const fraction = String(remainder).padStart(2, "0");
    if (minutes > 0) {
        return `${minutes}:${String(seconds).padStart(2, "0")}.${fraction}`;
    }
    return `${seconds}.${fraction}`;
}

export function formatCompetitionMoves(value) {
    if (value === Infinity) return "DNF";
    if (!Number.isFinite(value) || value < 0) return "—";
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function formatCompetitionResult(value, unit = UNIT_TIME) {
    if (unit === UNIT_MBF) {
        if (value === null || value === Infinity) return "DNF";
        if (isCompetitionMbfAttempt(value)) return formatCompetitionAttempt(value, UNIT_MBF);
        return "DNF";
    }
    return unit === UNIT_MOVES ? formatCompetitionMoves(value) : formatCompetitionTime(value);
}

export function formatCompetitionAttempt(attempt, unit = UNIT_TIME) {
    if (unit === UNIT_MBF || isCompetitionMbfAttempt(attempt)) {
        if (competitionMbfIsDnf(attempt)) return "DNF";
        const attempted = clampCompetitionMbfCubes(attempt.attempted);
        const solved = Number(attempt.solved);
        return `${solved}/${attempted} ${formatCompetitionTime(attempt.time)}`;
    }
    const value = effectiveAttemptMs(attempt);
    if (value === null || value === Infinity) return "DNF";
    if (unit === UNIT_MOVES || Object.prototype.hasOwnProperty.call(attempt, "moves")) {
        return formatCompetitionMoves(value);
    }
    const seconds = penaltySeconds(attempt.penalty);
    const result = formatCompetitionTime(value);
    return seconds ? `${formatCompetitionTime(attempt.time)} + ${seconds} = ${result}` : result;
}

// 接受 12.34 / 1:23.45 / 83.45；分数最多到毫秒，最终按整数毫秒保存。
export function parseCompetitionTime(text) {
    if (typeof text !== "string") return null;
    const value = text.trim();
    if (!value) return null;
    const hasMinutes = value.includes(":");
    const match = hasMinutes
        ? /^(\d{1,3}):([0-5]?\d)(?:\.(\d{1,3}))?$/.exec(value)
        : /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(value);
    if (!match) return null;

    const minutes = hasMinutes ? Number(match[1]) : 0;
    const seconds = Number(match[hasMinutes ? 2 : 1]);
    const fraction = (match[hasMinutes ? 3 : 2] || "").padEnd(3, "0");
    const ms = minutes * 60000 + seconds * 1000 + Number(fraction);
    if (!Number.isFinite(ms) || ms <= 0) return null;
    return ms;
}

// FMC 步数：1–80 的正整数（与 WCA 上限对齐）。
export function parseCompetitionMoves(text) {
    if (typeof text !== "string") return null;
    const value = text.trim();
    if (!/^\d{1,2}$/.test(value)) return null;
    const moves = Number(value);
    if (!Number.isInteger(moves) || moves < 1 || moves > 80) return null;
    return moves;
}

// 多盲复原数：0..attempted 的整数。
export function parseCompetitionSolved(text, attempted) {
    if (typeof text !== "string") return null;
    const cubes = clampCompetitionMbfCubes(attempted);
    const value = text.trim();
    if (!/^\d{1,2}$/.test(value)) return null;
    const solved = Number(value);
    if (!Number.isInteger(solved) || solved < 0 || solved > cubes) return null;
    return solved;
}

function calcBestOf(values) {
    let best = null;
    for (const value of values) {
        if (value === null || Number.isNaN(value) || value === Infinity) continue;
        if (best === null || value < best) best = value;
    }
    return best;
}

function calcBestMbfAttempt(attempts) {
    let best = null;
    for (const attempt of attempts) {
        if (competitionMbfIsDnf(attempt)) continue;
        if (!best || compareCompetitionAttempts(attempt, best) < 0) best = attempt;
    }
    return best;
}

// ao5 / mo3 走 WCA 平均；bo3 / bo1 取有效成绩中的最佳一次。
// 多盲 best 返回那条 attempt（供 formatCompetitionResult 显示 2/3 时间）。
export function calcCompetitionAverage(attempts, format = FORMAT_AO5) {
    const count = competitionAttemptCount(format);
    if (!Array.isArray(attempts) || attempts.length < count) return null;
    const slice = attempts.slice(0, count);
    if (format === FORMAT_BO1 || format === FORMAT_BO3) {
        if (slice.some(isCompetitionMbfAttempt)) return calcBestMbfAttempt(slice);
        return calcBestOf(slice.map(effectiveAttemptMs));
    }
    return calcWcaAverage(slice.map(effectiveAttemptMs), count);
}

// ao5：最快取第一个最小值，最慢取最后一个最大值；mo3/bo3 不剔除，不标括号。
export function competitionHighlights(attempts, format = FORMAT_AO5) {
    const count = Math.min(
        Array.isArray(attempts) ? attempts.length : 0,
        competitionAttemptCount(format)
    );
    if (count === 0 || format !== FORMAT_AO5) return { bestIndex: -1, worstIndex: -1 };

    const valueAt = (index) => {
        const value = effectiveAttemptMs(attempts[index]);
        return value === null ? Infinity : value;
    };

    let bestIndex = 0;
    let worstIndex = 0;
    for (let index = 1; index < count; index += 1) {
        const value = valueAt(index);
        if (value < valueAt(bestIndex)) bestIndex = index;
        if (value >= valueAt(worstIndex)) worstIndex = index;
    }
    return { bestIndex, worstIndex };
}

function normalizeAttempt(raw, unit) {
    if (!raw || typeof raw !== "object") return null;
    const penalty = competitionPenalty(raw.penalty, "");
    if (unit === UNIT_MBF) {
        const attempted = clampCompetitionMbfCubes(raw.attempted);
        if (penalty === PENALTY_DNF) {
            return { time: 0, solved: 0, attempted, penalty: PENALTY_DNF };
        }
        const solved = Number(raw.solved);
        const time = Number(raw.time);
        if (!Number.isInteger(solved) || solved < 0 || solved > attempted) return null;
        if (!Number.isFinite(time) || time <= 0) return null;
        return {
            time: Math.round(time),
            solved,
            attempted,
            penalty: "",
        };
    }
    if (unit === UNIT_MOVES) {
        if (penalty === PENALTY_DNF) return { moves: 0, penalty: PENALTY_DNF };
        const moves = Number(raw.moves);
        if (!Number.isInteger(moves) || moves < 1 || moves > 80) return null;
        return { moves, penalty: "" };
    }
    if (penalty === PENALTY_DNF) return { time: 0, penalty: PENALTY_DNF };
    const time = Number(raw.time);
    if (!Number.isFinite(time) || time <= 0) return null;
    return { time: Math.round(time), penalty };
}

function resolveHistoryUnit(item, defaultUnit) {
    if (item.unit === UNIT_MBF || item.eventId === "333mbf") return UNIT_MBF;
    if (item.unit === UNIT_MOVES || item.eventId === "333fm") return UNIT_MOVES;
    if (item.unit === UNIT_TIME) return UNIT_TIME;
    return defaultUnit;
}

// 历史只接受完整轮次；平均成绩重新计算，避免落盘值与尝试不一致。
export function normalizeCompetitionHistory(raw, options = {}) {
    if (!Array.isArray(raw)) return [];
    const defaultFormat = options.format || FORMAT_AO5;
    const defaultUnit = options.unit || UNIT_TIME;
    const defaultEventId = options.eventId || "333";
    const rounds = [];
    for (const item of raw) {
        if (!item || typeof item !== "object") continue;
        if (item.mode !== "offline" && item.mode !== "online") continue;
        const format = FORMAT_BY_EVENT[item.eventId] || item.format || defaultFormat;
        if (
            format !== FORMAT_AO5
            && format !== FORMAT_MO3
            && format !== FORMAT_BO3
            && format !== FORMAT_BO1
        ) continue;
        const unit = resolveHistoryUnit(item, defaultUnit);
        const attemptCount = competitionAttemptCount(format);
        if (!Array.isArray(item.attempts) || item.attempts.length !== attemptCount) continue;
        const attempts = item.attempts.map((attempt) => normalizeAttempt(attempt, unit));
        if (attempts.some((attempt) => !attempt)) continue;
        rounds.push({
            date: typeof item.date === "string" ? item.date : "",
            mode: item.mode,
            eventId: typeof item.eventId === "string" ? item.eventId : defaultEventId,
            format,
            unit,
            attempts,
            average: calcCompetitionAverage(attempts, format),
        });
        if (rounds.length >= COMPETITION_HISTORY_LIMIT) break;
    }
    return rounds;
}
