// cperm × slice 联合 PDB 的离线构建与可采纳性检查。
//
// cperm 与 slice 两个投影互相独立：角排列只随角块动作变化，slice 只读
// 8–11 号棱块占据的位置。因此联合状态可以直接用 40,320 × 495 的乘积编号，
// 单步转移拆成「角排列转移表」和「slice 转移表」两次查表，无需重放整块模型。
//
// 构建与检查都只依赖 `cubie.js` 的坐标定义，和搜索侧 `jointPdb.js` 共用同一编号。

import {
    CubieCube,
    N_MOVE,
    N_SLICE,
    getSlice,
    moveInto,
    setSlice,
} from "../../src/scramble/wca/puzzles/333/cubie.js";
import { buildCornerPermutationPdb } from "../../src/solver/optimal/cornerPermutationPdb.js";
import { CPERM_SLICE_STATE_COUNT } from "../../src/solver/optimal/jointPdb.js";

const UNVISITED = 255;

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** 495 个 slice 编号在 18 个动作下的转移表。 */
export function buildSliceMoveTable() {
    const table = new Uint16Array(N_SLICE * N_MOVE);
    const cube = new CubieCube();
    const next = new CubieCube();
    for (let slice = 0; slice < N_SLICE; slice++) {
        setSlice(cube, slice);
        const offset = slice * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, next);
            table[offset + move] = getSlice(next);
        }
    }
    return table;
}

/**
 * 从复原态做全量 BFS。返回 1 字节/状态的距离表、最大距离与耗时。
 * 复用 `cornerPermutationPdb.js` 的角排列转移表，避免维护第二套编号。
 */
export function buildCpermSlicePdb({ onProgress } = {}) {
    const startedAt = now();
    const { moveTable: cpermMove } = buildCornerPermutationPdb();
    const sliceMove = buildSliceMoveTable();

    const distance = new Uint8Array(CPERM_SLICE_STATE_COUNT);
    distance.fill(UNVISITED);
    const queue = new Uint32Array(CPERM_SLICE_STATE_COUNT);
    let head = 0;
    let tail = 0;
    let maxDistance = 0;
    let lastProgress = 0;

    distance[0] = 0;
    queue[tail++] = 0;

    while (head < tail) {
        const state = queue[head++];
        const cperm = (state / N_SLICE) | 0;
        const slice = state - cperm * N_SLICE;
        const nextDistance = distance[state] + 1;
        const cpermOffset = cperm * N_MOVE;
        const sliceOffset = slice * N_MOVE;

        for (let move = 0; move < N_MOVE; move++) {
            const next = cpermMove[cpermOffset + move] * N_SLICE + sliceMove[sliceOffset + move];
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            if (nextDistance > maxDistance) maxDistance = nextDistance;
            queue[tail++] = next;
        }

        if (tail - lastProgress >= 1_000_000) {
            lastProgress = tail;
            onProgress?.({ states: tail, maxDistance });
        }
    }

    if (tail !== CPERM_SLICE_STATE_COUNT) {
        throw new Error(`cperm × slice 未覆盖全部状态：${tail}/${CPERM_SLICE_STATE_COUNT}`);
    }
    if (distance[0] !== 0) {
        throw new Error(`cperm × slice 起点距离不是 0：${distance[0]}`);
    }

    return {
        distance,
        stateCount: CPERM_SLICE_STATE_COUNT,
        maxDistance,
        solvedIndex: 0,
        buildMs: now() - startedAt,
    };
}

/**
 * 全量可采纳性检查：每个状态 × 18 个动作都断言 d(next) ≤ d(state) + 1。
 * 同时统计距离是否出现「单步下降超过 1」，正常 BFS 表应为 0。
 */
export function verifyCpermSliceAdmissibility(distance, { onProgress } = {}) {
    const startedAt = now();
    const cpermMove = buildCornerPermutationPdb().moveTable;
    const sliceMove = buildSliceMoveTable();
    let checked = 0;
    let violations = 0;
    let dropViolations = 0;
    let lastProgress = 0;

    for (let state = 0; state < CPERM_SLICE_STATE_COUNT; state++) {
        const current = distance[state];
        if (current === UNVISITED) throw new Error(`距离表存在未访问状态：${state}`);
        const cperm = (state / N_SLICE) | 0;
        const slice = state - cperm * N_SLICE;
        const cpermOffset = cperm * N_MOVE;
        const sliceOffset = slice * N_MOVE;

        for (let move = 0; move < N_MOVE; move++) {
            const next = cpermMove[cpermOffset + move] * N_SLICE + sliceMove[sliceOffset + move];
            const nextDistance = distance[next];
            checked++;
            if (nextDistance > current + 1) violations++;
            if (nextDistance < current - 1) dropViolations++;
        }

        if (state - lastProgress >= 1_000_000) {
            lastProgress = state;
            onProgress?.({ states: state, checked, violations, dropViolations });
        }
    }

    return {
        checked,
        violations,
        dropViolations,
        verifyMs: now() - startedAt,
    };
}
