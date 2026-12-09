// 全角排列投影的 HTM 模式数据库，40,320 个状态，按 18 个面转 BFS。

import {
    CubieCube,
    N_MOVE,
    N_PERM,
    getCPerm,
    moveInto,
    setCPerm,
} from "../../scramble/wca/puzzles/333/cubie.js";

const UNVISITED = 255;

export function buildCornerPermutationPdb() {
    const moveTable = new Uint16Array(N_PERM * N_MOVE);
    const cube = new CubieCube();
    const next = new CubieCube();

    for (let permutation = 0; permutation < N_PERM; permutation++) {
        setCPerm(cube, permutation);
        const offset = permutation * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, next);
            moveTable[offset + move] = getCPerm(next);
        }
    }

    const distance = new Uint8Array(N_PERM);
    distance.fill(UNVISITED);
    distance[0] = 0;
    const queue = new Uint16Array(N_PERM);
    let head = 0;
    let tail = 1;
    queue[0] = 0;

    while (head < tail) {
        const state = queue[head++];
        const nextDistance = distance[state] + 1;
        const offset = state * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            const nextState = moveTable[offset + move];
            if (distance[nextState] !== UNVISITED) continue;
            distance[nextState] = nextDistance;
            queue[tail++] = nextState;
        }
    }

    if (tail !== N_PERM) throw new Error(`角排列 PDB 未覆盖全部状态：${tail}/${N_PERM}`);
    return { distance, moveTable, maxDistance: Math.max(...distance) };
}

export function cornerPermutationLowerBound(cube, pdb) {
    return pdb.distance[getCPerm(cube)];
}

export function cornerPermutationBoundLayer(pdb) {
    return {
        name: "corner-permutation",
        admissible: true,
        query: (cube) => cornerPermutationLowerBound(cube, pdb),
    };
}
