// 全局 HTM IDA* 原型。保持同步、无产品入口，方便先验证搜索契约。
//
// 同步路径用于整表下界；分片下界需要「节点内等待」和「搜索前沿预取」，
// 由 `searchHtmOptimalAsync` 承担：每个节点先让分片层请求缺失分片，命中 in-flight
// 时等待 `whenIdle()`，再重算下界。等待有时间预算，超预算后退回较弱下界，
// 既不假装最优，也不会因为坏片或慢网络无限阻塞。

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
        ...(values.extras || {}),
    };
}

function resolveLowerBound(options) {
    return options.lowerBound
        ?? (options.tables && options.sixEdgePdb
            ? createSixEdgeHtmLowerBound(options.tables, options.sixEdgePdb)
            : options.tables && options.cornerThreePositionEoPdb
                ? createCornerThreePositionEoHtmLowerBound(options.tables, options.cornerThreePositionEoPdb)
                : options.tables && options.cornerPdb
                    ? createHtmOptimalLowerBound(options.tables, options.cornerPdb)
                    : options.tables
                        ? (cube) => htmLowerBound(cube, options.tables)
                        : null);
}

// 校验参数并建立一次搜索的共享状态；无解或平凡解直接返回 immediate。
function prepareSearch(startCube, options) {
    const startedAt = now();
    const maxDepth = options.maxDepth ?? 8;
    const nodeLimit = options.nodeLimit ?? 5_000_000;
    const timeLimitMs = options.timeLimitMs ?? 5_000;
    const lowerBound = resolveLowerBound(options);
    const nodes = { count: 0 };
    const deadline = timeLimitMs > 0 ? startedAt + timeLimitMs : Infinity;

    if (!(startCube instanceof CubieCube)) throw new TypeError("startCube 必须是 CubieCube");
    if (!Number.isInteger(maxDepth) || maxDepth < 0) throw new RangeError("maxDepth 必须是非负整数");
    if (!Number.isInteger(nodeLimit) || nodeLimit < 1) throw new RangeError("nodeLimit 必须是正整数");
    if (typeof lowerBound !== "function") throw new TypeError("必须提供 tables 或可采纳的 lowerBound(cube)");

    if (isSolved(startCube)) {
        return {
            immediate: result("optimal", {
                moves: [], completedDepth: 0, nodes: 0, elapsedMs: now() - startedAt, reason: null,
            }),
        };
    }

    const startBound = lowerBound(startCube);
    if (!Number.isInteger(startBound) || startBound < 0) {
        throw new RangeError("lowerBound 必须返回非负整数");
    }
    if (startBound > maxDepth) {
        return {
            immediate: result("no-solution-within-limit", {
                moves: null,
                completedDepth: maxDepth,
                nodes: 0,
                elapsedMs: now() - startedAt,
                reason: "lower-bound-exceeds-max-depth",
            }),
        };
    }

    return {
        startedAt,
        maxDepth,
        nodeLimit,
        timeLimitMs,
        lowerBound,
        nodes,
        deadline,
        startBound,
        // DFS 同一深度的兄弟节点依次访问，可复用独立于父节点的输出状态。
        path: new Array(maxDepth),
        states: Array.from({ length: maxDepth }, () => new CubieCube()),
    };
}

function verifiedOptimal(startCube, foundMoves, bound, nodes, startedAt) {
    const endCube = startCube.clone();
    for (const move of foundMoves) {
        const nextCube = new CubieCube();
        moveInto(endCube, move, nextCube);
        endCube.copyFrom(nextCube);
    }
    if (!cubesEqual(endCube, new CubieCube())) throw new Error("最优求解原型返回了未复核的解");
    return result("optimal", {
        moves: foundMoves,
        completedDepth: bound,
        nodes: nodes.count,
        elapsedMs: now() - startedAt,
        reason: null,
    });
}

function incomplete(context, stopReason, completedDepth) {
    return result("incomplete", {
        moves: null,
        completedDepth,
        nodes: context.nodes.count,
        elapsedMs: now() - context.startedAt,
        reason: stopReason,
    });
}

/**
 * 以全局 HTM 动作集同步搜索到复原态。
 * 可显式注入可采纳下界；传入三阶剪枝表时使用基础下界，
 * 可附加一个实验层，依次优先选择 sixEdgePdb、cornerThreePositionEoPdb、cornerPdb。
 * 分片下界请用 `searchHtmOptimalAsync`。
 */
export function searchHtmOptimal(startCube, options = {}) {
    const context = prepareSearch(startCube, options);
    if (context.immediate) return context.immediate;

    const { maxDepth, nodeLimit, lowerBound, nodes, deadline, startBound, path, states } = context;
    let completedDepth = -1;
    let foundMoves = null;
    let stopReason = null;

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
            return verifiedOptimal(startCube, foundMoves, bound, nodes, context.startedAt);
        }
        if (stopReason) return incomplete(context, stopReason, completedDepth);
        completedDepth = bound;
        options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: nodes.count });
    }

    return result("no-solution-within-limit", {
        moves: null,
        completedDepth,
        nodes: nodes.count,
        elapsedMs: now() - context.startedAt,
        reason: "max-depth",
    });
}

/**
 * 分片下界用的异步 IDA*：每个节点先做前沿预取，缺失分片时等待一次 `whenIdle()`。
 * 等待有总预算（默认时间上限的 1/4，最多 5 秒；timeLimitMs = 0 时 5 秒），
 * 超预算后只请求不等待，退回当前可用下界，绝不因此声称最优。
 */
export async function searchHtmOptimalAsync(startCube, options = {}) {
    const prefetch = typeof options.prefetch === "function" ? options.prefetch : null;
    const whenIdle = typeof options.whenIdle === "function" ? options.whenIdle : null;
    const timeLimitMs = options.timeLimitMs ?? 5_000;
    const waitBudgetMs = options.waitBudgetMs ?? (timeLimitMs > 0
        ? Math.min(5000, timeLimitMs * 0.25)
        : 5000);
    let waitCount = 0;
    let waitMs = 0;

    // 根节点的分片先补齐，避免根下界偏弱导致从更浅的层开始迭代。
    if (prefetch && whenIdle && waitBudgetMs > 0) {
        try {
            if (prefetch(startCube)) {
                const waitedAt = now();
                await whenIdle();
                waitMs += now() - waitedAt;
                waitCount++;
            }
        } catch {
            // 预取失败交给搜索降级。
        }
    }

    const context = prepareSearch(startCube, options);
    if (context.immediate) return context.immediate;

    const { maxDepth, nodeLimit, lowerBound, nodes, deadline, startBound, path, states } = context;
    let completedDepth = -1;
    let foundMoves = null;
    let stopReason = null;

    // 混合快路径：没有分片缺口时完全同步，只有真正等待的子树才返回 Promise。
    // 这样全量分片或整表下界不会为每个节点付一次 await 的微任务开销。
    const finishNode = (cube, depth, bound, lastMove) => {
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
        const visitMoves = (fromMove) => {
            for (let move = fromMove; move < MOVE_COUNT; move++) {
                if (SKIP_MOVE[skipRow + move]) continue;
                path[depth] = move;
                const nextCube = states[depth];
                moveInto(cube, move, nextCube);
                const child = visit(nextCube, depth + 1, bound, move);
                if (child === true) return true;
                if (child !== false) {
                    // 子节点需要等待分片：转成异步续行，保证 DFS 顺序不变。
                    return (async () => {
                        if (await child) return true;
                        if (stopReason) return false;
                        return visitMoves(move + 1);
                    })();
                }
                if (stopReason) return false;
            }
            return false;
        };
        return visitMoves(0);
    };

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

        if (prefetch && whenIdle && waitMs < waitBudgetMs) {
            let missing = false;
            try {
                missing = prefetch(cube);
            } catch {
                // 预取诊断不能改变搜索结论。
            }
            if (missing) {
                return (async () => {
                    const waitedAt = now();
                    await whenIdle();
                    waitMs += now() - waitedAt;
                    waitCount++;
                    return finishNode(cube, depth, bound, lastMove);
                })();
            }
        }
        return finishNode(cube, depth, bound, lastMove);
    };

    const extras = () => ({ shardWaits: waitCount, shardWaitMs: Math.round(waitMs) });

    for (let bound = startBound; bound <= maxDepth; bound++) {
        const outcome = visit(startCube, 0, bound, -1);
        const solved = outcome === true ? true : outcome === false ? false : await outcome;
        if (solved) {
            const solved = verifiedOptimal(startCube, foundMoves, bound, nodes, context.startedAt);
            return { ...solved, ...extras() };
        }
        if (stopReason) return { ...incomplete(context, stopReason, completedDepth), ...extras() };
        completedDepth = bound;
        options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: nodes.count });
    }

    return {
        ...result("no-solution-within-limit", {
            moves: null,
            completedDepth,
            nodes: nodes.count,
            elapsedMs: now() - context.startedAt,
            reason: "max-depth",
        }),
        ...extras(),
    };
}
