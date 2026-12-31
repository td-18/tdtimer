// SPDX-License-Identifier: GPL-3.0-only
//
// FTO 随机状态与记号辅助。
// 面序沿用 csTimer / WCA FTO 记法：U F BR BL D B R L（每个面顺/逆 120°）。

import { ftosolver } from "./solver.js";

export const FTO_FACES = Object.freeze(["U", "F", "BR", "BL", "D", "B", "R", "L"]);
export const FTO_MOVE_NAMES = Object.freeze(
    FTO_FACES.flatMap((face) => [face, `${face}'`])
);

const FACE_INDEX = new Map(FTO_FACES.map((face, index) => [face, index]));
const FtoCubie = ftosolver.FtoCubie;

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

export function moveIndexForToken(token) {
    const prime = token.endsWith("'");
    const face = prime ? token.slice(0, -1) : token;
    const faceIndex = FACE_INDEX.get(face);
    if (faceIndex === undefined) {
        throw new Error(`非法 FTO 动作: ${token}`);
    }
    return faceIndex * 2 + (prime ? 1 : 0);
}

export function applyFtoTokens(state, tokens) {
    let current = state;
    for (const token of tokens) {
        current = FtoCubie.FtoMult(
            current,
            FtoCubie.moveCube[moveIndexForToken(token)],
            null
        );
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
        const tokens = tokenizeFtoAlg(detail.scramble);
        if (tokens.length < minLength) {
            retries++;
            continue;
        }

        // 求解器收尾应得到每面同色的还原态（允许整体转向）。
        const solvedState = applyFtoTokens(detail.fc, tokenizeFtoAlg(detail.solution));
        if (!isUniformFtoFacelet(solvedState.toFaceCube())) {
            throw new Error("FTO 打乱求解校验失败：求解结果未还原");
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
