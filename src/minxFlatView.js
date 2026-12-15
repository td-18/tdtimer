// Megaminx（五魔方）打乱平面图：贴纸级 3D 几何模拟 + 十二面体展开 SVG。
//
// 引擎与 skewbFlatView 同一思路：
//   - 十二面体：12 个面法线 = 二十面体 12 个顶点方向 (0,±1,±φ),(±1,±φ,0),(±φ,0,±1)；
//     20 个顶点 = 二十面体 20 个三角面的重心；每个面 = 共享该法线的 5 个顶点。
//   - 贴纸：每面 11 张（中心五边形 + 5 棱条 + 5 角风筝），共 132 张；
//     面内分割用「与每条边平行、距边 cutDist 的 5 条割线」做半平面裁切。
//   - 动作：Pochmann 记法 R++/R--/D++/D-- = 144°（从该面外侧看顺/逆时针），
//     U/U' = 72°；旋转帽层 = 割线平面以外的全部贴纸（本面 11 张 + 相邻面的
//     棱条与角风筝），帽层深度由相邻面割线位置数值求得，与 2D 分割严格一致。
//   - 颜色：12 个面各一色，采用 WCA 常规五魔方配色（白顶、灰底 + 十种
//     惯例标准色），集中在 MEGAMINX_COLOUR_KEYS 一处定义。
//
// 展开布局：上 U + 上带 5 面 + 下带 5 面 + 下 D（点朝上五边形，4 行 5 列网格）。
// R/D 的物理取位：R = 上带中「最靠右」的面（与 U 相邻），D = U 的对面（底面）。

const PHI = (1 + Math.sqrt(5)) / 2;

// ---- 十二面体几何 ----

// 12 个面法线（未归一化）：与下方顶点集配对的十二面体面方向，
// 已数值验证：面 (0,φ,1) 恰好包含 (±1,1,1)、(0,1/φ,φ)、(±1/φ,φ,0) 五个顶点。
const NORMALS_RAW = [
    [0, PHI, 1], [0, PHI, -1], [0, -PHI, 1], [0, -PHI, -1],
    [1, 0, PHI], [-1, 0, PHI], [1, 0, -PHI], [-1, 0, -PHI],
    [PHI, 1, 0], [PHI, -1, 0], [-PHI, 1, 0], [-PHI, -1, 0],
];

// 20 个顶点（未归一化，标准十二面体坐标）。
const VERTS_RAW = [
    [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1],
    [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1],
    [0, 1 / PHI, PHI], [0, 1 / PHI, -PHI], [0, -1 / PHI, PHI], [0, -1 / PHI, -PHI],
    [1 / PHI, PHI, 0], [1 / PHI, -PHI, 0], [-1 / PHI, PHI, 0], [-1 / PHI, -PHI, 0],
    [PHI, 0, 1 / PHI], [PHI, 0, -1 / PHI], [-PHI, 0, 1 / PHI], [-PHI, 0, -1 / PHI],
];

function normalize(v) {
    const len = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / len, v[1] / len, v[2] / len];
}

function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
}

function scaleVec(v, k) {
    return [v[0] * k, v[1] * k, v[2] * k];
}

function addVec(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function subVec(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function snapVec(v) {
    return v.map((value) => Math.round(value * 1e12) / 1e12);
}

const NORMALS = NORMALS_RAW.map(normalize);
const VERTS = VERTS_RAW.map((v) => scaleVec(normalize(v), Math.sqrt(3)));

// 每个面的 5 个顶点（点积最大且相等的 5 个），按从外侧看逆时针排序。
const FACE_VERTICES = NORMALS.map((n) => {
    const dots = VERTS.map((v) => dot(n, v));
    const best = Math.max(...dots);
    const picked = VERTS.filter((v, i) => dots[i] >= best - 1e-6);
    if (picked.length !== 5) {
        throw new Error(`Megaminx 面顶点数量异常: ${picked.length}`);
    }
    // 面内局部坐标：以法线为 z 轴。
    const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
    const r = normalize(cross(ref, n));
    const u = cross(n, r);
    const sorted = picked
        .map((v) => {
            const d = subVec(v, scaleVec(n, dot(n, v)));
            return { v, angle: Math.atan2(dot(d, u), dot(d, r)) };
        })
        .sort((p, q) => p.angle - q.angle)
        .map((item) => item.v);
    return sorted;
});

// 面外接圆半径（世界单位）：面顶点到面中心的距离。
const FACE_CENTER0 = scaleVec(NORMALS[0], dot(NORMALS[0], FACE_VERTICES[0][0]));
const FACE_CIRCUMRADIUS = Math.hypot(...subVec(FACE_VERTICES[0][0], FACE_CENTER0));
const INRADIUS = dot(NORMALS[0], FACE_VERTICES[0][0]);

// 每个面的绘制基准（r/u 轴），保证展开图里五边形「点朝上」：
// 取世界 Y 轴在面内的投影作为局部 +y；投影过小时退回 Z 轴。
const FACE_FRAMES = NORMALS.map((n) => {
    const hint = Math.abs(n[1]) > 0.9 ? [0, 0, n[2] > 0 ? 1 : -1] : [0, 1, 0];
    const proj = subVec(hint, scaleVec(n, dot(n, hint)));
    const u = normalize(proj);
    const r = normalize(cross(u, n));
    return { n, r, u };
});

// ---- 面内 2D 分割（局部坐标：外接圆半径归一为 1 的五边形）----

const PENTagon = FACE_VERTICES[0]
    .map((v) => {
        const d = subVec(v, FACE_CENTER0);
        return [dot(d, FACE_FRAMES[0].r) / FACE_CIRCUMRADIUS,
            dot(d, FACE_FRAMES[0].u) / FACE_CIRCUMRADIUS];
    });
const APOTHEM = Math.cos(Math.PI / 5);
// 中心五边形的外接圆比例（决定棱条/角风筝的宽度）。
// 取非整小数：避免割线交点恰好落在渲染坐标的舍入边界上（±1e-12 的
// 浮点噪声会让 toFixed(2) 在边界值上翻转）。
const CENTER_FRAC = 0.5437;
const CUT_DIST = (1 - CENTER_FRAC) * APOTHEM;

// 边 i = (V_i, V_{i+1}) 的割线：与边平行、向中心移动 CUT_DIST。
// 返回 { point, normal }：normal 指向边的方向（外侧）。
const CUT_LINES = PENTagon.map((_, i) => {
    const a = PENTagon[i];
    const b = PENTagon[(i + 1) % 5];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len = Math.hypot(ex, ey);
    const outward = [ey / len, -ex / len]; // 逆时针多边形的边外侧
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return {
        point: [mid[0] - outward[0] * CUT_DIST, mid[1] - outward[1] * CUT_DIST],
        normal: outward,
    };
});

// Sutherland–Hodgman：用「保留 dot(p - point, normal) * sign >= 0」的半平面裁多边形。
function clipHalfPlane(poly, line, sign) {
    const { point, normal } = line;
    const value = (p) => sign * ((p[0] - point[0]) * normal[0] + (p[1] - point[1]) * normal[1]);
    const out = [];
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const da = value(a);
        const db = value(b);
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) {
            const t = da / (da - db);
            out.push([
                a[0] + (b[0] - a[0]) * t,
                a[1] + (b[1] - a[1]) * t,
            ]);
        }
    }
    return out;
}

function clipAll(poly, indices, sign) {
    let result = poly;
    for (const i of indices) result = clipHalfPlane(result, CUT_LINES[i], sign);
    return result;
}

// 11 张贴纸的局部多边形：中心 + 5 棱条 + 5 角风筝。
const FACE_SHAPES = (() => {
    const pentagon = PENTagon;
    const shapes = [];
    shapes.push(clipAll(pentagon, [0, 1, 2, 3, 4], -1)); // 中心
    for (let i = 0; i < 5; i++) {
        // 棱条：割线 i 以外 + 相邻两条割线以内的中心侧
        shapes.push(clipAll(
            clipAll(pentagon, [i], 1),
            [(i + 4) % 5, (i + 1) % 5],
            -1,
        ));
        // 角风筝：割线 i-1 与 i 以外（顶点 V_i 附近）
        shapes.push(clipAll(pentagon, [(i + 4) % 5, i], 1));
    }
    return shapes;
})();

// ---- 贴纸引擎 ----

// 贴纸：{ colour, poly: 世界坐标多边形 }。构建时全部按复原态。
function buildStickers(colours) {
    const stickers = [];
    NORMALS.forEach((n, faceIndex) => {
        const { r, u } = FACE_FRAMES[faceIndex];
        const center = scaleVec(n, INRADIUS);
        for (const local of FACE_SHAPES) {
            stickers.push({
                colour: colours[faceIndex],
                poly: local.map(([x, y]) => snapVec(addVec(center, addVec(
                    scaleVec(r, x * FACE_CIRCUMRADIUS),
                    scaleVec(u, y * FACE_CIRCUMRADIUS),
                )))),
            });
        }
    });
    return stickers;
}

// 绕单位轴 axis 旋转 angle（Rodrigues）。
function rotateVec(v, axis, cosA, sinA) {
    const d = dot(v, axis);
    const c = cross(axis, v);
    return [
        v[0] * cosA + c[0] * sinA + axis[0] * d * (1 - cosA),
        v[1] * cosA + c[1] * sinA + axis[1] * d * (1 - cosA),
        v[2] * cosA + c[2] * sinA + axis[2] * d * (1 - cosA),
    ];
}

function centroid(poly) {
    const c = [0, 0, 0];
    for (const p of poly) {
        c[0] += p[0];
        c[1] += p[1];
        c[2] += p[2];
    }
    return scaleVec(c, 1 / poly.length);
}

// 每个面的帽层深度：取相邻面的割线上一点，求其在自身法线上的投影。
// 数值上 = 该面法线与相邻面割线平面的交线位置，与 2D 分割一致。
const CAP_DEPTHS = NORMALS.map((n, faceIndex) => {
    const adjacent = NORMALS.map((m, i) => ({ m, i }))
        .filter(({ m }) => dot(n, m) > 0.2 && dot(n, m) < 0.9)
        .map(({ i }) => i);
    const m = adjacent[0];
    // 公共边：同时属于两个面的两个顶点。
    const shared = FACE_VERTICES[faceIndex].filter((v) =>
        FACE_VERTICES[m].some((w) => Math.hypot(...subVec(v, w)) < 1e-6));
    if (shared.length !== 2) {
        throw new Error("Megaminx 相邻面公共边数量异常");
    }
    const edgeMid = scaleVec(addVec(shared[0], shared[1]), 0.5);
    const dirIn = normalize(subVec(scaleVec(NORMALS[m], INRADIUS), edgeMid));
    const probe = addVec(edgeMid, scaleVec(dirIn, CUT_DIST * FACE_CIRCUMRADIUS));
    return dot(n, probe);
});

// 面转：把帽层内的贴纸绕法线旋转 angle。
function applyFaceTurn(stickers, faceIndex, angle) {
    const n = NORMALS[faceIndex];
    const h = CAP_DEPTHS[faceIndex];
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    return stickers.map((sticker) => {
        if (dot(n, centroid(sticker.poly)) <= h - 1e-9) return sticker;
        return {
            colour: sticker.colour,
            face: faceIndex,
            poly: sticker.poly.map((p) => snapVec(rotateVec(p, n, cosA, sinA))),
        };
    });
}

// ---- 记法解析 ----

// 语义面：U = (0,1,φ) 方向的面，D = U 的对面，R = 上带中最靠右的面。
function findFace(direction) {
    const d = normalize(direction);
    let best = -1;
    let bestDot = -Infinity;
    NORMALS.forEach((n, i) => {
        if (dot(n, d) > bestDot) {
            bestDot = dot(n, d);
            best = i;
        }
    });
    return best;
}

const U_FACE = findFace([0, 1, PHI]);
const D_FACE = findFace([0, -1, -PHI]);
const RIGHT_HINT = normalize([1, 0, 0]);
const R_FACE = NORMALS
    .map((n, i) => ({ i, dot: dot(n, NORMALS[U_FACE]) }))
    .filter(({ i, dot: d }) => i !== U_FACE && i !== D_FACE && d > 0.2 && d < 0.9)
    .sort((a, b) => dot(NORMALS[b.i], RIGHT_HINT) - dot(NORMALS[a.i], RIGHT_HINT))
    [0].i;

// 单个动作 token → { face, angle }。++ = 顺时针 144°，-- = 逆时针 144°，
// U/U' = 72°。方向约定：从面外侧看顺时针 = 绕外法线的负角。
export function minxTokenToMove(token) {
    const match = /^(R|D)(\+\+|--)$/.exec(token) || null;
    if (match) {
        const face = match[1] === "R" ? R_FACE : D_FACE;
        const angle = (match[2] === "++" ? -1 : 1) * (144 * Math.PI / 180);
        return { face, angle };
    }
    if (/^U'$/.test(token)) return { face: U_FACE, angle: 72 * Math.PI / 180 };
    if (/^U$/.test(token)) return { face: U_FACE, angle: -72 * Math.PI / 180 };
    throw new Error(`Megaminx 无法解析动作: ${token}`);
}

export function minxAlgToMoves(alg) {
    return String(alg ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .map(minxTokenToMove);
}

// ---- 渲染 ----

const OUTLINE = "#111111";
const STROKE_WIDTH = 0.8;

// 展开布局：4 行（U / 上带 / 下带 / D）× 5 列网格。
const CELL = 22;
const VIEW_W = CELL * 5;
const VIEW_H = CELL * 4;
const PENT_SCALE = 10.5; // 面外接圆半径（px），局部坐标半径 1

// ---- 颜色 ----

// 12 个面的颜色：按 WCA 常规五魔方配色（白顶、灰底，其余十面为
// 惯例的十种标准色），集中在此一处定义。展开布局里上带/下带的顺序
// 由 UPPERMOST/LOWER_BELT 的固定排序决定，与颜色一一对应。
const MEGAMINX_COLOUR_KEYS = {
    U: "#FFFFFF",
    D: "#8E8E93",
    upper: ["#00E676", "#FF9100", "#FF3B30", "#2979FF", "#AF52DE"],
    lower: ["#FFD500", "#00C7BE", "#FF2D55", "#8FE388", "#C99C6B"],
};

// 上带/下带的面顺序：按其在 U/D 面局部坐标里的左右位置排序。
const UPPERMOST = NORMALS
    .map((n, i) => ({ i, dot: dot(n, NORMALS[U_FACE]) }))
    .filter(({ i, dot: d }) => i !== U_FACE && i !== D_FACE && d > 0.2 && d < 0.9)
    .sort((a, b) => a.dot - b.dot)
    .map(({ i }) => i);
const LOWER_BELT = NORMALS
    .map((n, i) => ({ i, dot: dot(n, NORMALS[D_FACE]) }))
    .filter(({ i, dot: d }) => i !== U_FACE && i !== D_FACE && d > 0.2 && d < 0.9)
    .sort((a, b) => a.dot - b.dot)
    .map(({ i }) => i);

const MEGAMINX_FACE_COLOURS = (() => {
    const colours = new Array(12);
    colours[U_FACE] = MEGAMINX_COLOUR_KEYS.U;
    colours[D_FACE] = MEGAMINX_COLOUR_KEYS.D;
    UPPERMOST.forEach((face, col) => {
        colours[face] = MEGAMINX_COLOUR_KEYS.upper[col];
    });
    LOWER_BELT.forEach((face, col) => {
        colours[face] = MEGAMINX_COLOUR_KEYS.lower[col];
    });
    return colours;
})();

// 面在展开图里的行列（row, col）。
const FACE_CELLS = (() => {
    const cells = new Map();
    cells.set(U_FACE, [0, 2]);
    UPPERMOST.forEach((face, col) => cells.set(face, [1, col]));
    LOWER_BELT.forEach((face, col) => cells.set(face, [2, col]));
    cells.set(D_FACE, [3, 2]);
    return cells;
})();

// 贴纸法线 → 所属面（点积匹配）。
function faceOfNormal(normal) {
    let best = 0;
    let bestDot = -Infinity;
    NORMALS.forEach((n, i) => {
        if (dot(n, normal) > bestDot) {
            bestDot = dot(n, normal);
            best = i;
        }
    });
    return best;
}

export function megaminxScrambleSVG(alg, size = 220, options = {}) {
    const colours = options.colours || MEGAMINX_FACE_COLOURS;
    let stickers = buildStickers(colours);
    for (const move of minxAlgToMoves(alg || "")) {
        stickers = applyFaceTurn(stickers, move.face, move.angle);
    }

    const label = options.label || "Megaminx 当前打乱的十二面展开图";
    let body = "";
    for (const [faceIndex, [row, col]] of FACE_CELLS) {
        const ox = col * CELL + CELL / 2;
        const oy = row * CELL + CELL / 2;
        const { n, r, u } = FACE_FRAMES[faceIndex];
        const center = scaleVec(n, INRADIUS);
        const shapes = stickers
            .filter((sticker) => faceOfNormal(normalOf(sticker.poly)) === faceIndex)
            .map((sticker) => {
                const points = sticker.poly.map((p) => {
                    const d = subVec(p, center);
                    return [
                        ox + (dot(d, r) / FACE_CIRCUMRADIUS + 1) * PENT_SCALE,
                        oy - (dot(d, u) / FACE_CIRCUMRADIUS + 1) * PENT_SCALE,
                    ];
                }).map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
                return `<polygon points="${points}" fill="${sticker.colour}"`
                    + ` stroke="${OUTLINE}" stroke-width="${STROKE_WIDTH}"`
                    + ` stroke-linejoin="round"/>`;
            }).join("");
        body += `<g data-face="${faceIndex}" aria-label="面 ${faceIndex}">${shapes}</g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}"`
        + ` width="${size}" height="${Math.round(size * VIEW_H / VIEW_W)}"`
        + ` data-layout="megaminx-net" role="img" aria-label="${label}">${body}</svg>`;
}

function normalOf(poly) {
    const [a, b, c] = poly;
    return normalize(cross(subVec(b, a), subVec(c, a)));
}
