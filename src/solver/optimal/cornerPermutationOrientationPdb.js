// 角排列 + 角朝向的 HTM 全局投影表：8! × 3^7 = 88,179,840 个状态。
// 只保存距离字节；移动在投影上按“排列 × 朝向”的直积推进。

import {
    CubieCube,
    N_MOVE,
    N_PERM,
    N_TWIST,
    getCPerm,
    getTwist,
    moveInto,
    setCPerm,
    setTwist,
} from "../../scramble/wca/puzzles/333/cubie.js";

const UNVISITED = 255;

export const CORNER_PERMUTATION_ORIENTATION_STATE_COUNT = N_PERM * N_TWIST;

// 角排列与角朝向在面转下各自独立推进，直积索引可直接由两张小转移表拼接。
export function buildCornerPermutationOrientationMoveTables() {
    const permutationMove = new Uint16Array(N_PERM * N_MOVE);
    const orientationMove = new Uint16Array(N_TWIST * N_MOVE);
    const cube = new CubieCube();
    const next = new CubieCube();

    for (let permutation = 0; permutation < N_PERM; permutation++) {
        setCPerm(cube, permutation);
        const offset = permutation * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, next);
            permutationMove[offset + move] = getCPerm(next);
        }
    }
    for (let orientation = 0; orientation < N_TWIST; orientation++) {
        setTwist(cube, orientation);
        const offset = orientation * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, next);
            orientationMove[offset + move] = getTwist(next);
        }
    }

    return { permutationMove, orientationMove };
}

export function cornerPermutationOrientationIndex(cube) {
    return getCPerm(cube) * N_TWIST + getTwist(cube);
}

export function buildCornerPermutationOrientationPdb() {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const { permutationMove, orientationMove } = buildCornerPermutationOrientationMoveTables();
    const stateCount = CORNER_PERMUTATION_ORIENTATION_STATE_COUNT;
    const distance = new Uint8Array(stateCount);
    distance.fill(UNVISITED);
    const queue = new Uint32Array(stateCount);
    let head = 0;
    let tail = 1;
    distance[0] = 0;
    queue[0] = 0;
    let maxDistance = 0;

    while (head < tail) {
        const state = queue[head++];
        const permutation = (state / N_TWIST) | 0;
        const orientation = state - permutation * N_TWIST;
        const nextDistance = distance[state] + 1;
        const permutationBase = permutation * N_MOVE;
        const orientationBase = orientation * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            const next = permutationMove[permutationBase + move] * N_TWIST + orientationMove[orientationBase + move];
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            if (nextDistance > maxDistance) maxDistance = nextDistance;
            queue[tail++] = next;
        }
    }

    if (tail !== stateCount) throw new Error(`角排列 + 朝向 PDB 未覆盖全部状态：${tail}/${stateCount}`);
    return {
        distance,
        maxDistance,
        stateCount,
        buildMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt,
    };
}

export function cornerPermutationOrientationLowerBound(cube, pdb) {
    return pdb.distance[cornerPermutationOrientationIndex(cube)];
}

export function cornerPermutationOrientationBoundLayer(pdb) {
    const layer = {
        name: "corner-permutation-orientation",
        admissible: true,
        query: (cube) => cornerPermutationOrientationLowerBound(cube, pdb),
    };
    // 分片表附带前沿预取与等待钩子；整表没有 reader，保持纯同步层。
    if (pdb?.reader?.prefetchIndex) {
        layer.prefetch = (cube) => pdb.reader.prefetchIndex(cornerPermutationOrientationIndex(cube));
        layer.whenIdle = () => pdb.reader.whenIdle();
    }
    return layer;
}
