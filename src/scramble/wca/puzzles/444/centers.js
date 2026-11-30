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

function isRedundant(lastMove, move) {
    if (lastMove < 0) return false;
    const lastFace = Math.floor(lastMove / 3);
    const face = Math.floor(move / 3);
    if (lastFace === face) return true;
    return lastFace % 3 === face % 3 && lastFace >= face;
}

function stateKey(centers) {
    return String.fromCharCode(...centers);
}

class MinHeap {
    constructor() {
        this.items = [];
    }

    get size() {
        return this.items.length;
    }

    push(node) {
        const items = this.items;
        items.push(node);
        let index = items.length - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (items[parent].f <= items[index].f) break;
            [items[parent], items[index]] = [items[index], items[parent]];
            index = parent;
        }
    }

    pop() {
        const items = this.items;
        const top = items[0];
        const last = items.pop();
        if (items.length) {
            items[0] = last;
            let index = 0;
            for (;;) {
                const left = index * 2 + 1;
                const right = left + 1;
                let smallest = index;
                if (left < items.length && items[left].f < items[smallest].f) smallest = left;
                if (right < items.length && items[right].f < items[smallest].f) smallest = right;
                if (smallest === index) break;
                [items[smallest], items[index]] = [items[index], items[smallest]];
                index = smallest;
            }
        }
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

    const open = new MinHeap();
    const start = {
        centers,
        g: 0,
        h: initial.max,
        f: weight * initial.score,
        last: -1,
        parent: null,
        move: -1,
    };
    open.push(start);

    const best = new Map([[stateKey(centers), 0]]);
    let nodes = 0;

    while (open.size && nodes < nodeLimit) {
        const node = open.pop();
        nodes++;

        for (let move = 0; move < MOVE_COUNT; move++) {
            if (isRedundant(node.last, move)) continue;

            const next = applyMove(node.centers, move);
            const g = node.g + 1;
            const key = stateKey(next);
            const previous = best.get(key);
            if (previous !== undefined && previous <= g) continue;
            best.set(key, g);

            const h = heuristic(next);
            const child = {
                centers: next,
                g,
                h: h.max,
                f: g + weight * h.score,
                last: move,
                parent: node,
                move,
            };

            if (h.max === 0) {
                const moves = [];
                let current = child;
                while (current && current.move >= 0) {
                    moves.push(current.move);
                    current = current.parent;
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
