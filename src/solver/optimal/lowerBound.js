// 全局 HTM 最优搜索的安全下界。
// 两张联合表均按完整 18 个 HTM 动作生成；取最大值不会高估真实距离。

import { getFlip, getSlice, getTwist } from "../../scramble/wca/puzzles/333/cubie.js";
import {
    buildCornerPermutationPdb,
    cornerPermutationLowerBound,
} from "./cornerPermutationPdb.js";
import { sixEdgePermutationLowerBound } from "./sixEdgePermutationPdb.js";
import { cornerThreePositionEoLowerBound } from "./cornerThreePositionEoPdb.js";

export function htmLowerBound(cube, tables) {
    const slice = getSlice(cube);
    const twistSlice = tables.twistSlice[getTwist(cube) * 495 + slice];
    const flipSlice = tables.flipSlice[getFlip(cube) * 495 + slice];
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

// 组合两个全局 HTM 投影距离。两者都是下界，只能取最大值，不能相加。
export function createHtmOptimalLowerBound(tables, cornerPdb = buildCornerPermutationPdb()) {
    return (cube) => Math.max(
        htmLowerBound(cube, tables),
        cornerPermutationLowerBound(cube, cornerPdb),
    );
}

export function createSixEdgeHtmLowerBound(tables, sixEdgePdb) {
    return (cube) => Math.max(
        htmLowerBound(cube, tables),
        sixEdgePermutationLowerBound(cube, sixEdgePdb),
    );
}

export function createCornerThreePositionEoHtmLowerBound(tables, pdb) {
    return (cube) => Math.max(
        htmLowerBound(cube, tables),
        cornerThreePositionEoLowerBound(cube, pdb),
    );
}
