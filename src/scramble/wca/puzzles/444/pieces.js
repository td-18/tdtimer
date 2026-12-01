// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 块坐标模型（小型化第二步）。
//
// 角块沿用 333 的编号和朝向约定，直接复用 puzzles/333/cubie.js 的动作表；
// 棱翼和中心块由 model.js 的贴纸模型生成置换表。
//
// 状态：
//   cp[8] / co[8]    角块排列 / 朝向
//   wp[24] / wo[24]  棱翼排列 / 朝向
//   ct[24]           中心块颜色

import {
    FACE_GEOMETRY,
    MOVE_COUNT,
    MOVE_NAMES,
    applyMove as applyFaceletMove,
} from "./model.js";
import { getMoveCubes } from "../333/cubie.js";

export const CORNER_COUNT = 8;
export const WING_COUNT = 24;
export const CENTER_COUNT = 24;

const FACE_COUNT = 6;
const FACE_SIZE = 4;
const STICKERS_PER_FACE = FACE_SIZE * FACE_SIZE;

// 与 333 的角块顺序一致：URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB。
// 每个角块的三张贴纸按 U/D + 两个侧面排列。
const CORNER_FACELETS = Object.freeze([
    Object.freeze([15, 16, 35]),
    Object.freeze([12, 32, 67]),
    Object.freeze([0, 64, 83]),
    Object.freeze([3, 80, 19]),
    Object.freeze([51, 47, 28]),
    Object.freeze([48, 79, 44]),
    Object.freeze([60, 95, 76]),
    Object.freeze([63, 31, 92]),
]);

function faceletColor(index) {
    return Math.floor(index / STICKERS_PER_FACE);
}

function groupByPosition() {
    const groups = new Map();
    for (let index = 0; index < FACE_GEOMETRY.length; index++) {
        const geometry = FACE_GEOMETRY[index];
        const key = geometry.position.join(",");
        let group = groups.get(key);
        if (!group) {
            group = { position: geometry.position, stickers: [] };
            groups.set(key, group);
        }
        group.stickers.push({ index, offset: group.stickers.length });
    }
    return [...groups.values()];
}

const ALL_GROUPS = groupByPosition();
const WING_GROUPS = ALL_GROUPS.filter((group) => group.stickers.length === 2);
const CENTER_GROUPS = ALL_GROUPS.filter((group) => group.stickers.length === 1);

if (WING_GROUPS.length !== WING_COUNT || CENTER_GROUPS.length !== CENTER_COUNT) {
    throw new Error("4x4 块分组数量不正确");
}

// 同一对颜色的两个棱翼需要相反的有向颜色顺序，才能唯一标识 24 个块。
const WING_PAIRS = new Map();
for (const group of WING_GROUPS) {
    const colors = group.stickers.map((sticker) => faceletColor(sticker.index));
    group.colors = colors;
    const key = colors.slice().sort((a, b) => a - b).join(",");
    if (!WING_PAIRS.has(key)) WING_PAIRS.set(key, []);
    WING_PAIRS.get(key).push(group);
}

for (const groups of WING_PAIRS.values()) {
    if (groups.length !== 2) throw new Error("4x4 棱翼颜色对数量不正确");
    if (groups[0].colors.join(",") === groups[1].colors.join(",")) {
        // 交换第二个棱翼的两张贴纸，得到相反的有向颜色顺序。
        groups[1].stickers.reverse();
        groups[1].colors.reverse();
    }
}

const WING_SLOT_FACELETS = [];
const WING_COLORS = [];
const WING_ORDER_INDEX = new Map();

WING_GROUPS.forEach((group, slot) => {
    const facelets = group.stickers.map((sticker) => sticker.index);
    const colors = group.stickers.map((sticker) => faceletColor(sticker.index));
    WING_SLOT_FACELETS.push(facelets);
    WING_COLORS.push(colors);
    WING_ORDER_INDEX.set(colors.join(","), slot);
});

if (WING_ORDER_INDEX.size !== WING_COUNT) {
    throw new Error("4x4 棱翼有向颜色对不唯一");
}

const CENTER_SLOT_FACELETS = [];
const CENTER_COLORS = [];

for (const group of CENTER_GROUPS) {
    const facelet = group.stickers[0].index;
    CENTER_SLOT_FACELETS.push(facelet);
    CENTER_COLORS.push(faceletColor(facelet));
}

const CORNER_COLORS = CORNER_FACELETS.map((facelets) =>
    facelets.map((facelet) => faceletColor(facelet))
);
const CORNER_KEY_INDEX = new Map();
CORNER_COLORS.forEach((colors, piece) => CORNER_KEY_INDEX.set(colors.join(","), piece));

// 角块动作：直接复用 333 的角块表。宽层动作对角块的影响与外层相同。
const CORNER_SRC = new Uint8Array(MOVE_COUNT * CORNER_COUNT);
const CORNER_ORI = new Uint8Array(MOVE_COUNT * CORNER_COUNT);
const MOVE_CUBES = getMoveCubes();

for (let move = 0; move < MOVE_COUNT; move++) {
    const cube = MOVE_CUBES[move % 18];
    for (let slot = 0; slot < CORNER_COUNT; slot++) {
        CORNER_SRC[move * CORNER_COUNT + slot] = cube.cp[slot];
        CORNER_ORI[move * CORNER_COUNT + slot] = cube.co[slot];
    }
}

// 棱翼和中心块动作用“贴纸标签”生成：每个贴纸先记住自己的块编号，
// 动作后看目标槽位拿到哪个块，就能得到置换和朝向。
const STICKER_PIECE = new Uint8Array(96);
const STICKER_OFFSET = new Uint8Array(96);

WING_GROUPS.forEach((group, slot) => {
    group.stickers.forEach((sticker, offset) => {
        STICKER_PIECE[sticker.index] = slot;
        STICKER_OFFSET[sticker.index] = offset;
    });
});

CENTER_GROUPS.forEach((group, slot) => {
    STICKER_PIECE[group.stickers[0].index] = slot;
    STICKER_OFFSET[group.stickers[0].index] = 0;
});

const STICKER_LABELS = new Uint8Array(96);
for (let index = 0; index < 96; index++) STICKER_LABELS[index] = index;

const WING_SRC = new Uint8Array(MOVE_COUNT * WING_COUNT);
const WING_ORI = new Uint8Array(MOVE_COUNT * WING_COUNT);
const CENTER_SRC = new Uint8Array(MOVE_COUNT * CENTER_COUNT);

for (let move = 0; move < MOVE_COUNT; move++) {
    const moved = applyFaceletMove(STICKER_LABELS, move);

    for (let slot = 0; slot < WING_COUNT; slot++) {
        const facelets = WING_SLOT_FACELETS[slot];
        const first = moved[facelets[0]];
        const second = moved[facelets[1]];
        if (STICKER_PIECE[first] !== STICKER_PIECE[second]) {
            throw new Error(`4x4 棱翼动作拆块: ${MOVE_NAMES[move]} slot ${slot}`);
        }
        const orientation =
            STICKER_OFFSET[first] === 0 ? 0 : STICKER_OFFSET[second] === 0 ? 1 : -1;
        if (orientation < 0) throw new Error("4x4 棱翼朝向生成失败");
        WING_SRC[move * WING_COUNT + slot] = STICKER_PIECE[first];
        WING_ORI[move * WING_COUNT + slot] = orientation;
    }

    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        const label = moved[CENTER_SLOT_FACELETS[slot]];
        CENTER_SRC[move * CENTER_COUNT + slot] = STICKER_PIECE[label];
    }
}

function copyState(state) {
    return {
        cp: state.cp.slice(),
        co: state.co.slice(),
        wp: state.wp.slice(),
        wo: state.wo.slice(),
        ct: state.ct.slice(),
    };
}

export function createSolvedPieces() {
    const cp = new Uint8Array(CORNER_COUNT);
    const co = new Uint8Array(CORNER_COUNT);
    const wp = new Uint8Array(WING_COUNT);
    const wo = new Uint8Array(WING_COUNT);
    const ct = new Uint8Array(CENTER_COUNT);

    for (let index = 0; index < CORNER_COUNT; index++) cp[index] = index;
    for (let index = 0; index < WING_COUNT; index++) wp[index] = index;
    for (let index = 0; index < CENTER_COUNT; index++) ct[index] = CENTER_COLORS[index];

    return { cp, co, wp, wo, ct };
}

export function applyMove(state, moveIndex) {
    if (!Number.isInteger(moveIndex) || moveIndex < 0 || moveIndex >= MOVE_COUNT) {
        throw new RangeError(`非法动作下标: ${moveIndex}`);
    }

    const out = {
        cp: new Uint8Array(CORNER_COUNT),
        co: new Uint8Array(CORNER_COUNT),
        wp: new Uint8Array(WING_COUNT),
        wo: new Uint8Array(WING_COUNT),
        ct: new Uint8Array(CENTER_COUNT),
    };

    const cornerOffset = moveIndex * CORNER_COUNT;
    for (let slot = 0; slot < CORNER_COUNT; slot++) {
        const src = CORNER_SRC[cornerOffset + slot];
        out.cp[slot] = state.cp[src];
        out.co[slot] = (state.co[src] + CORNER_ORI[cornerOffset + slot]) % 3;
    }

    const wingOffset = moveIndex * WING_COUNT;
    for (let slot = 0; slot < WING_COUNT; slot++) {
        const src = WING_SRC[wingOffset + slot];
        out.wp[slot] = state.wp[src];
        out.wo[slot] = state.wo[src] ^ WING_ORI[wingOffset + slot];
    }

    const centerOffset = moveIndex * CENTER_COUNT;
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        out.ct[slot] = state.ct[CENTER_SRC[centerOffset + slot]];
    }

    return out;
}

export function applyMoves(state, moves) {
    let current = state;
    for (const moveIndex of moves) current = applyMove(current, moveIndex);
    return current;
}

export function invertMove(moveIndex) {
    const base = moveIndex % 3;
    return moveIndex - base + (base === 0 ? 2 : base === 2 ? 0 : 1);
}

export function isSolvedPieces(state) {
    for (let slot = 0; slot < CORNER_COUNT; slot++) {
        if (state.cp[slot] !== slot || state.co[slot] !== 0) return false;
    }
    for (let slot = 0; slot < WING_COUNT; slot++) {
        if (state.wp[slot] !== slot || state.wo[slot] !== 0) return false;
    }
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        if (state.ct[slot] !== CENTER_COLORS[slot]) return false;
    }
    return true;
}

export function piecesToFacelets(state) {
    const facelets = new Uint8Array(96);

    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        facelets[CENTER_SLOT_FACELETS[slot]] = state.ct[slot];
    }

    for (let slot = 0; slot < WING_COUNT; slot++) {
        const faceletsOfSlot = WING_SLOT_FACELETS[slot];
        const colors = WING_COLORS[state.wp[slot]];
        if (!colors) throw new Error(`非法棱翼编号: ${state.wp[slot]}`);
        if (state.wo[slot] === 0) {
            facelets[faceletsOfSlot[0]] = colors[0];
            facelets[faceletsOfSlot[1]] = colors[1];
        } else {
            facelets[faceletsOfSlot[0]] = colors[1];
            facelets[faceletsOfSlot[1]] = colors[0];
        }
    }

    for (let slot = 0; slot < CORNER_COUNT; slot++) {
        const piece = state.cp[slot];
        const orientation = state.co[slot];
        const colors = CORNER_COLORS[piece];
        if (!colors) throw new Error(`非法角块编号: ${piece}`);
        const faceletsOfSlot = CORNER_FACELETS[slot];
        for (let index = 0; index < 3; index++) {
            facelets[faceletsOfSlot[(index + orientation) % 3]] = colors[index];
        }
    }

    return facelets;
}

export function faceletsToPieces(facelets) {
    const errors = [];
    const ct = new Uint8Array(CENTER_COUNT);
    const wp = new Uint8Array(WING_COUNT);
    const wo = new Uint8Array(WING_COUNT);
    const cp = new Uint8Array(CORNER_COUNT);
    const co = new Uint8Array(CORNER_COUNT);

    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        ct[slot] = facelets[CENTER_SLOT_FACELETS[slot]];
    }

    for (let slot = 0; slot < WING_COUNT; slot++) {
        const faceletsOfSlot = WING_SLOT_FACELETS[slot];
        const first = facelets[faceletsOfSlot[0]];
        const second = facelets[faceletsOfSlot[1]];
        let piece = WING_ORDER_INDEX.get(`${first},${second}`);
        if (piece !== undefined) {
            wp[slot] = piece;
            wo[slot] = 0;
            continue;
        }
        piece = WING_ORDER_INDEX.get(`${second},${first}`);
        if (piece !== undefined) {
            wp[slot] = piece;
            wo[slot] = 1;
            continue;
        }
        errors.push({
            code: "BAD_WING",
            message: `棱翼 ${slot} 的颜色对 ${first},${second} 不合法`,
        });
    }

    for (let slot = 0; slot < CORNER_COUNT; slot++) {
        const faceletsOfSlot = CORNER_FACELETS[slot];
        const colors = faceletsOfSlot.map((facelet) => facelets[facelet]);
        const orientation = colors.findIndex((color) => color === 0 || color === 3);
        if (orientation < 0) {
            errors.push({
                code: "BAD_CORNER_ORIENTATION",
                message: `角块 ${slot} 没有 U/D 色`,
            });
            continue;
        }
        const key = [
            colors[orientation],
            colors[(orientation + 1) % 3],
            colors[(orientation + 2) % 3],
        ].join(",");
        const piece = CORNER_KEY_INDEX.get(key);
        if (piece === undefined) {
            errors.push({
                code: "BAD_CORNER",
                message: `角块 ${slot} 的颜色组合 ${key} 不合法`,
            });
            continue;
        }
        cp[slot] = piece;
        co[slot] = orientation;
    }

    const state = { cp, co, wp, wo, ct };
    return { state, errors, ok: errors.length === 0 };
}

export function validatePieces(state) {
    const errors = [];

    if (!state || !state.cp || !state.co || !state.wp || !state.wo || !state.ct) {
        return {
            ok: false,
            errors: [{ code: "BAD_PIECES", message: "缺少块状态字段" }],
        };
    }

    if (
        state.cp.length !== CORNER_COUNT ||
        state.co.length !== CORNER_COUNT ||
        state.wp.length !== WING_COUNT ||
        state.wo.length !== WING_COUNT ||
        state.ct.length !== CENTER_COUNT
    ) {
        return {
            ok: false,
            errors: [{ code: "BAD_LENGTH", message: "块状态数组长度不正确" }],
        };
    }

    const cornerSeen = new Uint8Array(CORNER_COUNT);
    let cornerOrientationSum = 0;
    for (let slot = 0; slot < CORNER_COUNT; slot++) {
        const piece = state.cp[slot];
        if (piece >= CORNER_COUNT || cornerSeen[piece]) {
            errors.push({ code: "BAD_CORNER_PERM", message: `角块排列重复或越界: ${piece}` });
            break;
        }
        cornerSeen[piece] = 1;
        if (state.co[slot] > 2) {
            errors.push({ code: "BAD_CORNER_ORI", message: `角块朝向越界: ${state.co[slot]}` });
        }
        cornerOrientationSum += state.co[slot];
    }
    if (cornerOrientationSum % 3 !== 0) {
        errors.push({ code: "CORNER_ORI_SUM", message: "角块朝向和不是 3 的倍数" });
    }

    const wingSeen = new Uint8Array(WING_COUNT);
    let wingOrientationSum = 0;
    for (let slot = 0; slot < WING_COUNT; slot++) {
        const piece = state.wp[slot];
        if (piece >= WING_COUNT || wingSeen[piece]) {
            errors.push({ code: "BAD_WING_PERM", message: `棱翼排列重复或越界: ${piece}` });
            break;
        }
        wingSeen[piece] = 1;
        if (state.wo[slot] > 1) {
            errors.push({ code: "BAD_WING_ORI", message: `棱翼朝向越界: ${state.wo[slot]}` });
        }
        wingOrientationSum += state.wo[slot];
    }
    if (wingOrientationSum % 2 !== 0) {
        errors.push({ code: "WING_ORI_SUM", message: "棱翼朝向和不是偶数" });
    }

    const centerCounts = new Array(FACE_COUNT).fill(0);
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        const color = state.ct[slot];
        if (color >= FACE_COUNT) {
            errors.push({ code: "BAD_CENTER", message: `中心块颜色越界: ${color}` });
            continue;
        }
        centerCounts[color]++;
    }
    centerCounts.forEach((count, color) => {
        if (count !== 4) {
            errors.push({
                code: "CENTER_COUNT",
                message: `中心块颜色 ${color} 有 ${count} 个，应为 4 个`,
            });
        }
    });

    return { ok: errors.length === 0, errors };
}

export function isLegalPieces(state) {
    return validatePieces(state).ok;
}

export function clonePieces(state) {
    return copyState(state);
}

export {
    MOVE_COUNT,
    MOVE_NAMES,
    CORNER_FACELETS,
    CORNER_COLORS,
    WING_SLOT_FACELETS,
    WING_COLORS,
    CENTER_SLOT_FACELETS,
    CENTER_COLORS,
    CORNER_SRC,
    CORNER_ORI,
    WING_SRC,
    WING_ORI,
    CENTER_SRC,
};
