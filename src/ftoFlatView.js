// FTO（面转八面体）打乱平面图：贴纸级 3D 几何模拟 + 八面展开 SVG。
//
// 几何：正八面体 |x|+|y|+|z| = 1，8 个面各是一个等边三角形；每个面按「边长 3 的
// 三角网格」分成 9 张贴纸（3 角 + 3 棱 + 3 中心），合计 72 张，与本地 FTO 打乱模型
// （src/scramble/wca/puzzles/fto，移植自 csTimer ftocta）的 6 角 / 12 棱 / 24 中心一致。
// 动作：8 个面 × 顺/逆 120°；支持面转（U）、切片（2U）与小写宽层（u）。
// 帽层 / 中层按 σ·p 的切平面 ±1/3 划分：面转只转帽层，切片只转中层，宽层转帽层 + 中层。
// 面标签与贴纸编号沿用同一模型：面序 U F BR BL D B R L，每面 9 个位置 0..8
// （0 / 4 / 8 = 三个角，1 / 3 / 6 = 三条棱，2 / 5 / 7 = 三个中心）。
// 展开图：外观参考 cstimer 的 FTO 平面图——两个并排的正方形，分别是绕 +x / -x 顶点的
// 四个面（左簇 U / L / R / F，右簇 B / BR / BL / D）；每个面画成直角在正方形中心的
// 等腰直角三角形，再按同一重心坐标细分成 9 个小三角形。
// 全程离线、无 CDN；与本地 FTO 模型的状态一致性由 tests/fto-flat-view.test.mjs 校验。

import { WCA_NET_COLORS } from "./cubeThumb.js";

// 面序与本地 FTO 模型（FTO_FACES）一致，facelets 数组按「面序 × 9」排列。
export const FTO_FACE_ORDER = Object.freeze(["U", "F", "BR", "BL", "D", "B", "R", "L"]);

const FACE_INDEX = new Map(FTO_FACE_ORDER.map((label, index) => [label, index]));

// 每个面三个顶点（轴点），顺序 = 贴纸 0 / 4 / 8 所在的顶点。
// 取自本地 FTO 模型的 cornFacelets：角块 0 = U0/R0/F0/L0 等。
const FACE_VERTEX_KEYS = {
    U: ["+x", "+y", "+z"],
    F: ["+x", "-y", "-z"],
    R: ["+x", "-z", "+y"],
    L: ["+x", "+z", "-y"],
    B: ["-x", "+z", "+y"],
    BR: ["-x", "+y", "-z"],
    BL: ["-x", "-y", "+z"],
    D: ["-x", "-z", "-y"],
};

const AXIS_POINTS = {
    "+x": [1, 0, 0],
    "-x": [-1, 0, 0],
    "+y": [0, 1, 0],
    "-y": [0, -1, 0],
    "+z": [0, 0, 1],
    "-z": [0, 0, -1],
};

// 帽层切平面：σ·p = 1/3（σ 为面的符号向量，p 在八面体表面上）。
const CUT = 1 / 3;

const T = 1 / 3;

// 每面 9 个位置的重心坐标三角形（相对顶点 V1 / V2 / V3）。
const SLOT_TRIANGLES = [
    [[1, 0, 0], [2 * T, T, 0], [2 * T, 0, T]], // 0 角（V1）
    [[T, 2 * T, 0], [2 * T, T, 0], [T, T, T]], // 1 棱（V1V2）
    [[2 * T, T, 0], [2 * T, 0, T], [T, T, T]], // 2 中心（贴 V1）
    [[T, 0, 2 * T], [2 * T, 0, T], [T, T, T]], // 3 棱（V1V3）
    [[0, 1, 0], [T, 2 * T, 0], [0, 2 * T, T]], // 4 角（V2）
    [[T, 2 * T, 0], [0, 2 * T, T], [T, T, T]], // 5 中心（贴 V2）
    [[0, T, 2 * T], [0, 2 * T, T], [T, T, T]], // 6 棱（V2V3）
    [[T, 0, 2 * T], [0, T, 2 * T], [T, T, T]], // 7 中心（贴 V3）
    [[0, 0, 1], [T, 0, 2 * T], [0, T, 2 * T]], // 8 角（V3）
];

// 八个面的配色：六个沿用 cubeThumb 的 WCA 朝向色（白顶黄底、绿前蓝后、红右橙左），
// BR / BL 补紫、灰两色；可用 options.colors 覆盖。
const FTO_COLORS = {
    U: WCA_NET_COLORS.u,
    D: WCA_NET_COLORS.d,
    F: WCA_NET_COLORS.f,
    B: WCA_NET_COLORS.b,
    R: WCA_NET_COLORS.r,
    L: WCA_NET_COLORS.l,
    BR: "#AF52DE",
    BL: "#8E8E93",
};

const OUTLINE = "#111111";
const STROKE_WIDTH = 0.02;
const FRAME_WIDTH = 0.03;
const PADDING = 0.08;

const FACE_PATTERN = "U|F|BR|BL|D|B|R|L";
const WIDE_PATTERN = "u|f|br|bl|d|b|r|l";
const FACE_MOVE_RE = new RegExp(`^(${FACE_PATTERN})('?)$`);
const SLICE_MOVE_RE = new RegExp(`^2(${FACE_PATTERN})('?)$`);
const WIDE_MOVE_RE = new RegExp(`^(${WIDE_PATTERN})('?)$`);
const WIDE_FACE = {
    u: "U", f: "F", br: "BR", bl: "BL", d: "D", b: "B", r: "R", l: "L",
};

function faceSigma(keys) {
    const sigma = [0, 0, 0];
    for (const key of keys) {
        sigma["xyz".indexOf(key[1])] = key[0] === "+" ? 1 : -1;
    }
    return sigma;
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

// Rodrigues 旋转：绕单位轴 axis 转 cosA / sinA 对应的角度。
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

function snap(v) {
    // 浮点误差收紧到网格，避免多次旋转后坐标漂移。
    return v.map((value) => Math.round(value * 1e9) / 1e9);
}

function buildStickers() {
    const stickers = [];
    for (const label of FTO_FACE_ORDER) {
        const [v1, v2, v3] = FACE_VERTEX_KEYS[label].map((key) => AXIS_POINTS[key]);
        const face = FACE_INDEX.get(label);
        for (const triangle of SLOT_TRIANGLES) {
            stickers.push({
                face,
                poly: triangle.map(([x, y, z]) => [
                    v1[0] * x + v2[0] * y + v3[0] * z,
                    v1[1] * x + v2[1] * y + v3[1] * z,
                    v1[2] * x + v2[2] * y + v3[2] * z,
                ]),
            });
        }
    }
    return stickers;
}

// 层动作：按与面平行的切平面选择帽层（face）/ 中层（slice）/ 帽层 + 中层（wide）。
// 顺时针（从面外侧看）= 绕外法线转 -120°；切片与宽层和对应面转同向。
function applyLayerTurn(stickers, label, prime, layer) {
    const sigma = faceSigma(FACE_VERTEX_KEYS[label]);
    const len = Math.hypot(sigma[0], sigma[1], sigma[2]);
    const axis = sigma.map((value) => value / len);
    const angle = (prime ? 1 : -1) * (2 * Math.PI / 3);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const eps = 1e-9;
    return stickers.map((sticker) => {
        const c = centroid(sticker.poly);
        const d = sigma[0] * c[0] + sigma[1] * c[1] + sigma[2] * c[2];
        const selected = layer === "face"
            ? d > CUT
            : layer === "slice"
                ? d >= -CUT - eps && d <= CUT + eps
                : d >= -CUT - eps;
        if (!selected) return sticker;
        return {
            face: sticker.face,
            poly: sticker.poly.map((p) => snap(rotateVec(p, axis, cosA, sinA))),
        };
    });
}

function parseMove(token) {
    let match = FACE_MOVE_RE.exec(token);
    if (match) return { label: match[1], prime: match[2] === "'", layer: "face" };
    match = SLICE_MOVE_RE.exec(token);
    if (match) return { label: match[1], prime: match[2] === "'", layer: "slice" };
    match = WIDE_MOVE_RE.exec(token);
    if (match) {
        return { label: WIDE_FACE[match[1]], prime: match[2] === "'", layer: "wide" };
    }
    throw new Error(`FTO 无法解析动作: ${token}`);
}

// 贴纸重心在所在面内的重心坐标 → 位置编号 0..8。
function slotOfBarycentric(x, y, z) {
    if (x > 0.7) return 0;
    if (y > 0.7) return 4;
    if (z > 0.7) return 8;
    const lowX = x < 0.3;
    const lowY = y < 0.3;
    const lowZ = z < 0.3;
    if (lowY && lowZ) return 2;
    if (lowX && lowZ) return 5;
    if (lowX && lowY) return 7;
    if (lowZ) return 1;
    if (lowY) return 3;
    if (lowX) return 6;
    throw new Error("FTO 贴纸位置无法判定");
}

// 由打乱文本算出 72 个位置的颜色（面序 U F BR BL D B R L，每面 9 个），
// 编号口径与本地 FTO 模型的 toFaceCube() 一致。记法无法解析时抛错。
export function ftoFacelets(alg) {
    let stickers = buildStickers();
    for (const token of String(alg || "").trim().split(/\s+/).filter(Boolean)) {
        const { label, prime, layer } = parseMove(token);
        stickers = applyLayerTurn(stickers, label, prime, layer);
    }

    const facelets = new Array(FTO_FACE_ORDER.length * 9).fill(-1);
    for (const sticker of stickers) {
        const c = centroid(sticker.poly);
        const label = FTO_FACE_ORDER.find((face) => {
            const sigma = faceSigma(FACE_VERTEX_KEYS[face]);
            return sigma[0] * c[0] + sigma[1] * c[1] + sigma[2] * c[2] > 1 - 1e-6;
        });
        if (!label) throw new Error("FTO 贴纸未落在任何面上");
        const barycentric = FACE_VERTEX_KEYS[label].map((key) => (
            c["xyz".indexOf(key[1])] * (key[0] === "+" ? 1 : -1)
        ));
        const slot = slotOfBarycentric(barycentric[0], barycentric[1], barycentric[2]);
        facelets[FACE_INDEX.get(label) * 9 + slot] = sticker.face;
    }
    return facelets;
}

// ---- 展开图 ----

// 两个正方形（每簇一个）的边长与间距，单位为展开图坐标。
const SQUARE = 1;
const GAP = 0.14;

const CORNER_POINTS = {
    tl: [0, 0],
    tr: [SQUARE, 0],
    br: [SQUARE, SQUARE],
    bl: [0, SQUARE],
};
const CENTER_POINT = [SQUARE / 2, SQUARE / 2];

// 每个面：所在簇（0 = 左，1 = 右）、落在正方形中心的顶点（该面位置 0 的角）、
// 另外两个顶点落在正方形的哪个角。相邻面在公共角上对齐，与 cstimer 的排布一致。
const FACE_LAYOUT = {
    U: { cluster: 0, center: "+x", corners: { "+z": "tl", "+y": "tr" } },
    R: { cluster: 0, center: "+x", corners: { "+y": "tr", "-z": "br" } },
    F: { cluster: 0, center: "+x", corners: { "-z": "br", "-y": "bl" } },
    L: { cluster: 0, center: "+x", corners: { "-y": "bl", "+z": "tl" } },
    B: { cluster: 1, center: "-x", corners: { "+y": "tl", "+z": "tr" } },
    BR: { cluster: 1, center: "-x", corners: { "+y": "tl", "-z": "bl" } },
    D: { cluster: 1, center: "-x", corners: { "-z": "bl", "-y": "br" } },
    BL: { cluster: 1, center: "-x", corners: { "-y": "br", "+z": "tr" } },
};

function facePoints2D(label) {
    const layout = FACE_LAYOUT[label];
    const originX = layout.cluster * (SQUARE + GAP);
    const points = {
        [layout.center]: [originX + CENTER_POINT[0], CENTER_POINT[1]],
    };
    for (const [key, corner] of Object.entries(layout.corners)) {
        const [x, y] = CORNER_POINTS[corner];
        points[key] = [originX + x, y];
    }
    for (const key of FACE_VERTEX_KEYS[label]) {
        if (!points[key]) throw new Error(`FTO 展开图缺少顶点落点: ${label} ${key}`);
    }
    return points;
}

function formatPoints(points) {
    return points.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");
}

// 由 72 个位置的颜色画出八面展开 SVG。facelets 编号口径同 ftoFacelets()。
export function ftoNetSVG(facelets, size = 220, options = {}) {
    const colors = { ...FTO_COLORS, ...(options.colors || {}) };
    const net = new Map(FTO_FACE_ORDER.map((label) => [label, facePoints2D(label)]));

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const facePoints of net.values()) {
        for (const [x, y] of Object.values(facePoints)) {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
        }
    }
    const viewW = maxX - minX + PADDING * 2;
    const viewH = maxY - minY + PADDING * 2;
    const offset = (point) => [point[0] - minX + PADDING, point[1] - minY + PADDING];

    let body = "";
    for (const label of FTO_FACE_ORDER) {
        const facePoints = net.get(label);
        const corners = FACE_VERTEX_KEYS[label].map((key) => offset(facePoints[key]));
        const base = FACE_INDEX.get(label) * 9;
        const shapes = SLOT_TRIANGLES.map((triangle, slot) => {
            const points = triangle.map(([x, y, z]) => [
                x * corners[0][0] + y * corners[1][0] + z * corners[2][0],
                x * corners[0][1] + y * corners[1][1] + z * corners[2][1],
            ]);
            const face = facelets[base + slot];
            const fill = face >= 0 ? colors[FTO_FACE_ORDER[face]] : "#888888";
            return `<polygon points="${formatPoints(points)}" fill="${fill}"`
                + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH}"`
                + ` stroke-linejoin="round"/>`;
        }).join("");
        const frame = `<polygon points="${formatPoints(corners)}" fill="none"`
            + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH}" stroke-linejoin="round"/>`;
        body += `<g data-face="${label}" aria-label="${label} 面">${shapes}${frame}</g>`;
    }

    // 每簇外框加粗一次，参考 cstimer 的粗边正方形外观。
    const clusterFrames = [0, 1].map((cluster) => {
        const x = cluster * (SQUARE + GAP) - minX + PADDING;
        const y = -minY + PADDING;
        return `<rect x="${x.toFixed(3)}" y="${y.toFixed(3)}" width="${SQUARE}" height="${SQUARE}"`
            + ` fill="none" stroke="${OUTLINE}" stroke-width="${FRAME_WIDTH}"/>`;
    }).join("");

    const ariaLabel = options.label || "FTO 当前打乱的八面展开图";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW.toFixed(3)} ${viewH.toFixed(3)}"`
        + ` width="${size}" height="${Math.round(size * viewH / viewW)}"`
        + ` data-layout="fto-net" role="img" aria-label="${ariaLabel}">${body}${clusterFrames}</svg>`;
}

// 由打乱文本生成 FTO 八面展开 SVG。alg 为空时画复原态；
// 支持面转、2X 切片与小写宽层；其他记法抛错，由调用方降级为占位提示。
export function ftoScrambleSVG(alg, size = 220, options = {}) {
    return ftoNetSVG(ftoFacelets(alg), size, options);
}
