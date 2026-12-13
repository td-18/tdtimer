#!/usr/bin/env node

// 阶段 B 基准：整表加载 vs 分片按预算预载，在固定样本上比较
// 加载字节、首载墙钟、常驻字节、搜索节点 / 证明数与解长。
//
// 传输走本地 tools/serve.mjs 的 HTTP Range，语义与浏览器 fetch 一致；
// 这里不是真机浏览器测量，移动端内存上限需另行实测。
//
// 用法：
//   node tools/benchmark-333-shards.mjs
//   node tools/benchmark-333-shards.mjs --samples 20 --node-limit 500000 --budgets 8,32,full

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    applyMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import { existingTablesBoundLayer } from "../src/solver/optimal/lowerBound.js";
import { cornerPermutationOrientationBoundLayer } from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import { sixEdgePermutationOrientationBoundLayer } from "../src/solver/optimal/sixEdgePermutationOrientationPdb.js";
import { loadReferencePdbTables } from "../src/solver/optimal/referencePdbData.js";
import {
    createShardedReferencePdbTables,
    REFERENCE_PDB_SHARD_MANIFEST_FILE,
} from "../src/solver/optimal/referencePdbShards.js";
import { parseShardManifest } from "../src/solver/optimal/shardedTable.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sampleCount = Number(argValue("--samples") || 20);
const nodeLimit = Number(argValue("--node-limit") || 500_000);
const maxDepth = Number(argValue("--max-depth") || 10);
const seed = Number(argValue("--seed") || 20261213);
const budgetArgs = (argValue("--budgets") || "8,32,full").split(",");
const jsonPath = argValue("--json");

const budgets = budgetArgs.map((value) => {
    if (value === "full" || value === "0") return Infinity;
    const mib = Number(value);
    if (!Number.isFinite(mib) || mib <= 0) throw new RangeError(`预算 ${value} 非法`);
    return Math.floor(mib * 2 ** 20);
});

function freePort() {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });
}

async function waitForServer(url, child) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) throw new Error("本地服务提前退出");
        try {
            const response = await fetch(`${url}/index.html`);
            await response.arrayBuffer();
            return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
    throw new Error("等待本地服务超时");
}

function makeLowerBound(base, referenceTables) {
    const layers = [existingTablesBoundLayer(base)];
    if (referenceTables?.corner) layers.push(cornerPermutationOrientationBoundLayer(referenceTables.corner));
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
    return createLayeredHtmBound({ layers }).lowerBound;
}

function summarize(results) {
    const proven = results.filter((result) => result.status === "optimal").length;
    const nodes = results.reduce((sum, result) => sum + result.nodes, 0);
    const elapsed = results.reduce((sum, result) => sum + result.elapsedMs, 0);
    return {
        proven,
        nodes,
        elapsedMs: Math.round(elapsed),
        lengths: results.map((result) => result.length),
    };
}

const port = await freePort();
const child = spawn(process.execPath, [path.join(repoRoot, "tools/serve.mjs"), "--port", String(port)], {
    cwd: repoRoot,
    windowsHide: true,
    stdio: "ignore",
});
const baseUrl = `http://127.0.0.1:${port}/data/333-reference-pdb/`;

try {
    await waitForServer(`http://127.0.0.1:${port}`, child);
    const baseTables = await getTables();
    const rng = createSeededRng(seed);
    const samples = buildBenchmarkSamples(rng, sampleCount);
    const cubes = samples.map((sample) => applyMoves(new CubieCube(), sample.moves));

    const runAll = (lowerBound) => cubes.map((cube) => searchHtmOptimal(cube, {
        tables: baseTables,
        lowerBound,
        maxDepth,
        nodeLimit,
        timeLimitMs: 0,
    }));

    const baseline = summarize(runAll((cube) => existingTablesBoundLayer(baseTables).query(cube)));

    let loadedBytes = 0;
    const monolithStarted = performance.now();
    const monolith = await loadReferencePdbTables(async (fileName) => {
        const response = await fetch(`${baseUrl}${fileName}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        loadedBytes += bytes.length;
        return bytes;
    });
    const monolithMs = performance.now() - monolithStarted;
    const monolithResults = summarize(runAll(makeLowerBound(baseTables, monolith)));

    const manifestResponse = await fetch(`${baseUrl}${REFERENCE_PDB_SHARD_MANIFEST_FILE}`);
    const manifest = parseShardManifest(new Uint8Array(await manifestResponse.arrayBuffer()));

    const budgetRows = [];
    for (const budget of budgets) {
        let shardBytes = 0;
        let shardRequests = 0;
        const preloadStarted = performance.now();
        const sharded = createShardedReferencePdbTables(manifest, {
            loadShard: async (shard) => {
                shardRequests++;
                const response = await fetch(`${baseUrl}${shard.file}`, {
                    headers: { Range: `bytes=${shard.offset}-${shard.offset + shard.bytes - 1}` },
                });
                if (response.status !== 206) throw new Error(`分片 HTTP ${response.status}`);
                const bytes = new Uint8Array(await response.arrayBuffer());
                shardBytes += bytes.length;
                return bytes;
            },
            byteBudgetBytes: budget,
            maxConcurrent: 4,
        });
        const preload = await sharded.preload();
        const preloadMs = performance.now() - preloadStarted;
        const stats = sharded.stats();
        const shardedResults = summarize(runAll(makeLowerBound(baseTables, sharded)));
        budgetRows.push({
            budgetBytes: budget === Infinity ? null : budget,
            preloadMs: Math.round(preloadMs),
            shardRequests,
            shardBytes,
            residentBytes: stats.reduce((sum, row) => sum + row.residentBytes, 0),
            shardsLoaded: stats.reduce((sum, row) => sum + row.shardsLoaded, 0),
            shardCount: stats.reduce((sum, row) => sum + row.shardCount, 0),
            stoppedByBudget: preload.tables.some((row) => row.stoppedByBudget),
            searches: shardedResults,
            matchesMonolith: shardedResults.lengths.join(",") === monolithResults.lengths.join(",")
                && shardedResults.proven === monolithResults.proven,
        });
        sharded.dispose();
    }

    const report = {
        generatedAt: new Date().toISOString(),
        seed,
        sampleCount,
        samples: describeSamples(samples),
        nodeLimit,
        maxDepth,
        baseline,
        monolith: {
            bytes: loadedBytes,
            loadMs: Math.round(monolithMs),
            searches: monolithResults,
        },
        budgets: budgetRows,
    };

    process.stdout.write(`样本 ${sampleCount} 例（seed ${seed}，${nodeLimit} 节点/例，深度 ${maxDepth}）\n`);
    process.stdout.write(`基础下界：证明 ${baseline.proven}/${sampleCount}，节点 ${baseline.nodes}\n`);
    process.stdout.write(`整表：${(loadedBytes / 2 ** 20).toFixed(1)} MiB / ${Math.round(monolithMs)} ms，`
        + `证明 ${monolithResults.proven}/${sampleCount}，节点 ${monolithResults.nodes}\n`);
    for (const row of budgetRows) {
        const budgetText = row.budgetBytes === null ? "full" : `${(row.budgetBytes / 2 ** 20).toFixed(0)} MiB`;
        process.stdout.write(`分片 ${budgetText}：${row.shardRequests} 片 / ${(row.shardBytes / 2 ** 20).toFixed(1)} MiB / `
            + `${row.preloadMs} ms，常驻 ${(row.residentBytes / 2 ** 20).toFixed(1)} MiB，`
            + `证明 ${row.searches.proven}/${sampleCount}，节点 ${row.searches.nodes}，`
            + `解长${row.matchesMonolith ? "一致" : "不一致"}\n`);
    }

    if (jsonPath) {
        const target = path.resolve(repoRoot, jsonPath);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, `${JSON.stringify(report, null, 2)}\n`);
        process.stdout.write(`写入 ${path.relative(repoRoot, target)}\n`);
    }
} finally {
    child.kill();
}
