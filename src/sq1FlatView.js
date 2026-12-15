// SQ1 打乱平面图：上下两层的俯视 / 仰视双色面板。
//
// 与 N 阶的六面展开图对应，SQ1 的「平面图」是顶层、底层各一个面板：
//   - 每块楔形（wedge）按俯视轮廓绘制，转正逻辑与 sq1OrientationSVG 共用；
//   - 外圈细色带是该块的侧面颜色（块的身份信息），内部是顶/底面贴纸
//     （顶层黄、底层白），形状直接给出 CS 形状信息；
//   - 背后垫一个浅灰虚线正方形（复原态轮廓），形状偏离时能看出偏差量。
//
// 状态计算复用 sq1Thumb.js 的 cubing.js square1 KPuzzle 链路，与 3D 演示
// 完全一致；CDN 不可用时降级为占位提示，不影响计时。

import { normalizeFormulaAlg } from "./algNotation.js";
import {
    sq1PiecesFromAlg,
    sq1UprightRotation,
    wedgeShape,
    layerGroups,
    WEDGE_META,
    SIDE_COLORS,
    TOP_COLOR,
    BOTTOM_COLOR,
    TIP_R,
} from "./sq1Thumb.js";

// 打乱平面图专用配色：比 3D 缩略图浅两档。所有饱和色向白色混合，
// 描边也相应减淡，与计时页的留白风格保持一致；公式库 3D 不受影响。
function lighten(hex, amount) {
    const mix = (channel) => Math.round(channel + (255 - channel) * amount);
    const r = mix(parseInt(hex.slice(1, 3), 16));
    const g = mix(parseInt(hex.slice(3, 5), 16));
    const b = mix(parseInt(hex.slice(5, 7), 16));
    return `#${r.toString(16).padStart(2, "0")}`
        + `${g.toString(16).padStart(2, "0")}`
        + `${b.toString(16).padStart(2, "0")}`;
}

const FLAT_WASH = 0.4;
export const SQ1_FLAT_COLORS = {
    top: lighten(TOP_COLOR, FLAT_WASH),
    bottom: lighten(BOTTOM_COLOR, 0.2),
    side: Object.fromEntries(Object.entries(SIDE_COLORS)
        .map(([name, hex]) => [name, lighten(hex, FLAT_WASH)])),
};
const OUTLINE = "#3F3F3F";

// 两层面板共用 100×50 视口：每个面板直径约 42，方形容复原态边长约 30。
const VIEW_W = 100;
const VIEW_H = 50;
const PANEL_SCALE = 42 / (2 * TIP_R);
const PANEL_CENTERS = [30, 70];
const PANEL_CY = 25;
// 外圈侧面色带宽度：贴纸多边形按面板中心径向内缩，中心顶点不动，
// 色带在外缘最宽、向中心自然收窄，接近真实俯视的边缘透視感。
const STICKER_INSET = 0.78;
const OUTLINE_WIDTH = 0.9;
const GUIDE_COLOR = "#C0C0C0";

const SOLVED_WEDGES = Array.from({ length: 24 }, (_, i) => i);

// 一层楔形的多边形点列：先按 wedgeShape 取轮廓，再套用共用的转正旋转。
function layerPanelPolys(data, layer, rotation) {
    return layerGroups(data, layer).map(({ start, span, ids }) => ({
        ids,
        poly: wedgeShape(start, span, layer).poly.map(([x, z]) => [
            x * rotation.cos - z * rotation.sin,
            x * rotation.sin + z * rotation.cos,
        ]),
    }));
}

// 生成 SQ1 上下两层的平面 SVG。pieces 是 24 个 wedge 的位置数组
// （来自 sq1PiecesFromAlg），缺省按复原态绘制。
export function sq1ScrambleSVG(pieces, size = 220, options = {}) {
    const list = Array.isArray(pieces) ? pieces : (pieces && pieces.wedges);
    const data = Array.isArray(list) && list.length === 24
        ? list
        : SOLVED_WEDGES.slice();
    const rotation = sq1UprightRotation(data);
    const label = options.label || "SQ1 当前打乱的上下层平面图";

    let body = "";
    [0, 1].forEach((layer) => {
        const cx = PANEL_CENTERS[layer];
        // 复原态正方形轮廓的虚线参考线：形状偏离时露出未覆盖的部分。
        const half = PANEL_SCALE;
        body += `<rect x="${(cx - half).toFixed(2)}" y="${(PANEL_CY - half).toFixed(2)}"`
            + ` width="${(2 * half).toFixed(2)}" height="${(2 * half).toFixed(2)}"`
            + ` fill="none" stroke="${GUIDE_COLOR}" stroke-width="0.7"`
            + ` stroke-dasharray="2.2 2.2"/>`;
        layerPanelPolys(data, layer, rotation).forEach(({ ids, poly }) => {
            const outer = poly.map(([x, z]) =>
                `${(cx + x * PANEL_SCALE).toFixed(2)},${(PANEL_CY + z * PANEL_SCALE).toFixed(2)}`
            ).join(" ");
            // 外圈：该块的固定侧面颜色（块身份），浅两档色带。
            const rimFill = SQ1_FLAT_COLORS.side[WEDGE_META[ids[0]].sideColor]
                || SQ1_FLAT_COLORS.side.blue;
            body += `<polygon points="${outer}" fill="${rimFill}"`
                + ` stroke="${OUTLINE}" stroke-width="${OUTLINE_WIDTH}"`
                + ` stroke-linejoin="round"/>`;
            // 内部：顶/底面贴纸颜色，径向内缩形成外圈色带。
            const inner = poly.map(([x, z]) =>
                `${(cx + x * PANEL_SCALE * STICKER_INSET).toFixed(2)},`
                + `${(PANEL_CY + z * PANEL_SCALE * STICKER_INSET).toFixed(2)}`
            ).join(" ");
            body += `<polygon points="${inner}"`
                + ` fill="${layer === 0 ? SQ1_FLAT_COLORS.top : SQ1_FLAT_COLORS.bottom}"`
                + ` stroke="${OUTLINE}" stroke-width="0.45"`
                + ` stroke-linejoin="round"/>`;
        });
    });

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}"`
        + ` width="${size}" height="${Math.round(size * VIEW_H / VIEW_W)}"`
        + ` class="sq1ScrambleFlat" role="img" aria-label="${label}">${body}</svg>`;
}

// 把 SQ1 打乱平面图渲染进容器。带序号防竞态：连续切换打乱时只保留
// 最后一次请求的结果；空公式（离线/未生成）直接画复原态，不依赖 CDN。
export async function renderSq1ScrambleInto(element, alg, options = {}) {
    if (!element) return;
    const seq = (Number(element.dataset.sq1FlatSeq) || 0) + 1;
    element.dataset.sq1FlatSeq = String(seq);

    const text = normalizeFormulaAlg("sq1", alg || "");
    if (!text) {
        element.dataset.flatState = "ready";
        element.innerHTML = sq1ScrambleSVG(SOLVED_WEDGES.slice(), options.size || 220, options);
        return;
    }

    try {
        const pieces = await sq1PiecesFromAlg(text);
        if (Number(element.dataset.sq1FlatSeq) !== seq) return;
        element.dataset.flatState = "ready";
        element.innerHTML = sq1ScrambleSVG(pieces, options.size || 220, options);
    } catch (e) {
        console.log("SQ1 平面图状态计算失败", e);
        if (Number(element.dataset.sq1FlatSeq) !== seq) return;
        element.dataset.flatState = "unavailable";
        element.innerHTML = `<div class="flatStateUnavailable" role="img"`
            + ` aria-label="SQ1 平面状态模拟需要 cubing.js">`
            + `<span>${options.puzzleLabel || "SQ1"}</span>`
            + `<small>平面状态模拟需要 cubing.js，请检查网络后重试</small></div>`;
    }
}
