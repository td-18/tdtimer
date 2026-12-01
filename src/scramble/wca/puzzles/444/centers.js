// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 中心块求解（小型化第三步）。
//
// 中心块只看“每个面最终是哪 4 个颜色”，不区分同色块的位置。
// 用 4-组合坐标 + 每种颜色的 BFS 距离，跑加权 A*。
//
// 坐标：24 个中心槽里选 4 个位置，共 C(24,4)=10626 种。
// 启发式：每种颜色到目标面的距离取最大值，再加所有颜色距离和做排序。
// 搜索动作：36 个（外层 + 宽层）；外层对中心颜色集合没有实质变化，
// 但会旋转面内位置，能让 A* 更快落到低启发式状态。

import {
    CENTER_COLORS,
    CENTER_COUNT,
    CENTER_SRC,
    MOVE_COUNT,
    MOVE_NAMES,
} from "./pieces.js";

const COLOR_COUNT = 6;
const COMB_COUNT = 10626;
const COMB_STRIDE = 24 * 24 * 24 * 24;
const DEFAULT_WEIGHT = 3;
const DEFAULT_NODE_LIMIT = 120000;

const COMB_INDEX = new Int16Array(COMB_STRIDE).fill(-1);
const COMB_POSITIONS = [];
let combCount = 0;

for (let a = 0; a < 24; a++) {
    for (let b = a + 1; b < 24; b++) {
        for (let c = b + 1; c < 24; c++) {
            for (let d = c + 1; d < 24; d++) {
                COMB_INDEX[((a * 24 + b) * 24 + c) * 24 + d] = combCount;
                COMB_POSITIONS.push([a, b, c, d]);
                combCount++;
            }
        }
    }
}

if (combCount !== COMB_COUNT) throw new Error("4x4 中心块组合数量不正确");

function indexOfPositions(positions) {
    const sorted = positions.slice().sort((a, b) => a - b);
    return COMB_INDEX[((sorted[0] * 24 + sorted[1]) * 24 + sorted[2]) * 24 + sorted[3]];
}

function indexOfSortedPositions(positions) {
    return COMB_INDEX[((positions[0] * 24 + positions[1]) * 24 + positions[2]) * 24 + positions[3]];
}

// dest = SRC_TO_DEST[move][source]。
const SRC_TO_DEST = new Uint8Array(MOVE_COUNT * CENTER_COUNT);
for (let move = 0; move < MOVE_COUNT; move++) {
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        SRC_TO_DEST[move * CENTER_COUNT + CENTER_SRC[move * CENTER_COUNT + slot]] = slot;
    }
}

const COMB_MOVE = new Int16Array(COMB_COUNT * MOVE_COUNT);
for (let index = 0; index < COMB_COUNT; index++) {
    const positions = COMB_POSITIONS[index];
    for (let move = 0; move < MOVE_COUNT; move++) {
        const dest = new Array(4);
        for (let piece = 0; piece < 4; piece++) {
            dest[piece] = SRC_TO_DEST[move * CENTER_COUNT + positions[piece]];
        }
        COMB_MOVE[index * MOVE_COUNT + move] = indexOfPositions(dest);
    }
}

const TARGET_POSITIONS = [];
for (let color = 0; color < COLOR_COUNT; color++) {
    const positions = [];
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        if (CENTER_COLORS[slot] === color) positions.push(slot);
    }
    TARGET_POSITIONS.push(positions);
}

const DISTANCES = [];
for (let color = 0; color < COLOR_COUNT; color++) {
    const distance = new Int8Array(COMB_COUNT).fill(-1);
    const start = indexOfPositions(TARGET_POSITIONS[color]);
    distance[start] = 0;
    let queue = [start];

    for (let depth = 1; queue.length; depth++) {
        const next = [];
        for (const index of queue) {
            for (let move = 0; move < MOVE_COUNT; move++) {
                const nextIndex = COMB_MOVE[index * MOVE_COUNT + move];
                if (distance[nextIndex] < 0) {
                    distance[nextIndex] = depth;
                    next.push(nextIndex);
                }
            }
        }
        queue = next;
    }

    DISTANCES.push(distance);
}

const POSITIONS_BY_COLOR = Array.from({ length: COLOR_COUNT }, () => []);
const CENTER_SCRATCH = new Uint8Array(CENTER_COUNT);

function packCenterState(centers, out = new Uint32Array(3)) {
    out.fill(0);
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        out[slot >> 3] |= centers[slot] << ((slot & 7) * 3);
    }
    return out;
}

function unpackCenterState(packed, out = new Uint8Array(CENTER_COUNT)) {
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        out[slot] = (packed[slot >> 3] >> ((slot & 7) * 3)) & 7;
    }
    return out;
}

function heuristic(centers) {
    for (let color = 0; color < COLOR_COUNT; color++) POSITIONS_BY_COLOR[color].length = 0;
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        POSITIONS_BY_COLOR[centers[slot]].push(slot);
    }

    let max = 0;
    let sum = 0;
    for (let color = 0; color < COLOR_COUNT; color++) {
        // POSITIONS_BY_COLOR 按 slot 递增扫描生成，天然有序。
        const index = indexOfSortedPositions(POSITIONS_BY_COLOR[color]);
        const distance = DISTANCES[color][index];
        if (distance > max) max = distance;
        sum += distance;
    }

    return { max, score: max * 10 + sum };
}

function applyMove(centers, move) {
    const next = new Uint8Array(CENTER_COUNT);
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        next[slot] = centers[CENTER_SRC[move * CENTER_COUNT + slot]];
    }
    return next;
}

function applyPackedStateMove(packed, move, out = new Uint32Array(3)) {
    unpackCenterState(packed, CENTER_SCRATCH);
    out.fill(0);
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        const color = CENTER_SCRATCH[CENTER_SRC[move * CENTER_COUNT + slot]];
        out[slot >> 3] |= color << ((slot & 7) * 3);
    }
    return out;
}

function isRedundant(lastMove, move) {
    if (lastMove < 0) return false;
    // 本求解器只看每个面最终拥有的中心颜色集合。审计范围内（见
    // docs/ai/decisions.md），同面外层 / 宽层可约化，相对面可按轴排序；
    // 完整 24 槽状态空间仍未证明，因此这里不能外推为通用魔方动作化简。
    const lastFace = Math.floor(lastMove / 3);
    const face = Math.floor(move / 3);
    if (lastFace === face) return true;
    return lastFace % 3 === face % 3 && lastFace >= face;
}

class PackedNodePool {
    constructor() {
        this.words = new Uint32Array(4096 * 3);
        this.g = new Int32Array(4096);
        this.f = new Float64Array(4096);
        this.parent = new Int32Array(4096);
        this.move = new Int8Array(4096);
        this.size = 0;
    }

    ensureCapacity(required) {
        if (required <= this.g.length) return;
        let capacity = this.g.length;
        while (capacity < required) capacity *= 2;

        const words = new Uint32Array(capacity * 3);
        words.set(this.words);
        this.words = words;

        const g = new Int32Array(capacity);
        g.set(this.g);
        this.g = g;

        const f = new Float64Array(capacity);
        f.set(this.f);
        this.f = f;

        const parent = new Int32Array(capacity);
        parent.set(this.parent);
        this.parent = parent;

        const move = new Int8Array(capacity);
        move.set(this.move);
        this.move = move;
    }

    add(packed, g, f, parent, move) {
        this.ensureCapacity(this.size + 1);
        const index = this.size++;
        const offset = index * 3;
        this.words[offset] = packed[0];
        this.words[offset + 1] = packed[1];
        this.words[offset + 2] = packed[2];
        this.g[index] = g;
        this.f[index] = f;
        this.parent[index] = parent;
        this.move[index] = move;
        return index;
    }

    word(index, offset) {
        return this.words[index * 3 + offset];
    }

    unpack(index, out) {
        const offset = index * 3;
        return unpackCenterState(this.words.subarray(offset, offset + 3), out);
    }
}

class PackedVisitedTable {
    constructor(pool) {
        this.pool = pool;
        this.slots = new Int32Array(8192);
        this.mask = this.slots.length - 1;
        this.count = 0;
    }

    hash(w0, w1, w2) {
        let hash = Math.imul(w0 ^ (w1 >>> 16) ^ w2, 0x9e3779b1);
        hash ^= hash >>> 16;
        return hash & this.mask;
    }

    find(w0, w1, w2) {
        let slot = this.hash(w0, w1, w2);
        for (;;) {
            const node = this.slots[slot];
            if (node === 0) return slot;
            const nodeId = node - 1;
            if (
                this.pool.word(nodeId, 0) === w0 &&
                this.pool.word(nodeId, 1) === w1 &&
                this.pool.word(nodeId, 2) === w2
            ) {
                return slot;
            }
            slot = (slot + 1) & this.mask;
        }
    }

    nodeAt(slot) {
        const value = this.slots[slot];
        return value === 0 ? -1 : value - 1;
    }

    setNode(slot, nodeId) {
        if (this.slots[slot] === 0) this.count++;
        this.slots[slot] = nodeId + 1;
        if (this.count * 10 >= this.slots.length * 6) this.grow();
    }

    ensureCapacity() {
        if ((this.count + 1) * 10 >= this.slots.length * 6) this.grow();
    }

    grow() {
        const slots = new Int32Array(this.slots.length * 2);
        const mask = slots.length - 1;
        this.mask = mask;
        this.count = 0;

        for (const value of this.slots) {
            if (value === 0) continue;
            const nodeId = value - 1;
            const w0 = this.pool.word(nodeId, 0);
            const w1 = this.pool.word(nodeId, 1);
            const w2 = this.pool.word(nodeId, 2);
            let slot = this.hash(w0, w1, w2);
            while (slots[slot] !== 0) slot = (slot + 1) & mask;
            slots[slot] = value;
            this.count++;
        }
        this.slots = slots;
    }
}

class NodeHeap {
    constructor(pool) {
        this.items = new Int32Array(4096);
        this.pool = pool;
        this.size = 0;
    }

    ensureCapacity(required) {
        if (required <= this.items.length) return;
        let capacity = this.items.length;
        while (capacity < required) capacity *= 2;
        const items = new Int32Array(capacity);
        items.set(this.items);
        this.items = items;
    }

    less(a, b) {
        const fa = this.pool.f[a];
        const fb = this.pool.f[b];
        return fa < fb || (fa === fb && a < b);
    }

    push(node) {
        this.ensureCapacity(this.size + 1);
        let index = this.size++;
        this.items[index] = node;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (!this.less(node, this.items[parent])) break;
            this.items[index] = this.items[parent];
            index = parent;
        }
        this.items[index] = node;
    }

    pop() {
        const top = this.items[0];
        const last = this.items[--this.size];
        if (!this.size) return top;

        let index = 0;
        for (;;) {
            const left = index * 2 + 1;
            if (left >= this.size) break;
            const right = left + 1;
            let child = left;
            if (right < this.size && this.less(this.items[right], this.items[left])) {
                child = right;
            }
            if (!this.less(this.items[child], last)) break;
            this.items[index] = this.items[child];
            index = child;
        }
        this.items[index] = last;
        return top;
    }
}

export function isCentersSolved(centers) {
    for (let slot = 0; slot < CENTER_COUNT; slot++) {
        if (centers[slot] !== CENTER_COLORS[slot]) return false;
    }
    return true;
}

function solveWithWeight(centers, weight, nodeLimit) {
    const initial = heuristic(centers);
    if (initial.max === 0) return { moves: [], nodes: 0 };

    const packed = packCenterState(centers);
    const pool = new PackedNodePool();
    const visited = new PackedVisitedTable(pool);
    const open = new NodeHeap(pool);
    const nextPacked = new Uint32Array(3);
    const start = pool.add(packed, 0, weight * initial.score, -1, -1);
    const startSlot = visited.find(packed[0], packed[1], packed[2]);
    visited.setNode(startSlot, start);
    open.push(start);

    let nodes = 0;

    while (open.size && nodes < nodeLimit) {
        const node = open.pop();
        const nodeSlot = visited.find(
            pool.word(node, 0),
            pool.word(node, 1),
            pool.word(node, 2)
        );
        if (visited.nodeAt(nodeSlot) !== node) continue;
        nodes++;

        for (let move = 0; move < MOVE_COUNT; move++) {
            const lastMove = node === start ? -1 : pool.move[node];
            if (isRedundant(lastMove, move)) continue;

            pool.unpack(node, CENTER_SCRATCH);
            applyPackedStateMove(packCenterState(CENTER_SCRATCH, packed), move, nextPacked);
            const g = pool.g[node] + 1;
            visited.ensureCapacity();
            const nextSlot = visited.find(nextPacked[0], nextPacked[1], nextPacked[2]);
            const previousNode = visited.nodeAt(nextSlot);
            if (previousNode >= 0 && pool.g[previousNode] <= g) continue;

            unpackCenterState(nextPacked, CENTER_SCRATCH);
            const h = heuristic(CENTER_SCRATCH);
            const child = pool.add(
                nextPacked,
                g,
                g + weight * h.score,
                node,
                move
            );
            visited.setNode(nextSlot, child);

            if (h.max === 0) {
                const moves = [];
                let current = child;
                while (current >= 0 && pool.move[current] >= 0) {
                    moves.push(pool.move[current]);
                    current = pool.parent[current];
                }
                moves.reverse();
                return { moves, nodes };
            }

            open.push(child);
        }
    }

    return { moves: null, nodes };
}

export function solveCenters(centers, options = {}) {
    if (!centers || centers.length !== CENTER_COUNT) {
        throw new TypeError("solveCenters 需要 24 个中心块颜色");
    }

    const weight = Number.isFinite(options.weight) ? options.weight : DEFAULT_WEIGHT;
    const nodeLimit = Number.isFinite(options.nodeLimit)
        ? options.nodeLimit
        : DEFAULT_NODE_LIMIT;

    let result = solveWithWeight(centers, weight, nodeLimit);
    if (!result.moves && weight !== 1) {
        // 兜底：退到可采纳启发式，避免加权搜索在少数状态上卡住。
        result = solveWithWeight(centers, 1, nodeLimit * 2);
    }

    if (!result.moves) {
        throw new Error(`4x4 中心块求解失败（${result.nodes} 个节点）`);
    }

    // 独立复核：动作必须真的把中心块归位。
    let check = centers;
    for (const move of result.moves) check = applyMove(check, move);
    if (!isCentersSolved(check)) {
        throw new Error("4x4 中心块求解结果没有归位");
    }

    return result;
}

export function getCenterStats() {
    const depths = DISTANCES.map((distance) => {
        let max = 0;
        let reachable = 0;
        for (const value of distance) {
            if (value >= 0) {
                reachable++;
                if (value > max) max = value;
            }
        }
        return { max, reachable };
    });
    return { combCount, moveCount: MOVE_COUNT, depths };
}

export { MOVE_NAMES };

export const __test = Object.freeze({
    packCenterState,
    unpackCenterState,
    applyPackedStateMove,
});
