// 当前成绩序列折线。时间口径只使用 stats.js 的有效毫秒，DNF 用 null 断开。
import { effectiveTimeMs } from "./stats.js";

const WIDTH = 280;
const HEIGHT = 88;
const PAD_X = 8;
const PAD_Y = 10;

export function chartSeries(records, limit = 100) {
    const rows = Array.isArray(records) ? records.slice(0, limit).reverse() : [];
    return rows.map((row) => {
        const time = effectiveTimeMs(row?.time, row?.penalty);
        if (time == null || time === Infinity) return null;
        return time;
    });
}

export function chartPath(values) {
    const points = [];
    const finite = values.filter((value) => value != null);
    if (finite.length < 2) return { points, min: null, max: null };
    const min = Math.min(...finite);
    const max = Math.max(...finite);
    const span = Math.max(max - min, 1);
    const innerW = WIDTH - PAD_X * 2;
    const innerH = HEIGHT - PAD_Y * 2;
    const last = Math.max(values.length - 1, 1);
    values.forEach((value, index) => {
        if (value == null) {
            points.push(null);
            return;
        }
        const x = PAD_X + (index / last) * innerW;
        const y = PAD_Y + (1 - (value - min) / span) * innerH;
        points.push({ x, y, value });
    });
    return { points, min, max };
}

export function renderRecordChart(container, records) {
    if (!container || typeof document.createElement !== "function") return;
    const values = chartSeries(records);
    const { points, min, max } = chartPath(values);
    if (typeof container.replaceChildren === "function") container.replaceChildren();
    else while (container.firstChild) container.removeChild(container.firstChild);
    if (min == null) {
        const empty = document.createElement("p");
        empty.className = "record-chart-empty";
        empty.textContent = values.length ? "有效成绩不足 2 次，暂无曲线" : "暂无成绩曲线";
        container.appendChild(empty);
        return;
    }
    if (typeof document.createElementNS !== "function") {
        const caption = document.createElement("p");
        caption.className = "record-chart-caption";
        caption.textContent = `最近 ${values.length} 次 · ${(min / 1000).toFixed(2)}–${(max / 1000).toFixed(2)}`;
        container.appendChild(caption);
        return;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "最近成绩曲线");
    svg.classList.add("record-chart-svg");

    let drawing = false;
    let d = "";
    points.forEach((point, index) => {
        if (!point) {
            drawing = false;
            return;
        }
        const isolated = !points[index - 1] && !points[index + 1];
        if (isolated) {
            const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            dot.setAttribute("cx", point.x.toFixed(1));
            dot.setAttribute("cy", point.y.toFixed(1));
            dot.setAttribute("r", "3");
            dot.setAttribute("fill", "currentColor");
            svg.appendChild(dot);
            drawing = false;
            return;
        }
        d += `${drawing ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)} `;
        drawing = true;
    });
    if (d.trim()) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d.trim());
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "currentColor");
        path.setAttribute("stroke-width", "2");
        path.setAttribute("stroke-linejoin", "round");
        path.setAttribute("stroke-linecap", "round");
        svg.appendChild(path);
    }
    container.appendChild(svg);

    const caption = document.createElement("p");
    caption.className = "record-chart-caption";
    caption.textContent = `最近 ${values.length} 次 · ${(min / 1000).toFixed(2)}–${(max / 1000).toFixed(2)}`;
    container.appendChild(caption);
}
