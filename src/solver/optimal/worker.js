import {
    CubieCube,
    MOVE_NAMES,
    applyMoves,
    isSolved,
    stringToMoves,
} from "../../scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../../scramble/wca/puzzles/333/tables.js";
import { cornerPermutationOrientationBoundLayer } from "./cornerPermutationOrientationPdb.js";
import { createCpermSlicePdb, cpermSliceBoundLayer } from "./jointPdb.js";
import {
    createShardedCpermSlicePdb,
    JOINT_PDB_SHARD_MANIFEST_FILE,
} from "./jointPdbShards.js";
import { createLayeredHtmBound } from "./layeredBound.js";
import { existingTablesBoundLayer, htmLowerBound } from "./lowerBound.js";
import {
    loadNativeH48Pdb,
    nativeH48BoundLayer,
} from "./nativeH48Pdb.js";
import { createNativeH48ParallelEngine } from "./nativeH48Parallel.js";
import {
    createNativeH48WasmEngine,
    searchNativeH48Optimal,
} from "./nativeH48Search.js";
import { loadReferencePdbTables } from "./referencePdbData.js";
import {
    createShardedReferencePdbTables,
    REFERENCE_PDB_SHARD_MANIFEST_FILE,
} from "./referencePdbShards.js";
import { parseShardManifest, sha256Hex } from "./shardedTable.js";
import { searchHtmOptimal, searchHtmOptimalAsync } from "./search.js";
import { createBudgetProjection } from "./searchBudget.js";
import { sixEdgePermutationOrientationBoundLayer } from "./sixEdgePermutationOrientationPdb.js";
import { loadSymmetryCornerPdb, symmetryCornerBoundLayer } from "./symmetryCornerPdb.js";
import {
    SYMMETRY_CORNER_RANKS_FILE,
    SYMMETRY_CORNER_SHARD_MANIFEST_FILE,
    createShardedSymmetryCorner,
    verifySymmetryCornerRanks,
} from "./symmetryCornerShards.js";
import { findShortestVerifiedUpperBound } from "./upperBound.js";

// 先求一条已复核的上界解 U，再只在 [下界, U-1] 内做 HTM 最优搜索：
// - U 本身就是一条可用解，搜索预算用尽也不会丢；
// - 搜到 d < U 时 d 即最优（更浅深度已全部穷尽）；
// - 穷尽 0..U-1 仍无解时 U 即最优，不必再搜到用户给的深层上限；
// - 用户深度上限比 U-1 更浅时只报告区间，不冒充最优。
//
// 上界候选有两条：二阶段 `solveCube()` 与用已加载下界做的贪心下降，
// 都化简并复核后取最短。上界在增强层加载完之后计算，贪心才能用到同一套下界。
const DEFAULT_NODE_LIMIT = 5_000_000;
const DEFAULT_TIME_LIMIT_MS = 5000;

// 浏览器 Worker 常驻模式下的原生 H48 表与引擎缓存，避免每次搜索重复下载/校验大表与重建线程池。
// 仅在 request.cacheEngine === true 时启用；Node 单测直接调 runOptimalSearch 默认不缓存，避免 worker_threads 驻留。
const nativeH48Cache = {
    variant: 0,
    pdb: null,
    parallelEngine: null,
    parallelThreadsKey: null,
    wasmEngine: null,
};

export async function disposeNativeH48Cache() {
    const parallel = nativeH48Cache.parallelEngine;
    nativeH48Cache.variant = 0;
    nativeH48Cache.pdb = null;
    nativeH48Cache.parallelEngine = null;
    nativeH48Cache.parallelThreadsKey = null;
    nativeH48Cache.wasmEngine = null;
    if (parallel) {
        try {
            await parallel.dispose();
        } catch {
            // 释放线程池异常不阻断清理
        }
    }
}

// 对称压缩角表 / 参考三表 / 原生 Opt：按需 fetch，manifest 校验长度与 SHA-256。
const SYMMETRY_PDB_BASE = new URL("../../../data/333-symmetry-pdb/", import.meta.url);
const REFERENCE_PDB_BASE = new URL("../../../data/333-reference-pdb/", import.meta.url);
const JOINT_PDB_BASE = new URL("../../../data/333-joint-pdb/", import.meta.url);
const NATIVE_H48_BASE = new URL("../../../data/333-native-opt/", import.meta.url);

// 可选的独立静态 data/ 目录。清单始终随应用发布；只将表体请求发给镜像。
const PDB_MIRROR = "";
function mirrorURL(base, name) {
    return new URL(`${base.pathname.split("/").at(-2)}/${name}`, PDB_MIRROR);
}

async function fetchTable(base, name, options, check) {
    const local = new URL(name, base);
    if (PDB_MIRROR && base !== SYMMETRY_PDB_BASE && /\.(bin|dat)$/.test(name)) {
        try {
            const response = await fetch(mirrorURL(base, name), { ...options, credentials: "omit" });
            if (response.status !== (options ? 206 : 200)) throw Error("镜像响应异常");
            const bytes = new Uint8Array(await response.arrayBuffer());
            let entry = check;
            if (!entry) {
                const manifest = await (await fetch(new URL("manifest.json", local))).json();
                entry = (manifest.tables ?? [manifest.table, manifest.smallMemory]).find(t => t.file === name.split("/").at(-1));
            }
            if (bytes.length === entry.bytes && await sha256Hex(bytes) === entry.sha256) return bytes;
        } catch (error) {
            if (options?.signal?.aborted) throw error;
        }
    }
    const response = await fetch(local, options);
    if (!response.ok || (options && response.status !== 206)) throw Error(`${name} HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
}

function fetchPdbFile(baseUrl, label) {
    return (fileName) => fetchTable(baseUrl, fileName).catch(error => {
        throw new Error(`加载${label} ${fileName} 失败：${error.message}`, { cause: error });
    });
}

const fetchSymmetryPdbFile = fetchPdbFile(SYMMETRY_PDB_BASE, "对称角表");
const fetchReferencePdbFile = fetchPdbFile(REFERENCE_PDB_BASE, "参考三表");
const fetchJointPdbFile = fetchPdbFile(JOINT_PDB_BASE, "联合表");
const fetchNativeH48File = fetchPdbFile(NATIVE_H48_BASE, "原生 Opt 表");

// 分片：只取字节区间，单片 1 MiB；静态托管必须支持 HTTP Range。
async function fetchPdbShard(baseUrl, shard, { signal } = {}) {
    return fetchTable(baseUrl, shard.file, {
        headers: { Range: `bytes=${shard.offset}-${shard.offset + shard.bytes - 1}` },
        signal,
    }, shard);
}

const fetchSymmetryPdbShard = (shard, options) => fetchPdbShard(SYMMETRY_PDB_BASE, shard, options);
const fetchReferencePdbShard = (shard, options) => fetchPdbShard(REFERENCE_PDB_BASE, shard, options);
const fetchJointPdbShard = (shard, options) => fetchPdbShard(JOINT_PDB_BASE, shard, options);

// 分片加载总次数上限；未设置时只受字节预算与等待预算约束。
function shardLoadLimit(request) {
    const value = Number(request.maxShardLoads);
    return Number.isInteger(value) && value > 0 ? value : Infinity;
}

async function probeRangeSupport(baseUrl, fileName) {
    if (PDB_MIRROR && baseUrl !== SYMMETRY_PDB_BASE) {
        try {
            const response = await fetch(mirrorURL(baseUrl, fileName), {
                headers: { Range: "bytes=0-0" }, credentials: "omit",
            });
            await response.body?.cancel();
            if (response.status === 206) return true;
        } catch { /* 镜像不可用时探测本站 */ }
    }
    try {
        const response = await fetch(new URL(fileName, baseUrl), {
            headers: { Range: "bytes=0-0" },
        });
        return response.status === 206;
    } catch {
        return false;
    }
}

async function loadShardedSymmetryCornerPdb(request, signal) {
    const manifest = parseShardManifest(
        await fetchSymmetryPdbFile(SYMMETRY_CORNER_SHARD_MANIFEST_FILE),
    );
    const ranksBytes = await fetchSymmetryPdbFile(SYMMETRY_CORNER_RANKS_FILE);
    await verifySymmetryCornerRanks(manifest, ranksBytes);
    if (!(await probeRangeSupport(SYMMETRY_PDB_BASE, manifest.tables[0].file))) {
        throw new Error("静态服务不支持 HTTP Range");
    }
    const requestedBudget = Number(request.symmetryCornerPdbShardBudgetBytes);
    const sharded = createShardedSymmetryCorner(manifest, {
        ranksBytes,
        loadShard: fetchSymmetryPdbShard,
        byteBudgetBytes: Number.isFinite(requestedBudget) && requestedBudget > 0
            ? requestedBudget
            : Infinity,
        maxShardLoads: shardLoadLimit(request),
        maxConcurrent: 4,
        signal,
    });
    const preload = await sharded.preload();
    const active = sharded.bitset.stats().shardsLoaded > 0 ? sharded : null;
    return { sharded, preload, active };
}

async function loadShardedReferencePdb(request, signal) {
    const manifest = parseShardManifest(
        await fetchReferencePdbFile(REFERENCE_PDB_SHARD_MANIFEST_FILE),
    );
    if (!(await probeRangeSupport(REFERENCE_PDB_BASE, manifest.tables[0].file))) {
        throw new Error("静态服务不支持 HTTP Range");
    }
    const requestedBudget = Number(request.referencePdbShardBudgetBytes);
    const sharded = createShardedReferencePdbTables(manifest, {
        loadShard: fetchReferencePdbShard,
        byteBudgetBytes: Number.isFinite(requestedBudget) && requestedBudget > 0
            ? requestedBudget
            : Infinity,
        maxShardLoads: shardLoadLimit(request),
        maxConcurrent: 4,
        signal,
    });
    const preload = await sharded.preload();
    // 读取失败的层不进入 boundLayers：只有至少加载成功一片的表才参与取 max。
    const active = {};
    for (const kind of ["corner", "edgeA", "edgeB"]) {
        if (sharded[kind].reader.stats().shardsLoaded > 0) active[kind] = sharded[kind];
    }
    return { sharded, preload, active };
}

async function loadShardedJointPdb(request, signal) {
    const manifest = parseShardManifest(
        await fetchJointPdbFile(JOINT_PDB_SHARD_MANIFEST_FILE),
    );
    if (!(await probeRangeSupport(JOINT_PDB_BASE, manifest.tables[0].file))) {
        throw new Error("静态服务不支持 HTTP Range");
    }
    const requestedBudget = Number(request.cpermSlicePdbShardBudgetBytes);
    const sharded = createShardedCpermSlicePdb(manifest, {
        loadShard: fetchJointPdbShard,
        byteBudgetBytes: Number.isFinite(requestedBudget) && requestedBudget > 0
            ? requestedBudget
            : Infinity,
        maxShardLoads: shardLoadLimit(request),
        maxConcurrent: 4,
        signal,
    });
    const preload = await sharded.preload();
    // 一片都没加载成功时该层不出现，避免把缺片当成 0 距离。
    const active = sharded.reader.stats().shardsLoaded > 0 ? sharded : null;
    return { sharded, preload, active };
}

/**
 * 组装实验下界：基础 + 可选对称角表 + 可选参考三表 + 可选联合表 + 可选原生 Opt，只取 max。
 * 没有任何增强层时返回 undefined，让 search 走默认 htmLowerBound。
 */
export function assembleExperimentHtmBound(tables, {
    symmetryQuery = null,
    referenceTables = null,
    jointPdb = null,
    nativeH48Query = null,
    nativeH48Variant = null,
} = {}) {
    const layers = [existingTablesBoundLayer(tables)];
    if (symmetryQuery) layers.push(symmetryCornerBoundLayer(symmetryQuery));
    if (jointPdb) layers.push(cpermSliceBoundLayer(jointPdb));
    if (referenceTables?.corner) {
        layers.push(cornerPermutationOrientationBoundLayer(referenceTables.corner));
    }
    if (referenceTables?.edgeA) {
        layers.push(sixEdgePermutationOrientationBoundLayer(
            referenceTables.edgeA,
            "six-edge-permutation-orientation-a",
        ));
    }
    if (referenceTables?.edgeB) {
        layers.push(sixEdgePermutationOrientationBoundLayer(
            referenceTables.edgeB,
            "six-edge-permutation-orientation-b",
        ));
    }
    if (nativeH48Query) {
        const name = `native-h48-opt${nativeH48Variant}`;
        layers.push(nativeH48BoundLayer(nativeH48Query, name));
    }
    if (layers.length === 1) {
        return {
            lowerBound: undefined,
            layers: ["twist-flip-slice"],
            prefetch: null,
            whenIdle: null,
        };
    }
    const assembled = createLayeredHtmBound({ layers });
    return {
        lowerBound: assembled.lowerBound,
        layers: assembled.layers,
        prefetch: assembled.prefetch,
        whenIdle: assembled.whenIdle,
    };
}

function moveText(moves) {
    return moves.map((move) => MOVE_NAMES[move]).join(" ");
}

// 有上界时最多搜到 U-1；capped 表示用户的深度上限不足以覆盖到 U-1。
export function optimalSearchWindow(upperBoundLength, requestedMaxDepth) {
    if (!Number.isInteger(upperBoundLength)) {
        return { maxDepth: requestedMaxDepth, capped: false };
    }
    const deepest = Math.max(0, upperBoundLength - 1);
    const maxDepth = Math.min(requestedMaxDepth, deepest);
    return { maxDepth, capped: maxDepth < deepest };
}

// 把最优搜索结果与上界解合并成最终结论。只有真正穷尽 0..U-1 才用上界证明最优。
export function settleWithUpperBound(searchResult, upperBoundMoves, capped) {
    const upper = upperBoundMoves
        ? { length: upperBoundMoves.length, text: moveText(upperBoundMoves) }
        : null;

    if (searchResult.status === "optimal") {
        return {
            status: "optimal",
            moves: searchResult.moves,
            completedDepth: searchResult.completedDepth,
            nodes: searchResult.nodes,
            elapsedMs: searchResult.elapsedMs,
            reason: null,
            proof: "search",
            provenLowerBound: searchResult.length,
            upperBound: null,
        };
    }

    if (upper && searchResult.status === "no-solution-within-limit" && !capped) {
        return {
            status: "optimal",
            moves: upperBoundMoves,
            completedDepth: searchResult.completedDepth,
            nodes: searchResult.nodes,
            elapsedMs: searchResult.elapsedMs,
            reason: null,
            proof: "upper-bound",
            provenLowerBound: upper.length,
            upperBound: null,
        };
    }

    const provenLowerBound = Math.max(0, searchResult.completedDepth + 1);
    return {
        status: searchResult.status,
        moves: null,
        completedDepth: searchResult.completedDepth,
        nodes: searchResult.nodes,
        elapsedMs: searchResult.elapsedMs,
        reason: searchResult.reason,
        proof: null,
        provenLowerBound: upper ? Math.min(upper.length, provenLowerBound) : provenLowerBound,
        upperBound: upper,
    };
}

function cubeFromData(data) {
    if (data?.cp && data.co && data.ep && data.eo) {
        const cube = new CubieCube();
        cube.cp = [...data.cp];
        cube.co = [...data.co];
        cube.ep = [...data.ep];
        cube.eo = [...data.eo];
        return cube;
    }
    return applyMoves(new CubieCube(), stringToMoves(data?.moves || ""));
}

function cancelledResult() {
    return {
        status: "incomplete",
        moves: null,
        length: null,
        provenOptimal: false,
        completedDepth: -1,
        nodes: 0,
        elapsedMs: 0,
        reason: "cancelled",
        proof: null,
        provenLowerBound: 0,
        upperBound: null,
        upperBoundMs: null,
        text: "",
    };
}

export async function runOptimalSearch(request, signal, postProgress) {
    const tables = await getTables();
    const start = cubeFromData(request.start);
    const requestedMaxDepth = request.maxDepth ?? 8;

    if (isSolved(start)) {
        return {
            status: "optimal",
            moves: [],
            length: 0,
            provenOptimal: true,
            completedDepth: 0,
            nodes: 0,
            elapsedMs: 0,
            reason: null,
            proof: "trivial",
            provenLowerBound: 0,
            upperBound: null,
            upperBoundMs: 0,
            text: "",
        };
    }

    if (signal?.aborted) return cancelledResult();

    let symmetryQuery = null;
    let symmetryError = null;
    let symmetrySharded = null;
    let symmetryShardStats = null;
    if (request.symmetryCornerPdb) {
        postProgress?.({ phase: request.symmetryCornerPdbShards ? "symmetry-pdb-shards" : "symmetry-pdb" });
        try {
            if (request.symmetryCornerPdbShards) {
                const loaded = await loadShardedSymmetryCornerPdb(request, signal);
                symmetrySharded = loaded.sharded;
                // 传整个分片对象，让 bound layer 拿到 prefetch / whenIdle。
                symmetryQuery = loaded.active ?? null;
                symmetryShardStats = {
                    preload: loaded.preload,
                    tables: loaded.sharded.stats(),
                };
            } else {
                const symmetry = await loadSymmetryCornerPdb(fetchSymmetryPdbFile);
                symmetryQuery = symmetry.query;
            }
        } catch (error) {
            // 加载失败不拦住搜索，退回其余可用层并记录原因。
            symmetryError = error.message;
            postProgress?.({ phase: "symmetry-pdb-failed", error: symmetryError });
            // 分片路径失败时退回整表加载，保持既有的完整角表能力。
            if (request.symmetryCornerPdbShards) {
                try {
                    const symmetry = await loadSymmetryCornerPdb(fetchSymmetryPdbFile);
                    symmetryQuery = symmetry.query;
                    symmetryError += "；已回退整表加载";
                } catch (fallbackError) {
                    symmetryError += `；整表回退失败：${fallbackError.message}`;
                }
            }
        }
    }

    let referenceTables = null;
    let referenceError = null;
    let referenceSharded = null;
    let referenceShardStats = null;
    if (request.referencePdb) {
        postProgress?.({ phase: request.referencePdbShards ? "reference-pdb-shards" : "reference-pdb" });
        try {
            if (request.referencePdbShards) {
                const loaded = await loadShardedReferencePdb(request, signal);
                referenceSharded = loaded.sharded;
                referenceTables = Object.keys(loaded.active).length > 0 ? loaded.active : null;
                referenceShardStats = {
                    preload: loaded.preload,
                    tables: loaded.sharded.stats(),
                };
            } else {
                referenceTables = await loadReferencePdbTables(fetchReferencePdbFile, {
                    verifyManifest: true,
                });
            }
        } catch (error) {
            referenceError = error.message;
            postProgress?.({ phase: "reference-pdb-failed", error: referenceError });
            // 分片路径失败时退回整表加载，保持与阶段 B 之前一致的能力。
            if (request.referencePdbShards) {
                try {
                    referenceTables = await loadReferencePdbTables(fetchReferencePdbFile, {
                        verifyManifest: true,
                    });
                    referenceError += "；已回退整表加载";
                } catch (fallbackError) {
                    referenceError += `；整表回退失败：${fallbackError.message}`;
                }
            }
        }
    }

    let jointPdb = null;
    let jointError = null;
    let jointSharded = null;
    let jointShardStats = null;
    if (request.cpermSlicePdb) {
        postProgress?.({ phase: request.cpermSlicePdbShards ? "joint-pdb-shards" : "joint-pdb" });
        try {
            if (request.cpermSlicePdbShards) {
                const loaded = await loadShardedJointPdb(request, signal);
                jointSharded = loaded.sharded;
                jointPdb = loaded.active?.pdb ?? null;
                jointShardStats = {
                    preload: loaded.preload,
                    tables: loaded.sharded.stats(),
                };
            } else {
                jointPdb = createCpermSlicePdb(await fetchJointPdbFile("cperm-slice.bin"));
            }
        } catch (error) {
            jointError = error.message;
            postProgress?.({ phase: "joint-pdb-failed", error: jointError });
            // 分片路径失败时退回整文件加载，保持与接入前一致的能力。
            if (request.cpermSlicePdbShards) {
                try {
                    jointPdb = createCpermSlicePdb(await fetchJointPdbFile("cperm-slice.bin"));
                    jointError += "；已回退整表加载";
                } catch (fallbackError) {
                    jointError += `；整表回退失败：${fallbackError.message}`;
                }
            }
        }
    }

    const cacheEngine = Boolean(request.cacheEngine);
    let nativeH48Pdb = null;
    let nativeH48Query = null;
    let nativeH48Error = null;
    let nativeH48Variant = null;
    let reusedNativeH48Cache = false;
    const requestedNative = Number(request.nativeH48Opt);
    if (Number.isInteger(requestedNative) && requestedNative >= 1 && requestedNative <= 5) {
        nativeH48Variant = requestedNative;
        if (cacheEngine && nativeH48Cache.variant === nativeH48Variant && nativeH48Cache.pdb) {
            nativeH48Pdb = nativeH48Cache.pdb;
            nativeH48Query = nativeH48Pdb.query;
            reusedNativeH48Cache = true;
        } else {
            if (cacheEngine && nativeH48Cache.variant !== nativeH48Variant) {
                await disposeNativeH48Cache();
            }
            postProgress?.({ phase: "native-h48", variant: nativeH48Variant });
            try {
                nativeH48Pdb = await loadNativeH48Pdb(fetchNativeH48File, nativeH48Variant, {
                    verifyChecksum: true,
                });
                nativeH48Query = nativeH48Pdb.query;
                if (cacheEngine) {
                    nativeH48Cache.variant = nativeH48Variant;
                    nativeH48Cache.pdb = nativeH48Pdb;
                }
            } catch (error) {
                nativeH48Error = error.message;
                nativeH48Pdb = null;
                nativeH48Query = null;
                postProgress?.({
                    phase: "native-h48-failed",
                    variant: nativeH48Variant,
                    error: nativeH48Error,
                });
            }
        }
    } else if (cacheEngine && nativeH48Cache.variant !== 0) {
        await disposeNativeH48Cache();
    }

    const assembled = assembleExperimentHtmBound(tables, {
        symmetryQuery,
        referenceTables,
        jointPdb,
        nativeH48Query,
        nativeH48Variant: nativeH48Query ? nativeH48Variant : null,
    });

    if (signal?.aborted) return cancelledResult();

    // 上界候选与搜索共用同一套下界；没有增强层时退回基础 HTM 下界。
    postProgress?.({ phase: "upper-bound" });
    const upperBoundQuery = assembled.lowerBound
        ?? ((cube) => htmLowerBound(cube, tables));
    const upper = findShortestVerifiedUpperBound(start, tables, upperBoundQuery, {
        signal,
        greedy: request.greedyUpperBound !== false,
    });
    const window = optimalSearchWindow(
        upper.moves ? upper.moves.length : null,
        requestedMaxDepth,
    );

    const nodeLimit = request.nodeLimit ?? DEFAULT_NODE_LIMIT;
    const timeLimitMs = request.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
    const searchStartedAt = Date.now();
    const controller = new AbortController();
    let budgetStop = null;
    const forwardAbort = () => controller.abort();
    if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener("abort", forwardAbort, { once: true });
    }
    // 按已完成深度的增长预测下一层；注定装不进预算时提前停，已完成的层不受影响。
    const projection = request.budgetProjection === false
        ? null
        : createBudgetProjection({ nodeLimit, timeLimitMs });
    const onProgress = (data) => {
        postProgress?.(data);
        if (!projection || budgetStop || controller.signal.aborted) return;
        // 只剩最后一层时不预测：那一层是证明最优的最后机会，交给真实预算决定。
        if (!(data.nextDepth < window.maxDepth)) return;
        const decision = projection.observe({
            completedDepth: data.completedDepth,
            nodes: data.nodes,
            elapsedMs: Date.now() - searchStartedAt,
        });
        if (decision) {
            budgetStop = decision;
            controller.abort();
        }
    };

    // 全部分片已加载时没有可等待的缺口，走同步搜索避免每个节点的 async 开销。
    const shardRows = [
        ...(referenceSharded?.stats() ?? []),
        ...(jointSharded ? [jointSharded.stats()] : []),
        ...(symmetrySharded?.stats() ?? []),
    ];
    const hasPartialShards = shardRows.some((row) => row.shardsLoaded < row.shardCount);
    const useAsyncSearch = Boolean(assembled.prefetch) && hasPartialShards;
    const useNativeH48Fast = Boolean(
        nativeH48Pdb
        && !useAsyncSearch
        && !symmetryQuery
        && !referenceTables
        && !jointPdb
        && request.nativeH48FastSearch !== false,
    );
    let nativeH48ParallelEngine = null;
    let nativeH48WasmEngine = null;
    const requestedThreadsKey = Number.isInteger(request.nativeH48Threads) && request.nativeH48Threads > 0
        ? request.nativeH48Threads
        : "auto";
    if (useNativeH48Fast && request.nativeH48Wasm !== false && !controller.signal.aborted) {
        if (request.nativeH48Parallel !== false) {
            if (
                cacheEngine
                && nativeH48Cache.parallelEngine
                && nativeH48Cache.variant === nativeH48Variant
                && nativeH48Cache.parallelThreadsKey === requestedThreadsKey
            ) {
                nativeH48ParallelEngine = nativeH48Cache.parallelEngine;
            } else {
                if (cacheEngine && nativeH48Cache.parallelEngine) {
                    const prev = nativeH48Cache.parallelEngine;
                    nativeH48Cache.parallelEngine = null;
                    nativeH48Cache.parallelThreadsKey = null;
                    await prev.dispose();
                }
                postProgress?.({ phase: "engine-init", mode: "parallel", variant: nativeH48Variant });
                try {
                    nativeH48ParallelEngine = await createNativeH48ParallelEngine(nativeH48Pdb, {
                        threads: request.nativeH48Threads ?? null,
                    });
                    if (cacheEngine && nativeH48ParallelEngine) {
                        nativeH48Cache.parallelEngine = nativeH48ParallelEngine;
                        nativeH48Cache.parallelThreadsKey = requestedThreadsKey;
                    }
                } catch {
                    nativeH48ParallelEngine = null;
                }
            }
        }
        if (!nativeH48ParallelEngine) {
            if (cacheEngine && nativeH48Cache.wasmEngine && nativeH48Cache.variant === nativeH48Variant) {
                nativeH48WasmEngine = nativeH48Cache.wasmEngine;
            } else {
                postProgress?.({ phase: "engine-init", mode: "wasm", variant: nativeH48Variant });
                try {
                    nativeH48WasmEngine = await createNativeH48WasmEngine(nativeH48Pdb);
                    if (cacheEngine && nativeH48WasmEngine) {
                        nativeH48Cache.wasmEngine = nativeH48WasmEngine;
                    }
                } catch {
                    nativeH48WasmEngine = null;
                }
            }
        }
    }

    let searchResult;
    try {
        searchResult = controller.signal.aborted
            ? {
                status: "incomplete",
                moves: null,
                length: null,
                provenOptimal: false,
                completedDepth: -1,
                nodes: 0,
                elapsedMs: 0,
                reason: "cancelled",
            }
            : useAsyncSearch
                ? await searchHtmOptimalAsync(start, {
                    tables,
                    lowerBound: assembled.lowerBound,
                    maxDepth: window.maxDepth,
                    nodeLimit,
                    timeLimitMs,
                    signal: controller.signal,
                    onProgress,
                    prefetch: assembled.prefetch,
                    whenIdle: assembled.whenIdle,
                    waitBudgetMs: request.shardWaitBudgetMs,
                })
                : nativeH48ParallelEngine
                    ? await nativeH48ParallelEngine.search(start, {
                        maxDepth: window.maxDepth,
                        nodeLimit,
                        timeLimitMs,
                        signal: controller.signal,
                        onProgress,
                        minStartBound: htmLowerBound(start, tables),
                    })
                    : nativeH48WasmEngine
                        ? nativeH48WasmEngine.search(start, {
                            maxDepth: window.maxDepth,
                            nodeLimit,
                            timeLimitMs,
                            signal: controller.signal,
                            onProgress,
                            minStartBound: htmLowerBound(start, tables),
                        })
                        : useNativeH48Fast
                            ? searchNativeH48Optimal(start, nativeH48Pdb, {
                                maxDepth: window.maxDepth,
                                nodeLimit,
                                timeLimitMs,
                                signal: controller.signal,
                                onProgress,
                                minStartBound: htmLowerBound(start, tables),
                            })
                            : searchHtmOptimal(start, {
                                tables,
                                lowerBound: assembled.lowerBound,
                                maxDepth: window.maxDepth,
                                nodeLimit,
                                timeLimitMs,
                                signal: controller.signal,
                                onProgress,
                            });
    } finally {
        signal?.removeEventListener("abort", forwardAbort);
        if (nativeH48ParallelEngine && (!cacheEngine || nativeH48ParallelEngine !== nativeH48Cache.parallelEngine)) {
            await nativeH48ParallelEngine.dispose();
        }
    }

    if (budgetStop && searchResult.reason === "cancelled") {
        searchResult = { ...searchResult, reason: "budget-projection" };
    }

    const settled = settleWithUpperBound(searchResult, upper.moves, window.capped);
    const shardStats = referenceShardStats
        ? { preload: referenceShardStats.preload, tables: referenceSharded?.stats() ?? referenceShardStats.tables }
        : null;
    const jointShardResultStats = jointShardStats
        ? { preload: jointShardStats.preload, tables: jointSharded?.stats() ?? jointShardStats.tables }
        : null;
    const symmetryShardResultStats = symmetryShardStats
        ? { preload: symmetryShardStats.preload, tables: symmetrySharded?.stats() ?? symmetryShardStats.tables }
        : null;
    referenceSharded?.dispose();
    jointSharded?.dispose();
    symmetrySharded?.dispose();
    return {
        ...settled,
        length: settled.moves ? settled.moves.length : null,
        provenOptimal: settled.status === "optimal",
        text: settled.moves ? moveText(settled.moves) : "",
        upperBoundMs: upper.elapsedMs,
        upperBoundLength: upper.moves ? upper.moves.length : null,
        budgetProjection: budgetStop,
        shardWaits: searchResult.shardWaits ?? 0,
        shardWaitMs: searchResult.shardWaitMs ?? 0,
        usedAsyncSearch: useAsyncSearch,
        symmetryPdbError: symmetryError,
        usedSymmetryCornerPdb: Boolean(symmetryQuery),
        symmetryPdbShardStats: symmetryShardResultStats,
        usedSymmetryCornerPdbShards: Boolean(symmetryShardStats),
        referencePdbError: referenceError,
        usedReferencePdb: Boolean(referenceTables),
        referencePdbShardStats: shardStats,
        usedReferencePdbShards: Boolean(referenceShardStats),
        cpermSlicePdbError: jointError,
        usedCpermSlicePdb: Boolean(jointPdb),
        cpermSlicePdbShardStats: jointShardResultStats,
        usedCpermSlicePdbShards: Boolean(jointShardStats),
        nativeH48Error,
        usedNativeH48Opt: nativeH48Query ? nativeH48Variant : null,
        usedNativeH48FastSearch: useNativeH48Fast,
        usedNativeH48Wasm: Boolean(nativeH48ParallelEngine || nativeH48WasmEngine),
        usedNativeH48Threads: nativeH48ParallelEngine ? nativeH48ParallelEngine.threads : (nativeH48WasmEngine ? 1 : 0),
        reusedNativeH48Cache,
        nodesPerSec: settled.elapsedMs > 0 ? Math.round((settled.nodes * 1000) / settled.elapsedMs) : 0,
        boundLayers: assembled.layers,
    };
}

if (typeof self !== "undefined") {
    const controllers = new Map();

    self.onmessage = async (event) => {
        const { id, type, ...request } = event.data || {};
        if (type === "cancel") {
            controllers.get(id)?.abort();
            return;
        }
        if (type === "dispose") {
            for (const controller of controllers.values()) controller.abort();
            await disposeNativeH48Cache();
            self.postMessage({ id, type: "disposed" });
            return;
        }
        if (type !== "search") return;

        const controller = new AbortController();
        controllers.set(id, controller);
        try {
            self.postMessage({ id, type: "progress", data: { phase: "tables" } });
            const result = await runOptimalSearch(
                { cacheEngine: true, ...request },
                controller.signal,
                (data) => {
                    self.postMessage({ id, type: "progress", data });
                },
            );
            self.postMessage({ id, type: "result", data: result });
        } catch (error) {
            self.postMessage({ id, type: "error", error: error.message });
        } finally {
            controllers.delete(id);
        }
    };
}
