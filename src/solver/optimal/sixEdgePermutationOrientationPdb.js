// 六条指定棱的位置 + 朝向 HTM 全局投影表：12P6 × 2^6 = 42,577,920 个状态。
// 位置与朝向分别推进：位置用 12P6 转移表，朝向用“离开某槽是否翻转”的掩码异或。

import { CubieCube, N_MOVE, moveInto } from "../../scramble/wca/puzzles/333/cubie.js";

const GROUP_SIZE = 6;
const RADICES = [12, 11, 10, 9, 8, 7];
const POSITION_COUNT = 665_280;
const ORIENTATION_COUNT = 2 ** GROUP_SIZE;
const UNVISITED = 255;

export const SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT = POSITION_COUNT * ORIENTATION_COUNT;
export const DEFAULT_SIX_EDGE_GROUP = Object.freeze([0, 1, 2, 3, 4, 5]);

function assertEdges(edges) {
    if (!Array.isArray(edges) || edges.length !== GROUP_SIZE) {
        throw new TypeError(`六棱分组必须是 ${GROUP_SIZE} 个棱块编号`);
    }
    const seen = new Set();
    for (const edge of edges) {
        if (!Number.isInteger(edge) || edge < 0 || edge >= 12) throw new RangeError(`非法棱块编号：${edge}`);
        if (seen.has(edge)) throw new RangeError(`六棱分组重复：${edge}`);
        seen.add(edge);
    }
}

function bitCount(value) {
    let count = 0;
    let bits = value;
    while (bits) {
        bits &= bits - 1;
        count++;
    }
    return count;
}

// rankPositions 的逆过程：把 12P6 序号还原成 6 个槽位。
function unrankPositions(rank, positions) {
    let remainder = rank;
    for (let index = GROUP_SIZE - 1; index >= 0; index--) {
        positions[index] = remainder % RADICES[index];
        remainder = Math.floor(remainder / RADICES[index]);
    }
    let available = (1 << 12) - 1;
    for (let index = 0; index < GROUP_SIZE; index++) {
        let digit = positions[index];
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

function rankPositions(positions) {
    let rank = 0;
    let available = (1 << 12) - 1;
    for (let index = 0; index < GROUP_SIZE; index++) {
        rank = rank * RADICES[index] + bitCount(available & ((1 << positions[index]) - 1));
        available &= ~(1 << positions[index]);
    }
    return rank;
}

export function buildSixEdgePermutationOrientationMoveTables(edges = DEFAULT_SIX_EDGE_GROUP) {
    assertEdges(edges);
    const identity = new CubieCube();
    const moved = new CubieCube();
    const destinations = new Uint8Array(N_MOVE * 12);
    const slotFlips = new Uint8Array(N_MOVE * 12);
    for (let move = 0; move < N_MOVE; move++) {
        moveInto(identity, move, moved);
        for (let position = 0; position < 12; position++) {
            destinations[move * 12 + moved.ep[position]] = position;
        }
        for (let position = 0; position < 12; position++) {
            slotFlips[move * 12 + position] = moved.eo[destinations[move * 12 + position]];
        }
    }

    const positionMove = new Uint32Array(POSITION_COUNT * N_MOVE);
    const orientationXor = new Uint8Array(POSITION_COUNT * N_MOVE);
    const positions = new Uint8Array(GROUP_SIZE);
    const nextPositions = new Uint8Array(GROUP_SIZE);

    for (let state = 0; state < POSITION_COUNT; state++) {
        unrankPositions(state, positions);
        const offset = state * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            for (let index = 0; index < GROUP_SIZE; index++) {
                nextPositions[index] = destinations[move * 12 + positions[index]];
            }
            positionMove[offset + move] = rankPositions(nextPositions);

            let mask = 0;
            for (let index = 0; index < GROUP_SIZE; index++) {
                if (slotFlips[move * 12 + positions[index]]) mask |= 1 << index;
            }
            orientationXor[offset + move] = mask;
        }
    }

    return { edges: [...edges], positionMove, orientationXor };
}

export function sixEdgePermutationOrientationIndex(cube, pdb) {
    const [e0, e1, e2, e3, e4, e5] = pdb.edges;
    let p0 = 0;
    let p1 = 0;
    let p2 = 0;
    let p3 = 0;
    let p4 = 0;
    let p5 = 0;
    for (let position = 0; position < 12; position++) {
        const edge = cube.ep[position];
        if (edge === e0) p0 = position;
        else if (edge === e1) p1 = position;
        else if (edge === e2) p2 = position;
        else if (edge === e3) p3 = position;
        else if (edge === e4) p4 = position;
        else if (edge === e5) p5 = position;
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

    const orientation = cube.eo[p0]
        | (cube.eo[p1] << 1)
        | (cube.eo[p2] << 2)
        | (cube.eo[p3] << 3)
        | (cube.eo[p4] << 4)
        | (cube.eo[p5] << 5);
    return rank * ORIENTATION_COUNT + orientation;
}

export function buildSixEdgePermutationOrientationPdb({ edges = DEFAULT_SIX_EDGE_GROUP } = {}) {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const { positionMove, orientationXor } = buildSixEdgePermutationOrientationMoveTables(edges);
    const distance = new Uint8Array(SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT);
    distance.fill(UNVISITED);
    const queue = new Uint32Array(SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT);
    // 复原态的位置是该组棱块各自的槽位，只有 0–5 组才恰好排在 0。
    const solvedPositions = Uint8Array.from(edges);
    const solvedIndex = rankPositions(solvedPositions) * ORIENTATION_COUNT;
    let head = 0;
    let tail = 1;
    distance[solvedIndex] = 0;
    queue[0] = solvedIndex;
    let maxDistance = 0;

    while (head < tail) {
        const state = queue[head++];
        const positionRank = (state / ORIENTATION_COUNT) | 0;
        const orientation = state - positionRank * ORIENTATION_COUNT;
        const nextDistance = distance[state] + 1;
        const base = positionRank * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            const next = positionMove[base + move] * ORIENTATION_COUNT + (orientation ^ orientationXor[base + move]);
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            if (nextDistance > maxDistance) maxDistance = nextDistance;
            queue[tail++] = next;
        }
    }

    if (tail !== SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT) {
        throw new Error(`六棱位置 + 朝向 PDB 未覆盖全部状态：${tail}/${SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT}`);
    }
    return {
        distance,
        edges: [...edges],
        maxDistance,
        solvedIndex,
        stateCount: SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT,
        buildMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt,
    };
}

export function sixEdgePermutationOrientationLowerBound(cube, pdb) {
    return pdb.distance[sixEdgePermutationOrientationIndex(cube, pdb)];
}

export function sixEdgePermutationOrientationBoundLayer(pdb, name = "six-edge-permutation-orientation") {
    const layer = {
        name,
        admissible: true,
        query: (cube) => sixEdgePermutationOrientationLowerBound(cube, pdb),
    };
    // 分片表附带前沿预取与等待钩子；整表没有 reader，保持纯同步层。
    if (pdb?.reader?.prefetchIndex) {
        layer.prefetch = (cube) => pdb.reader.prefetchIndex(sixEdgePermutationOrientationIndex(cube, pdb));
        layer.whenIdle = () => pdb.reader.whenIdle();
    }
    return layer;
}
