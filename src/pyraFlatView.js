// Pyraminx 打乱平面图：四面展开 SVG（大三角形分成 4 个面）。
//
// 面片拓扑（依据 Jaap Schaap 的 Pyraminx 解析与 csTimer 块模型）：
//   - 每个面 = 边长 3 的三角网格，9 个小三角；
//   - 角尖（tip）块在每个相邻面上占 2 格（角上 1 格 + 指向中心的 1 格），
//     共 4 尖 × 3 面 × 2 格 = 24 格；
//   - 棱块在每个相邻面上占 1 格（贴着棱的菱形一半），共 6 棱 × 2 面 = 12 格；
//   - 合计 36 格 ✓。没有中心块（pyraminx 的角尖在轴上，无固定中心）。
//
// 状态直接用 cubie.js（csTimer 模型）：stringToMoves + applyMoves 离线计算，
// 不依赖 CDN。颜色全部来自 cubeThumb.js 的 WCA_NET_COLORS（绿/黄/红/蓝四色
// 分给四个面），本模块不定义任何新色值。
//
// 展开布局：大三角形（边长 2）分成 4 个面——中央倒三角 = 顶点 U 对面的面，
// 上/右下/左下三个角上的面分别 = 顶点 B/L/R 对面的面；三个外角折叠后重合
// 于顶点 U。

import {
    stringToMoves,
    solvedState,
    applyMoves,
} from "./scramble/wca/puzzles/pyra/cubie.js";
import { WCA_NET_COLORS } from "./cubeThumb.js";

// 顶点编号：U=0, L=1, R=2, B=3（与 cubie.js 的 FACE/TIP 顺序一致）。
// 面编号 = 对面顶点编号：面 i 是不含顶点 i 的那个三角面。
// 棱槽位 = 顶点对（由 cubie.js FACE_MOVES 的循环推导）：
//   0=UR, 1=UL, 2=LR, 3=UB, 4=RB, 5=LB。
const SLOT_PAIRS = [
    [0, 2],
    [0, 1],
    [1, 2],
    [0, 3],
    [2, 3],
    [1, 3],
];

// 面 i（对面顶点 i）的颜色键，映射到 WCA_NET_COLORS 现有四色。
const FACE_COLOR_KEYS = ["f", "d", "r", "b"];

// 棱块 p 的两个相邻面（不含棱两端顶点的两个面）。
function pieceFaces(p) {
    const [a, b] = SLOT_PAIRS[p];
    const faces = [];
    for (let f = 0; f < 4; f++) {
        if (f !== a && f !== b) faces.push(f);
    }
    return faces;
}

// 角尖 v 的三个相邻面。
function tipFaces(v) {
    const faces = [];
    for (let f = 0; f < 4; f++) {
        if (f !== v) faces.push(f);
    }
    return faces;
}

// 角尖在面 f 上显示的颜色：co 把三张贴纸沿 tipFaces 的固定顺序轮转。
function tipColour(co, v, f, faceColors) {
    const faces = tipFaces(v);
    const idx = faces.indexOf(f);
    const k = ((idx - co[v]) % 3 + 3) % 3;
    return faceColors[faces[k]];
}

// 棱槽位 s 上的两格颜色：eo=0 时与棱块 p 的「对齐」位形一致
// （公共面上的贴纸保持原色），eo=1 时两色对调。
function slotEdgeColours(p, eo, s, faceColors) {
    const pf = pieceFaces(p);
    const sf = pieceFaces(s);
    const colourOn = new Map();
    if (pf[0] === sf[0] && pf[1] === sf[1]) {
        colourOn.set(sf[0], faceColors[pf[0]]);
        colourOn.set(sf[1], faceColors[pf[1]]);
    } else {
        const shared = pf.find((f) => sf.includes(f));
        const pfOther = pf.find((f) => f !== shared);
        const sfOther = sf.find((f) => f !== shared);
        colourOn.set(shared, faceColors[shared]);
        colourOn.set(sfOther, faceColors[pfOther]);
    }
    if (eo === 1) {
        const tmp = colourOn.get(sf[0]);
        colourOn.set(sf[0], colourOn.get(sf[1]));
        colourOn.set(sf[1], tmp);
    }
    return colourOn;
}

// ---- 展开图几何 ----

// 大三角形（边长 100）：三个角折叠后重合于顶点 U。
const P_TOP = [50, 2];
const P_BL = [2, 85];
const P_BR = [98, 85];
const M_TL = [(P_TOP[0] + P_BL[0]) / 2, (P_TOP[1] + P_BL[1]) / 2];
const M_TR = [(P_TOP[0] + P_BR[0]) / 2, (P_TOP[1] + P_BR[1]) / 2];
const M_B = [(P_BL[0] + P_BR[0]) / 2, (P_BL[1] + P_BR[1]) / 2];

// 四个面：face = 面编号（对面顶点），v = 三个绘制角对应的顶点编号，
// pts = 三个绘制角的屏幕坐标（与 v 一一对应）。
const FACES = [
    { face: 0, v: [1, 2, 3], pts: [M_TL, M_TR, M_B] },   // 中央：L, R, B（倒三角）
    { face: 3, v: [0, 1, 2], pts: [P_TOP, M_TL, M_TR] }, // 上角：U, L, R
    { face: 1, v: [0, 2, 3], pts: [M_TR, P_BR, M_B] },   // 右下：U, R, B
    { face: 2, v: [0, 1, 3], pts: [P_BL, M_TL, M_B] },   // 左下：U, L, B
];

const OUTLINE = "#111111";
const STROKE_WIDTH = 0.8;

// 重心坐标 → 屏幕坐标。weights 按 FACES 条目的 v/pts 顺序。
function facePoint(faceEntry, weights) {
    const p = [0, 0];
    for (let j = 0; j < 3; j++) {
        p[0] += weights[j] * faceEntry.pts[j][0];
        p[1] += weights[j] * faceEntry.pts[j][1];
    }
    return p;
}

function polygon(entry, weightsList) {
    return weightsList.map((w) => {
        const [x, y] = facePoint(entry, w);
        return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(" ");
}

// 由打乱文本生成 Pyraminx 四面展开 SVG。alg 为空时画复原态。
// 记法无法解析时抛错，由调用方降级为占位提示。
export function pyraminxScrambleSVG(alg, size = 220, options = {}) {
    const colors = options.colors || WCA_NET_COLORS;
    const faceColors = FACE_COLOR_KEYS.map((key) => colors[key]);
    const state = applyMoves(solvedState(), stringToMoves(alg || ""));

    const label = options.label || "Pyraminx 当前打乱的四面平面展开图";
    let body = "";
    for (const entry of FACES) {
        const f = entry.face;
        const [vA, vB, vC] = entry.v;
        let shapes = "";
        // 三个角尖：角格 + 指向中心的相邻格，同属角尖块、同色。
        const tips = [
            [[1, 0, 0], [2 / 3, 1 / 3, 0], [2 / 3, 0, 1 / 3]],
            [[2 / 3, 1 / 3, 0], [2 / 3, 0, 1 / 3], [1 / 3, 1 / 3, 1 / 3]],
            [[0, 1, 0], [1 / 3, 2 / 3, 0], [0, 2 / 3, 1 / 3]],
            [[1 / 3, 2 / 3, 0], [0, 2 / 3, 1 / 3], [1 / 3, 1 / 3, 1 / 3]],
            [[0, 0, 1], [1 / 3, 0, 2 / 3], [0, 1 / 3, 2 / 3]],
            [[1 / 3, 0, 2 / 3], [0, 1 / 3, 2 / 3], [1 / 3, 1 / 3, 1 / 3]],
        ];
        tips.forEach((weightsList, index) => {
            const j = Math.floor(index / 2);
            const v = entry.v[j];
            const colour = tipColour(state.co, v, f, faceColors);
            shapes += `<polygon points="${polygon(entry, weightsList)}" fill="${colour}"`
                + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH}"`
                + ` stroke-linejoin="round"/>`;
        });
        // 三条棱：贴边的菱形半格（每棱在每面 1 格）。
        const sides = [
            [0, 1, [[1 / 3, 2 / 3, 0], [2 / 3, 1 / 3, 0], [1 / 3, 1 / 3, 1 / 3]]],
            [1, 2, [[0, 1 / 3, 2 / 3], [0, 2 / 3, 1 / 3], [1 / 3, 1 / 3, 1 / 3]]],
            [2, 0, [[2 / 3, 0, 1 / 3], [1 / 3, 0, 2 / 3], [1 / 3, 1 / 3, 1 / 3]]],
        ];
        for (const [ja, jb, weightsList] of sides) {
            const a = entry.v[ja];
            const b = entry.v[jb];
            const slot = SLOT_PAIRS.findIndex(
                (pair) => (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a),
            );
            const colourOn = slotEdgeColours(state.ep[slot], state.eo[slot], slot, faceColors);
            shapes += `<polygon points="${polygon(entry, weightsList)}"`
                + ` fill="${colourOn.get(f)}"`
                + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH}"`
                + ` stroke-linejoin="round"/>`;
        }
        // 面外框，便于区分四个面的折叠边界。
        shapes += `<polygon points="${polygon(entry, [[1, 0, 0], [0, 1, 0], [0, 0, 1]])}"`
            + ` fill="none" stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH * 1.5}"/>`;
        body += `<g data-face="${f}" aria-label="${["U", "L", "R", "B"][f]} 对面">${shapes}</g>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 87"`
        + ` width="${size}" height="${Math.round(size * 0.87)}"`
        + ` data-layout="pyraminx-net" role="img" aria-label="${label}">${body}</svg>`;
}
