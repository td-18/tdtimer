// 三个指定角块位置 + 完整棱块朝向的全局 HTM 投影表。

import { CubieCube, N_MOVE, moveInto } from "../../scramble/wca/puzzles/333/cubie.js";

const TRACKED_CORNERS = 3;
const CORNER_STATE_COUNT = 8 * 7 * 6;
const EDGE_ORIENTATION_COUNT = 2 ** 11;
const STATE_COUNT = CORNER_STATE_COUNT * EDGE_ORIENTATION_COUNT;
const UNVISITED = 255;

function bitCount(value) {
    let count = 0;
    for (let bits = value; bits; bits &= bits - 1) count++;
    return count;
}

function rankPositions(positions) {
    let rank = 0;
    let available = (1 << 8) - 1;
    for (let index = 0; index < TRACKED_CORNERS; index++) {
        const lower = available & ((1 << positions[index]) - 1);
        rank = rank * (8 - index) + bitCount(lower);
        available &= ~(1 << positions[index]);
    }
    return rank;
}

function unrankPositions(rank, positions) {
    const digits = new Uint8Array(TRACKED_CORNERS);
    let remainder = rank;
    for (let index = TRACKED_CORNERS - 1; index >= 0; index--) {
        const radix = 8 - index;
        digits[index] = remainder % radix;
        remainder = Math.floor(remainder / radix);
    }
    let available = (1 << 8) - 1;
    for (let index = 0; index < TRACKED_CORNERS; index++) {
        let digit = digits[index];
        for (let position = 0; position < 8; position++) {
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

function rankOrientation(eo) {
    let rank = 0;
    for (let index = 0; index < 11; index++) rank = rank * 2 + eo[index];
    return rank;
}

function unrankOrientation(rank, eo) {
    let remainder = rank;
    let parity = 0;
    for (let index = 10; index >= 0; index--) {
        eo[index] = remainder & 1;
        parity ^= eo[index];
        remainder >>>= 1;
    }
    eo[11] = parity;
}

function stateIndex(positions, eo) {
    return rankPositions(positions) * EDGE_ORIENTATION_COUNT + rankOrientation(eo);
}

function buildMoveMap() {
    const identity = new CubieCube();
    const moved = new CubieCube();
    const cornerMap = Array.from({ length: N_MOVE }, () => new Uint8Array(8));
    const edgeMap = Array.from({ length: N_MOVE }, () => new Uint8Array(12));
    const edgeFlip = Array.from({ length: N_MOVE }, () => new Uint8Array(12));
    for (let move = 0; move < N_MOVE; move++) {
        moveInto(identity, move, moved);
        for (let position = 0; position < 8; position++) cornerMap[move][moved.cp[position]] = position;
        for (let position = 0; position < 12; position++) {
            const source = moved.ep[position];
            edgeMap[move][source] = position;
            edgeFlip[move][source] = moved.eo[position];
        }
    }
    return { cornerMap, edgeMap, edgeFlip };
}

export function buildCornerThreePositionEoPdb() {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const { cornerMap, edgeMap, edgeFlip } = buildMoveMap();
    const moveTable = new Uint32Array(STATE_COUNT * N_MOVE);
    const positions = new Uint8Array(TRACKED_CORNERS);
    const eo = new Uint8Array(12);
    const nextPositions = new Uint8Array(TRACKED_CORNERS);
    const nextEo = new Uint8Array(12);

    for (let state = 0; state < STATE_COUNT; state++) {
        const cornerRank = Math.floor(state / EDGE_ORIENTATION_COUNT);
        const orientationRank = state % EDGE_ORIENTATION_COUNT;
        unrankPositions(cornerRank, positions);
        unrankOrientation(orientationRank, eo);
        for (let move = 0; move < N_MOVE; move++) {
            for (let index = 0; index < TRACKED_CORNERS; index++) nextPositions[index] = cornerMap[move][positions[index]];
            for (let index = 0; index < 12; index++) {
                const destination = edgeMap[move][index];
                nextEo[destination] = eo[index] ^ edgeFlip[move][index];
            }
            moveTable[state * N_MOVE + move] = stateIndex(nextPositions, nextEo);
        }
    }

    const distance = new Uint8Array(STATE_COUNT);
    distance.fill(UNVISITED);
    const solved = stateIndex(new Uint8Array([0, 1, 2]), new Uint8Array(12));
    const queue = new Uint32Array(STATE_COUNT);
    distance[solved] = 0;
    queue[0] = solved;
    let head = 0;
    let tail = 1;
    let maxDistance = 0;
    while (head < tail) {
        const state = queue[head++];
        const nextDistance = distance[state] + 1;
        for (let move = 0; move < N_MOVE; move++) {
            const next = moveTable[state * N_MOVE + move];
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            maxDistance = Math.max(maxDistance, nextDistance);
            queue[tail++] = next;
        }
    }
    if (tail !== STATE_COUNT) throw new Error(`三角位置 + EO PDB 未覆盖全部状态：${tail}/${STATE_COUNT}`);
    return {
        distance,
        moveTable,
        maxDistance,
        buildMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt,
        solvedIndex: solved,
    };
}

// 搜索热路径内每个节点都会调用，标量展开避免每次分配小数组。
export function cornerThreePositionEoLowerBound(cube, pdb) {
    let p0 = 0;
    let p1 = 0;
    let p2 = 0;
    for (let position = 0; position < 8; position++) {
        const corner = cube.cp[position];
        if (corner === 0) p0 = position;
        else if (corner === 1) p1 = position;
        else if (corner === 2) p2 = position;
    }

    let available = (1 << 8) - 1;
    let rank = bitCount(available & ((1 << p0) - 1));
    available &= ~(1 << p0);
    rank = rank * 7 + bitCount(available & ((1 << p1) - 1));
    available &= ~(1 << p1);
    rank = rank * 6 + bitCount(available & ((1 << p2) - 1));

    let orientationRank = 0;
    for (let index = 0; index < 11; index++) orientationRank = orientationRank * 2 + cube.eo[index];
    return pdb.distance[rank * EDGE_ORIENTATION_COUNT + orientationRank];
}
