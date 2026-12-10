// 全局 HTM IDA* 原型。保持同步、无产品入口，方便先验证搜索契约。

import {
    CubieCube,
    MOVE_NAMES,
    cubesEqual,
    isSolved,
    moveInto,
} from "../../scramble/wca/puzzles/333/cubie.js";
import {
    createHtmOptimalLowerBound,
    createCornerThreePositionEoHtmLowerBound,
    createSixEdgeHtmLowerBound,
    htmLowerBound,
} from "./lowerBound.js";

const MOVE_COUNT = MOVE_NAMES.length;

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function faceOf(move) {
    return Math.floor(move / 3);
}

// 每个节点要对 18 个动作各做一次判断，预计算成行表避免重复取面。
// 行 0 表示还没有上一步动作；行 lastMove + 1 对应 lastMove。
const SKIP_MOVE = new Uint8Array((MOVE_COUNT + 1) * MOVE_COUNT);
for (let move = 0; move < MOVE_COUNT; move++) {
    for (let lastMove = 0; lastMove < MOVE_COUNT; lastMove++) {
        const lastFace = faceOf(lastMove);
        const face = faceOf(move);
        // 对面转动可交换，固定 U→D、R→L、F→B 顺序保留等长代表。
        SKIP_MOVE[(lastMove + 1) * MOVE_COUNT + move] = lastFace === face || lastFace === face + 3 ? 1 : 0;
    }
}

function result(status, values) {
    return {
        status,
        moves: values.moves,
        length: values.moves ? values.moves.length : null,
        provenOptimal: status === "optimal",
        completedDepth: values.completedDepth,
        nodes: values.nodes,
        elapsedMs: values.elapsedMs,
        reason: values.reason,
    };
}

/**
 * 以全局 HTM 动作集搜索到复原态。
 * 可显式注入可采纳下界；传入三阶剪枝表时使用基础下界，
 * 可附加一个实验层，依次优先选择 sixEdgePdb、cornerThreePositionEoPdb、cornerPdb。
 * 异步表查询暂不属于此原型。
 */
export function searchHtmOptimal(startCube, options = {}) {
    const startedAt = now();
    const maxDepth = options.maxDepth ?? 8;
    const nodeLimit = options.nodeLimit ?? 5_000_000;
    const timeLimitMs = options.timeLimitMs ?? 5_000;
    const lowerBound = options.lowerBound
        ?? (options.tables && options.sixEdgePdb
            ? createSixEdgeHtmLowerBound(options.tables, options.sixEdgePdb)
            : options.tables && options.cornerThreePositionEoPdb
                ? createCornerThreePositionEoHtmLowerBound(options.tables, options.cornerThreePositionEoPdb)
                : options.tables && options.cornerPdb
                    ? createHtmOptimalLowerBound(options.tables, options.cornerPdb)
                    : options.tables
                        ? (cube) => htmLowerBound(cube, options.tables)
                        : null);
    const nodes = { count: 0 };
    let completedDepth = -1;
    let foundMoves = null;
    let stopReason = null;
    const deadline = timeLimitMs > 0 ? startedAt + timeLimitMs : Infinity;

    if (!(startCube instanceof CubieCube)) throw new TypeError("startCube 必须是 CubieCube");
    if (!Number.isInteger(maxDepth) || maxDepth < 0) throw new RangeError("maxDepth 必须是非负整数");
    if (!Number.isInteger(nodeLimit) || nodeLimit < 1) throw new RangeError("nodeLimit 必须是正整数");
    if (typeof lowerBound !== "function") throw new TypeError("必须提供 tables 或可采纳的 lowerBound(cube)");

    const path = new Array(maxDepth);
    // DFS 同一深度的兄弟节点依次访问，可复用独立于父节点的输出状态。
    const states = Array.from({ length: maxDepth }, () => new CubieCube());

    if (isSolved(startCube)) {
        return result("optimal", {
            moves: [], completedDepth: 0, nodes: 0, elapsedMs: now() - startedAt, reason: null,
        });
    }

    const startBound = lowerBound(startCube);
    if (!Number.isInteger(startBound) || startBound < 0) {
        throw new RangeError("lowerBound 必须返回非负整数");
    }
    if (startBound > maxDepth) {
        return result("no-solution-within-limit", {
            moves: null,
            completedDepth: maxDepth,
            nodes: 0,
            elapsedMs: now() - startedAt,
            reason: "lower-bound-exceeds-max-depth",
        });
    }

    const visit = (cube, depth, bound, lastMove) => {
        if (options.signal?.aborted) {
            stopReason = "cancelled";
            return false;
        }
        if (nodes.count >= nodeLimit) {
            stopReason = "node-limit";
            return false;
        }
        if ((nodes.count & 1023) === 0 && now() >= deadline) {
            stopReason = "time-limit";
            return false;
        }
        nodes.count++;

        const estimate = lowerBound(cube);
        if (!Number.isInteger(estimate) || estimate < 0) {
            throw new RangeError("lowerBound 必须返回非负整数");
        }
        if (depth + estimate > bound) return false;
        if (isSolved(cube)) {
            foundMoves = path.slice(0, depth);
            return true;
        }
        if (depth === bound) return false;

        const skipRow = (lastMove + 1) * MOVE_COUNT;
        for (let move = 0; move < MOVE_COUNT; move++) {
            if (SKIP_MOVE[skipRow + move]) continue;
            path[depth] = move;
            const nextCube = states[depth];
            moveInto(cube, move, nextCube);
            if (visit(nextCube, depth + 1, bound, move)) return true;
            if (stopReason) return false;
        }
        return false;
    };

    for (let bound = startBound; bound <= maxDepth; bound++) {
        if (visit(startCube, 0, bound, -1)) {
            const endCube = startCube.clone();
            for (const move of foundMoves) {
                const nextCube = new CubieCube();
                moveInto(endCube, move, nextCube);
                endCube.copyFrom(nextCube);
            }
            const verified = cubesEqual(endCube, new CubieCube());
            if (!verified) throw new Error("最优求解原型返回了未复核的解");
            return result("optimal", {
                moves: foundMoves,
                completedDepth: bound,
                nodes: nodes.count,
                elapsedMs: now() - startedAt,
                reason: null,
            });
        }
        if (stopReason) {
            return result("incomplete", {
                moves: null,
                completedDepth,
                nodes: nodes.count,
                elapsedMs: now() - startedAt,
                reason: stopReason,
            });
        }
        completedDepth = bound;
        options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: nodes.count });
    }

    return result("no-solution-within-limit", {
        moves: null,
        completedDepth,
        nodes: nodes.count,
        elapsedMs: now() - startedAt,
        reason: "max-depth",
    });
}
