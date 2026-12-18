// 三阶盲拧彳亍编码（黄顶红前）：位置 → 字母、循环编码与练习出题。
//
// 字母表来自常见彳亍编码约定：棱块缓冲 UF、角块缓冲 URF（与 CubeRoot 三盲
// 公式库一致），U 面用黄色、F 面用红色；角块与棱块各自独立使用同一套
// A–Z（去掉 U、V）。这里只处理排列循环，翻角 / 翻棱由单独公式处理。

import { permutationParity } from "../scramble/wca/puzzles/lib/perm.js";

export { permutationParity };
export const FACE_ORDER = Object.freeze(["U", "R", "F", "D", "L", "B"]);

export const FACE_COLORS = Object.freeze({
    U: "#FFD500",
    D: "#FFFFFF",
    F: "#D7263D",
    B: "#FF8A00",
    R: "#009B48",
    L: "#0046AD",
});

export const CORNER_FACELET_MAP = Object.freeze([
    [8, 9, 20],
    [6, 18, 38],
    [0, 36, 47],
    [2, 45, 11],
    [29, 26, 15],
    [27, 44, 24],
    [33, 53, 42],
    [35, 17, 51],
]);

export const EDGE_FACELET_MAP = Object.freeze([
    [5, 10],
    [7, 19],
    [3, 37],
    [1, 46],
    [32, 16],
    [28, 25],
    [30, 43],
    [34, 52],
    [23, 12],
    [21, 41],
    [50, 39],
    [48, 14],
]);

// faces 的顺序与 CORNER_FACELET_MAP / EDGE_FACELET_MAP 一一对应。
export const CORNER_DEFS = Object.freeze([
    { name: "URF", faces: ["U", "R", "F"], letters: { U: "J", R: "K", F: "L" } },
    { name: "UFL", faces: ["U", "F", "L"], letters: { U: "A", F: "B", L: "C" } },
    { name: "ULB", faces: ["U", "L", "B"], letters: { U: "D", L: "E", B: "F" } },
    { name: "UBR", faces: ["U", "B", "R"], letters: { U: "G", B: "H", R: "I" } },
    { name: "DFR", faces: ["D", "R", "F"], letters: { D: "X", R: "Z", F: "Y" } },
    { name: "DLF", faces: ["D", "L", "F"], letters: { D: "W", L: "M", F: "N" } },
    { name: "DBL", faces: ["D", "B", "L"], letters: { D: "O", B: "P", L: "Q" } },
    { name: "DRB", faces: ["D", "R", "B"], letters: { D: "R", R: "S", B: "T" } },
]);

export const EDGE_DEFS = Object.freeze([
    { name: "UR", faces: ["U", "R"], letters: { U: "G", R: "H" } },
    { name: "UF", faces: ["U", "F"], letters: { U: "A", F: "B" } },
    { name: "UL", faces: ["U", "L"], letters: { U: "C", L: "D" } },
    { name: "UB", faces: ["U", "B"], letters: { U: "E", B: "F" } },
    { name: "DR", faces: ["D", "R"], letters: { D: "O", R: "P" } },
    { name: "DF", faces: ["D", "F"], letters: { D: "I", F: "J" } },
    { name: "DL", faces: ["D", "L"], letters: { D: "K", L: "L" } },
    { name: "DB", faces: ["D", "B"], letters: { D: "M", B: "N" } },
    { name: "FR", faces: ["F", "R"], letters: { F: "Q", R: "R" } },
    { name: "FL", faces: ["F", "L"], letters: { F: "S", L: "T" } },
    { name: "BL", faces: ["B", "L"], letters: { B: "W", L: "X" } },
    { name: "BR", faces: ["B", "R"], letters: { B: "Y", R: "Z" } },
]);

export const CORNER_BUFFER_FACELET = CORNER_FACELET_MAP[0][0]; // URF 的 U 面贴纸，字母 J（与 CubeRoot 一致）
export const EDGE_BUFFER_FACELET = EDGE_FACELET_MAP[1][0];

function faceOfFacelet(index) {
    return FACE_ORDER[Math.floor(index / 9)];
}

function buildLetterMap(defs, faceletMap) {
    const letters = new Array(54).fill("");
    const isCorner = new Array(54).fill(false);
    defs.forEach((def, position) => {
        faceletMap[position].forEach((facelet) => {
            letters[facelet] = def.letters[faceOfFacelet(facelet)] || "";
            isCorner[facelet] = true;
        });
    });
    return { letters, isCorner };
}

const cornerMap = buildLetterMap(CORNER_DEFS, CORNER_FACELET_MAP);
const edgeMap = buildLetterMap(EDGE_DEFS, EDGE_FACELET_MAP);

export const CORNER_LETTER_BY_FACELET = Object.freeze(cornerMap.letters);
export const EDGE_LETTER_BY_FACELET = Object.freeze(edgeMap.letters);

const CORNER_FACELETS = new Set(CORNER_FACELET_MAP.flat());
const EDGE_FACELETS = new Set(EDGE_FACELET_MAP.flat());

export function isCornerFacelet(index) {
    return CORNER_FACELETS.has(index);
}

export function isEdgeFacelet(index) {
    return EDGE_FACELETS.has(index);
}

export function createSolvedState() {
    return {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    };
}

function shuffled(items, random) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const value = Number(random());
        const safe = Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
        const j = Math.floor(safe * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function isIdentity(arr) {
    return arr.every((value, index) => value === index);
}

/**
 * 生成只含排列、不含翻角 / 翻棱的合法状态，专门用于编码练习。
 * @param {() => number} [random]
 * @param {{ corners?: boolean, edges?: boolean }} [options]
 *   corners/edges 默认 true；设为 false 时对应块型保持复原（只练另一块型）。
 */
export function randomPermutationState(random = Math.random, options = {}) {
    const wantCorners = options.corners !== false;
    const wantEdges = options.edges !== false;
    for (let attempt = 0; attempt < 40; attempt++) {
        let cp = wantCorners
            ? shuffled([0, 1, 2, 3, 4, 5, 6, 7], random)
            : [0, 1, 2, 3, 4, 5, 6, 7];
        let ep = wantEdges
            ? shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], random)
            : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        if (wantCorners && wantEdges) {
            if (permutationParity(cp) !== permutationParity(ep)) {
                [ep[0], ep[1]] = [ep[1], ep[0]];
            }
        } else if (wantCorners && !wantEdges) {
            // 棱已复原（偶），角也须偶排列，否则整立方不合法。
            if (permutationParity(cp) === 1) [cp[0], cp[1]] = [cp[1], cp[0]];
        } else if (!wantCorners && wantEdges) {
            if (permutationParity(ep) === 1) [ep[0], ep[1]] = [ep[1], ep[0]];
        }
        if (isIdentity(cp) && isIdentity(ep)) continue;
        if (wantCorners && isIdentity(cp)) continue;
        if (wantEdges && isIdentity(ep)) continue;
        return {
            cp,
            co: [0, 0, 0, 0, 0, 0, 0, 0],
            ep,
            eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        };
    }
    return createSolvedState();
}

// Kociemba 面片顺序：U R F D L B，每面 9 格。
export function cubieToFacelets(state) {
    const facelets = new Array(54);
    for (let i = 0; i < 54; i++) facelets[i] = FACE_ORDER[Math.floor(i / 9)];
    for (let i = 0; i < 8; i++) {
        for (let k = 0; k < 3; k++) {
            const slot = CORNER_FACELET_MAP[i][(k + (state.co[i] || 0)) % 3];
            facelets[slot] = faceOfFacelet(CORNER_FACELET_MAP[state.cp[i]][k]);
        }
    }
    for (let i = 0; i < 12; i++) {
        for (let k = 0; k < 2; k++) {
            const slot = EDGE_FACELET_MAP[i][(k + (state.eo[i] || 0)) % 2];
            facelets[slot] = faceOfFacelet(EDGE_FACELET_MAP[state.ep[i]][k]);
        }
    }
    return facelets.join("");
}

// 只对 co / eo 全为 0 的状态使用：每个块只跟踪 U / D 面那一张贴纸，
// 与标准三循环编码一致，避免把同一块的其他贴纸重复编码。
function traceCycles(faceletMap, pieces, letters, buffer) {
    const slots = faceletMap.map((facelets) => facelets[0]);
    const next = new Map();
    slots.forEach((slot, position) => {
        next.set(slot, faceletMap[pieces[position]][0]);
    });

    const visited = new Set();
    const cycles = [];

    function trace(start, includeStart) {
        const sequence = [];
        if (includeStart) sequence.push(letters[start]);
        visited.add(start);
        let current = start;
        let target = next.get(current);
        while (target !== undefined && target !== start) {
            if (visited.has(target)) break;
            sequence.push(letters[target]);
            visited.add(target);
            current = target;
            target = next.get(current);
        }
        return sequence;
    }

    if (next.get(buffer) !== buffer) {
        const sequence = trace(buffer, false);
        if (sequence.length) cycles.push(sequence);
    }

    slots.forEach((slot) => {
        if (visited.has(slot) || next.get(slot) === slot) return;
        const sequence = trace(slot, true);
        if (sequence.length) cycles.push(sequence);
    });

    return cycles;
}

export function computeMemo(state) {
    if (!state || !Array.isArray(state.cp) || !Array.isArray(state.ep)) {
        throw new Error("computeMemo 需要完整的块状态");
    }
    const cornerCycles = traceCycles(
        CORNER_FACELET_MAP,
        state.cp,
        CORNER_LETTER_BY_FACELET,
        CORNER_BUFFER_FACELET
    );
    const edgeCycles = traceCycles(
        EDGE_FACELET_MAP,
        state.ep,
        EDGE_LETTER_BY_FACELET,
        EDGE_BUFFER_FACELET
    );

    return {
        corner: {
            cycles: cornerCycles,
            letters: cornerCycles.map((cycle) => cycle.join("")).join(""),
        },
        edge: {
            cycles: edgeCycles,
            letters: edgeCycles.map((cycle) => cycle.join("")).join(""),
        },
        parity: permutationParity(state.cp) === 1,
    };
}

export function normalizeSequence(text) {
    return String(text || "").toUpperCase().replace(/[^A-Z]/g, "");
}

export function formatCycles(cycles) {
    return cycles.map((cycle) => cycle.join("")).join(" ");
}
