// LSLL 状态缩略图：统一使用平面色块配色。
//
// 规则：
// - 只有顶面（以及顶面周围一圈）需要还原、底层完全不动时，画成 2D 平面十字：
//   顶面 3x3 + 四周各 3 格。
// - 其余情况把 U/F/R 三个面按等距投影折成 3D 小立方体，颜色和平面图一致，
//   不做额外的明暗/高光设计。
//
// 同时提供轻量 3x3 贴纸模拟器，供公式状态缩略图从 alg 直接算出 54 位 facelets。

const COLORS = {
    u: "#FFFF00",
    r: "#FF0000",
    f: "#33CC33",
    d: "#FFFFFF",
    l: "#FFA500",
    b: "#2266FF",
    o: "#A3ACB8",
};

export const SOLVED_FACELETS =
    "uuuuuuuuu" + "rrrrrrrrr" + "fffffffff" + "ddddddddd" + "lllllllll" + "bbbbbbbbb";

// 每个面的贴纸在 3D 坐标里的位置和法向。
// x: 右 + / 左 -，y: 上 + / 下 -，z: 前 + / 后 -。
const FACE_DEFS = [
    {
        base: 0,
        normal: [0, 1, 0],
        pos: (r, c) => [-1 + c, 1, -1 + r],
    },
    {
        base: 9,
        normal: [1, 0, 0],
        pos: (r, c) => [1, 1 - r, 1 - c],
    },
    {
        base: 18,
        normal: [0, 0, 1],
        pos: (r, c) => [-1 + c, 1 - r, 1],
    },
    {
        base: 27,
        normal: [0, -1, 0],
        pos: (r, c) => [-1 + c, -1, 1 - r],
    },
    {
        base: 36,
        normal: [-1, 0, 0],
        pos: (r, c) => [-1, 1 - r, -1 + c],
    },
    {
        base: 45,
        normal: [0, 0, -1],
        pos: (r, c) => [1 - c, 1 - r, -1],
    },
];

const keyOf = (pos, normal) => pos.join(",") + "|" + normal.join(",");

const SOLVED_SLOT = new Map();
for (const def of FACE_DEFS) {
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            SOLVED_SLOT.set(keyOf(def.pos(r, c), def.normal), def.base + r * 3 + c);
        }
    }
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

// 顺时针（从该面外侧看）90° 的轴、层和旋转角。
const FACE_MOVES = {
    U: { axis: "y", layers: [1], angle: -90 },
    D: { axis: "y", layers: [-1], angle: 90 },
    R: { axis: "x", layers: [1], angle: -90 },
    L: { axis: "x", layers: [-1], angle: 90 },
    F: { axis: "z", layers: [1], angle: -90 },
    B: { axis: "z", layers: [-1], angle: 90 },
};

const WIDE_MOVES = {
    u: { axis: "y", layers: [1, 0], angle: -90 },
    d: { axis: "y", layers: [-1, 0], angle: 90 },
    r: { axis: "x", layers: [1, 0], angle: -90 },
    l: { axis: "x", layers: [-1, 0], angle: 90 },
    f: { axis: "z", layers: [1, 0], angle: -90 },
    b: { axis: "z", layers: [-1, 0], angle: 90 },
};

const SLICE_MOVES = {
    M: { axis: "x", layers: [0], angle: 90 },
    E: { axis: "y", layers: [0], angle: 90 },
    S: { axis: "z", layers: [0], angle: -90 },
};

const ROTATION_MOVES = {
    x: { axis: "x", layers: [-1, 0, 1], angle: -90 },
    y: { axis: "y", layers: [-1, 0, 1], angle: -90 },
    z: { axis: "z", layers: [-1, 0, 1], angle: -90 },
};

function parseMove(token) {
    // 数据里偶见 [U] / [U2] 这种标记，它是注释/抵消提示，不参与实际转动。
    const t = String(token || "");
    if (/^\[.*\]$/.test(t)) return null;
    const m = t.match(/^([UDLRFBudlrfbMESxyz])(w?)([234])?(')?$/);
    if (!m) return null;

    const letter = m[1];
    const wide = m[2] === "w" || /[udlrfb]/.test(letter);
    const power = m[3] ? Number(m[3]) : 1;
    const prime = m[4] === "'";
    const turns = prime ? (4 - (power % 4)) % 4 : power % 4;

    let base;
    if (Object.prototype.hasOwnProperty.call(FACE_MOVES, letter)) {
        base = wide ? WIDE_MOVES[letter.toLowerCase()] : FACE_MOVES[letter];
    } else if (Object.prototype.hasOwnProperty.call(WIDE_MOVES, letter)) {
        base = WIDE_MOVES[letter];
    } else if (Object.prototype.hasOwnProperty.call(SLICE_MOVES, letter)) {
        base = SLICE_MOVES[letter];
    } else if (Object.prototype.hasOwnProperty.call(ROTATION_MOVES, letter)) {
        base = ROTATION_MOVES[letter];
    }
    if (!base) return null;
    return { ...base, turns };
}

function applyMoveToStickers(stickers, move) {
    for (let i = 0; i < move.turns; i++) {
        for (const sticker of stickers) {
            if (move.layers.indexOf(sticker.pos[move.axis === "x" ? 0 : move.axis === "y" ? 1 : 2]) === -1) continue;
            sticker.pos = rotateVec(sticker.pos, move.axis, move.angle);
            sticker.normal = rotateVec(sticker.normal, move.axis, move.angle);
        }
    }
}

function stickersFromFacelets(facelets) {
    const fd = String(facelets || SOLVED_FACELETS).padEnd(54, "o");
    const stickers = [];
    for (const def of FACE_DEFS) {
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                const index = def.base + r * 3 + c;
                stickers.push({
                    color: fd[index],
                    pos: def.pos(r, c),
                    normal: def.normal.slice(),
                });
            }
        }
    }
    return stickers;
}

function stickersToFacelets(stickers) {
    const out = new Array(54).fill("o");
    for (const sticker of stickers) {
        const index = SOLVED_SLOT.get(keyOf(sticker.pos, sticker.normal));
        if (index !== undefined) out[index] = sticker.color;
    }
    return out.join("");
}

// 从某个 facelets 状态开始执行 alg，返回执行后的 54 位 facelets。
export function applyAlgToFacelets(alg, facelets = SOLVED_FACELETS) {
    const stickers = stickersFromFacelets(facelets);
    for (const token of String(alg || "").trim().split(/\s+/)) {
        if (!token) continue;
        const move = parseMove(token);
        if (move) applyMoveToStickers(stickers, move);
    }
    return stickersToFacelets(stickers);
}

function faceCenter(fd, base) {
    return fd[base + 4];
}

function lowerRowsSolved(fd, base) {
    const key = faceCenter(fd, base);
    if (!key || key === "o") return false;
    for (let r = 1; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            if (fd[base + r * 3 + c] !== key) return false;
        }
    }
    return true;
}

// 只有顶面需要还原、底层完全没动：D 面整体同色，R/F/L/B 的下两行同色。
export function isTopLayerOnly(facelets) {
    const fd = String(facelets || "");
    if (fd.length !== 54) return false;
    if (fd.indexOf("o") !== -1) return false;
    for (let i = 27; i < 36; i++) {
        if (fd[i] !== fd[31]) return false;
    }
    return lowerRowsSolved(fd, 9) && lowerRowsSolved(fd, 18)
        && lowerRowsSolved(fd, 36) && lowerRowsSolved(fd, 45);
}

function colorOf(fd, index) {
    const key = fd[index];
    return COLORS[key] ? COLORS[key] : COLORS.o;
}

// ---- 2D 平面：顶面 3x3 + 周围一圈 ----
const SEPARATOR_COLOR = "#111111";
const SEPARATOR_WIDTH = 0.55;
const SEPARATOR = `stroke="${SEPARATOR_COLOR}" stroke-width="${SEPARATOR_WIDTH}" stroke-linecap="round"`;

function flatTopSVG(fd, size) {
    const cell = 20;
    const gap = 0;
    const offset = 0;
    const x = (col) => offset + col * (cell + gap);
    const y = (row) => offset + row * (cell + gap);
    const layout = new Map();
    const add = (col, row, index) => {
        layout.set(`${row},${col}`, { col, row, index });
    };

    // 上（B 面的顶行，从右往左）
    add(1, 0, 47); add(2, 0, 46); add(3, 0, 45);
    // 左（L 面的顶行，从后往前）
    add(0, 1, 36); add(0, 2, 37); add(0, 3, 38);
    // 顶面
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) add(1 + c, 1 + r, r * 3 + c);
    }
    // 右（R 面的顶行，从后往前）
    add(4, 1, 11); add(4, 2, 10); add(4, 3, 9);
    // 下（F 面的顶行，从左往右）
    add(1, 4, 18); add(2, 4, 19); add(3, 4, 20);

    const cells = [];
    const lines = [];
    const addLine = (x1, y1, x2, y2) => {
        lines.push(`<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}"`
            + ` x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" ${SEPARATOR}/>`);
    };
    layout.forEach(({ col, row, index }) => {
        cells.push(`<rect x="${x(col).toFixed(2)}" y="${y(row).toFixed(2)}"`
            + ` width="${cell}" height="${cell}"`
            + ` fill="${colorOf(fd, index)}"/>`);
        const x0 = x(col);
        const y0 = y(row);
        const x1 = x0 + cell;
        const y1 = y0 + cell;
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

function stickerPolygon(face, row, col, fd, index) {
    const u0 = col / 3;
    const u1 = (col + 1) / 3;
    const v0 = row / 3;
    const v1 = (row + 1) / 3;
    const points = [face(u0, v0), face(u1, v0), face(u1, v1), face(u0, v1)]
        .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
        .join(" ");
    return `<polygon points="${points}" fill="${colorOf(fd, index)}"/>`;
}

function foldedCubeSVG(fd, size) {
    const cells = [];
    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
            cells.push(stickerPolygon(FACES.U, row, col, fd, row * 3 + col));
        }
    }
    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
            cells.push(stickerPolygon(FACES.F, row, col, fd, 18 + row * 3 + col));
        }
    }
    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
            cells.push(stickerPolygon(FACES.R, row, col, fd, 9 + row * 3 + col));
        }
    }

    // 面内格子分隔线、面与面折线，以及最外层轮廓。
    const lines = [];
    const addLine = (a, b) => {
        lines.push(`<line x1="${a[0].toFixed(2)}" y1="${a[1].toFixed(2)}"`
            + ` x2="${b[0].toFixed(2)}" y2="${b[1].toFixed(2)}" ${SEPARATOR}/>`);
    };
    for (const face of [FACES.U, FACES.F, FACES.R]) {
        for (let i = 1; i <= 2; i++) {
            addLine(face(i / 3, 0), face(i / 3, 1));
            addLine(face(0, i / 3), face(1, i / 3));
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
        + `<polygon points="${outline}" fill="none" stroke="${SEPARATOR_COLOR}" stroke-width="${SEPARATOR_WIDTH}" stroke-linejoin="round"/>`
        + `</svg>`;
}

// 兼容旧调用：传入 54 位 facelets，按状态自动选择平面或 3D。
export function cubeThumbSVG(facelets, size = 96) {
    const fd = String(facelets || "").padEnd(54, "o");
    if (isTopLayerOnly(fd)) return flatTopSVG(fd, size);
    return foldedCubeSVG(fd, size);
}
