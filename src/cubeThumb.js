// 公式库状态缩略图：统一使用平面色块配色。
//
// 规则（纯几何，不做美术设计）：
// - 只有顶层需要还原、下层完全不动时，画成 2D 平面十字：
//   顶面 N×N + 四周各 N 格；N 由面数自动推导（2x2 … 7x7）。
// - 其余情况把 U/F/R 三个面按等距投影折成 3D 小立方体，
//   颜色和平面图一致，不做额外的明暗/高光。
//
// 同时提供轻量 N×N 贴纸模拟器，供公式状态缩略图从 alg 直接算出 facelets。

const COLORS = {
    u: "#FFFF00",
    r: "#FF0000",
    f: "#33CC33",
    d: "#FFFFFF",
    l: "#FFA500",
    b: "#2266FF",
    o: "#A3ACB8",
};

const FACE_KEYS = ["u", "r", "f", "d", "l", "b"];

export const SOLVED_FACELETS =
    "uuuuuuuuu" + "rrrrrrrrr" + "fffffffff" + "ddddddddd" + "lllllllll" + "bbbbbbbbb";

// 公式库项目 → 阶数。未列出的项目不参与 N×N 状态计算。
const ORDER_BY_PUZZLE = {
    "2x2": 2,
    "3x3": 3,
    "4x4": 4,
    "5x5": 5,
    "6x6": 6,
    "7x7": 7,
};

// 由 facelets 长度反推阶数：6 × N²。
function orderFromFacelets(facelets) {
    const len = String(facelets || "").length;
    const n = Math.round(Math.sqrt(len / 6));
    return n >= 2 && n <= 7 && n * n * 6 === len ? n : 0;
}

// 每个面的贴纸在 3D 坐标里的位置和法向。
// 坐标取 -(N-1), -(N-3) … (N-1)，保证 90° 旋转后仍是整数。
// x: 右 + / 左 -，y: 上 + / 下 -，z: 前 + / 后 -。
function faceDefs(n) {
    const m = n - 1;
    const defs = [
        {
            key: "u",
            normal: [0, 1, 0],
            pos: (r, c) => [2 * c - m, m, 2 * r - m],
        },
        {
            key: "r",
            normal: [1, 0, 0],
            pos: (r, c) => [m, -(2 * r - m), -(2 * c - m)],
        },
        {
            key: "f",
            normal: [0, 0, 1],
            pos: (r, c) => [2 * c - m, -(2 * r - m), m],
        },
        {
            key: "d",
            normal: [0, -1, 0],
            pos: (r, c) => [2 * c - m, -m, -(2 * r - m)],
        },
        {
            key: "l",
            normal: [-1, 0, 0],
            pos: (r, c) => [-m, -(2 * r - m), 2 * c - m],
        },
        {
            key: "b",
            normal: [0, 0, -1],
            pos: (r, c) => [-(2 * c - m), -(2 * r - m), -m],
        },
    ];
    defs.forEach((def, index) => {
        def.base = index * n * n;
    });
    return defs;
}

function solvedFacelets(n) {
    return FACE_KEYS.map((key) => key.repeat(n * n)).join("");
}

const keyOf = (pos, normal) => pos.join(",") + "|" + normal.join(",");

const SLOT_CACHE = new Map();
function slotsForOrder(n) {
    if (SLOT_CACHE.has(n)) return SLOT_CACHE.get(n);
    const slots = new Map();
    const defs = faceDefs(n);
    defs.forEach((def, faceIndex) => {
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                slots.set(keyOf(def.pos(r, c), def.normal), faceIndex * n * n + r * n + c);
            }
        }
    });
    SLOT_CACHE.set(n, slots);
    return slots;
}

function rotateVec([x, y, z], axis, angle) {
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const clean = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v));
    if (axis === "x") return [clean(x), clean(y * cos - z * sin), clean(y * sin + z * cos)];
    if (axis === "y") return [clean(x * cos + z * sin), clean(y), clean(-x * sin + z * cos)];
    return [clean(x * cos - y * sin), clean(x * sin + y * cos), clean(z)];
}

function stickersFromFacelets(facelets, n) {
    const fd = String(facelets || solvedFacelets(n)).padEnd(6 * n * n, "o");
    const defs = faceDefs(n);
    const stickers = [];
    defs.forEach((def, faceIndex) => {
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                const index = faceIndex * n * n + r * n + c;
                stickers.push({
                    color: fd[index],
                    pos: def.pos(r, c),
                    normal: def.normal.slice(),
                });
            }
        }
    });
    return stickers;
}

function stickersToFacelets(stickers, n) {
    const out = new Array(6 * n * n).fill("o");
    const slots = slotsForOrder(n);
    for (const sticker of stickers) {
        const index = slots.get(keyOf(sticker.pos, sticker.normal));
        if (index !== undefined) out[index] = sticker.color;
    }
    return out.join("");
}

// 顺时针（从该面外侧看）90° 的轴、层和旋转角。
const FACE_MOVES = {
    U: { axis: "y", sign: 1, angle: -90 },
    D: { axis: "y", sign: -1, angle: 90 },
    R: { axis: "x", sign: 1, angle: -90 },
    L: { axis: "x", sign: -1, angle: 90 },
    F: { axis: "z", sign: 1, angle: -90 },
    B: { axis: "z", sign: -1, angle: 90 },
};

const SLICE_MOVES = {
    M: { axis: "x", angle: 90 },
    E: { axis: "y", angle: 90 },
    S: { axis: "z", angle: -90 },
};

const ROTATION_MOVES = {
    x: { axis: "x", angle: -90 },
    y: { axis: "y", angle: -90 },
    z: { axis: "z", angle: -90 },
};

function allLayerCoords(n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(2 * i - (n - 1));
    return out;
}

function innerLayerCoords(n) {
    const out = [];
    for (let i = 1; i < n - 1; i++) out.push(2 * i - (n - 1));
    return out;
}

// 解析一步转动：面转 / 宽层 / 内层 / 中层 / 整体旋转。
// 支持 2R、3Rw、Rw、u、M、m、x 等记法。
function parseMove(token, n) {
    // 数据里偶见 [U] / [U2] 这种标记，它是注释/抵消提示，不参与实际转动。
    const t = String(token || "");
    if (/^\[.*\]$/.test(t)) return null;
    const m = t.match(/^(\d*)([UDLRFBudlrfbMESmesxyz])(w?)(\d*)(')?$/);
    if (!m) return null;

    const prefix = m[1];
    const letter = m[2];
    const wideFlag = m[3] === "w";
    const power = m[4] ? Number(m[4]) : 1;
    const prime = m[5] === "'";
    const turns = prime ? (4 - (power % 4)) % 4 : power % 4;
    if (!turns) return { axis: "x", layers: [], angle: 0, turns: 0 };

    if (/[xyz]/.test(letter)) {
        const rotation = ROTATION_MOVES[letter];
        return { ...rotation, layers: allLayerCoords(n), turns };
    }

    if (/[MES]/.test(letter)) {
        const upper = letter.toUpperCase();
        const slice = SLICE_MOVES[upper];
        const isLower = letter !== upper;
        const layers = (isLower || n % 2 === 0) ? innerLayerCoords(n) : [0];
        return { ...slice, layers, turns };
    }

    const face = letter.toUpperCase();
    const move = FACE_MOVES[face];
    if (!move) return null;

    const lowerCaseFace = /[udlrfb]/.test(letter);
    const wide = wideFlag || lowerCaseFace;
    const start = prefix ? Number(prefix) : 1;
    const count = wide ? (prefix ? Number(prefix) : 2) : 1;
    if (start < 1 || start + count - 1 > n) return null;

    const layers = [];
    for (let i = 0; i < count; i++) {
        layers.push(move.sign * (n + 1 - 2 * (start + i)));
    }
    return { axis: move.axis, layers, angle: move.angle, turns };
}

function applyMoveToStickers(stickers, move) {
    if (!move || !move.turns) return;
    const coordIndex = move.axis === "x" ? 0 : move.axis === "y" ? 1 : 2;
    for (let i = 0; i < move.turns; i++) {
        for (const sticker of stickers) {
            if (move.layers.indexOf(sticker.pos[coordIndex]) === -1) continue;
            sticker.pos = rotateVec(sticker.pos, move.axis, move.angle);
            sticker.normal = rotateVec(sticker.normal, move.axis, move.angle);
        }
    }
}

function applyAlg(alg, facelets, n) {
    const stickers = stickersFromFacelets(facelets, n);
    for (const token of String(alg || "").trim().split(/\s+/)) {
        if (!token) continue;
        const move = parseMove(token, n);
        if (move) applyMoveToStickers(stickers, move);
    }
    return stickersToFacelets(stickers, n);
}

// 从某个 facelets 状态开始执行 alg，返回执行后的 facelets。
// 阶数由输入长度自动识别；默认 3×3。
export function applyAlgToFacelets(alg, facelets = SOLVED_FACELETS) {
    const n = orderFromFacelets(facelets) || 3;
    const fd = n === 3 ? String(facelets || SOLVED_FACELETS).padEnd(54, "o") : facelets;
    return applyAlg(alg, fd, n);
}

// 按公式库项目（2x2 … 7x7）计算 alg 执行后的 facelets。
export function applyAlgToFaceletsForPuzzle(puzzleKey, alg) {
    const n = ORDER_BY_PUZZLE[puzzleKey];
    if (!n) return "";
    return applyAlg(alg, solvedFacelets(n), n);
}

function lowerRowsSolved(fd, def, n) {
    const reference = fd[def.base + n];
    for (let r = 1; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (fd[def.base + r * n + c] !== reference) return false;
        }
    }
    return true;
}

// 只有顶面需要还原、下层完全没动：D 面整体同色，R/F/L/B 的下 N-1 行同色。
export function isTopLayerOnly(facelets) {
    const fd = String(facelets || "");
    const n = orderFromFacelets(fd);
    if (!n) return false;
    if (fd.indexOf("o") !== -1) return false;

    const defs = faceDefs(n);
    const d = defs[3];
    for (let i = 0; i < n * n; i++) {
        if (fd[d.base + i] !== fd[d.base]) return false;
    }
    return lowerRowsSolved(fd, defs[1], n)
        && lowerRowsSolved(fd, defs[2], n)
        && lowerRowsSolved(fd, defs[4], n)
        && lowerRowsSolved(fd, defs[5], n);
}

function colorOf(fd, index) {
    const key = fd[index];
    return COLORS[key] ? COLORS[key] : COLORS.o;
}

const SEPARATOR_COLOR = "#111111";
const FLAT_SEPARATOR_COLOR = "#000000";

function separatorWidth(cell) {
    return Math.max(0.2, cell * 0.0275);
}

// ---- 2D 平面：顶面 N×N + 周围一圈 ----
function flatTopSVG(fd, size, n) {
    const cell = 100 / (n + 2);
    const stroke = separatorWidth(cell);
    const separator = `stroke="${FLAT_SEPARATOR_COLOR}" stroke-width="${stroke.toFixed(2)}" stroke-linecap="round"`;
    const x = (col) => col * cell;
    const y = (row) => row * cell;
    const layout = new Map();
    const add = (col, row, index) => layout.set(`${row},${col}`, { col, row, index });

    // 上（B 面的顶行，从右往左）
    for (let c = n - 1, col = 1; c >= 0; c--, col++) add(col, 0, 5 * n * n + c);
    // 左（L 面的顶行，从后往前）
    for (let c = 0; c < n; c++) add(0, 1 + c, 4 * n * n + c);
    // 顶面
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) add(1 + c, 1 + r, r * n + c);
    }
    // 右（R 面的顶行，从后往前）
    for (let c = n - 1, row = 1; c >= 0; c--, row++) add(n + 1, row, n * n + c);
    // 下（F 面的顶行，从左往右）
    for (let c = 0; c < n; c++) add(1 + c, n + 1, 2 * n * n + c);

    const cells = [];
    const lines = [];
    const addLine = (x1, y1, x2, y2) => {
        lines.push(`<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}"`
            + ` x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" ${separator}/>`);
    };
    layout.forEach(({ col, row, index }) => {
        const x0 = x(col);
        const y0 = y(row);
        const x1 = x0 + cell;
        const y1 = y0 + cell;
        cells.push(`<rect x="${x0.toFixed(2)}" y="${y0.toFixed(2)}"`
            + ` width="${cell.toFixed(2)}" height="${cell.toFixed(2)}"`
            + ` fill="${colorOf(fd, index)}"/>`);
        // 格子之间的分割线。
        if (layout.has(`${row},${col + 1}`)) addLine(x1, y0, x1, y1);
        if (layout.has(`${row + 1},${col}`)) addLine(x0, y1, x1, y1);
        // 四周外轮廓线。
        if (!layout.has(`${row - 1},${col}`)) addLine(x0, y0, x1, y0);
        if (!layout.has(`${row + 1},${col}`)) addLine(x0, y1, x1, y1);
        if (!layout.has(`${row},${col - 1}`)) addLine(x0, y0, x0, y1);
        if (!layout.has(`${row},${col + 1}`)) addLine(x1, y0, x1, y1);
    });

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" style="overflow:visible" role="img" aria-label="LSLL 顶面状态">`
        + cells.join("")
        + lines.join("")
        + `</svg>`;
}

// ---- 3D 折叠：把 U/F/R 三个面按等距投影折起来 ----
const SCALE = 50;
const COS30 = Math.sqrt(3) / 2;
const SIN30 = 0.5;
const CX = 50;
const CY = 50;
const TOP = [CX, CY - SCALE];
const RIGHT = [CX + COS30 * SCALE, CY - SIN30 * SCALE];
const FRONT = [CX, CY];
const LEFT = [CX - COS30 * SCALE, CY - SIN30 * SCALE];
const LEFT_BOTTOM = [CX - COS30 * SCALE, CY + SIN30 * SCALE];
const FRONT_BOTTOM = [CX, CY + SCALE];
const RIGHT_BOTTOM = [CX + COS30 * SCALE, CY + SIN30 * SCALE];

function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function bilinear(a, b, c, d, u, v) {
    return mix(mix(a, b, u), mix(d, c, u), v);
}

const FACES = {
    // U：行 0 是后边，列 0 是左边。
    U: (u, v) => bilinear(TOP, RIGHT, FRONT, LEFT, u, v),
    // F：行 0 是上边，列 0 是左边。
    F: (u, v) => bilinear(LEFT, FRONT, FRONT_BOTTOM, LEFT_BOTTOM, u, v),
    // R：行 0 是上边，列 0 是左边（与 F 共用的前棱）。
    R: (u, v) => bilinear(FRONT, RIGHT, RIGHT_BOTTOM, FRONT_BOTTOM, u, v),
};

function stickerPolygon(face, row, col, fd, index, n) {
    const u0 = col / n;
    const u1 = (col + 1) / n;
    const v0 = row / n;
    const v1 = (row + 1) / n;
    const points = [face(u0, v0), face(u1, v0), face(u1, v1), face(u0, v1)]
        .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
        .join(" ");
    return `<polygon points="${points}" fill="${colorOf(fd, index)}"/>`;
}

function foldedCubeSVG(fd, size, n) {
    const cells = [];
    for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
            cells.push(stickerPolygon(FACES.U, row, col, fd, row * n + col, n));
        }
    }
    for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
            cells.push(stickerPolygon(FACES.F, row, col, fd, 2 * n * n + row * n + col, n));
        }
    }
    for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
            cells.push(stickerPolygon(FACES.R, row, col, fd, n * n + row * n + col, n));
        }
    }

    // 面内格子分隔线、面与面折线，以及最外层轮廓。
    const lines = [];
    const stroke = 0.55 * (3 / n);
    const separator = `stroke="${SEPARATOR_COLOR}" stroke-width="${stroke.toFixed(2)}" stroke-linecap="round"`;
    const addLine = (a, b) => {
        lines.push(`<line x1="${a[0].toFixed(2)}" y1="${a[1].toFixed(2)}"`
            + ` x2="${b[0].toFixed(2)}" y2="${b[1].toFixed(2)}" ${separator}/>`);
    };
    for (const face of [FACES.U, FACES.F, FACES.R]) {
        for (let i = 1; i < n; i++) {
            addLine(face(i / n, 0), face(i / n, 1));
            addLine(face(0, i / n), face(1, i / n));
        }
    }
    addLine(LEFT, FRONT);
    addLine(FRONT, RIGHT);
    addLine(FRONT, FRONT_BOTTOM);

    const outline = [TOP, RIGHT, RIGHT_BOTTOM, FRONT_BOTTOM, LEFT_BOTTOM, LEFT]
        .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
        .join(" ");

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" style="overflow:visible" role="img" aria-label="LSLL 立体状态">`
        + cells.join("")
        + lines.join("")
        + `<polygon points="${outline}" fill="none" stroke="${SEPARATOR_COLOR}" stroke-width="${stroke.toFixed(2)}" stroke-linejoin="round"/>`
        + `</svg>`;
}

// 传入 facelets，按状态自动选择平面或 3D；阶数由长度自动识别。
export function cubeThumbSVG(facelets, size = 96) {
    let fd = String(facelets || "");
    let n = orderFromFacelets(fd);
    if (!n) {
        n = 3;
        fd = fd.padEnd(54, "o");
    }
    if (isTopLayerOnly(fd)) return flatTopSVG(fd, size, n);
    return foldedCubeSVG(fd, size, n);
}
