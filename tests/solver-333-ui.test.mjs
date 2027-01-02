import test from "node:test";
import assert from "node:assert/strict";

import {
    NATIVE_OPT_SIZES_MIB,
    OPTIMAL_ENGINE_MODES,
    buildOptimalRequest,
    describeCompleteProof,
    formatEngineLabel,
    formatNodesPerSec,
    formatOptimalProgress,
} from "../src/solver/threeByThreeUI.js";
import {
    disposeNativeH48Cache,
    runOptimalSearch,
} from "../src/solver/optimal/worker.js";
import { CubieCube, applyMoves, stringToMoves } from "../src/scramble/wca/puzzles/333/cubie.js";

test("buildOptimalRequest 按引擎模式正确映射原生 H48 / WASM / 并行标志", () => {
    const start = { cp: [], co: [], ep: [], eo: [] };

    const autoReq = buildOptimalRequest({
        start,
        maxDepth: 20,
        nodeLimit: 1_000_000_000,
        timeLimitMs: 10_000,
        nativeH48Opt: 5,
        engineMode: "auto",
        threads: 8,
    });
    assert.equal(autoReq.nativeH48Opt, 5);
    assert.equal(autoReq.nativeH48FastSearch, true);
    assert.equal(autoReq.nativeH48Wasm, true);
    assert.equal(autoReq.nativeH48Parallel, true);
    assert.equal(autoReq.nativeH48Threads, 8);
    assert.equal(autoReq.maxDepth, 20);
    assert.equal(autoReq.nodeLimit, 1_000_000_000);
    assert.equal(autoReq.cacheEngine, true);

    const wasmReq = buildOptimalRequest({ start, nativeH48Opt: 1, engineMode: "wasm", threads: "" });
    assert.equal(wasmReq.nativeH48FastSearch, true);
    assert.equal(wasmReq.nativeH48Wasm, true);
    assert.equal(wasmReq.nativeH48Parallel, false);
    assert.equal(wasmReq.nativeH48Threads, null);

    const fastReq = buildOptimalRequest({ start, nativeH48Opt: 2, engineMode: "fast" });
    assert.equal(fastReq.nativeH48FastSearch, true);
    assert.equal(fastReq.nativeH48Wasm, false);
    assert.equal(fastReq.nativeH48Parallel, false);

    const legacyReq = buildOptimalRequest({
        start,
        nativeH48Opt: 9,
        engineMode: "legacy",
        budgetProjection: false,
    });
    assert.equal(legacyReq.nativeH48Opt, 0);
    assert.equal(legacyReq.nativeH48FastSearch, false);
    assert.equal(legacyReq.nativeH48Wasm, false);
    assert.equal(legacyReq.nativeH48Parallel, false);
    assert.equal(legacyReq.budgetProjection, false);
});

test("formatEngineLabel 与 formatNodesPerSec 覆盖各引擎分支", () => {
    assert.equal(formatEngineLabel({ usedNativeH48Wasm: true, usedNativeH48Threads: 12 }), "多线程 WASM SIMD128（12 线程）");
    assert.equal(formatEngineLabel({ usedNativeH48Wasm: true, usedNativeH48Threads: 1 }), "单线程 WASM SIMD128");
    assert.equal(formatEngineLabel({ usedNativeH48FastSearch: true }), "原生 H48 JS 双查表");
    assert.equal(formatEngineLabel({ usedAsyncSearch: true }), "分片异步 IDA*");
    assert.equal(formatEngineLabel({}), "基础 IDA*");

    assert.equal(formatNodesPerSec(93_000_000, 1000), "93.0M 节点/秒");
    assert.equal(formatNodesPerSec(2_500_000, 1000), "2.50M 节点/秒");
    assert.equal(formatNodesPerSec(850_000, 1000), "850.0K 节点/秒");
    assert.equal(formatNodesPerSec(0, 1000), "");
    assert.equal(formatNodesPerSec(100, 0), "");
});

test("formatOptimalProgress 覆盖初始化、大表加载与搜索阶段", () => {
    assert.match(formatOptimalProgress({ phase: "tables" }), /二阶段表/);
    assert.match(formatOptimalProgress({ phase: "upper-bound" }), /上界解/);
    assert.match(formatOptimalProgress({ phase: "native-h48", variant: 5 }), /928 MiB/);
    assert.match(formatOptimalProgress({ phase: "engine-init", mode: "parallel", variant: 5 }), /多线程共享内存 WASM/);
    assert.match(formatOptimalProgress({ phase: "engine-init", mode: "wasm", variant: 1 }), /单线程 WASM/);
    assert.match(formatOptimalProgress({ completedDepth: 15, nodes: 123456 }), /15/);
    assert.equal(NATIVE_OPT_SIZES_MIB[1], 29);
    assert.deepEqual([...OPTIMAL_ENGINE_MODES], ["auto", "wasm", "fast", "legacy"]);
});

test("describeCompleteProof 区分已证最优、超限未复核与下界差距", () => {
    assert.match(describeCompleteProof({ total: 10, baselineTotal: 12, refine: { provenOptimal: true, improved: true } }), /已证明最优.*12/);
    assert.match(describeCompleteProof({ total: 10, refine: { provenOptimal: true, improved: false } }), /不存在更短解/);
    assert.match(describeCompleteProof({ total: 18, refine: { provenOptimal: false, provenLowerBound: null, limit: 13 } }), /超过 13 步/);
    assert.match(describeCompleteProof({ total: 18, refine: { provenOptimal: false, provenLowerBound: 14 } }), /至少 14 步.*4 步/);
});

test("worker runOptimalSearch 基础短态求解返回 nodesPerSec 且 disposeNativeH48Cache 安全可调", async () => {
    const start = applyMoves(new CubieCube(), stringToMoves("R U R' U'"));
    const result = await runOptimalSearch({
        start: { cp: start.cp, co: start.co, ep: start.ep, eo: start.eo },
        maxDepth: 6,
        nodeLimit: 500_000,
        timeLimitMs: 5_000,
        nativeH48Opt: 0,
    });
    assert.equal(result.status, "optimal");
    assert.equal(result.length, 4);
    assert.equal(result.reusedNativeH48Cache, false);
    assert.ok(typeof result.nodesPerSec === "number" && result.nodesPerSec >= 0);
    await disposeNativeH48Cache();
});
