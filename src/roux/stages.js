// 桥式（Roux）阶段判定与解法量化
//
// 结论都以块模型为准：
//   FB   左桥 1×2×3：角 DBL / DLF + 棱 DL / BL / FL 归位且朝向为 0
//   SB   右桥 1×2×3：角 DRB / DFR + 棱 DR / BR / FR 归位且朝向为 0
//   CMLL 双桥保持，顶层四角位置与朝向复原（顶层棱与中层暂不要求）
//   LSE  最后六棱（UR / UF / UL / UB / DF / DB）复原；连同双桥与顶层四角即整颗复原
//
// 四阶段是累积关系：FB → 双桥 → 双桥 + 顶角 → 整颗复原。

import { CubieCube } from "../scramble/wca/puzzles/333/cubie.js";
import { applyRouxMoves, parseRouxAlg } from "./moves.js";

export const ROUX_BLOCK_SPECS = Object.freeze({
    fb: Object.freeze({
        id: "fb",
        title: "第一桥 FB",
        corners: Object.freeze([5, 6]), // DLF, DBL
        edges: Object.freeze([6, 9, 10]), // DL, FL, BL
    }),
    sb: Object.freeze({
        id: "sb",
        title: "第二桥 SB",
        corners: Object.freeze([4, 7]), // DFR, DRB
        edges: Object.freeze([4, 8, 11]), // DR, FR, BR
    }),
});

export const ROUX_STAGE_SPECS = Object.freeze([
    Object.freeze({
        id: "fb",
        title: "第一桥 FB",
        short: "FB",
        summary: "左侧 1×2×3 块完成",
    }),
    Object.freeze({
        id: "sb",
        title: "第二桥 SB",
        short: "SB",
        summary: "右侧 1×2×3 块完成，双桥搭完",
    }),
    Object.freeze({
        id: "cmll",
        title: "CMLL",
        short: "CMLL",
        summary: "双桥保持，顶层四角位置与朝向复原",
    }),
    Object.freeze({
        id: "lse",
        title: "LSE",
        short: "LSE",
        summary: "最后六棱复原，整颗魔方完成",
    }),
]);

const TOP_CORNERS = Object.freeze([0, 1, 2, 3]);
const LSE_EDGES = Object.freeze([0, 1, 2, 3, 5, 7]); // UR, UF, UL, UB, DF, DB

export function isRouxCornerSolved(cube, id) {
    return cube.cp[id] === id && cube.co[id] === 0;
}

export function isRouxEdgeSolved(cube, id) {
    return cube.ep[id] === id && cube.eo[id] === 0;
}

export function isRouxLeftBlockSolved(cube) {
    return ROUX_BLOCK_SPECS.fb.corners.every((id) => isRouxCornerSolved(cube, id))
        && ROUX_BLOCK_SPECS.fb.edges.every((id) => isRouxEdgeSolved(cube, id));
}

export function isRouxRightBlockSolved(cube) {
    return ROUX_BLOCK_SPECS.sb.corners.every((id) => isRouxCornerSolved(cube, id))
        && ROUX_BLOCK_SPECS.sb.edges.every((id) => isRouxEdgeSolved(cube, id));
}

export function isRouxTopCornersSolved(cube) {
    return TOP_CORNERS.every((id) => isRouxCornerSolved(cube, id));
}

export function areRouxLseEdgesSolved(cube) {
    return LSE_EDGES.every((id) => isRouxEdgeSolved(cube, id));
}

export function rouxCubeFromAlg(text) {
    return applyRouxMoves(new CubieCube(), parseRouxAlg(text).moves);
}

export function analyzeRouxCube(cube) {
    const fb = isRouxLeftBlockSolved(cube);
    const sb = isRouxRightBlockSolved(cube);
    const blocks = fb && sb;
    const topCorners = isRouxTopCornersSolved(cube);
    const lseEdges = areRouxLseEdgesSolved(cube);
    const cmll = blocks && topCorners;
    const full = cmll && lseEdges;
    let stage = "none";
    if (full) stage = "lse";
    else if (cmll) stage = "cmll";
    else if (blocks) stage = "sb";
    else if (fb) stage = "fb";
    return { fb, sb, blocks, topCorners, cmll, lseEdges, full, stage };
}

function firstIndex(flags, predicate, from) {
    for (let index = from; index < flags.length; index += 1) {
        if (predicate(flags[index])) return index;
    }
    return null;
}

function tokenSummary(tokens) {
    return {
        moves: tokens.map((token) => token.raw).join(" "),
        stm: tokens.reduce((sum, token) => sum + token.stm, 0),
        expandedMoves: tokens.reduce((sum, token) => sum + token.expanded.length, 0),
        rotations: tokens.filter((token) => token.kind === "rotation").length,
    };
}

// 输入一条桥式解法（可带桥式记号），按 FB / SB / CMLL / LSE 自动分段并统计步数。
// 只执行到双桥完成的解法也可以量：后两段会标为未到达。
export function measureRouxSolution({ scramble = "", solution = "", timeMs = 0 } = {}) {
    const scrambleParsed = parseRouxAlg(scramble);
    const solutionParsed = parseRouxAlg(solution);
    const startCube = applyRouxMoves(new CubieCube(), scrambleParsed.moves);

    const flags = [analyzeRouxCube(startCube)];
    let current = startCube;
    for (const token of solutionParsed.tokens) {
        current = applyRouxMoves(current, token.expanded);
        flags.push(analyzeRouxCube(current));
    }

    const totalTokens = solutionParsed.tokens.length;
    const fbEnd = firstIndex(flags, (state) => state.fb, 0);
    const sbEnd = fbEnd === null ? null : firstIndex(flags, (state) => state.blocks, fbEnd);
    const cmllEnd = sbEnd === null ? null : firstIndex(flags, (state) => state.cmll, sbEnd);
    const finalFlags = flags[totalTokens];
    const lseEnd = finalFlags.full ? totalTokens : null;
    const ends = [fbEnd, sbEnd, cmllEnd, lseEnd];

    const totalSummary = tokenSummary(solutionParsed.tokens);
    const stages = [];
    let previousEnd = 0;
    let tailAssigned = false;
    for (let index = 0; index < ROUX_STAGE_SPECS.length; index += 1) {
        const spec = ROUX_STAGE_SPECS[index];
        const end = ends[index];
        let tokens = [];
        if (end !== null) {
            tokens = solutionParsed.tokens.slice(previousEnd, end);
            previousEnd = end;
        } else if (!tailAssigned) {
            tokens = solutionParsed.tokens.slice(previousEnd, totalTokens);
            tailAssigned = true;
        }
        const summary = tokenSummary(tokens);
        stages.push({
            id: spec.id,
            title: spec.title,
            short: spec.short,
            summary: spec.summary,
            reached: end !== null,
            moves: summary.moves,
            stm: summary.stm,
            expandedMoves: summary.expandedMoves,
            ratio: totalSummary.stm > 0 ? summary.stm / totalSummary.stm : 0,
        });
    }

    const elapsed = Number(timeMs);
    const time = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : null;
    const earlySolvedIndex = firstIndex(flags, (state) => state.full, 0);
    const trailingTokens = earlySolvedIndex !== null && earlySolvedIndex < totalTokens
        ? solutionParsed.tokens.slice(earlySolvedIndex)
        : [];

    return {
        complete: finalFlags.full,
        solved: finalFlags.full,
        start: flags[0],
        final: finalFlags,
        stages,
        total: {
            tokens: totalTokens,
            stm: totalSummary.stm,
            expandedMoves: totalSummary.expandedMoves,
            rotations: solutionParsed.rotations,
            timeMs: time,
            tps: time && totalSummary.stm > 0 ? totalSummary.stm / (time / 1000) : null,
        },
        trailing: {
            stm: trailingTokens.reduce((sum, token) => sum + token.stm, 0),
            moves: trailingTokens.map((token) => token.raw).join(" "),
        },
    };
}
