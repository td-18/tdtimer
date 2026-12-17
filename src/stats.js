// WCA 时间与成绩规则：+2 / DNF、mo3 / aoN、历史最佳，以及计时页与比赛页共用的阈值。
// 规则：mo3 三次算术平均；aoN 去掉最好最差取平均。
// DNF：mo3 有 DNF 即无效；aoN 允许 1 个 DNF（按最差剔除），2 个及以上无效。

// 长按准备时间与观察窗口；计时页和模拟比赛共用同一组时长。
export const HOLD_MS = 480;
export const OBSERVE_MS = 15000;
export const OBSERVE_DNF_MS = 17000;
// 最少步单次作答时限（WCA：60 分钟）；打乱在开始计时后才显示。
export const FMC_LIMIT_MS = 60 * 60 * 1000;

export const PENALTY_PLUS2 = "+2";
export const PENALTY_DNF = "DNF";

const PLUS2_MS = 2000;

// 返回罚时后的毫秒数；DNF 为 Infinity，非法时间返回 null。
export function effectiveTimeMs(time, penalty) {
    if (penalty === PENALTY_DNF) return Infinity;
    if (typeof time !== "number" && (typeof time !== "string" || !time.trim())) return null;
    const value = Number(time);
    if (!Number.isFinite(value) || value < 0) return null;
    return value + (penalty === PENALTY_PLUS2 ? PLUS2_MS : 0);
}

export function recTime(r) {
    const value = effectiveTimeMs(r?.time, r?.penalty);
    return value === null ? NaN : value;
}

// Infinity 表示 DNF。
export function calcWcaAverage(values, n) {
    if (!Array.isArray(values) || values.length < n) return null;
    const sample = values.slice(0, n);
    if (sample.some((value) => value === null || Number.isNaN(value))) return null;
    const dnf = sample.filter((value) => value === Infinity).length;
    if (n === 3 ? dnf > 0 : dnf >= 2) return null;
    if (n === 3) return (sample[0] + sample[1] + sample[2]) / 3;
    const sorted = sample.slice().sort((a, b) => a - b);
    return sorted.slice(1, -1).reduce((sum, value) => sum + value, 0) / (n - 2);
}

// 所有长度为 n 的连续窗口中最好的平均成绩。
export function bestWcaAverage(values, n) {
    let best = null;
    for (let i = 0; i + n <= values.length; i++) {
        const average = calcWcaAverage(values.slice(i, i + n), n);
        if (average !== null && (best === null || average < best)) best = average;
    }
    return best;
}

export function calcA(recs, n) {
    return calcWcaAverage(recs.slice(0, n).map(recTime), n);
}

export function bestA(recs, n) {
    return bestWcaAverage(recs.map(recTime), n);
}

export function setStat(id, v) {
    const el = document.getElementById(id);
    if (el) el.textContent = (v === null || !isFinite(v)) ? "-" : (v / 1000).toFixed(2);
}

// 仅缓存最近一次统计。逐项确认旧序列仍是后缀，避免跨分组或修改判罚后复用错误结果。
let previous = [];
const previousBest = new Map();

export function renderStats(records) {
    const values = records.map(recTime);
    const added = values.length - previous.length;
    const reuse = added >= 0 && previous.every((v, i) => Object.is(v, values[i + added]));
    const cur = values[0];
    const curEl = document.getElementById("curSingle");
    if (curEl) {
        curEl.textContent = cur === Infinity ? "DNF" : Number.isFinite(cur) ? (cur / 1000).toFixed(2) : "-";
    }
    setStat("bestSingle", values.reduce((best, v) => v < best ? v : best, Infinity));
    [["mo3", "bestMo3", 3], ["ao5", "bestAo5", 5], ["ao12", "bestAo12", 12],
     ["ao50", "bestAo50", 50], ["ao100", "bestAo100", 100]].forEach(([id, bid, n]) => {
        setStat(id, calcA(records, n));
        const prior = reuse ? previousBest.get(n) : null;
        const candidate = reuse ? bestWcaAverage(values.slice(0, added + n - 1), n) : bestA(records, n);
        const best = prior == null || (candidate !== null && candidate < prior) ? candidate : prior;
        previousBest.set(n, best);
        setStat(bid, best);
    });
    previous = values;
}
