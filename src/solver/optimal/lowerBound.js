// 全局 HTM 最优搜索的安全下界。
// 两张联合表均按完整 18 个 HTM 动作生成；取最大值不会高估真实距离。

import { cubeCoords } from "../../scramble/wca/puzzles/333/cubie.js";

export function htmLowerBound(cube, tables) {
    const coords = cubeCoords(cube);
    const twistSlice = tables.twistSlice[coords.twist * 495 + coords.slice];
    const flipSlice = tables.flipSlice[coords.flip * 495 + coords.slice];
    return Math.max(twistSlice, flipSlice);
}

export function combineHtmLowerBounds(...bounds) {
    return Math.max(...bounds);
}

export function existingTablesBoundLayer(tables) {
    return {
        name: "twist-flip-slice",
        admissible: true,
        query: (cube) => htmLowerBound(cube, tables),
    };
}
