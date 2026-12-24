// FMC 分步识别与训练（纯逻辑）
//
// 阶段判定以三阶块模型为准：
//   EO：按 U/D 轴定向，坏棱位置来自 cube.eo。
//   DR：角朝向归零 + 棱朝向归零 + E-slice 四条棱在中层（G1）。
//   HTR：在 DR 基础上落入半转群 <U2, D2, R2, L2, F2, B2>。
//        半转群共 663,552 个状态，已验证其角/棱排列条件相互独立：
//        角排列 96 种（四角 tetrad 保持 + 两个 tetrad 限制相差一个 V4 置换），
//        棱排列 6,912 种（保持三个 4 元轨道，且三个轨道排列奇偶异或为 0）。
//
// 出题、判定与答案都保持纯函数，随机源可注入，方便 node:test 覆盖。

import {
    CubieCube,
    PHASE2_MOVES,
    applyMoves,
    movesToString,
    simplifyMoves,
} from "../scramble/wca/puzzles/333/cubie.js";
import { applyAlgToFaceletsForPuzzle } from "../cubeThumb.js";

// 与 cubie.js 的棱顺序一致：UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR。
// stickers 为 cubeThumb 六面展开图的 facelet 下标（u r f d l b 各 9 格）。
export const FMC_EDGES = Object.freeze([
    Object.freeze({ index: 0, key: "UR", stickers: Object.freeze([5, 10]) }),
    Object.freeze({ index: 1, key: "UF", stickers: Object.freeze([7, 19]) }),
    Object.freeze({ index: 2, key: "UL", stickers: Object.freeze([3, 37]) }),
    Object.freeze({ index: 3, key: "UB", stickers: Object.freeze([1, 46]) }),
    Object.freeze({ index: 4, key: "DR", stickers: Object.freeze([32, 16]) }),
    Object.freeze({ index: 5, key: "DF", stickers: Object.freeze([28, 25]) }),
    Object.freeze({ index: 6, key: "DL", stickers: Object.freeze([30, 43]) }),
    Object.freeze({ index: 7, key: "DB", stickers: Object.freeze([34, 52]) }),
    Object.freeze({ index: 8, key: "FR", stickers: Object.freeze([23, 12]) }),
    Object.freeze({ index: 9, key: "FL", stickers: Object.freeze([21, 41]) }),
    Object.freeze({ index: 10, key: "BL", stickers: Object.freeze([50, 39]) }),
    Object.freeze({ index: 11, key: "BR", stickers: Object.freeze([48, 14]) }),
]);

export const FMC_STEPS = Object.freeze([
    Object.freeze({
        id: "eo",
        title: "EO 识别",
        short: "找坏棱",
        summary: "按 U/D 轴找坏棱：观察 3D 魔方，在下方点选所有定向错误的棱。",
        rules: "每个棱有一个主色：含 U/D 色的棱取 U/D 色，不含 U/D 色的中层棱取 F/B 色。"
            + "U/D 层位置的主面是 U/D 面，中层位置（FR/FL/BL/BR）的主面是 F/B 面；"
            + "主色不在当前位置的主面上就是坏棱。",
    }),
    Object.freeze({
        id: "dr",
        title: "DR 识别",
        short: "判定条件",
        summary: "选出当前状态已经满足的 DR 条件。",
        rules: "DR（Domino Reduction）要求三项同时成立：角朝向归零、棱朝向归零（U/D 轴）、"
            + "E 层四条棱全部位于中层。之后可只用 <U, D, R2, L2, F2, B2> 复原。",
    }),
    Object.freeze({
        id: "htr",
        title: "HTR 识别",
        short: "HTR / 假 HTR",
        summary: "判断状态属于 HTR、DR 但非 HTR（假 HTR），还是尚未 DR。",
        rules: "HTR（Half Turn Reduction）在 DR 基础上再要求整个状态属于半转群 "
            + "<U2, D2, R2, L2, F2, B2>，即只用 180° 面转就能复原；"
            + "已达到 DR 但不在半转群里的状态，就是常说的假 HTR。",
    }),
]);

export const DR_CONDITIONS = Object.freeze([
    Object.freeze({ id: "cornersOriented", label: "角朝向归零" }),
    Object.freeze({ id: "edgesOriented", label: "棱朝向归零" }),
    Object.freeze({ id: "sliceSolved", label: "E 层棱全部在中层" }),
]);

export const HTR_CHOICES = Object.freeze([
    Object.freeze({ id: "htr", label: "是 HTR" }),
    Object.freeze({ id: "fake-htr", label: "DR 但非 HTR（假 HTR）" }),
    Object.freeze({ id: "not-dr", label: "尚未达到 DR" }),
]);

const CORNER_TETRADS = Object.freeze([
    Object.freeze([0, 2, 5, 7]),
    Object.freeze([1, 3, 4, 6]),
]);
const V4 = Object.freeze([
    Object.freeze([0, 1, 2, 3]),
    Object.freeze([2, 3, 0, 1]),
    Object.freeze([1, 0, 3, 2]),
    Object.freeze([3, 2, 1, 0]),
]);
const EDGE_ORBITS = Object.freeze([
    Object.freeze([0, 2, 4, 6]),
    Object.freeze([1, 3, 5, 7]),
    Object.freeze([8, 9, 10, 11]),
]);
const HTR_MOVES = Object.freeze([1, 4, 7, 10, 13, 16]); // U2 D2 R2 L2 F2 B2

function clampRandom(random) {
    const value = Number(random());
    if (!Number.isFinite(value)) return 0;
    if (value <= 0) return 0;
    if (value >= 1) return 0.999999999;
    return value;
}

function pickIndex(random, length) {
    return Math.floor(clampRandom(random) * length);
}

function inversionParity(perm) {
    let inversions = 0;
    for (let i = 0; i < perm.length; i += 1) {
        for (let j = i + 1; j < perm.length; j += 1) {
            if (perm[i] > perm[j]) inversions += 1;
        }
    }
    return inversions % 2;
}

function inversePositions(perm) {
    const posOf = new Array(perm.length);
    for (let position = 0; position < perm.length; position += 1) {
        posOf[perm[position]] = position;
    }
    return posOf;
}

function cornersInHalfTurnGroup(cp) {
    const posOf = inversePositions(cp);
    const restrictions = CORNER_TETRADS.map((tetrad) => {
        const localIndex = new Map(tetrad.map((position, index) => [position, index]));
        const mapped = [];
        for (const home of tetrad) {
            const position = posOf[home];
            if (!localIndex.has(position)) return null;
            mapped.push(localIndex.get(position));
        }
        return mapped;
    });
    const [first, second] = restrictions;
    if (!first || !second) return false;
    return V4.some((twist) => {
        for (let i = 0; i < 4; i += 1) {
            if (second[i] !== first[twist[i]]) return false;
        }
        return true;
    });
}

function edgesInHalfTurnGroup(ep) {
    const posOf = inversePositions(ep);
    let parityXor = 0;
    for (const orbit of EDGE_ORBITS) {
        const localIndex = new Map(orbit.map((position, index) => [position, index]));
        const mapped = [];
        for (const home of orbit) {
            const position = posOf[home];
            if (!localIndex.has(position)) return false;
            mapped.push(localIndex.get(position));
        }
        parityXor ^= inversionParity(mapped);
    }
    return parityXor === 0;
}

function isSliceSolved(cube) {
    for (let position = 0; position < 8; position += 1) {
        if (cube.ep[position] >= 8) return false;
    }
    for (let position = 8; position < 12; position += 1) {
        if (cube.ep[position] < 8) return false;
    }
    return true;
}

export function analyzeFmcCube(cube) {
    const cornersOriented = cube.co.every((value) => value === 0);
    const edgesOriented = cube.eo.every((value) => value === 0);
    const sliceSolved = isSliceSolved(cube);
    const dr = cornersOriented && edgesOriented && sliceSolved;
    const htr = dr && cornersInHalfTurnGroup(cube.cp) && edgesInHalfTurnGroup(cube.ep);
    const badEdges = [];
    for (let index = 0; index < 12; index += 1) {
        if (cube.eo[index] === 1) badEdges.push(index);
    }
    let stage = "not-dr";
    if (htr) stage = "htr";
    else if (dr) stage = "fake-htr";
    return {
        badEdges,
        conditions: { cornersOriented, edgesOriented, sliceSolved },
        dr,
        htr,
        stage,
    };
}

function buildCubeState(moves, simplify = true) {
    const ordered = simplify ? simplifyMoves(moves) : moves;
    const cube = applyMoves(new CubieCube(), ordered);
    const alg = movesToString(ordered);
    const facelets = applyAlgToFaceletsForPuzzle("3x3", alg);
    return { alg, cube, facelets };
}

function randomMoves(random, length, movePool, avoidSameFace = true) {
    const picks = [];
    let lastFace = -1;
    for (let i = 0; i < length; i += 1) {
        const candidates = avoidSameFace && lastFace >= 0
            ? movePool.filter((move) => Math.floor(move / 3) !== lastFace)
            : movePool;
        const move = candidates[pickIndex(random, candidates.length)];
        picks.push(move);
        lastFace = Math.floor(move / 3);
    }
    return picks;
}

function randomScrambleState(random) {
    const length = 20 + pickIndex(random, 5);
    const pool = Array.from({ length: 18 }, (_, index) => index);
    return buildCubeState(randomMoves(random, length, pool));
}

function randomDrState(random) {
    const length = 12 + pickIndex(random, 5);
    return buildCubeState(randomMoves(random, length, PHASE2_MOVES));
}

function randomHtrState(random) {
    const length = 12 + pickIndex(random, 5);
    return buildCubeState(randomMoves(random, length, HTR_MOVES));
}

const NEAR_DR_MOVES = Object.freeze([3, 5, 12, 14, 6, 8, 15, 17, 4, 13, 7, 16]);
// 上面顺序对应 R R' L L' F F' B B' R2 L2 F2 B2。

function randomNearDrState(random) {
    const base = randomDrState(random);
    for (let attempt = 0; attempt < 12; attempt += 1) {
        const extra = NEAR_DR_MOVES[pickIndex(random, NEAR_DR_MOVES.length)];
        const alg = `${base.alg} ${movesToString([extra])}`.trim();
        const cube = applyMoves(base.cube, [extra]);
        const info = analyzeFmcCube(cube);
        if (!info.dr) {
            return {
                alg,
                cube,
                facelets: applyAlgToFaceletsForPuzzle("3x3", alg),
            };
        }
    }
    return randomScrambleState(random);
}

function randomNonDrState(random) {
    for (let attempt = 0; attempt < 12; attempt += 1) {
        const state = randomScrambleState(random);
        if (!analyzeFmcCube(state.cube).dr) return state;
    }
    return buildCubeState([2]); // F：必定打破 EO
}

function randomNonHtrDrState(random) {
    for (let attempt = 0; attempt < 12; attempt += 1) {
        const state = randomDrState(random);
        const info = analyzeFmcCube(state.cube);
        if (info.dr && !info.htr) return state;
    }
    // 单步 U 一定在 DR 内、但不在半转群。
    return buildCubeState([0]);
}

function shuffleList(items, random) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = pickIndex(random, i + 1);
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
    }
    return copy;
}

function drawFromDeck(state, name, items, random) {
    if (!state[name] || !state[name].length) {
        state[name] = shuffleList(items, random);
    }
    return state[name].pop();
}

// 出题器：DR / HTR 用洗牌牌堆保证不同类别均衡出现，EO 每次生成随机打乱状态。
export function createFmcQuestionPicker(options = {}) {
    const random = typeof options.random === "function"
        ? options.random
        : () => Math.random();
    const decks = { dr: [], htr: [] };

    return {
        next(step = "eo") {
            if (step === "dr") {
                const category = drawFromDeck(decks, "dr", ["dr", "near", "random"], random);
                let state;
                if (category === "dr") state = randomDrState(random);
                else if (category === "near") state = randomNearDrState(random);
                else state = randomNonDrState(random);
                const info = analyzeFmcCube(state.cube);
                return {
                    step: "dr",
                    alg: state.alg,
                    facelets: state.facelets,
                    answer: {
                        conditions: info.conditions,
                        dr: info.dr,
                    },
                };
            }
            if (step === "htr") {
                const category = drawFromDeck(decks, "htr", ["htr", "fake-htr", "not-dr"], random);
                let state;
                let expectedStage;
                if (category === "htr") {
                    state = randomHtrState(random);
                    expectedStage = "htr";
                } else if (category === "fake-htr") {
                    state = randomNonHtrDrState(random);
                    expectedStage = "fake-htr";
                } else {
                    state = randomNonDrState(random);
                    expectedStage = "not-dr";
                }
                const info = analyzeFmcCube(state.cube);
                return {
                    step: "htr",
                    alg: state.alg,
                    facelets: state.facelets,
                    answer: {
                        stage: info.stage,
                        conditions: info.conditions,
                        dr: info.dr,
                        htr: info.htr,
                        expectedStage,
                    },
                };
            }

            const state = randomScrambleState(random);
            const info = analyzeFmcCube(state.cube);
            return {
                step: "eo",
                alg: state.alg,
                facelets: state.facelets,
                answer: {
                    badEdges: info.badEdges,
                },
            };
        },
    };
}
