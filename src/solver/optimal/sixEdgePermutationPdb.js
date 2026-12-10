// 六条指定棱块位置的全局 HTM 投影表：12P6 = 665,280 个状态。

import { CubieCube, N_MOVE, moveInto } from "../../scramble/wca/puzzles/333/cubie.js";

const TRACKED_EDGES = 6;
const STATE_COUNT = 665_280;
const UNVISITED = 255;
const RADICES = [12, 11, 10, 9, 8, 7];

function bitCount(value) {
    let count = 0;
    let bits = value;
    while (bits) {
        bits &= bits - 1;
        count++;
    }
    return count;
}

function rankPositions(positions) {
    let rank = 0;
    let available = (1 << 12) - 1;
    for (let index = 0; index < TRACKED_EDGES; index++) {
        const position = positions[index];
        const lower = available & ((1 << position) - 1);
        const digit = bitCount(lower);
        rank = rank * RADICES[index] + digit;
        available &= ~(1 << position);
    }
    return rank;
}

function unrankPositions(rank, positions) {
    const digits = new Uint8Array(TRACKED_EDGES);
    let remainder = rank;
    for (let index = TRACKED_EDGES - 1; index >= 0; index--) {
        digits[index] = remainder % RADICES[index];
        remainder = Math.floor(remainder / RADICES[index]);
    }

    let available = (1 << 12) - 1;
    for (let index = 0; index < TRACKED_EDGES; index++) {
        let digit = digits[index];
        for (let position = 0; position < 12; position++) {
            if ((available & (1 << position)) === 0) continue;
            if (digit === 0) {
                positions[index] = position;
                available &= ~(1 << position);
                break;
            }
            digit--;
        }
    }
}

function buildMovePositionMap() {
    const identity = new CubieCube();
    const moved = new CubieCube();
    const destination = Array.from({ length: N_MOVE }, () => new Uint8Array(12));

    for (let move = 0; move < N_MOVE; move++) {
        moveInto(identity, move, moved);
        for (let position = 0; position < 12; position++) {
            destination[move][moved.ep[position]] = position;
        }
    }
    return destination;
}

export function buildSixEdgePermutationPdb() {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const movePosition = buildMovePositionMap();
    const moveTable = new Uint32Array(STATE_COUNT * N_MOVE);
    const positions = new Uint8Array(TRACKED_EDGES);

    for (let state = 0; state < STATE_COUNT; state++) {
        unrankPositions(state, positions);
        const offset = state * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            const map = movePosition[move];
            const nextPositions = new Uint8Array(TRACKED_EDGES);
            for (let edge = 0; edge < TRACKED_EDGES; edge++) {
                nextPositions[edge] = map[positions[edge]];
            }
            moveTable[offset + move] = rankPositions(nextPositions);
        }
    }

    const distance = new Uint8Array(STATE_COUNT);
    distance.fill(UNVISITED);
    const solved = rankPositions(new Uint8Array([0, 1, 2, 3, 4, 5]));
    const queue = new Uint32Array(STATE_COUNT);
    distance[solved] = 0;
    queue[0] = solved;
    let head = 0;
    let tail = 1;
    let maxDistance = 0;

    while (head < tail) {
        const state = queue[head++];
        const nextDistance = distance[state] + 1;
        const offset = state * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            const next = moveTable[offset + move];
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            maxDistance = Math.max(maxDistance, nextDistance);
            queue[tail++] = next;
        }
    }

    if (tail !== STATE_COUNT) throw new Error(`六棱排列 PDB 未覆盖全部状态：${tail}/${STATE_COUNT}`);
    const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt;
    return { distance, moveTable, maxDistance, buildMs: elapsedMs, solvedIndex: solved };
}

// 搜索热路径内每个节点都会调用，标量展开避免每次分配小数组。
export function sixEdgePermutationLowerBound(cube, pdb) {
    let p0 = 0;
    let p1 = 0;
    let p2 = 0;
    let p3 = 0;
    let p4 = 0;
    let p5 = 0;
    for (let position = 0; position < 12; position++) {
        const edge = cube.ep[position];
        if (edge === 0) p0 = position;
        else if (edge === 1) p1 = position;
        else if (edge === 2) p2 = position;
        else if (edge === 3) p3 = position;
        else if (edge === 4) p4 = position;
        else if (edge === 5) p5 = position;
    }

    let available = (1 << 12) - 1;
    let rank = bitCount(available & ((1 << p0) - 1));
    available &= ~(1 << p0);
    rank = rank * 11 + bitCount(available & ((1 << p1) - 1));
    available &= ~(1 << p1);
    rank = rank * 10 + bitCount(available & ((1 << p2) - 1));
    available &= ~(1 << p2);
    rank = rank * 9 + bitCount(available & ((1 << p3) - 1));
    available &= ~(1 << p3);
    rank = rank * 8 + bitCount(available & ((1 << p4) - 1));
    available &= ~(1 << p4);
    rank = rank * 7 + bitCount(available & ((1 << p5) - 1));
    return pdb.distance[rank];
}

export function sixEdgePermutationBoundLayer(pdb) {
    return {
        name: "six-edge-permutation",
        admissible: true,
        query: (cube) => sixEdgePermutationLowerBound(cube, pdb),
    };
}
