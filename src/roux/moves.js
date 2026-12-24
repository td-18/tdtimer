// 桥式（Roux）记号与 27 个基础动作
//
// 现有 cubie.js 只认识 18 个面转动作；桥式解法还会用到 M / E / S、宽层和转体。
// 这里把宽层与转体展开成 27 个基础动作（18 面转 + 9 个中层动作），供桥式阶段判定、
// 解法分段和逐槽求解复用，不改动原二阶段求解器的坐标与动作表。
//
// 步数口径：
// - STM：面转 / 中层 / 宽层各算 1 步，转体（x / y / z）不算步数。
// - expanded：展开成 27 个基础动作后的动作数，只用于复核与展示。

import { CubieCube, MOVE_NAMES, getMoveCubes, multiply } from "../scramble/wca/puzzles/333/cubie.js";

const FACE_ORDER = Object.freeze(["U", "R", "F", "D", "L", "B"]);
const SLICE_ORDER = Object.freeze(["M", "E", "S"]);

export const ROUX_MOVE_NAMES = Object.freeze([
    ...MOVE_NAMES,
    "M", "M2", "M'",
    "E", "E2", "E'",
    "S", "S2", "S'",
]);

export const ROUX_FACE_MOVES = Object.freeze(Array.from({ length: 18 }, (_, index) => index));

// 公式表用的紧凑单字符编码：每个基础动作对应一个字符（下标即动作下标）。
export const ROUX_COMPACT_MOVE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZa";

export function encodeRouxCompactMoves(moves) {
    let out = "";
    for (const move of moves || []) {
        assertMoveIndex(move);
        out += ROUX_COMPACT_MOVE_ALPHABET[move];
    }
    return out;
}

export function decodeRouxCompactMoves(text) {
    const out = [];
    for (const char of String(text || "")) {
        const move = ROUX_COMPACT_MOVE_ALPHABET.indexOf(char);
        if (move < 0 || move >= ROUX_MOVE_NAMES.length) {
            throw new Error(`非法紧凑动作字符: ${char}`);
        }
        out.push(move);
    }
    return out;
}

// 中层动作与 cubeThumb 的贴纸模拟保持同一方向；块模型只跟踪角块与棱块。
const SLICE_DEFS = Object.freeze({
    M: Object.freeze({
        ep: Object.freeze([0, 3, 2, 7, 4, 1, 6, 5, 8, 9, 10, 11]),
        eo: Object.freeze([0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0]),
    }),
    E: Object.freeze({
        ep: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 8]),
        eo: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]),
    }),
    S: Object.freeze({
        ep: Object.freeze([2, 1, 6, 3, 0, 5, 4, 7, 8, 9, 10, 11]),
        eo: Object.freeze([1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0]),
    }),
});

// 宽层 / 转体的展开规则；符号 -1 表示反向。
const WIDE_EXPANSIONS = Object.freeze({
    R: Object.freeze({ slice: "M", dir: -1 }), // r = R M'
    L: Object.freeze({ slice: "M", dir: 1 }),  // l = L M
    U: Object.freeze({ slice: "E", dir: -1 }), // u = U E'
    D: Object.freeze({ slice: "E", dir: 1 }),  // d = D E
    F: Object.freeze({ slice: "S", dir: 1 }),  // f = F S
    B: Object.freeze({ slice: "S", dir: -1 }), // b = B S'
});

const ROTATION_COMPONENTS = Object.freeze({
    x: Object.freeze([["R", 1], ["M", -1], ["L", -1]]),
    y: Object.freeze([["U", 1], ["E", -1], ["D", -1]]),
    z: Object.freeze([["F", 1], ["S", 1], ["B", -1]]),
});

let ROUX_MOVE_CUBES = null;

function cubeFromSlice(def) {
    const cube = new CubieCube();
    cube.ep = [...def.ep];
    cube.eo = [...def.eo];
    return cube;
}

function multiplyCubes(a, b) {
    return multiply(a, b, new CubieCube());
}

export function getRouxMoveCubes() {
    if (ROUX_MOVE_CUBES) return ROUX_MOVE_CUBES;
    const cubes = getMoveCubes().map((cube) => cube.clone());
    for (const name of SLICE_ORDER) {
        const base = cubeFromSlice(SLICE_DEFS[name]);
        const square = multiplyCubes(base, base);
        const cube = multiplyCubes(square, base);
        cubes.push(base, square, cube);
    }
    ROUX_MOVE_CUBES = cubes;
    return ROUX_MOVE_CUBES;
}

function assertMoveIndex(move) {
    if (!Number.isInteger(move) || move < 0 || move >= ROUX_MOVE_NAMES.length) {
        throw new Error(`非法桥式动作下标: ${move}`);
    }
}

export function applyRouxMoves(cube, moves) {
    const cubes = getRouxMoveCubes();
    let current = cube.clone();
    let next = new CubieCube();
    for (const move of moves || []) {
        assertMoveIndex(move);
        multiply(current, cubes[move], next);
        const swap = current;
        current = next;
        next = swap;
    }
    return current;
}

// 合并相邻同组动作，返回等价且尽量短的动作序列。
export function simplifyRouxMoves(moves) {
    let current = moves.slice();
    for (let pass = 0; pass < 8; pass += 1) {
        const out = [];
        let pendingGroup = -1;
        let pendingPower = 0;
        const flush = () => {
            if (pendingGroup < 0) return;
            const power = pendingPower % 4;
            if (power !== 0) {
                out.push(pendingGroup * 3 + (power === 1 ? 0 : power === 2 ? 1 : 2));
            }
            pendingGroup = -1;
            pendingPower = 0;
        };
        for (const move of current) {
            assertMoveIndex(move);
            const group = Math.floor(move / 3);
            const power = (move % 3) + 1;
            if (pendingGroup === group) {
                pendingPower = (pendingPower + power) % 4;
                if (pendingPower === 0) {
                    pendingGroup = -1;
                    pendingPower = 0;
                }
            } else {
                flush();
                pendingGroup = group;
                pendingPower = power;
            }
        }
        flush();
        if (out.length === current.length) return out;
        current = out;
    }
    return current;
}

export function formatRouxMoves(moves) {
    return (moves || []).map((move) => {
        assertMoveIndex(move);
        return ROUX_MOVE_NAMES[move];
    }).join(" ");
}

function groupIndex(letter) {
    const face = FACE_ORDER.indexOf(letter);
    if (face >= 0) return face;
    const slice = SLICE_ORDER.indexOf(letter);
    if (slice >= 0) return 6 + slice;
    throw new Error(`未知动作字母: ${letter}`);
}

function moveFromTurns(group, turns) {
    const normalized = ((turns % 4) + 4) % 4;
    if (normalized === 0) return null;
    return group * 3 + (normalized === 1 ? 0 : normalized === 2 ? 1 : 2);
}

function parseRouxToken(raw) {
    const match = raw.match(/^(\d*)([UDLRFBudlrfbMESmesxyz])(w?)(\d*)(')?$/);
    if (!match) throw new Error(`无法识别的桥式记号: ${raw}`);

    const [, prefix, letter, wideFlag, powerText, prime] = match;
    const power = powerText ? Number(powerText) : 1;
    if (!Number.isFinite(power) || power <= 0) throw new Error(`无法识别的桥式记号: ${raw}`);
    const turns = ((power % 4) * (prime ? 3 : 1)) % 4;

    if (/[xyz]/.test(letter)) {
        if (prefix || wideFlag) throw new Error(`无法识别的桥式记号: ${raw}`);
        const expanded = [];
        for (const [component, dir] of ROTATION_COMPONENTS[letter]) {
            const move = moveFromTurns(groupIndex(component), turns * dir);
            if (move !== null) expanded.push(move);
        }
        return { raw, kind: "rotation", stm: 0, expanded };
    }

    const isLowerFace = /[udlrfb]/.test(letter);
    const upper = letter.toUpperCase();
    const wide = wideFlag === "w" || isLowerFace;

    if (/[MES]/.test(letter)) {
        if (prefix || wideFlag || isLowerFace) throw new Error(`无法识别的桥式记号: ${raw}`);
        const move = moveFromTurns(groupIndex(upper), turns);
        return {
            raw,
            kind: "slice",
            stm: move === null ? 0 : 1,
            expanded: move === null ? [] : [move],
        };
    }

    if (wide) {
        const width = prefix ? Number(prefix) : 2;
        if (width !== 2) throw new Error(`只支持两层宽转: ${raw}`);
        const faceMove = moveFromTurns(groupIndex(upper), turns);
        const rule = WIDE_EXPANSIONS[upper];
        const sliceMove = moveFromTurns(groupIndex(rule.slice), turns * rule.dir);
        const expanded = [];
        if (faceMove !== null) expanded.push(faceMove);
        if (sliceMove !== null) expanded.push(sliceMove);
        return { raw, kind: "wide", stm: expanded.length ? 1 : 0, expanded };
    }

    if (prefix) throw new Error(`无法识别的桥式记号: ${raw}`);
    const move = moveFromTurns(groupIndex(upper), turns);
    return {
        raw,
        kind: "face",
        stm: move === null ? 0 : 1,
        expanded: move === null ? [] : [move],
    };
}

// 解析桥式解法记法：支持 18 面转、M / E / S、宽层、x / y / z 转体与 [...] 注释。
export function parseRouxAlg(text) {
    const source = String(text ?? "").trim();
    const tokens = [];
    const moves = [];
    if (!source) {
        return { source: "", tokens, moves, stm: 0, rotations: 0, tokenCount: 0 };
    }
    for (const raw of source.split(/\s+/)) {
        if (!raw) continue;
        if (/^\[.*\]$/.test(raw)) continue;
        const token = parseRouxToken(raw);
        tokens.push(token);
        for (const move of token.expanded) moves.push(move);
    }
    return {
        source,
        tokens,
        moves,
        stm: tokens.reduce((sum, token) => sum + token.stm, 0),
        rotations: tokens.filter((token) => token.kind === "rotation").length,
        tokenCount: tokens.length,
    };
}
