// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 随机状态生成（小型化第二步）。
//
// 生成的是可见的合法状态：
// - 角块朝向和必须为 0 mod 3；
// - 棱翼朝向和必须为 0 mod 2；
// - 中心块每种颜色 4 个。
//
// 角块/棱翼排列本身不做额外奇偶限制：4x4 的外层和宽层动作可以分别
// 改变角块与棱翼的排列奇偶，随机状态需要覆盖两种奇偶。

import { randomInt, shuffleInPlace } from "../../rng.js";
import {
    CENTER_COLORS,
    CENTER_COUNT,
    CORNER_COUNT,
    WING_COUNT,
    createSolvedPieces,
    isLegalPieces,
} from "./pieces.js";

function randomPermutation(size, intFn) {
    const values = new Array(size);
    for (let index = 0; index < size; index++) values[index] = index;
    shuffleInPlace(values, intFn);
    return Uint8Array.from(values);
}

function randomCenterColors(intFn) {
    const colors = new Array(CENTER_COUNT);
    for (let index = 0; index < CENTER_COUNT; index++) {
        colors[index] = CENTER_COLORS[index];
    }
    shuffleInPlace(colors, intFn);
    return Uint8Array.from(colors);
}

export function randomPieces(intFn = randomInt) {
    if (typeof intFn !== "function") throw new TypeError("intFn 必须是函数");

    const cp = randomPermutation(CORNER_COUNT, intFn);
    const co = new Uint8Array(CORNER_COUNT);
    let cornerSum = 0;
    for (let slot = 0; slot < CORNER_COUNT - 1; slot++) {
        co[slot] = intFn(3);
        cornerSum += co[slot];
    }
    co[CORNER_COUNT - 1] = (3 - (cornerSum % 3)) % 3;

    const wp = randomPermutation(WING_COUNT, intFn);
    const wo = new Uint8Array(WING_COUNT);
    let wingParity = 0;
    for (let slot = 0; slot < WING_COUNT - 1; slot++) {
        wo[slot] = intFn(2);
        wingParity ^= wo[slot];
    }
    wo[WING_COUNT - 1] = wingParity;

    const ct = randomCenterColors(intFn);
    const state = { cp, co, wp, wo, ct };

    if (!isLegalPieces(state)) {
        throw new Error("4x4 随机状态不合法");
    }

    return state;
}

export { createSolvedPieces };
