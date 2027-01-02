// 原生 H48 专用纯 JS 快路径 IDA* 搜索：
// 1. 搜索栈直接维护原生 20 字节（8 角 + 12 棱），省去每节点 CubieCube ↔ native 转换；
// 2. 叶子层（remaining === 0）只做 20 字节复原检查，不查 H48 表；
// 3. 浅层（remaining >= maxBound）跳过必然无法剪枝的 H48 查询；
// 4. 剪枝层（1 <= remaining < maxBound）启用正态 + 逆态双查表取 max（可采纳且只在正态未剪枝时查逆态）；
// 5. 返回的解仍经 CubieCube 独立复核，与 searchHtmOptimal 保持同一返回契约。

import {
    CubieCube,
    MOVE_NAMES,
    cubesEqual,
    isSolved,
    moveInto,
} from "../../scramble/wca/puzzles/333/cubie.js";
import {
    applyNativeMove,
    cubieToNativeBytes,
    getNativeMoveTables,
    invertNativeBytes,
    isNativeSolved,
    nativeH48Decode,
    nativeH48Index,
} from "./nativeH48Pdb.js";

const MOVE_COUNT = MOVE_NAMES.length;

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

const SKIP_MOVE = new Uint8Array((MOVE_COUNT + 1) * MOVE_COUNT);
for (let move = 0; move < MOVE_COUNT; move++) {
    for (let lastMove = 0; lastMove < MOVE_COUNT; lastMove++) {
        const lastFace = Math.floor(lastMove / 3);
        const face = Math.floor(move / 3);
        // 对面转动可交换，固定 U→D、R→L、F→B 顺序保留等长代表。
        SKIP_MOVE[(lastMove + 1) * MOVE_COUNT + move] = lastFace === face || lastFace === face + 3 ? 1 : 0;
    }
}

function makeResult(status, values) {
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

function verifyOptimal(startCube, foundMoves, bound, nodes, startedAt) {
    const endCube = startCube.clone();
    const nextCube = new CubieCube();
    for (const move of foundMoves) {
        moveInto(endCube, move, nextCube);
        endCube.copyFrom(nextCube);
    }
    if (!cubesEqual(endCube, new CubieCube())) {
        throw new Error("原生 H48 快路径返回了未复核的解");
    }
    return makeResult("optimal", {
        moves: foundMoves,
        completedDepth: bound,
        nodes,
        elapsedMs: now() - startedAt,
        reason: null,
    });
}

/**
 * 原生 H48 专用纯 JS 快路径 IDA*。
 * @param {CubieCube} startCube
 * @param {object} pdb createNativeH48Pdb / loadNativeH48Pdb 的返回值
 * @param {object} [options]
 */
export function searchNativeH48Optimal(startCube, pdb, options = {}) {
    const startedAt = now();
    const maxDepth = options.maxDepth ?? 8;
    const nodeLimit = options.nodeLimit ?? 5_000_000;
    const timeLimitMs = options.timeLimitMs ?? 5_000;
    const useInverse = options.useInverse !== false;
    const minStartBound = options.minStartBound ?? 0;

    if (!(startCube instanceof CubieCube)) throw new TypeError("startCube 必须是 CubieCube");
    if (!pdb || !pdb.coords || !pdb.words || !Number.isInteger(pdb.maxBound)) {
        throw new TypeError("pdb 必须是有效的原生 H48 表对象");
    }
    if (!Number.isInteger(maxDepth) || maxDepth < 0) throw new RangeError("maxDepth 必须是非负整数");
    if (!Number.isInteger(nodeLimit) || nodeLimit < 1) throw new RangeError("nodeLimit 必须是正整数");

    if (isSolved(startCube)) {
        return makeResult("optimal", {
            moves: [],
            completedDepth: 0,
            nodes: 0,
            elapsedMs: now() - startedAt,
            reason: null,
        });
    }

    const { coords, words, maxBound } = pdb;
    const moveTables = getNativeMoveTables();
    const startC = new Uint8Array(8);
    const startE = new Uint8Array(12);
    cubieToNativeBytes(startCube, startC, startE);

    const invC = new Uint8Array(8);
    const invE = new Uint8Array(12);
    let startBound = nativeH48Decode(words, nativeH48Index(coords, startC, startE), maxBound);
    if (useInverse && startBound < maxBound) {
        invertNativeBytes(startC, startE, invC, invE);
        const invBound = nativeH48Decode(words, nativeH48Index(coords, invC, invE), maxBound);
        if (invBound > startBound) startBound = invBound;
    }
    if (minStartBound > startBound) startBound = minStartBound;

    if (startBound > maxDepth) {
        return makeResult("no-solution-within-limit", {
            moves: null,
            completedDepth: maxDepth,
            nodes: 0,
            elapsedMs: now() - startedAt,
            reason: "lower-bound-exceeds-max-depth",
        });
    }

    const deadline = timeLimitMs > 0 ? startedAt + timeLimitMs : Infinity;
    const path = new Int8Array(maxDepth + 1);
    const cornersStack = Array.from({ length: maxDepth + 1 }, () => new Uint8Array(8));
    const edgesStack = Array.from({ length: maxDepth + 1 }, () => new Uint8Array(12));
    cornersStack[0].set(startC);
    edgesStack[0].set(startE);

    let nodeCount = 0;
    let completedDepth = -1;
    let foundMoves = null;
    let stopReason = null;
    const signal = options.signal;

    const visit = (depth, remaining, lastMove) => {
        if (signal?.aborted) {
            stopReason = "cancelled";
            return false;
        }
        if (nodeCount >= nodeLimit) {
            stopReason = "node-limit";
            return false;
        }
        if ((nodeCount & 4095) === 0 && now() >= deadline) {
            stopReason = "time-limit";
            return false;
        }
        nodeCount++;

        const c = cornersStack[depth];
        const e = edgesStack[depth];

        if (remaining === 0) {
            if (isNativeSolved(c, e)) {
                foundMoves = Array.from(path.subarray(0, depth));
                return true;
            }
            return false;
        }

        // remaining >= maxBound 时单表与逆表都至多返回 maxBound，不可能触发剪枝。
        if (remaining < maxBound) {
            const h = nativeH48Decode(words, nativeH48Index(coords, c, e), maxBound);
            if (h > remaining) return false;
            if (h === 0 && isNativeSolved(c, e)) {
                foundMoves = Array.from(path.subarray(0, depth));
                return true;
            }
            if (useInverse) {
                invertNativeBytes(c, e, invC, invE);
                const hInv = nativeH48Decode(words, nativeH48Index(coords, invC, invE), maxBound);
                if (hInv > remaining) return false;
            }
        }

        const nextDepth = depth + 1;
        const nextRemaining = remaining - 1;
        const nextC = cornersStack[nextDepth];
        const nextE = edgesStack[nextDepth];
        const skipRow = (lastMove + 1) * MOVE_COUNT;

        for (let move = 0; move < MOVE_COUNT; move++) {
            if (SKIP_MOVE[skipRow + move]) continue;
            path[depth] = move;
            applyNativeMove(c, e, move, nextC, nextE, moveTables);
            if (visit(nextDepth, nextRemaining, move)) return true;
            if (stopReason) return false;
        }
        return false;
    };

    for (let bound = startBound; bound <= maxDepth; bound++) {
        if (visit(0, bound, -1)) {
            return verifyOptimal(startCube, foundMoves, bound, nodeCount, startedAt);
        }
        if (stopReason) {
            return makeResult("incomplete", {
                moves: null,
                completedDepth,
                nodes: nodeCount,
                elapsedMs: now() - startedAt,
                reason: stopReason,
            });
        }
        completedDepth = bound;
        options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: nodeCount });
    }

    return makeResult("no-solution-within-limit", {
        moves: null,
        completedDepth,
        nodes: nodeCount,
        elapsedMs: now() - startedAt,
        reason: "max-depth",
    });
}
