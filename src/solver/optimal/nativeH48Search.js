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

const WASM_URL = new URL("./h48-search.wasm", import.meta.url);
let cachedWasmBytesPromise = null;

async function loadDefaultWasmBytes() {
    if (cachedWasmBytesPromise) return cachedWasmBytesPromise;
    cachedWasmBytesPromise = (async () => {
        if (globalThis.process?.versions?.node) {
            const { readFile } = await import("node:fs/promises");
            return new Uint8Array(await readFile(WASM_URL));
        }
        const response = await fetch(WASM_URL);
        if (!response.ok) throw new Error(`加载 h48-search.wasm 失败：HTTP ${response.status}`);
        return new Uint8Array(await response.arrayBuffer());
    })().catch((error) => {
        cachedWasmBytesPromise = null;
        throw error;
    });
    return cachedWasmBytesPromise;
}

/**
 * 实例化原生 H48 WASM SIMD128 搜索引擎。
 * 若运行环境不支持 WASM SIMD128 或线性内存不足，返回 null 以便回退到纯 JS 快路径。
 */
export async function createNativeH48WasmEngine(pdb, { wasmBytes = null } = {}) {
    if (!pdb || !pdb.coords || !pdb.words || !Number.isInteger(pdb.maxBound)) {
        throw new TypeError("pdb 必须是有效的原生 H48 表对象");
    }
    if (typeof WebAssembly === "undefined") return null;

    let stopCheck = null;
    let instance;
    try {
        const bytes = wasmBytes ?? await loadDefaultWasmBytes();
        const compiled = await WebAssembly.instantiate(bytes, {
            env: {
                should_stop: () => (stopCheck && stopCheck() ? 1 : 0),
            },
        });
        instance = compiled.instance;
    } catch {
        return null;
    }

    const exports = instance.exports;
    const tablePtr = exports.alloc_table(pdb.tableBytes) >>> 0;
    if (tablePtr === 0) return null;

    const buffer = exports.memory.buffer;
    const memU8 = new Uint8Array(buffer);
    const memU16 = new Uint16Array(buffer);
    const memU32 = new Uint32Array(buffer);

    const { coords } = pdb;
    const moveTables = getNativeMoveTables();

    memU32.set(coords.cornerClass, (exports.ptr_corner_class() >>> 0) >>> 2);

    const symEdgesBase = exports.ptr_sym_edges() >>> 0;
    for (let s = 0; s < 48; s++) {
        const row = coords.symmetries[s];
        const dst = symEdgesBase + s * 16;
        for (let p = 0; p < 12; p++) memU8[dst + p] = row[8 + p];
        for (let p = 12; p < 16; p++) memU8[dst + p] = 0;
    }

    memU8.set(coords.symmetryInverse, exports.ptr_sym_inv() >>> 0);
    memU8.set(coords.separation8, exports.ptr_sep8() >>> 0);
    memU16.set(coords.separation12, (exports.ptr_sep12() >>> 0) >>> 1);

    const moveCPermBase = exports.ptr_move_c_perm() >>> 0;
    const moveCTwistBase = exports.ptr_move_c_twist() >>> 0;
    const moveEPermBase = exports.ptr_move_e_perm() >>> 0;
    const moveEFlipBase = exports.ptr_move_e_flip() >>> 0;
    for (let m = 0; m < MOVE_COUNT; m++) {
        const cDst = m * 16;
        const cSrc = m * 8;
        for (let i = 0; i < 8; i++) {
            memU8[moveCPermBase + cDst + i] = moveTables.cornerPerm[cSrc + i];
            memU8[moveCTwistBase + cDst + i] = moveTables.cornerTwist[cSrc + i];
        }
        for (let i = 8; i < 16; i++) {
            memU8[moveCPermBase + cDst + i] = 0xff;
            memU8[moveCTwistBase + cDst + i] = 0;
        }
        const eDst = m * 16;
        const eSrc = m * 12;
        for (let i = 0; i < 12; i++) {
            memU8[moveEPermBase + eDst + i] = moveTables.edgePerm[eSrc + i];
            memU8[moveEFlipBase + eDst + i] = moveTables.edgeFlip[eSrc + i];
        }
        for (let i = 12; i < 16; i++) {
            memU8[moveEPermBase + eDst + i] = 0xff;
            memU8[moveEFlipBase + eDst + i] = 0;
        }
    }

    const srcTableBytes = new Uint8Array(pdb.words.buffer, pdb.words.byteOffset, pdb.tableBytes);
    memU8.set(srcTableBytes, tablePtr);
    exports.init_meta(coords.orientationBits, pdb.maxBound);

    const startCPtr = exports.ptr_start_c() >>> 0;
    const startEPtr = exports.ptr_start_e() >>> 0;
    const resultMovesPtr = exports.ptr_result_moves() >>> 0;
    const startCView = new Uint8Array(buffer, startCPtr, 16);
    const startEView = new Uint8Array(buffer, startEPtr, 16);
    const startCScratch = new Uint8Array(8);
    const startEScratch = new Uint8Array(12);

    function writeStartCube(cube) {
        cubieToNativeBytes(cube, startCScratch, startEScratch);
        startCView.fill(0);
        startEView.fill(0);
        startCView.set(startCScratch, 0);
        startEView.set(startEScratch, 0);
    }

    function query(cube, { useInverse = true } = {}) {
        writeStartCube(cube);
        return exports.query_start(useInverse ? 1 : 0);
    }

    function search(startCube, options = {}) {
        const startedAt = now();
        const maxDepth = options.maxDepth ?? 8;
        const nodeLimit = options.nodeLimit ?? 5_000_000;
        const timeLimitMs = options.timeLimitMs ?? 5_000;
        const useInverse = options.useInverse !== false;
        const minStartBound = options.minStartBound ?? 0;
        const signal = options.signal;

        if (!(startCube instanceof CubieCube)) throw new TypeError("startCube 必须是 CubieCube");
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

        writeStartCube(startCube);
        let startBound = exports.query_start(useInverse ? 1 : 0);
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
        const checkStop = Boolean(signal || Number.isFinite(deadline));
        let totalNodes = 0;
        let completedDepth = -1;

        stopCheck = checkStop
            ? () => Boolean(signal?.aborted) || now() >= deadline
            : null;

        try {
            for (let bound = startBound; bound <= maxDepth; bound++) {
                const remainingBudget = Math.max(1, Math.min(0xffff_fffe, nodeLimit - totalNodes));
                const outcome = exports.search_depth(
                    bound,
                    remainingBudget >>> 0,
                    useInverse ? 1 : 0,
                    checkStop ? 1 : 0,
                );
                totalNodes += exports.last_nodes() >>> 0;

                if (outcome >= 0) {
                    const moves = Array.from(new Uint8Array(buffer, resultMovesPtr, outcome));
                    return verifyOptimal(startCube, moves, bound, totalNodes, startedAt);
                }
                if (outcome === -2) {
                    return makeResult("incomplete", {
                        moves: null,
                        completedDepth,
                        nodes: totalNodes,
                        elapsedMs: now() - startedAt,
                        reason: "node-limit",
                    });
                }
                if (outcome === -3) {
                    return makeResult("incomplete", {
                        moves: null,
                        completedDepth,
                        nodes: totalNodes,
                        elapsedMs: now() - startedAt,
                        reason: signal?.aborted ? "cancelled" : "time-limit",
                    });
                }
                completedDepth = bound;
                options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: totalNodes });
            }
        } finally {
            stopCheck = null;
        }

        return makeResult("no-solution-within-limit", {
            moves: null,
            completedDepth,
            nodes: totalNodes,
            elapsedMs: now() - startedAt,
            reason: "max-depth",
        });
    }

    return {
        variant: pdb.variant,
        memoryBytes: buffer.byteLength,
        query,
        search,
    };
}

