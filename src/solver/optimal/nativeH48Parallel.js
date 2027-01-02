// 原生 H48 多线程并行 IDA* 调度器（Node worker_threads + 浏览器 Web Worker 共用）。
// 多个 Worker 共享同一份 WebAssembly.Memory（SharedArrayBuffer），不翻倍占用 Opt 表内存；
// 浏览器未开启跨源隔离（无 SharedArrayBuffer）时返回 null，由上层降级为单线程 WASM。

import {
    CubieCube,
    MOVE_NAMES,
    cubesEqual,
    isSolved,
    moveInto,
} from "../../scramble/wca/puzzles/333/cubie.js";
import {
    cubieToNativeBytes,
    getNativeMoveTables,
} from "./nativeH48Pdb.js";

const MOVE_COUNT = MOVE_NAMES.length;
const SHARED_WASM_URL = new URL("./h48-search-shared.wasm", import.meta.url);
const WORKER_URL = new URL("./nativeH48ParallelWorker.js", import.meta.url);

// 3 MiB 静态区预留（1 MiB 线程栈 + ~650 KB 坐标表），表体紧随其后。
const TABLE_OFFSET = 3 * 1024 * 1024;
const MAX_WASM_PAGES = 32_768; // 2 GiB，与 --max-memory=2147483648 对齐
const MAX_WORKERS = 16;
const STACK_TOP = 1_048_576;
const STACK_STRIDE = 32_768;

const CTRL_NEXT_TASK = 0;
const CTRL_STOP = 1;

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function buildPrefixes2() {
    const list = [];
    for (let m0 = 0; m0 < MOVE_COUNT; m0++) {
        const f0 = Math.floor(m0 / 3);
        for (let m1 = 0; m1 < MOVE_COUNT; m1++) {
            const f1 = Math.floor(m1 / 3);
            if (f0 === f1 || f0 === f1 + 3) continue;
            list.push(m0, m1);
        }
    }
    return new Uint8Array(list);
}

const PREFIXES_2 = buildPrefixes2();
const PREFIX2_COUNT = PREFIXES_2.length / 2;

function buildPrefixes3() {
    const list = [];
    for (let i = 0; i < PREFIX2_COUNT; i++) {
        const m0 = PREFIXES_2[i * 2];
        const m1 = PREFIXES_2[i * 2 + 1];
        const f1 = Math.floor(m1 / 3);
        for (let m2 = 0; m2 < MOVE_COUNT; m2++) {
            const f2 = Math.floor(m2 / 3);
            if (f1 === f2 || f1 === f2 + 3) continue;
            list.push(m0, m1, m2);
        }
    }
    return new Uint8Array(list);
}

const PREFIXES_3 = buildPrefixes3();
const PREFIX3_COUNT = PREFIXES_3.length / 3;

let cachedSharedWasmModulePromise = null;

async function loadSharedWasmModule(wasmBytes = null) {
    if (wasmBytes) return WebAssembly.compile(wasmBytes);
    if (cachedSharedWasmModulePromise) return cachedSharedWasmModulePromise;
    cachedSharedWasmModulePromise = (async () => {
        if (globalThis.process?.versions?.node) {
            const { readFile } = await import("node:fs/promises");
            const bytes = new Uint8Array(await readFile(SHARED_WASM_URL));
            return WebAssembly.compile(bytes);
        }
        const response = await fetch(SHARED_WASM_URL);
        if (!response.ok) throw new Error(`加载 h48-search-shared.wasm 失败：HTTP ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return WebAssembly.compile(bytes);
    })().catch((error) => {
        cachedSharedWasmModulePromise = null;
        throw error;
    });
    return cachedSharedWasmModulePromise;
}

async function defaultThreadCount() {
    if (globalThis.process?.versions?.node) {
        const os = await import("node:os");
        const count = typeof os.availableParallelism === "function"
            ? os.availableParallelism()
            : os.cpus().length;
        return Math.max(1, Math.min(MAX_WORKERS, count));
    }
    const hc = typeof navigator !== "undefined" ? Number(navigator.hardwareConcurrency) : 1;
    return Math.max(1, Math.min(MAX_WORKERS, Number.isFinite(hc) && hc > 0 ? hc : 1));
}

function canUseSharedMemory() {
    if (typeof SharedArrayBuffer === "undefined" || typeof Atomics === "undefined") return false;
    if (typeof WebAssembly === "undefined") return false;
    // 浏览器里还要求跨源隔离才能跨 Worker 传 SharedArrayBuffer。
    if (!globalThis.process?.versions?.node && typeof self !== "undefined" && self.crossOriginIsolated === false) {
        return false;
    }
    return true;
}

function verifyOptimal(startCube, foundMoves, bound, nodes, startedAt) {
    const endCube = startCube.clone();
    const nextCube = new CubieCube();
    for (const move of foundMoves) {
        moveInto(endCube, move, nextCube);
        endCube.copyFrom(nextCube);
    }
    if (!cubesEqual(endCube, new CubieCube())) {
        throw new Error("原生 H48 并行引擎返回了未复核的解");
    }
    return {
        status: "optimal",
        moves: foundMoves,
        length: foundMoves.length,
        provenOptimal: true,
        completedDepth: bound,
        nodes,
        elapsedMs: now() - startedAt,
        reason: null,
    };
}

async function spawnWorkerPool(count, { wasmModule, memory, ctrlSab }) {
    const isNode = Boolean(globalThis.process?.versions?.node);
    const NodeWorker = isNode ? (await import("node:worker_threads")).Worker : null;

    const pool = [];
    const readyPromises = [];

    for (let id = 0; id < count; id++) {
        const raw = isNode
            ? new NodeWorker(WORKER_URL)
            : new Worker(WORKER_URL, { type: "module" });

        let pendingResolve = null;
        let pendingReject = null;

        const onMsg = (msg) => {
            if (!pendingResolve) return;
            const resolve = pendingResolve;
            const reject = pendingReject;
            pendingResolve = null;
            pendingReject = null;
            if (msg?.type === "error") reject(new Error(msg.error || "并行 Worker 异常"));
            else resolve(msg);
        };
        const onErr = (err) => {
            if (!pendingReject) return;
            const reject = pendingReject;
            pendingResolve = null;
            pendingReject = null;
            reject(err instanceof Error ? err : new Error(String(err)));
        };

        if (isNode) {
            raw.on("message", onMsg);
            raw.on("error", onErr);
        } else {
            raw.onmessage = (event) => onMsg(event.data);
            raw.onerror = (event) => onErr(event.error || new Error(event.message || "Worker error"));
        }

        const request = (payload) => new Promise((resolve, reject) => {
            pendingResolve = resolve;
            pendingReject = reject;
            raw.postMessage(payload);
        });

        readyPromises.push(request({
            type: "init",
            workerId: id,
            wasmModule,
            memory,
            ctrlSab,
            prefixes2: PREFIXES_2,
            prefixes3: PREFIXES_3,
        }));

        pool.push({
            id,
            request,
            terminate: () => raw.terminate(),
        });
    }

    await Promise.all(readyPromises);
    return pool;
}

/**
 * 创建多线程共享内存原生 H48 搜索引擎。
 * 若运行环境不支持 SharedArrayBuffer / WASM Threads 或线程数 <= 1，返回 null 供上层降级。
 */
export async function createNativeH48ParallelEngine(pdb, {
    threads = null,
    wasmBytes = null,
} = {}) {
    if (!pdb || !pdb.coords || !pdb.words || !Number.isInteger(pdb.maxBound)) {
        throw new TypeError("pdb 必须是有效的原生 H48 表对象");
    }
    if (!canUseSharedMemory()) return null;

    const workerCount = Math.max(
        1,
        Math.min(MAX_WORKERS, Number.isInteger(threads) && threads > 0 ? threads : await defaultThreadCount()),
    );
    if (workerCount <= 1) return null;

    let wasmModule;
    let memory;
    try {
        wasmModule = await loadSharedWasmModule(wasmBytes);
        const totalBytes = TABLE_OFFSET + pdb.tableBytes;
        const initialPages = Math.ceil(totalBytes / 65_536);
        if (initialPages > MAX_WASM_PAGES) return null;
        memory = new WebAssembly.Memory({
            initial: initialPages,
            maximum: MAX_WASM_PAGES,
            shared: true,
        });
    } catch {
        return null;
    }

    const ctrlSab = new SharedArrayBuffer(16);
    const ctrl = new Int32Array(ctrlSab);

    let pool;
    let mainInstance;
    try {
        // 先完成全部实例（主控 + 全部 Worker）实例化，再写入静态表与大表，避免 active data segment 覆盖。
        mainInstance = await WebAssembly.instantiate(wasmModule, {
            env: {
                memory,
                should_stop: () => (Atomics.load(ctrl, CTRL_STOP) !== 0 ? 1 : 0),
            },
        });
        if (mainInstance.exports.__stack_pointer) {
            mainInstance.exports.__stack_pointer.value = STACK_TOP - workerCount * STACK_STRIDE;
        }
        pool = await spawnWorkerPool(workerCount, { wasmModule, memory, ctrlSab });
    } catch {
        return null;
    }

    const exports = mainInstance.exports;
    const buffer = memory.buffer;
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
    memU8.set(srcTableBytes, TABLE_OFFSET);
    exports.init_meta(coords.orientationBits, pdb.maxBound);
    exports.set_table_region(TABLE_OFFSET, pdb.tableBytes);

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

    async function search(startCube, options = {}) {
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
            return {
                status: "optimal",
                moves: [],
                length: 0,
                provenOptimal: true,
                completedDepth: 0,
                nodes: 0,
                elapsedMs: now() - startedAt,
                reason: null,
            };
        }

        writeStartCube(startCube);
        let startBound = exports.query_start(useInverse ? 1 : 0);
        if (minStartBound > startBound) startBound = minStartBound;
        if (startBound > maxDepth) {
            return {
                status: "no-solution-within-limit",
                moves: null,
                length: null,
                provenOptimal: false,
                completedDepth: maxDepth,
                nodes: 0,
                elapsedMs: now() - startedAt,
                reason: "lower-bound-exceeds-max-depth",
            };
        }

        let totalNodes = 0;
        let completedDepth = -1;
        let timedOut = false;

        const triggerStop = () => {
            Atomics.store(ctrl, CTRL_STOP, 1);
            exports.set_stop_flag(1);
        };
        const onAbort = () => triggerStop();
        if (signal) {
            if (signal.aborted) triggerStop();
            else signal.addEventListener("abort", onAbort, { once: true });
        }

        let timer = null;
        if (timeLimitMs > 0) {
            timer = setTimeout(() => {
                timedOut = true;
                triggerStop();
            }, timeLimitMs);
        }

        try {
            for (let bound = startBound; bound <= maxDepth; bound++) {
                if (signal?.aborted || timedOut) {
                    return {
                        status: "incomplete",
                        moves: null,
                        length: null,
                        provenOptimal: false,
                        completedDepth,
                        nodes: totalNodes,
                        elapsedMs: now() - startedAt,
                        reason: signal?.aborted ? "cancelled" : "time-limit",
                    };
                }
                if (totalNodes >= nodeLimit) {
                    return {
                        status: "incomplete",
                        moves: null,
                        length: null,
                        provenOptimal: false,
                        completedDepth,
                        nodes: totalNodes,
                        elapsedMs: now() - startedAt,
                        reason: "node-limit",
                    };
                }

                // 极浅层（bound < 4）直接主线程单核跑完，省去线程唤醒开销。
                if (bound < 4) {
                    Atomics.store(ctrl, CTRL_STOP, 0);
                    exports.set_stop_flag(0);
                    const remainingBudget = Math.max(1, Math.min(0xffff_fffe, nodeLimit - totalNodes));
                    const outcome = exports.search_depth(
                        bound,
                        remainingBudget >>> 0,
                        useInverse ? 1 : 0,
                        1,
                    );
                    totalNodes += exports.last_nodes() >>> 0;
                    if (outcome >= 0) {
                        const moves = Array.from(new Uint8Array(buffer, resultMovesPtr, outcome));
                        return verifyOptimal(startCube, moves, bound, totalNodes, startedAt);
                    }
                    if (outcome === -2 || outcome === -3) {
                        return {
                            status: "incomplete",
                            moves: null,
                            length: null,
                            provenOptimal: false,
                            completedDepth,
                            nodes: totalNodes,
                            elapsedMs: now() - startedAt,
                            reason: outcome === -2
                                ? "node-limit"
                                : (signal?.aborted ? "cancelled" : "time-limit"),
                        };
                    }
                    completedDepth = bound;
                    options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: totalNodes });
                    continue;
                }

                Atomics.store(ctrl, CTRL_NEXT_TASK, 0);
                Atomics.store(ctrl, CTRL_STOP, 0);
                exports.set_stop_flag(0);

                const usePrefix3 = bound >= 15;
                const taskCount = usePrefix3 ? PREFIX3_COUNT : PREFIX2_COUNT;
                const remainingBudget = Math.max(1, nodeLimit - totalNodes);
                const perTaskNodeLimit = Math.max(
                    1,
                    Math.min(0xffff_fffe, Math.ceil(remainingBudget / Math.min(workerCount, taskCount))),
                );

                const results = await Promise.all(
                    pool.map((w) => w.request({
                        type: "run-depth",
                        bound,
                        prefixLen: usePrefix3 ? 3 : 2,
                        taskCount,
                        perTaskNodeLimit,
                        useInverse,
                    })),
                );

                let foundMoves = null;
                let hitNodeLimit = false;
                let hitStop = false;
                for (const res of results) {
                    totalNodes += res.nodes;
                    if (res.foundMoves && !foundMoves) foundMoves = res.foundMoves;
                    if (res.stopCode === -2) hitNodeLimit = true;
                    if (res.stopCode === -3) hitStop = true;
                }

                if (foundMoves) {
                    return verifyOptimal(startCube, foundMoves, bound, totalNodes, startedAt);
                }
                if (signal?.aborted || timedOut || hitStop) {
                    return {
                        status: "incomplete",
                        moves: null,
                        length: null,
                        provenOptimal: false,
                        completedDepth,
                        nodes: totalNodes,
                        elapsedMs: now() - startedAt,
                        reason: signal?.aborted ? "cancelled" : "time-limit",
                    };
                }
                if (hitNodeLimit || totalNodes >= nodeLimit) {
                    return {
                        status: "incomplete",
                        moves: null,
                        length: null,
                        provenOptimal: false,
                        completedDepth,
                        nodes: totalNodes,
                        elapsedMs: now() - startedAt,
                        reason: "node-limit",
                    };
                }

                completedDepth = bound;
                options.onProgress?.({ completedDepth, nextDepth: bound + 1, nodes: totalNodes });
            }
        } finally {
            if (timer !== null) clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
        }

        return {
            status: "no-solution-within-limit",
            moves: null,
            length: null,
            provenOptimal: false,
            completedDepth,
            nodes: totalNodes,
            elapsedMs: now() - startedAt,
            reason: "max-depth",
        };
    }

    async function dispose() {
        await Promise.all(pool.map((w) => w.terminate()));
    }

    return {
        variant: pdb.variant,
        threads: workerCount,
        memoryBytes: buffer.byteLength,
        search,
        dispose,
    };
}
