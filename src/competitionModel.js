// 模拟比赛纯逻辑：时间解析 / 格式化、WCA ao5、最好最差标记、历史归一化。
export const COMPETITION_ATTEMPTS = 5;
export const COMPETITION_HISTORY_LIMIT = 30;

const PENALTIES = new Set(["", "+2", "DNF"]);

export function effectiveAttemptMs(attempt) {
    if (!attempt) return null;
    if (attempt.penalty === "DNF") return Infinity;
    const time = Number(attempt.time);
    if (!Number.isFinite(time) || time < 0) return null;
    return time + (attempt.penalty === "+2" ? 2000 : 0);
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

export function formatCompetitionAttempt(attempt) {
    const value = effectiveAttemptMs(attempt);
    if (value === null || value === Infinity) return "DNF";
    return formatCompetitionTime(value);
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

// WCA ao5：去掉一个最快和一个最慢；1 个 DNF 当最慢剔除，2 个及以上 DNF 无平均。
export function calcCompetitionAverage(attempts) {
    if (!Array.isArray(attempts) || attempts.length < COMPETITION_ATTEMPTS) return null;
    const values = attempts.slice(0, COMPETITION_ATTEMPTS).map(effectiveAttemptMs);
    if (values.some((value) => value === null)) return null;
    const dnfCount = values.filter((value) => value === Infinity).length;
    if (dnfCount >= 2) return null;
    values.sort((a, b) => a - b);
    return values.slice(1, -1).reduce((sum, value) => sum + value, 0) / (COMPETITION_ATTEMPTS - 2);
}

// 最快取第一个最小值，最慢取最后一个最大值；只有一个成绩时不重复标记。
export function competitionHighlights(attempts) {
    const count = Math.min(Array.isArray(attempts) ? attempts.length : 0, COMPETITION_ATTEMPTS);
    if (count === 0) return { bestIndex: -1, worstIndex: -1 };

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

function normalizeAttempt(raw) {
    if (!raw || typeof raw !== "object") return null;
    const penalty = PENALTIES.has(raw.penalty) ? raw.penalty : "";
    if (penalty === "DNF") return { time: 0, penalty: "DNF" };
    const time = Number(raw.time);
    if (!Number.isFinite(time) || time <= 0) return null;
    return { time: Math.round(time), penalty };
}

// 历史只接受完整 5 次且结构合法的轮次；平均成绩重新计算，避免落盘值与尝试不一致。
export function normalizeCompetitionHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const rounds = [];
    for (const item of raw) {
        if (!item || typeof item !== "object") continue;
        if (item.mode !== "offline" && item.mode !== "online") continue;
        if (!Array.isArray(item.attempts) || item.attempts.length !== COMPETITION_ATTEMPTS) continue;
        const attempts = item.attempts.map(normalizeAttempt);
        if (attempts.some((attempt) => !attempt)) continue;
        rounds.push({
            date: typeof item.date === "string" ? item.date : "",
            mode: item.mode,
            attempts,
            average: calcCompetitionAverage(attempts),
        });
        if (rounds.length >= COMPETITION_HISTORY_LIMIT) break;
    }
    return rounds;
}
