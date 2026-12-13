// 最优搜索的上界策略：先拿一条已复核的解 U，再只在 U-1 以下做最优性搜索。
//
// 两条候选来源：
// - 二阶段 `solveCube()`：成熟、稳定，但长度通常偏长；
// - 贪心下降：用已加载的可采纳下界给后继排序，卡住时回溯，节点 / 时间受限。
// 所有候选都先化简再逐条复核，只取最短的一条；复核不通过一律丢弃，
// 不允许未验证的动作串进入窗口计算。

import {
    CubieCube,
    MOVE_NAMES,
    applyMoves,
    isSolved,
    moveInto,
} from "../../scramble/wca/puzzles/333/cubie.js";
import { solveCube } from "../../scramble/wca/puzzles/333/search.js";
import { simplifyToFixed } from "../moveset.js";

const MOVE_COUNT = MOVE_NAMES.length;

export const TWO_PHASE_TIME_MS = 2000;
export const TWO_PHASE_NODE_LIMIT = 6_000_000;
export const GREEDY_MAX_LENGTH = 30;
export const GREEDY_NODE_LIMIT = 50_000;
export const GREEDY_TIME_MS = 300;

function faceOf(move) {
    return Math.floor(move / 3);
}

function isBlocked(lastMove, move) {
    if (lastMove < 0) return false;
    const lastFace = faceOf(lastMove);
    const face = faceOf(move);
    // 同面连续动作可合并；对面动作可交换，固定保留一个顺序。
    return lastFace === face || lastFace === face + 3;
}

function stateKey(cube, lastMove) {
    return `${lastMove}|${cube.cp.join(",")}|${cube.co.join(",")}|${cube.ep.join(",")}|${cube.eo.join(",")}`;
}

function checkDistance(lowerBound, cube, label) {
    const value = lowerBound(cube);
    if (!Number.isInteger(value) || value < 0) {
        throw new RangeError(`${label} 必须返回非负整数`);
    }
    return value;
}

/**
 * 用可采纳下界做最佳优先（f = 深度 + 下界）扩展，卡住时由堆里的其他节点接替。
 * 只作为上界候选，节点 / 时间受限；返回 `{ moves, nodes, elapsedMs, aborted }`。
 */
export function greedyDescentUpperBound(startCube, lowerBound, options = {}) {
    if (!(startCube instanceof CubieCube)) throw new TypeError("startCube 必须是 CubieCube");
    if (typeof lowerBound !== "function") throw new TypeError("lowerBound 必须是函数");

    const maxLength = options.maxLength ?? GREEDY_MAX_LENGTH;
    const nodeLimit = options.nodeLimit ?? GREEDY_NODE_LIMIT;
    const timeLimitMs = options.timeLimitMs ?? GREEDY_TIME_MS;
    const signal = options.signal;
    const startedAt = Date.now();
    const deadline = timeLimitMs > 0 ? startedAt + timeLimitMs : Infinity;

    if (!Number.isInteger(maxLength) || maxLength < 0) throw new RangeError("maxLength 必须是非负整数");
    if (!Number.isInteger(nodeLimit) || nodeLimit < 1) throw new RangeError("nodeLimit 必须是正整数");

    if (isSolved(startCube)) {
        return { moves: [], nodes: 0, elapsedMs: Date.now() - startedAt, aborted: false };
    }
    if (maxLength < 1) {
        return { moves: null, nodes: 0, elapsedMs: Date.now() - startedAt, aborted: false };
    }

    const visited = new Set([stateKey(startCube, -1)]);
    const nodes = [];
    const heap = [];
    const startedAtMs = startedAt;

    const compare = (left, right) => {
        const a = nodes[left];
        const b = nodes[right];
        return a.f - b.f || a.h - b.h || a.depth - b.depth;
    };
    const push = (index) => {
        heap.push(index);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (compare(heap[parent], heap[child]) <= 0) break;
            [heap[parent], heap[child]] = [heap[child], heap[parent]];
            child = parent;
        }
    };
    const pop = () => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length > 0) {
            heap[0] = last;
            let parent = 0;
            for (;;) {
                const left = parent * 2 + 1;
                if (left >= heap.length) break;
                let smallest = left;
                const right = left + 1;
                if (right < heap.length && compare(heap[right], heap[left]) < 0) smallest = right;
                if (compare(heap[smallest], heap[parent]) >= 0) break;
                [heap[smallest], heap[parent]] = [heap[parent], heap[smallest]];
                parent = smallest;
            }
        }
        return top;
    };

    const startHeuristic = checkDistance(lowerBound, startCube, "lowerBound");
    if (startHeuristic > maxLength) {
        return { moves: null, nodes: 0, elapsedMs: Date.now() - startedAt, aborted: false };
    }
    nodes.push({
        cube: startCube.clone(),
        lastMove: -1,
        depth: 0,
        h: startHeuristic,
        f: startHeuristic,
        parent: -1,
        move: -1,
    });
    push(0);

    let aborted = false;
    let foundIndex = -1;
    const scratch = new CubieCube();
    let expanded = 0;

    while (heap.length > 0) {
        if (signal?.aborted) {
            aborted = true;
            break;
        }
        if ((expanded & 63) === 0 && Date.now() >= deadline) {
            aborted = true;
            break;
        }
        const currentIndex = pop();
        const current = nodes[currentIndex];
        expanded++;

        if (current.depth > 0 && isSolved(current.cube)) {
            foundIndex = currentIndex;
            break;
        }
        if (current.depth >= maxLength) continue;

        for (let move = 0; move < MOVE_COUNT; move++) {
            if (isBlocked(current.lastMove, move)) continue;
            moveInto(current.cube, move, scratch);
            const key = stateKey(scratch, move);
            if (visited.has(key)) continue;
            const h = checkDistance(lowerBound, scratch, "lowerBound");
            if (current.depth + 1 + h > maxLength) continue;
            if (nodes.length >= nodeLimit) {
                aborted = true;
                foundIndex = -1;
                break;
            }
            visited.add(key);
            nodes.push({
                cube: scratch.clone(),
                lastMove: move,
                depth: current.depth + 1,
                h,
                f: current.depth + 1 + h,
                parent: currentIndex,
                move,
            });
            push(nodes.length - 1);
        }
        if (aborted) break;
    }

    let moves = null;
    if (foundIndex >= 0) {
        moves = [];
        for (let index = foundIndex; nodes[index].parent >= 0; index = nodes[index].parent) {
            moves.push(nodes[index].move);
        }
        moves.reverse();
    }
    return {
        moves,
        nodes: nodes.length,
        elapsedMs: Date.now() - startedAtMs,
        aborted,
    };
}

/** 只保留真正复核通过的最短候选；空串或未解出的一律丢弃。 */
export function pickShortestVerifiedUpperBound(startCube, candidates) {
    let best = null;
    for (const moves of candidates) {
        if (!Array.isArray(moves) || moves.length === 0) continue;
        if (best && moves.length >= best.length) continue;
        if (isSolved(applyMoves(startCube, moves))) best = moves;
    }
    return best;
}

/**
 * 求出最短的已复核上界：二阶段 + 贪心下降，两条候选各自化简后复核。
 * `tables` 只给二阶段用；`lowerBound` 缺失时只跑二阶段。
 */
export function findShortestVerifiedUpperBound(startCube, tables, lowerBound, options = {}) {
    const startedAt = Date.now();
    const candidates = [];

    const twoPhaseStartedAt = Date.now();
    const solved = solveCube(startCube, tables, {
        timeLimitMs: options.twoPhaseTimeMs ?? TWO_PHASE_TIME_MS,
        nodeLimit: options.twoPhaseNodeLimit ?? TWO_PHASE_NODE_LIMIT,
    });
    const twoPhaseMs = Date.now() - twoPhaseStartedAt;
    if (solved) {
        candidates.push(simplifyToFixed(solved.moves), solved.moves);
    }

    let greedy = null;
    // 二阶段已经给出“下界即解”时不可能再更短，省掉一次贪心搜索。
    const startLowerBound = typeof lowerBound === "function"
        ? checkDistance(lowerBound, startCube, "lowerBound")
        : 0;
    const shortestCandidate = candidates.reduce(
        (shortest, moves) => Math.min(shortest, moves.length),
        Number.POSITIVE_INFINITY,
    );
    if (typeof lowerBound === "function" && options.greedy !== false && shortestCandidate > startLowerBound) {
        greedy = greedyDescentUpperBound(startCube, lowerBound, {
            maxLength: options.greedyMaxLength,
            nodeLimit: options.greedyNodeLimit,
            timeLimitMs: options.greedyTimeMs,
            signal: options.signal,
        });
        if (greedy.moves) {
            candidates.push(simplifyToFixed(greedy.moves), greedy.moves);
        }
    }

    const moves = pickShortestVerifiedUpperBound(startCube, candidates);
    return {
        moves,
        elapsedMs: Date.now() - startedAt,
        twoPhaseMs,
        greedyMs: greedy ? greedy.elapsedMs : 0,
        greedyNodes: greedy ? greedy.nodes : 0,
        greedyAborted: greedy ? greedy.aborted : false,
    };
}
