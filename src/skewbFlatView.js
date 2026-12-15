// Skewb 打乱平面图：贴纸级几何模拟 + 六面展开 SVG。
//
// 与 N 阶的六面展开图对应，Skewb 每个面画成「4 个角三角形 + 中央菱形」：
//   - 直接复用 cubie.js（csTimer 坐标）的动作记号 R/U/L/B，对应四个
//     可转角顶点；这里按 csTimer 坐标推导出的物理布局把顶点放到
//     R=UFR、U=UBL、L=DFL、B=DBR（推导见 tests/skewb-flat-view.test.mjs
//     的顶点-面集校验），动作方向 = 从该顶点外侧看顺时针 120°；
//   - 引擎是贴纸级 3D 旋转（Rodrigues 公式）：每个贴纸记录当前世界
//     坐标多边形与法线，动作把顶点所在半空间的贴纸整体旋转；
//   - 颜色全部来自 cubeThumb.js 的 WCA_NET_COLORS（白顶黄底、绿前蓝后、
//     红右橙左），本模块不定义任何新色值。
//
// 打乱文本直接由 stringToMoves 解析、几何引擎应用，全程离线、无 CDN。

import {
    stringToMoves,
    invertMoves,
    movesToString,
} from "./scramble/wca/puzzles/skewb/cubie.js";
import { WCA_NET_COLORS } from "./cubeThumb.js";

// 四个可转角顶点（T1 四面体），与 cubie.js 的动作轴一一对应。
// 命名即动作字母；顶点坐标为立方体角点。
const VERTICES = {
    R: [1, 1, 1],
    U: [-1, 1, -1],
    L: [-1, -1, 1],
    B: [1, -1, -1],
};

// 六个面：外法线 + 展开图里的局部朝向（r=屏幕右、u=屏幕上）。
// 布局与 cubeNetSVG 相同：U 在上，L/F/R/B 一行，D 在下。
const FACES = {
    u: { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1] },
    l: { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0] },
    f: { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0] },
    r: { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0] },
    b: { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0] },
    d: { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1] },
};

// 展开图布局：每个面 3×3 单位，整体 12×9。
const CELL = 3;
const NET_POSITIONS = {
    u: [3, 0],
    l: [0, 3],
    f: [3, 3],
    r: [6, 3],
    b: [9, 3],
    d: [3, 6],
};
const NET_W = 12;
const NET_H = 9;

const OUTLINE = "#111111";
const STROKE_WIDTH = 0.08;
// 立方体表面半径 1，面局部坐标 0..3 对应世界 [-1,1]。
const WORLD_SCALE = 1 / (CELL / 2);

// 面局部坐标（0..3）→ 世界坐标。
function facePoint(face, x, y) {
    const { n, r, u } = FACES[face];
    const dx = (x - CELL / 2) * WORLD_SCALE;
    const dy = (y - CELL / 2) * WORLD_SCALE;
    return [
        n[0] + r[0] * dx + u[0] * dy,
        n[1] + r[1] * dx + u[1] * dy,
        n[2] + r[2] * dx + u[2] * dy,
    ];
}

// 一个面的 5 张贴纸：4 个角三角形（直角边 1.5，角在面四角）
// + 1 个中央菱形（顶点在四条边的中点）。
function buildStickers(colors) {
    const stickers = [];
    const corners = [
        [0, 0, 1, 1],
        [CELL, 0, -1, 1],
        [CELL, CELL, -1, -1],
        [0, CELL, 1, -1],
    ];
    for (const face of Object.keys(FACES)) {
        const color = colors[face];
        for (const [x, y, sx, sy] of corners) {
            stickers.push({
                color,
                poly: [
                    facePoint(face, x, y),
                    facePoint(face, x + 1.5 * sx, y),
                    facePoint(face, x, y + 1.5 * sy),
                ],
            });
        }
        stickers.push({
            color,
            poly: [
                facePoint(face, 1.5, 0),
                facePoint(face, CELL, 1.5),
                facePoint(face, 1.5, CELL),
                facePoint(face, 0, 1.5),
            ],
        });
    }
    return stickers;
}

// Rodrigues 旋转：绕单位轴 axis 转 cosA/sinA 对应的角度。
function rotateVec(v, axis, cosA, sinA) {
    const dot = axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
    const cross = [
        axis[1] * v[2] - axis[2] * v[1],
        axis[2] * v[0] - axis[0] * v[2],
        axis[0] * v[1] - axis[1] * v[0],
    ];
    return [
        v[0] * cosA + cross[0] * sinA + axis[0] * dot * (1 - cosA),
        v[1] * cosA + cross[1] * sinA + axis[1] * dot * (1 - cosA),
        v[2] * cosA + cross[2] * sinA + axis[2] * dot * (1 - cosA),
    ];
}

function centroid(poly) {
    const c = [0, 0, 0];
    for (const p of poly) {
        c[0] += p[0];
        c[1] += p[1];
        c[2] += p[2];
    }
    const k = 1 / poly.length;
    return [c[0] * k, c[1] * k, c[2] * k];
}

function snap(v) {
    // 浮点误差收紧到网格，避免多次旋转后坐标漂移。
    return v.map((value) => Math.round(value * 1e9) / 1e9);
}

// 顶点动作：把顶点所在半空间的贴纸绕体对角线转 power×(-120°)。
// -120°（从顶点外侧看顺时针）与 cubie.js 的 centers 循环方向一致。
function applyVertexTurn(stickers, vertex, power) {
    const len = Math.hypot(vertex[0], vertex[1], vertex[2]);
    const axis = vertex.map((v) => v / len);
    const angle = (-2 * Math.PI / 3) * power;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    return stickers.map((sticker) => {
        const c = centroid(sticker.poly);
        if (axis[0] * c[0] + axis[1] * c[1] + axis[2] * c[2] <= 1e-6) {
            return sticker;
        }
        return {
            color: sticker.color,
            poly: sticker.poly.map((p) => snap(rotateVec(p, axis, cosA, sinA))),
        };
    });
}

function applyAlg(stickers, alg) {
    let result = stickers;
    for (const move of stringToMoves(alg)) {
        result = applyVertexTurn(result, VERTICES[MOVE_KEY_BY_AXIS[move.axis]], move.power);
    }
    return result;
}

const MOVE_KEY_BY_AXIS = ["R", "U", "L", "B"];

function normalOf(poly) {
    // 贴纸法线：由前三个顶点的叉积方向归一（朝外）。
    const [a, b, c] = poly;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    return [nx / len, ny / len, nz / len];
}

function polygonPoints(poly, faceKey) {
    const { n, r, u } = FACES[faceKey];
    const [ox, oy] = NET_POSITIONS[faceKey];
    return poly.map((p) => {
        // 世界坐标 → 面局部坐标（0..3）→ 展开图坐标。
        const dx = p[0] * r[0] + p[1] * r[1] + p[2] * r[2];
        const dy = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
        const x = ox + ((dx + 1) / 2) * CELL;
        const y = oy + ((dy + 1) / 2) * CELL;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(" ");
}

// 由打乱文本生成 Skewb 六面展开 SVG。alg 为空时画复原态。
// 记法无法解析时抛错，由调用方降级为占位提示。
export function skewbScrambleSVG(alg, size = 220, options = {}) {
    const colors = options.colors || WCA_NET_COLORS;
    let stickers = buildStickers(colors);
    stickers = applyAlg(stickers, alg);

    // 按当前法线把贴纸归位到展开图的六个面。
    const grouped = Object.keys(FACES).map((faceKey) => {
        const n = FACES[faceKey].n;
        const own = stickers.filter((sticker) => {
            const m = normalOf(sticker.poly);
            return m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.99;
        });
        return { faceKey, own };
    });

    const label = options.label || "Skewb 当前打乱的六面平面展开图";
    const cells = grouped.map(({ faceKey, own }) => {
        const shapes = own.map((sticker) => {
            const points = polygonPoints(sticker.poly, faceKey);
            return `<polygon points="${points}" fill="${sticker.color}"`
                + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH}"`
                + ` stroke-linejoin="round"/>`;
        }).join("");
        const [x, y] = NET_POSITIONS[faceKey];
        return `<g data-face="${faceKey}" aria-label="${faceKey.toUpperCase()} 面">${shapes}</g>`
            + `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="none"`
            + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH * 1.5}"/>`;
    }).join("");

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${NET_W} ${NET_H}"`
        + ` width="${size}" height="${Math.round(size * NET_H / NET_W)}"`
        + ` data-layout="skewb-net" role="img" aria-label="${label}">${cells}</svg>`;
}

// 供测试与调用方核对：打乱文本 + 其逆序列应回到复原态。
export function skewbInverseAlg(alg) {
    return movesToString(invertMoves(stringToMoves(alg)));
}
