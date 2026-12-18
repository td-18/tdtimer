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

export const STAT_WINDOW_OPTIONS = [12, 50, 100];

function rate(part, whole) {
    if (!whole) return null;
    return part / whole;
}

// 当前列表的次数与罚时占比；不改 mo3 / aoN 语义。
export function summarizeRecords(records) {
    const list = Array.isArray(records) ? records : [];
    let valid = 0;
    let dnf = 0;
    let plus2 = 0;
    let invalid = 0;
    for (const row of list) {
        const value = recTime(row);
        if (value === Infinity) {
            dnf += 1;
            continue;
        }
        if (!Number.isFinite(value)) {
            invalid += 1;
            continue;
        }
        valid += 1;
        if (row?.penalty === PENALTY_PLUS2) plus2 += 1;
    }
    const total = list.length;
    const counted = valid + dnf;
    return {
        total,
        valid,
        dnf,
        plus2,
        invalid,
        dnfRate: rate(dnf, counted),
        plus2Rate: rate(plus2, counted),
    };
}

// 最近 n 条（或不截断）里的有限有效成绩；DNF / 非法排除。
export function validEffectiveTimes(records, n = null) {
    if (!Array.isArray(records)) return [];
    const list = n == null ? records : (
        Number.isInteger(n) && n > 0 ? records.slice(0, n) : []
    );
    const out = [];
    for (const row of list) {
        const value = recTime(row);
        if (Number.isFinite(value)) out.push(value);
    }
    return out;
}

// 最近 n 条里有限有效成绩的算术平均（DNF / 非法不计入分子分母）。
export function recentMean(records, n) {
    const times = validEffectiveTimes(records, n);
    if (!times.length) return null;
    return times.reduce((sum, value) => sum + value, 0) / times.length;
}

// 近窗有效成绩的均值 / 总体标准差 / 最佳 / 最差；不足 2 个有效成绩时 σ 为 null。
export function dispersionStats(records, n = null) {
    const times = validEffectiveTimes(records, n);
    if (!times.length) {
        return { count: 0, mean: null, stdDev: null, bestMs: null, worstMs: null };
    }
    let sum = 0;
    let best = times[0];
    let worst = times[0];
    for (const value of times) {
        sum += value;
        if (value < best) best = value;
        if (value > worst) worst = value;
    }
    const mean = sum / times.length;
    if (times.length < 2) {
        return { count: times.length, mean, stdDev: null, bestMs: best, worstMs: worst };
    }
    let variance = 0;
    for (const value of times) variance += (value - mean) ** 2;
    return {
        count: times.length,
        mean,
        stdDev: Math.sqrt(variance / times.length),
        bestMs: best,
        worstMs: worst,
    };
}

// 最近 limit 条中的有效成绩等宽直方图；默认 8 桶。
export function timeHistogram(records, { limit = 100, bins = 8 } = {}) {
    const binCount = Number.isInteger(bins) && bins > 0 ? bins : 8;
    const times = validEffectiveTimes(records, limit);
    if (!times.length) {
        return { bins: [], minMs: null, maxMs: null, count: 0 };
    }
    const { min: minMs, max: maxMs } = minMax(times);
    if (minMs === null || maxMs === null) {
        return { bins: [], minMs: null, maxMs: null, count: 0 };
    }
    if (minMs === maxMs || binCount === 1) {
        return {
            bins: [{ startMs: minMs, endMs: maxMs, count: times.length }],
            minMs,
            maxMs,
            count: times.length,
        };
    }
    const width = (maxMs - minMs) / binCount;
    const counts = Array.from({ length: binCount }, () => 0);
    for (const value of times) {
        let index = Math.floor((value - minMs) / width);
        if (index >= binCount) index = binCount - 1;
        if (index < 0) index = 0;
        counts[index] += 1;
    }
    return {
        bins: counts.map((count, index) => ({
            startMs: minMs + index * width,
            endMs: minMs + (index + 1) * width,
            count,
        })),
        minMs,
        maxMs,
        count: times.length,
    };
}

// 折线用：按时间从旧到新；DNF / 非法为 null 断点。
export function seriesPoints(records) {
    if (!Array.isArray(records) || !records.length) return [];
    const points = [];
    for (let i = records.length - 1; i >= 0; i--) {
        const value = recTime(records[i]);
        points.push({
            index: records.length - i,
            ms: Number.isFinite(value) ? value : null,
        });
    }
    return points;
}

function pad2(n) {
    return String(n).padStart(2, "0");
}

function dayKeyFromDate(dateStr) {
    if (typeof dateStr !== "string" || !dateStr.trim()) return null;
    const text = dateStr.trim();
    const stamp = Date.parse(text);
    if (Number.isFinite(stamp)) {
        const date = new Date(stamp);
        return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    }
    // 兼容常见 toLocaleString：2026/12/18 14:00:00 或 2026-12-18 ...
    const match = text.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!match) return null;
    return `${match[1]}-${pad2(Number(match[2]))}-${pad2(Number(match[3]))}`;
}

function minMax(values) {
    let min = Infinity;
    let max = -Infinity;
    for (const value of values) {
        if (!Number.isFinite(value)) continue;
        if (value < min) min = value;
        if (value > max) max = value;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: null, max: null };
    return { min, max };
}

// 按本地日历日聚合；无法解析日期的记录归入 unknown。
export function dailySummary(records, { limit = 14 } = {}) {
    const map = new Map();
    const list = Array.isArray(records) ? records : [];
    for (const row of list) {
        const key = dayKeyFromDate(row?.date) || "unknown";
        let bucket = map.get(key);
        if (!bucket) {
            bucket = { day: key, count: 0, valid: 0, dnf: 0, bestMs: null };
            map.set(key, bucket);
        }
        bucket.count += 1;
        const value = recTime(row);
        if (value === Infinity) {
            bucket.dnf += 1;
            continue;
        }
        if (!Number.isFinite(value)) continue;
        bucket.valid += 1;
        if (bucket.bestMs === null || value < bucket.bestMs) bucket.bestMs = value;
    }
    const known = [...map.values()]
        .filter((item) => item.day !== "unknown")
        .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    const unknown = map.get("unknown");
    const capped = known.slice(0, Math.max(0, limit));
    if (unknown) capped.push(unknown);
    return capped;
}

export function formatRate(value) {
    if (value === null || !Number.isFinite(value)) return "-";
    return `${(value * 100).toFixed(0)}%`;
}

export function formatSeconds(ms) {
    if (ms === null || !Number.isFinite(ms)) return "-";
    return (ms / 1000).toFixed(2);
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
    renderStatExtras(records);
}

let selectedWindow = 12;

export function getStatWindow() {
    return selectedWindow;
}

export function setStatWindow(n) {
    if (!STAT_WINDOW_OPTIONS.includes(n)) return selectedWindow;
    selectedWindow = n;
    return selectedWindow;
}

function renderSparkline(svg, points) {
    if (!svg || typeof document.createElementNS !== "function") return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const width = 280;
    const height = 56;
    const pad = 4;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", String(height));
    const finite = points.filter((p) => Number.isFinite(p.ms));
    if (finite.length < 2) {
        const empty = document.createElementNS("http://www.w3.org/2000/svg", "text");
        empty.setAttribute("x", String(width / 2));
        empty.setAttribute("y", String(height / 2));
        empty.setAttribute("text-anchor", "middle");
        empty.setAttribute("fill", "currentColor");
        empty.setAttribute("font-size", "11");
        empty.textContent = finite.length ? "成绩过少" : "暂无成绩";
        svg.appendChild(empty);
        return;
    }
    const { min, max } = minMax(finite.map((p) => p.ms));
    if (min === null || max === null) return;
    const span = Math.max(max - min, 1);
    const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
    const yOf = (ms) => pad + (1 - (ms - min) / span) * (height - pad * 2);
    let chunk = [];
    const flush = () => {
        if (chunk.length < 2) {
            chunk = [];
            return;
        }
        const path = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "currentColor");
        path.setAttribute("stroke-width", "1.5");
        path.setAttribute("stroke-linejoin", "round");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("points", chunk.map(([x, y]) => `${x},${y}`).join(" "));
        svg.appendChild(path);
        chunk = [];
    };
    points.forEach((point, index) => {
        if (!Number.isFinite(point.ms)) {
            flush();
            return;
        }
        chunk.push([pad + index * step, yOf(point.ms)]);
    });
    flush();
}

function renderHistogram(svg, histogram) {
    if (!svg || typeof document.createElementNS !== "function") return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const width = 280;
    const height = 64;
    const padX = 4;
    const padTop = 4;
    const padBottom = 14;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", String(height));
    const bins = Array.isArray(histogram?.bins) ? histogram.bins : [];
    if (!bins.length) {
        const empty = document.createElementNS("http://www.w3.org/2000/svg", "text");
        empty.setAttribute("x", String(width / 2));
        empty.setAttribute("y", String(height / 2));
        empty.setAttribute("text-anchor", "middle");
        empty.setAttribute("fill", "currentColor");
        empty.setAttribute("font-size", "11");
        empty.textContent = "暂无分布";
        svg.appendChild(empty);
        return;
    }
    const maxCount = Math.max(...bins.map((bin) => bin.count), 1);
    const gap = 2;
    const inner = width - padX * 2;
    const barWidth = Math.max(1, (inner - gap * (bins.length - 1)) / bins.length);
    const chartBottom = height - padBottom;
    const chartHeight = chartBottom - padTop;
    bins.forEach((bin, index) => {
        const barHeight = (bin.count / maxCount) * chartHeight;
        const x = padX + index * (barWidth + gap);
        const y = chartBottom - barHeight;
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", String(x));
        rect.setAttribute("y", String(y));
        rect.setAttribute("width", String(barWidth));
        rect.setAttribute("height", String(Math.max(barHeight, bin.count ? 1 : 0)));
        rect.setAttribute("fill", "currentColor");
        rect.setAttribute("opacity", "0.75");
        svg.appendChild(rect);
    });
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(width / 2));
    label.setAttribute("y", String(height - 2));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("fill", "currentColor");
    label.setAttribute("font-size", "10");
    label.textContent = `${formatSeconds(histogram.minMs)} – ${formatSeconds(histogram.maxMs)} · ${histogram.count} 有效`;
    svg.appendChild(label);
}

export function renderStatExtras(records) {
    const summaryEl = document.getElementById("statSummary");
    const meanEl = document.getElementById("statWindowMean");
    const dispersionEl = document.getElementById("statDispersion");
    const dailyEl = document.getElementById("statDaily");
    const svg = document.getElementById("statSparkline");
    const histSvg = document.getElementById("statHistogram");
    if (!summaryEl && !meanEl && !dispersionEl && !dailyEl && !svg && !histSvg) return;

    const summary = summarizeRecords(records);
    if (summaryEl) {
        summaryEl.textContent = [
            `共 ${summary.total} 次`,
            `有效 ${summary.valid}`,
            `DNF ${summary.dnf}（${formatRate(summary.dnfRate)}）`,
            `+2 ${summary.plus2}（${formatRate(summary.plus2Rate)}）`,
        ].join(" · ");
    }

    const windowStats = dispersionStats(records, selectedWindow);
    if (meanEl) {
        meanEl.textContent = formatSeconds(windowStats.mean);
    }
    if (dispersionEl) {
        dispersionEl.textContent = [
            `σ ${formatSeconds(windowStats.stdDev)}`,
            `最佳 ${formatSeconds(windowStats.bestMs)}`,
            `最差 ${formatSeconds(windowStats.worstMs)}`,
        ].join(" · ");
    }

    if (typeof document.querySelectorAll === "function") {
        document.querySelectorAll("[data-stat-window]").forEach((button) => {
            const n = Number(button.getAttribute("data-stat-window"));
            button.classList.toggle("active", n === selectedWindow);
        });
    }

    if (svg && typeof svg.setAttribute === "function") {
        renderSparkline(svg, seriesPoints(records));
    }

    if (histSvg && typeof histSvg.setAttribute === "function") {
        renderHistogram(histSvg, timeHistogram(records, { limit: 100, bins: 8 }));
    }

    if (dailyEl && typeof dailyEl.appendChild === "function") {
        while (dailyEl.firstChild) dailyEl.removeChild(dailyEl.firstChild);
        const days = dailySummary(records, { limit: 7 });
        if (!days.length) {
            dailyEl.textContent = "暂无按日数据";
        } else {
            for (const day of days) {
                const row = document.createElement("div");
                row.className = "stat-daily-row";
                const label = document.createElement("span");
                label.textContent = day.day === "unknown" ? "日期未知" : day.day;
                const detail = document.createElement("span");
                detail.textContent = `${day.count} 次 · 最佳 ${formatSeconds(day.bestMs)}`;
                row.appendChild(label);
                row.appendChild(detail);
                dailyEl.appendChild(row);
            }
        }
    } else if (dailyEl) {
        dailyEl.textContent = dailySummary(records, { limit: 7 }).length
            ? "已更新"
            : "暂无按日数据";
    }
}
