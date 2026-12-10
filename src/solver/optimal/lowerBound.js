// 全局 HTM 最优搜索的安全下界。
// 两张联合表均按完整 18 个 HTM 动作生成；取最大值不会高估真实距离。

import { getFlip, getSlice, getTwist } from "../../scramble/wca/puzzles/333/cubie.js";
import {
    buildCornerPermutationPdb,
    cornerPermutationLowerBound,
} from "./cornerPermutationPdb.js";
import { sixEdgePermutationLowerBound } from "./sixEdgePermutationPdb.js";
import { cornerThreePositionEoLowerBound } from "./cornerThreePositionEoPdb.js";
import { cornerPermutationOrientationLowerBound } from "./cornerPermutationOrientationPdb.js";
import { sixEdgePermutationOrientationLowerBound } from "./sixEdgePermutationOrientationPdb.js";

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

/**
 * 参考 CubeRoot / Korf 口径的三张大表下界：角排列 + 角朝向，两张六棱位置 + 朝向。
 * 全部是投影距离，只能取最大值；相加会超过真实距离、剪掉最优解。
 */
export function createReferenceHtmLowerBound(tables, { cornerPdb, edgePdbs = [] } = {}) {
    const queries = [];
    if (cornerPdb) queries.push((cube) => cornerPermutationOrientationLowerBound(cube, cornerPdb));
    for (const pdb of edgePdbs) queries.push((cube) => sixEdgePermutationOrientationLowerBound(cube, pdb));
    return (cube) => {
        let best = htmLowerBound(cube, tables);
        for (const query of queries) {
            const value = query(cube);
            if (value > best) best = value;
        }
        return best;
    };
}
