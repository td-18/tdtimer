// SPDX-License-Identifier: GPL-3.0-only
//
// FTO 随机状态与记号辅助。
// 面序沿用 csTimer / WCA FTO 记法：U F BR BL D B R L（每个面顺/逆 120°）。
// 同时支持 cubing.js 口径的切片 2X（2U）与小写宽层 x（u / bl），宽层 = 面转 + 切片。
// 随机状态仍由面转求解器给出；输出前把若干面转改写成等价的宽层 + 切片。

import { ftosolver } from "./solver.js";

export const FTO_FACES = Object.freeze(["U", "F", "BR", "BL", "D", "B", "R", "L"]);
export const FTO_MOVE_NAMES = Object.freeze(
    FTO_FACES.flatMap((face) => [face, `${face}'`])
);

const FACE_INDEX = new Map(FTO_FACES.map((face, index) => [face, index]));
const FtoCubie = ftosolver.FtoCubie;

function multiplyCubes(...cubes) {
    return FtoCubie.FtoMult(...cubes, null);
}

function inverseSymCube(index) {
    const source = FtoCubie.symCube[index];
    const identity = new FtoCubie();
    for (const candidate of FtoCubie.symCube) {
        if (identity.isEqual(multiplyCubes(source, candidate))) return candidate;
    }
    throw new Error(`FTO 对称逆变换缺失: ${index}`);
}

function squareCube(cube) {
    return multiplyCubes(cube, cube);
}

function buildFtoMoveCubes() {
    const moves = new Map();
    const addPair = (name, cube) => {
        moves.set(name, cube);
        moves.set(`${name}'`, squareCube(cube));
    };

    for (const face of FTO_FACES) {
        const index = FACE_INDEX.get(face);
        addPair(face, FtoCubie.moveCube[index * 2]);
    }

    // 求解器内置 U / R 宽层；其余六面用它的整颗转向对称共轭得到。
    const wideU = FtoCubie.moveCube[16];
    const wideR = FtoCubie.moveCube[20];
    const g1 = FtoCubie.symCube[1];
    const gi1 = inverseSymCube(1);
    const g3 = FtoCubie.symCube[3];
    const gi3 = inverseSymCube(3);
    const g4 = FtoCubie.symCube[4];
    const gi4 = inverseSymCube(4);
    const g5 = FtoCubie.symCube[5];
    const gi5 = inverseSymCube(5);
    const wideCube = {
        U: wideU,
        F: multiplyCubes(g3, wideU, gi3),
        BR: multiplyCubes(gi5, wideU, g5),
        BL: multiplyCubes(gi4, wideU, g4),
        D: multiplyCubes(g4, wideR, gi4),
        B: multiplyCubes(g1, wideR, gi1),
        R: wideR,
        L: multiplyCubes(gi1, wideR, g1),
    };

    for (const face of FTO_FACES) {
        const wide = wideCube[face];
        addPair(face.toLowerCase(), wide);
        const faceInverse = FtoCubie.moveCube[FACE_INDEX.get(face) * 2 + 1];
        // u = U 2U，2U = u U'；切片与宽层同向 120°。
        addPair(`2${face}`, multiplyCubes(wide, faceInverse));
    }

    return moves;
}

const MOVE_CUBES = buildFtoMoveCubes();

function randomPerm(n, intFn) {
    const arr = Array.from({ length: n }, (_, index) => index);
    for (let i = n - 1; i > 0; i--) {
        const j = intFn(i + 1);
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

function permutationParity(arr) {
    let parity = 0;
    for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
            if (arr[j] < arr[i]) parity ^= 1;
        }
    }
    return parity;
}

function makeEvenPerm(n, intFn) {
    const perm = randomPerm(n, intFn);
    if (permutationParity(perm)) {
        const tmp = perm[0];
        perm[0] = perm[1];
        perm[1] = tmp;
    }
    return perm;
}

function makeCenterPerm(intFn) {
    const perm = makeEvenPerm(12, intFn);
    return perm;
}

/** 生成一个合法随机状态（cp/co/ep 与两组中心各 12 枚）。 */
export function generateRandomFtoState(intFn) {
    const cp = makeEvenPerm(6, intFn);
    const ep = makeEvenPerm(12, intFn);
    const co = Array.from({ length: 6 }, () => intFn(2));
    if (co.reduce((sum, value) => sum + value, 0) % 2 !== 0) {
        co[0] ^= 1;
    }
    const uf = makeCenterPerm(intFn);
    const rl = makeCenterPerm(intFn);
    return new FtoCubie(cp, co, ep, uf, rl);
}

export function tokenizeFtoAlg(alg) {
    return String(alg || "").trim().split(/\s+/).filter(Boolean);
}

export function invertFtoTokens(tokens) {
    return tokens.slice().reverse().map((token) => (
        token.endsWith("'") ? token.slice(0, -1) : `${token}'`
    ));
}

function faceNameOf(token) {
    return token.endsWith("'") ? token.slice(0, -1) : token;
}

function isFaceToken(token) {
    return FACE_INDEX.has(faceNameOf(token));
}

// U = u 2U'，U' = u' 2U。改写后状态不变，打乱文本会出现切片和宽层。
export function expandFtoFaceToken(token) {
    const face = faceNameOf(token);
    if (!FACE_INDEX.has(face)) {
        throw new Error(`非法 FTO 面转: ${token}`);
    }
    const wide = face.toLowerCase();
    return token.endsWith("'") ? [`${wide}'`, `2${face}`] : [wide, `2${face}'`];
}

export function rewriteFtoScrambleNotation(tokens, intFn, expandCount = 3) {
    const faceIndexes = [];
    tokens.forEach((token, index) => {
        if (isFaceToken(token)) faceIndexes.push(index);
    });
    if (!faceIndexes.length) return tokens.slice();

    const chosen = new Set();
    const pool = faceIndexes.slice();
    const target = Math.min(expandCount, pool.length);
    while (chosen.size < target) {
        const pick = intFn(pool.length);
        chosen.add(pool[pick]);
        pool.splice(pick, 1);
    }

    const rewritten = [];
    tokens.forEach((token, index) => {
        if (chosen.has(index)) rewritten.push(...expandFtoFaceToken(token));
        else rewritten.push(token);
    });
    return rewritten;
}

export function moveCubeForToken(token) {
    const cube = MOVE_CUBES.get(token);
    if (!cube) {
        throw new Error(`非法 FTO 动作: ${token}`);
    }
    return cube;
}

export function applyFtoTokens(state, tokens) {
    let current = state;
    for (const token of tokens) {
        current = FtoCubie.FtoMult(current, moveCubeForToken(token), null);
    }
    return current;
}

export function isUniformFtoFacelet(facelet) {
    if (!facelet || facelet.length !== 72) return false;
    for (let face = 0; face < 8; face++) {
        const base = face * 9;
        const color = facelet[base];
        for (let i = 1; i < 9; i++) {
            if (facelet[base + i] !== color) return false;
        }
    }
    return true;
}

export function isSolvedFtoState(state) {
    return new FtoCubie().isEqual(state);
}

export function applyFtoScramble(text) {
    return applyFtoTokens(new FtoCubie(), tokenizeFtoAlg(text));
}

/**
 * 随机状态 -> 启发式求解 -> 逆序列输出；并校验收敛与逆序列复算。
 * 4b3 至少 4 步：长度 <= 3 的状态重新抽取。
 */
export function generateRandomFtoScramble(intFn, options = {}) {
    const maxAttempts = options.maxAttempts || 24;
    const minLength = options.minLength || 4;
    let retries = 0;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const target = generateRandomFtoState(intFn);
        const facelet = target.toFaceCube();
        const detail = ftosolver.solveFaceletDetailed(facelet);
        if (!detail || detail.scramble === "FTO Solver ERROR!") {
            retries++;
            continue;
        }
        const faceTokens = tokenizeFtoAlg(detail.scramble);
        if (faceTokens.length < minLength) {
            retries++;
            continue;
        }

        // 求解器收尾应得到每面同色的还原态（允许整体转向）。
        const solvedState = applyFtoTokens(detail.fc, tokenizeFtoAlg(detail.solution));
        if (!isUniformFtoFacelet(solvedState.toFaceCube())) {
            throw new Error("FTO 打乱求解校验失败：求解结果未还原");
        }

        const tokens = rewriteFtoScrambleNotation(faceTokens, intFn);
        const faceState = applyFtoTokens(new FtoCubie(), faceTokens);
        const rewrittenState = applyFtoTokens(new FtoCubie(), tokens);
        if (!faceState.isEqual(rewrittenState)) {
            throw new Error("FTO 打乱切片 / 宽层改写改变了状态");
        }

        // 独立复算：从复原态应用打乱，再应用逆序列应回到复原态。
        const scrambled = applyFtoTokens(new FtoCubie(), tokens);
        const back = applyFtoTokens(scrambled, invertFtoTokens(tokens));
        if (!isSolvedFtoState(back)) {
            throw new Error("FTO 打乱逆序列复算失败");
        }

        return {
            text: tokens.join(" "),
            tokens,
            retries,
        };
    }

    throw new Error(`FTO 在 ${maxAttempts} 次尝试内没有生成合法打乱`);
}
