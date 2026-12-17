// 模拟比赛纯逻辑：项目赛制、时间/步数解析、ao5/mo3/bo3、历史归一化。
import { pList } from "./state.js";
import { effectiveTimeMs, calcWcaAverage, PENALTY_DNF } from "./stats.js";

export const FORMAT_AO5 = "ao5";
export const FORMAT_MO3 = "mo3";
export const FORMAT_BO3 = "bo3";

export const UNIT_TIME = "time";
export const UNIT_MOVES = "moves";

export const COMPETITION_HISTORY_LIMIT = 30;
/** 兼容旧测试与调用方：默认 ao5 次数。 */
export const COMPETITION_ATTEMPTS = 5;

// 多盲暂不开放；FTO 不在 pList。其余 WCA 官方项目均可选。
export const COMPETITION_PUZZLES = Object.freeze(
    pList.filter((puzzle) => puzzle.eventId !== "333mbf")
);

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
    "444bf": FORMAT_BO3,
    "555bf": FORMAT_BO3,
    clock: FORMAT_AO5,
    minx: FORMAT_AO5,
    pyra: FORMAT_AO5,
    skewb: FORMAT_AO5,
    sq1: FORMAT_AO5,
});

const BLD_EVENTS = new Set(["333bf", "444bf", "555bf"]);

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
    return format === FORMAT_AO5 ? 5 : 3;
}

export function competitionUnitFor(puzzleOrEventId) {
    const eventId = typeof puzzleOrEventId === "object"
        ? puzzleOrEventId.eventId
        : String(puzzleOrEventId || "");
    return eventId === "333fm" ? UNIT_MOVES : UNIT_TIME;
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
    if (format === FORMAT_BO3) return "best";
    return "ao5";
}

export function competitionRoundLabel(puzzle, format = competitionFormatFor(puzzle)) {
    const name = puzzle?.name || "三阶";
    if (format === FORMAT_MO3) return `${name} · 3 次平均`;
    if (format === FORMAT_BO3) return `${name} · 3 次取最佳`;
    return `${name} · 5 次平均`;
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
    if (Object.prototype.hasOwnProperty.call(attempt, "moves")) {
        if (attempt.penalty === PENALTY_DNF) return Infinity;
        const moves = Number(attempt.moves);
        if (!Number.isFinite(moves) || moves <= 0) return null;
        return moves;
    }
    const time = effectiveTimeMs(attempt.time, attempt.penalty === PENALTY_DNF ? PENALTY_DNF : "");
    return time === null ? null : time + penaltySeconds(attempt.penalty) * 1000;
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
    return unit === UNIT_MOVES ? formatCompetitionMoves(value) : formatCompetitionTime(value);
}

export function formatCompetitionAttempt(attempt, unit = UNIT_TIME) {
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

function calcBestOf(values) {
    let best = null;
    for (const value of values) {
        if (value === null || Number.isNaN(value) || value === Infinity) continue;
        if (best === null || value < best) best = value;
    }
    return best;
}

// ao5 / mo3 走 WCA 平均；bo3 取有效成绩中的最佳一次。
export function calcCompetitionAverage(attempts, format = FORMAT_AO5) {
    const count = competitionAttemptCount(format);
    if (!Array.isArray(attempts) || attempts.length < count) return null;
    const values = attempts.slice(0, count).map(effectiveAttemptMs);
    if (format === FORMAT_BO3) return calcBestOf(values);
    return calcWcaAverage(values, count);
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
        if (format !== FORMAT_AO5 && format !== FORMAT_MO3 && format !== FORMAT_BO3) continue;
        const unit = item.unit === UNIT_MOVES || item.eventId === "333fm" ? UNIT_MOVES : defaultUnit;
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
