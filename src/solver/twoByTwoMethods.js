// 二阶魔方分阶段 / 方法向求解器
//
// 支持方法：
//   - face   : 一面（First Face，不要求侧面颜色对齐）
//   - layer  : 一层（First Layer，底面同色且侧面完全对齐）
//   - ortega : Ortega 三阶段（一面 -> OLL -> PBL）
//   - cll    : CLL 两阶段（一层 -> 一步顶层 CLL）
//   - eg     : EG 两阶段（一面 -> EG-0/CLL、EG-1、EG-2 一步复原）
//
// 支持指定底面（D/U/F/B/R/L）或 6 色中立（colorNeutral = true）。

import {
    MOVE_VARIANTS,
    applyMoves,
    composeCorners,
    encodeCube,
    getCanonicalMove,
    movesToString,
    solvedCube,
    stringToMoves,
} from "../scramble/wca/puzzles/222/cubie.js";
import {
    TWO_BY_TWO_MOVESET_PRESETS,
    evaluateErgonomics,
    filterTwoByTwoSolutions,
    parseTwoByTwoState,
    solveTwoByTwo,
} from "./twoByTwo.js";

const FACE_INDEX = Object.freeze({ U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 });
const FACE_AXIS = Object.freeze({ U: 0, R: 1, F: 2, D: 0, L: 1, B: 2 });

function moveState(face, power) {
    return getCanonicalMove(face, power).state;
}

// 6 个底面对应的整体预转体：把目标色面转到底面 D
const ROT_IDENTITY = solvedCube();
const ROT_X = composeCorners(moveState("R", 1), moveState("L", 3));       // B -> D
const ROT_X_PRIME = composeCorners(moveState("R", 3), moveState("L", 1)); // F -> D
const ROT_X2 = composeCorners(moveState("R", 2), moveState("L", 2));      // U -> D
const ROT_Z = composeCorners(moveState("F", 1), moveState("B", 3));       // R -> D
const ROT_Z_PRIME = composeCorners(moveState("F", 3), moveState("B", 1)); // L -> D

export const BOTTOM_FACE_ROTATIONS = Object.freeze({
    D: Object.freeze({ face: "D", label: "D（白/黄底）", rotation: "", state: ROT_IDENTITY, inverse: ROT_IDENTITY }),
    U: Object.freeze({ face: "U", label: "U（顶面作底）", rotation: "x2", state: ROT_X2, inverse: ROT_X2 }),
    F: Object.freeze({ face: "F", label: "F（前面作底）", rotation: "x'", state: ROT_X_PRIME, inverse: ROT_X }),
    B: Object.freeze({ face: "B", label: "B（后面作底）", rotation: "x", state: ROT_X, inverse: ROT_X_PRIME }),
    R: Object.freeze({ face: "R", label: "R（右面作底）", rotation: "z", state: ROT_Z, inverse: ROT_Z_PRIME }),
    L: Object.freeze({ face: "L", label: "L（左面作底）", rotation: "z'", state: ROT_Z_PRIME, inverse: ROT_Z }),
});

export const ALL_BOTTOM_FACES = Object.freeze(["D", "U", "F", "B", "R", "L"]);

// 共轭换架：把目标色面映射到规范 D 面（保持复原态仍为复原态）
export function reframeCubeToBottom(cube, bottomFace = "D") {
    const key = String(bottomFace || "D").toUpperCase();
    const spec = BOTTOM_FACE_ROTATIONS[key];
    if (!spec) throw new Error(`未知底面: ${bottomFace}`);
    if (key === "D") return { cp: cube.cp.slice(), co: cube.co.slice() };
    return composeCorners(spec.inverse, composeCorners(cube, spec.state));
}

// ---- 状态判定与分类 ----

export function isBottomFaceSolved(cube) {
    const { cp, co } = cube;
    for (let slot = 4; slot < 8; slot++) {
        if (cp[slot] < 4 || co[slot] !== 0) return false;
    }
    return true;
}

// 统计某一层 4 个角块的相邻同色 bar 数（4 = 整层，1 = 单 bar/邻换，0 = 对角换）
function countLayerBars(cp, offset) {
    let bars = 0;
    for (let i = 0; i < 4; i++) {
        const a = cp[offset + i] - offset;
        const b = cp[offset + ((i + 1) & 3)] - offset;
        if (((b - a + 4) & 3) === 1) bars++;
    }
    return bars;
}

export function classifyBottomFace(cube) {
    if (!isBottomFaceSolved(cube)) return null;
    const bars = countLayerBars(cube.cp, 4);
    if (bars === 4) return "EG-0";
    if (bars === 1) return "EG-1";
    return "EG-2";
}

export function isBottomLayerSolved(cube) {
    return classifyBottomFace(cube) === "EG-0";
}

export function isTopOriented(cube) {
    if (!isBottomFaceSolved(cube)) return false;
    const { co } = cube;
    return co[0] === 0 && co[1] === 0 && co[2] === 0 && co[3] === 0;
}

const OLL_SIGNATURES = Object.freeze([
    { name: "Skip", pattern: [0, 0, 0, 0] },
    { name: "Sune", pattern: [0, 2, 2, 2] },
    { name: "Anti-Sune", pattern: [0, 1, 1, 1] },
    { name: "H", pattern: [1, 2, 1, 2] },
    { name: "Pi", pattern: [1, 1, 2, 2] },
    { name: "T", pattern: [0, 0, 1, 2] },
    { name: "U", pattern: [0, 0, 2, 1] },
    { name: "L", pattern: [0, 1, 0, 2] },
]);

export function classifyTopOll(cube) {
    if (!isBottomFaceSolved(cube)) return null;
    const uco = [cube.co[0], cube.co[1], cube.co[2], cube.co[3]];
    for (const sig of OLL_SIGNATURES) {
        for (let rot = 0; rot < 4; rot++) {
            let match = true;
            for (let i = 0; i < 4; i++) {
                if (uco[(i + rot) & 3] !== sig.pattern[i]) {
                    match = false;
                    break;
                }
            }
            if (match) return sig.name;
        }
    }
    return "Unknown";
}

export function classifyPbl(cube) {
    if (!isTopOriented(cube)) return null;
    const uBars = countLayerBars(cube.cp, 0);
    const dBars = countLayerBars(cube.cp, 4);
    const uType = uBars === 4 ? "Solved" : uBars === 1 ? "Adj" : "Diag";
    const dType = dBars === 4 ? "Solved" : dBars === 1 ? "Adj" : "Diag";

    if (uType === "Solved" && dType === "Solved") return "Skip";
    if (uType === "Adj" && dType === "Solved") return "U-Adj (T/J)";
    if (uType === "Diag" && dType === "Solved") return "U-Diag (Y)";
    if (uType === "Solved" && dType === "Adj") return "D-Adj";
    if (uType === "Solved" && dType === "Diag") return "D-Diag";
    if (uType === "Adj" && dType === "Adj") return "Adj-Adj";
    if (uType === "Diag" && dType === "Diag") return "Diag-Diag";
    return "Adj-Diag";
}

// ---- 第一阶段搜索：一面 / 一层 ----

function resolveStageMoves(allowedFaces, allowedPowers) {
    const faceSet = new Set(
        (allowedFaces && allowedFaces.length ? allowedFaces : ["U", "R", "F", "D", "L", "B"])
            .map((f) => String(f).toUpperCase())
    );
    const powerSet = new Set(allowedPowers && allowedPowers.length ? allowedPowers : [1, 2, 3]);
    const list = [];
    for (const variant of MOVE_VARIANTS) {
        if (!faceSet.has(variant.face) || !powerSet.has(variant.power)) continue;
        list.push({
            variant,
            faceIdx: FACE_INDEX[variant.face],
            axis: FACE_AXIS[variant.face],
            cp: Uint8Array.from(variant.state.cp),
            co: Uint8Array.from(variant.state.co),
        });
    }
    if (!list.length) throw new Error("阶段求解动作集为空");
    return list;
}

function searchBottomStageForFace(startCube, bottomFace, mode, options = {}) {
    const reframed = reframeCubeToBottom(startCube, bottomFace);
    const spec = BOTTOM_FACE_ROTATIONS[bottomFace];
    const searchMoves = resolveStageMoves(
        options.allowedFaces ?? ["U", "R", "F", "D", "L", "B"],
        options.allowedPowers ?? [1, 2, 3]
    );
    const extraDepth = Math.max(0, Math.min(3, Math.floor(options.extraDepth ?? 0)));
    const maxDepthCap = Math.max(0, Math.min(9, Math.floor(options.maxDepth ?? (mode === "face" ? 6 : 8))));
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 20)));
    const maxNodes = Math.max(5000, Math.floor(options.maxNodes ?? 1500000));
    const timeBudgetMs = Math.max(50, Math.floor(options.timeBudgetMs ?? 2000));

    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const deadline = startedAt + timeBudgetMs;

    const cpStack = Array.from({ length: maxDepthCap + 1 }, () => new Uint8Array(8));
    const coStack = Array.from({ length: maxDepthCap + 1 }, () => new Uint8Array(8));
    const pathMoves = new Array(maxDepthCap);
    cpStack[0].set(reframed.cp);
    coStack[0].set(reframed.co);

    const checkGoal = (cp, co) => {
        for (let slot = 4; slot < 8; slot++) {
            if (cp[slot] < 4 || co[slot] !== 0) return false;
        }
        if (mode === "face") return true;
        return countLayerBars(cp, 4) === 4;
    };

    const solutions = [];
    const seen = new Set();
    let optimalLength = null;
    let nodes = 0;
    let truncated = false;

    function dfs(depth, remaining, lastFaceIdx, lastAxis) {
        if (truncated) return;
        nodes++;
        if ((nodes & 4095) === 0) {
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (now >= deadline || nodes >= maxNodes) {
                truncated = true;
                return;
            }
        }

        const cp = cpStack[depth];
        const co = coStack[depth];
        const solvedNow = checkGoal(cp, co);

        if (remaining === 0) {
            if (solvedNow) {
                const moves = pathMoves.slice(0, depth);
                const movesText = movesToString(moves);
                if (!seen.has(movesText)) {
                    seen.add(movesText);
                    const endCube = applyMoves(reframed, moves);
                    const bottomType = classifyBottomFace(endCube);
                    const verified = mode === "face" ? isBottomFaceSolved(endCube) : isBottomLayerSolved(endCube);
                    const metrics = evaluateErgonomics(moves);
                    solutions.push({
                        bottomFace,
                        preRotation: spec.rotation,
                        bottomType,
                        moves,
                        movesText,
                        verified,
                        endCube,
                        ...metrics,
                    });
                    if (optimalLength === null) optimalLength = depth;
                    if (solutions.length >= limit) truncated = true;
                }
            }
            return;
        }

        // 已经在更浅深度达成目标则不再往下无效延展
        if (solvedNow) return;

        const nextCp = cpStack[depth + 1];
        const nextCo = coStack[depth + 1];

        for (let i = 0; i < searchMoves.length; i++) {
            const move = searchMoves[i];
            if (move.faceIdx === lastFaceIdx) continue;
            if (move.axis === lastAxis && move.faceIdx < lastFaceIdx) continue;

            const mcp = move.cp;
            const mco = move.co;
            for (let c = 0; c < 8; c++) {
                const src = mcp[c];
                nextCp[c] = cp[src];
                const sum = co[src] + mco[c];
                nextCo[c] = sum >= 3 ? sum - 3 : sum;
            }

            pathMoves[depth] = move.variant;
            dfs(depth + 1, remaining - 1, move.faceIdx, move.axis);
            if (truncated) return;
        }
    }

    for (let depth = 0; depth <= maxDepthCap; depth++) {
        if (optimalLength !== null && depth > optimalLength + extraDepth) break;
        dfs(0, depth, -1, -1);
        if (truncated) break;
    }

    return { optimalLength, solutions, nodes, truncated };
}

function solveBottomStage(stateOrAlg, mode, options = {}) {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const startCube = parseTwoByTwoState(stateOrAlg);
    const faces = options.colorNeutral
        ? ALL_BOTTOM_FACES
        : [String(options.bottomFace || "D").toUpperCase()];

    let allSolutions = [];
    let globalOptimal = null;
    let totalNodes = 0;
    let truncated = false;

    const extraDepth = Math.max(0, Math.min(3, Math.floor(options.extraDepth ?? 0)));
    const baseMaxDepth = Math.max(0, Math.min(9, Math.floor(options.maxDepth ?? (mode === "face" ? 6 : 8))));

    for (const face of faces) {
        const cappedDepth = globalOptimal !== null
            ? Math.min(baseMaxDepth, globalOptimal + extraDepth)
            : baseMaxDepth;
        const res = searchBottomStageForFace(startCube, face, mode, { ...options, maxDepth: cappedDepth });
        totalNodes += res.nodes;
        if (res.truncated) truncated = true;
        if (res.optimalLength !== null) {
            globalOptimal = globalOptimal === null ? res.optimalLength : Math.min(globalOptimal, res.optimalLength);
        }
        allSolutions = allSolutions.concat(res.solutions);
    }

    if (globalOptimal !== null && options.colorNeutral) {
        allSolutions = allSolutions.filter((s) => s.htm <= globalOptimal + extraDepth);
    }

    const filterConfig = {
        ...(options.filter || {}),
        sortBy: options.sortBy || (options.filter && options.filter.sortBy) || "htm",
    };
    const { kept, rejected } = filterTwoByTwoSolutions(allSolutions, filterConfig);
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 20)));
    const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();

    return {
        method: mode,
        optimalLength: globalOptimal,
        nodes: totalNodes,
        truncated,
        elapsedMs: Number((finishedAt - startedAt).toFixed(2)),
        solutions: kept.slice(0, limit),
        allSolutionsCount: allSolutions.length,
        rejectedCount: rejected.length,
    };
}

export function solveFirstFace(stateOrAlg, options = {}) {
    return solveBottomStage(stateOrAlg, "face", options);
}

export function solveFirstLayer(stateOrAlg, options = {}) {
    return solveBottomStage(stateOrAlg, "layer", options);
}

// ---- Ortega OLL 标准公式库（含多手感备选，所有输出均做块模型复核） ----

const ORTEGA_OLL_ALGS = Object.freeze({
    Sune: [
        "R U R' U R U2 R'",
        "L' U2 L U L' U L",
    ],
    "Anti-Sune": [
        "R U2 R' U' R U' R'",
        "R' U' R U' R' U2 R",
        "L U L' U L U2 L'",
    ],
    H: [
        "R2 U2 R U2 R2",
        "R2 U2 R' U2 R2",
    ],
    Pi: [
        "F R U R' U' R U R' U' F'",
        "R U2 R2 U' R2 U' R2 U2 R",
    ],
    T: [
        "R U R' U' R' F R F'",
        "F R U R' U' F' U' R U R' U R U2 R'",
    ],
    U: [
        "F R U R' U' F'",
        "R' F R F' R U R' U'",
    ],
    L: [
        "F R' F' R U R U' R'",
        "F R U' R' U' R U R' F'",
    ],
});

const PRE_AUF_OPTIONS = ["", "U", "U'", "U2"];

function solveOrtegaOllStage(cubeAfterFace, options = {}) {
    const ollCase = classifyTopOll(cubeAfterFace);
    if (ollCase === "Skip") {
        return {
            ollCase: "Skip",
            candidates: [{
                preAuf: "",
                moves: [],
                movesText: "",
                endCube: cubeAfterFace,
                verified: true,
                ...evaluateErgonomics([]),
            }],
        };
    }

    const baseAlgs = ORTEGA_OLL_ALGS[ollCase] || [];
    const candidates = [];
    const seen = new Set();

    for (const preAuf of PRE_AUF_OPTIONS) {
        const preMoves = preAuf ? stringToMoves(preAuf) : [];
        const afterPre = preMoves.length ? applyMoves(cubeAfterFace, preMoves) : cubeAfterFace;
        for (const alg of baseAlgs) {
            const algMoves = stringToMoves(alg);
            const endCube = applyMoves(afterPre, algMoves);
            if (!isTopOriented(endCube)) continue;
            const combined = [...preMoves, ...algMoves];
            const movesText = movesToString(combined);
            if (seen.has(movesText)) continue;
            seen.add(movesText);
            candidates.push({
                preAuf,
                moves: combined,
                movesText,
                endCube,
                verified: true,
                ...evaluateErgonomics(combined),
            });
        }
    }

    const sortBy = options.sortBy || "ergonomics";
    const { kept } = filterTwoByTwoSolutions(candidates, { sortBy });
    return { ollCase, candidates: kept };
}

// ---- Ortega（一面 -> OLL -> PBL） ----

export async function solveOrtega(stateOrAlg, options = {}) {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const faceStage = solveFirstFace(stateOrAlg, {
        bottomFace: options.bottomFace,
        colorNeutral: options.colorNeutral,
        allowedFaces: options.stage1Faces ?? ["U", "R", "F", "D", "L", "B"],
        extraDepth: Math.min(1, options.extraDepth ?? 0),
        limit: Math.max(3, Math.min(8, options.stage1Candidates ?? 5)),
        sortBy: options.sortBy || "htm",
    });

    const pblFaces = options.allowedFaces ?? ["U", "R", "F", "D", "L", "B"];
    const plans = [];

    for (const faceSol of faceStage.solutions) {
        const ollStage = solveOrtegaOllStage(faceSol.endCube, { sortBy: options.sortBy || "ergonomics" });
        const bestOll = ollStage.candidates[0];
        if (!bestOll) continue;

        const pblCase = classifyPbl(bestOll.endCube);
        const pblRes = await solveTwoByTwo(bestOll.endCube, {
            allowedFaces: pblFaces,
            extraDepth: 0,
            limit: 8,
            sortBy: options.sortBy || "ergonomics",
            filter: options.filter,
        });
        const bestPbl = pblRes.solutions[0];
        if (!bestPbl) continue;

        const combinedMoves = [...faceSol.moves, ...bestOll.moves, ...bestPbl.moves];
        const reframed = reframeCubeToBottom(parseTwoByTwoState(stateOrAlg), faceSol.bottomFace);
        const verified = encodeCube(applyMoves(reframed, combinedMoves)) === 0;
        const metrics = evaluateErgonomics(combinedMoves);

        plans.push({
            method: "ortega",
            bottomFace: faceSol.bottomFace,
            preRotation: faceSol.preRotation,
            totalHtm: combinedMoves.length,
            totalQtm: metrics.qtm,
            score: metrics.score,
            verified,
            movesText: movesToString(combinedMoves),
            stages: [
                {
                    name: "一面",
                    caseLabel: faceSol.bottomType,
                    movesText: faceSol.movesText || "(已完成)",
                    htm: faceSol.htm,
                },
                {
                    name: "OLL",
                    caseLabel: ollStage.ollCase,
                    movesText: bestOll.movesText || "(Skip)",
                    htm: bestOll.htm,
                },
                {
                    name: "PBL",
                    caseLabel: pblCase,
                    movesText: bestPbl.movesText || "(Skip)",
                    htm: bestPbl.htm,
                    alternatives: pblRes.solutions.slice(0, 5).map((s) => s.movesText),
                },
            ],
        });
    }

    const sortBy = options.sortBy || "htm";
    plans.sort((a, b) => {
        if (sortBy === "ergonomics") return a.score - b.score || a.totalHtm - b.totalHtm;
        if (sortBy === "qtm") return a.totalQtm - b.totalQtm || a.totalHtm - b.totalHtm;
        return a.totalHtm - b.totalHtm || a.score - b.score;
    });

    const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
        method: "ortega",
        elapsedMs: Number((finishedAt - startedAt).toFixed(2)),
        plans: plans.slice(0, options.limit ?? 10),
    };
}

// ---- CLL（一层 -> CLL） ----

export async function solveCll(stateOrAlg, options = {}) {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const layerStage = solveFirstLayer(stateOrAlg, {
        bottomFace: options.bottomFace,
        colorNeutral: options.colorNeutral,
        allowedFaces: options.stage1Faces ?? ["U", "R", "F", "D", "L", "B"],
        extraDepth: Math.min(1, options.extraDepth ?? 0),
        limit: Math.max(3, Math.min(8, options.stage1Candidates ?? 5)),
        sortBy: options.sortBy || "htm",
    });

    const cllFaces = options.allowedFaces ?? TWO_BY_TWO_MOVESET_PRESETS.URF;
    const plans = [];

    for (const layerSol of layerStage.solutions) {
        const ollGroup = classifyTopOll(layerSol.endCube);
        const cllRes = await solveTwoByTwo(layerSol.endCube, {
            allowedFaces: cllFaces,
            extraDepth: Math.min(1, options.extraDepth ?? 0),
            limit: 12,
            sortBy: options.sortBy || "ergonomics",
            filter: options.filter,
        });
        const bestCll = cllRes.solutions[0];
        if (!bestCll) continue;

        const combinedMoves = [...layerSol.moves, ...bestCll.moves];
        const reframed = reframeCubeToBottom(parseTwoByTwoState(stateOrAlg), layerSol.bottomFace);
        const verified = encodeCube(applyMoves(reframed, combinedMoves)) === 0;
        const metrics = evaluateErgonomics(combinedMoves);

        plans.push({
            method: "cll",
            bottomFace: layerSol.bottomFace,
            preRotation: layerSol.preRotation,
            totalHtm: combinedMoves.length,
            totalQtm: metrics.qtm,
            score: metrics.score,
            verified,
            movesText: movesToString(combinedMoves),
            stages: [
                {
                    name: "一层",
                    caseLabel: "Layer",
                    movesText: layerSol.movesText || "(已完成)",
                    htm: layerSol.htm,
                },
                {
                    name: "CLL",
                    caseLabel: `CLL-${ollGroup}`,
                    movesText: bestCll.movesText || "(Skip)",
                    htm: bestCll.htm,
                    alternatives: cllRes.solutions.slice(0, 5).map((s) => s.movesText),
                },
            ],
        });
    }

    const sortBy = options.sortBy || "htm";
    plans.sort((a, b) => {
        if (sortBy === "ergonomics") return a.score - b.score || a.totalHtm - b.totalHtm;
        if (sortBy === "qtm") return a.totalQtm - b.totalQtm || a.totalHtm - b.totalHtm;
        return a.totalHtm - b.totalHtm || a.score - b.score;
    });

    const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
        method: "cll",
        elapsedMs: Number((finishedAt - startedAt).toFixed(2)),
        plans: plans.slice(0, options.limit ?? 10),
    };
}

// ---- EG（一面 -> EG-0/CLL、EG-1、EG-2） ----

export async function solveEg(stateOrAlg, options = {}) {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const faceStage = solveFirstFace(stateOrAlg, {
        bottomFace: options.bottomFace,
        colorNeutral: options.colorNeutral,
        allowedFaces: options.stage1Faces ?? ["U", "R", "F", "D", "L", "B"],
        extraDepth: Math.min(1, options.extraDepth ?? 0),
        limit: Math.max(3, Math.min(10, options.stage1Candidates ?? 6)),
        sortBy: options.sortBy || "htm",
    });

    const egFaces = options.allowedFaces ?? TWO_BY_TWO_MOVESET_PRESETS.URF;
    const plans = [];

    for (const faceSol of faceStage.solutions) {
        const egGroup = faceSol.bottomType; // EG-0 / EG-1 / EG-2
        const ollGroup = classifyTopOll(faceSol.endCube);
        const egRes = await solveTwoByTwo(faceSol.endCube, {
            allowedFaces: egFaces,
            extraDepth: Math.min(1, options.extraDepth ?? 0),
            limit: 12,
            sortBy: options.sortBy || "ergonomics",
            filter: options.filter,
        });
        const bestEg = egRes.solutions[0];
        if (!bestEg) continue;

        const combinedMoves = [...faceSol.moves, ...bestEg.moves];
        const reframed = reframeCubeToBottom(parseTwoByTwoState(stateOrAlg), faceSol.bottomFace);
        const verified = encodeCube(applyMoves(reframed, combinedMoves)) === 0;
        const metrics = evaluateErgonomics(combinedMoves);

        plans.push({
            method: "eg",
            bottomFace: faceSol.bottomFace,
            preRotation: faceSol.preRotation,
            egGroup,
            totalHtm: combinedMoves.length,
            totalQtm: metrics.qtm,
            score: metrics.score,
            verified,
            movesText: movesToString(combinedMoves),
            stages: [
                {
                    name: "一面",
                    caseLabel: egGroup,
                    movesText: faceSol.movesText || "(已完成)",
                    htm: faceSol.htm,
                },
                {
                    name: egGroup === "EG-0" ? "CLL (EG-0)" : egGroup,
                    caseLabel: `${egGroup} / ${ollGroup}`,
                    movesText: bestEg.movesText || "(Skip)",
                    htm: bestEg.htm,
                    alternatives: egRes.solutions.slice(0, 5).map((s) => s.movesText),
                },
            ],
        });
    }

    const sortBy = options.sortBy || "htm";
    plans.sort((a, b) => {
        if (sortBy === "ergonomics") return a.score - b.score || a.totalHtm - b.totalHtm;
        if (sortBy === "qtm") return a.totalQtm - b.totalQtm || a.totalHtm - b.totalHtm;
        return a.totalHtm - b.totalHtm || a.score - b.score;
    });

    const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
        method: "eg",
        elapsedMs: Number((finishedAt - startedAt).toFixed(2)),
        plans: plans.slice(0, options.limit ?? 10),
    };
}

export async function solveTwoByTwoMethod(stateOrAlg, method, options = {}) {
    switch (method) {
        case "face":
            return solveFirstFace(stateOrAlg, options);
        case "layer":
            return solveFirstLayer(stateOrAlg, options);
        case "ortega":
            return solveOrtega(stateOrAlg, options);
        case "cll":
            return solveCll(stateOrAlg, options);
        case "eg":
            return solveEg(stateOrAlg, options);
        default:
            throw new Error(`未知二阶求解方法: ${method}`);
    }
}
