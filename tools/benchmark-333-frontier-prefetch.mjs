#!/usr/bin/env node

// 阶段 B 补齐基准：固定前缀预载 vs 搜索前沿预取 + 节点内等待。
//
// 两种模式用同一张联合表、同一字节预算：
//   fixed    搜索前按预算预载前 N 片，再跑同步 IDA*；
//   frontier 不预载，节点访问时请求缺失分片并在节点内等待，再重算下界。
//
// 走本地 tools/serve.mjs 的 HTTP Range；不是真机浏览器测量。
//
// 用法：
//   node tools/benchmark-333-frontier-prefetch.mjs
//   node tools/benchmark-333-frontier-prefetch.mjs --samples 20 --budgets 4,8 --wait-budget 1500

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CubieCube, applyMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { existingTablesBoundLayer } from "../src/solver/optimal/lowerBound.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import { cpermSliceBoundLayer } from "../src/solver/optimal/jointPdb.js";
import {
    JOINT_PDB_SHARD_MANIFEST_FILE,
    createShardedCpermSlicePdb,
} from "../src/solver/optimal/jointPdbShards.js";
import { searchHtmOptimal, searchHtmOptimalAsync } from "../src/solver/optimal/search.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sampleCount = Number(argValue("--samples") || 12);
const nodeLimit = Number(argValue("--node-limit") || 500_000);
const maxDepth = Number(argValue("--max-depth") || 10);
const seed = Number(argValue("--seed") || 20261280);
const waitBudgetMs = Number(argValue("--wait-budget") || 1500);
const maxShardLoads = Number(argValue("--max-shard-loads") || 60);
const budgetArgs = (argValue("--budgets") || "4,8").split(",");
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

function rangeLoader(baseUrl, counters) {
    return async (shard) => {
        counters.requests++;
        const response = await fetch(`${baseUrl}${shard.file}`, {
            headers: { Range: `bytes=${shard.offset}-${shard.offset + shard.bytes - 1}` },
        });
        if (response.status !== 206) throw new Error(`分片 HTTP ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        counters.bytes += bytes.length;
        return bytes;
    };
}

function summarize(results) {
    const proven = results.filter((result) => result.status === "optimal").length;
    return {
        proven,
        nodes: results.reduce((sum, result) => sum + result.nodes, 0),
        elapsedMs: Math.round(results.reduce((sum, result) => sum + result.elapsedMs, 0)),
        waits: results.reduce((sum, result) => sum + (result.shardWaits || 0), 0),
        waitMs: Math.round(results.reduce((sum, result) => sum + (result.shardWaitMs || 0), 0)),
        lengths: results.map((result) => result.length),
    };
}

const port = await freePort();
const child = spawn(process.execPath, [path.join(repoRoot, "tools/serve.mjs"), "--port", String(port)], {
    cwd: repoRoot,
    windowsHide: true,
    stdio: "ignore",
});
const jointBase = `http://127.0.0.1:${port}/data/333-joint-pdb/`;

try {
    await waitForServer(`http://127.0.0.1:${port}`, child);
    const tables = await getTables();
    const rng = createSeededRng(seed);
    const samples = buildBenchmarkSamples(rng, sampleCount);
    const cubes = samples.map((sample) => applyMoves(new CubieCube(), sample.moves));
    const manifest = JSON.parse(
        await readFile(path.join(repoRoot, "data/333-joint-pdb", JOINT_PDB_SHARD_MANIFEST_FILE), "utf8"),
    );

    const baseline = summarize(cubes.map((cube) => searchHtmOptimal(cube, {
        tables,
        maxDepth,
        nodeLimit,
        timeLimitMs: 0,
    })));

    async function runMode(mode, budget) {
        const counters = { requests: 0, bytes: 0 };
        const sharded = createShardedCpermSlicePdb(manifest, {
            loadShard: rangeLoader(jointBase, counters),
            byteBudgetBytes: budget,
            maxShardLoads,
            maxConcurrent: 4,
        });
        const preloadStarted = performance.now();
        if (mode === "fixed") await sharded.preload();
        const preloadMs = Math.round(performance.now() - preloadStarted);
        const layered = createLayeredHtmBound({
            layers: [existingTablesBoundLayer(tables), cpermSliceBoundLayer(sharded.pdb)],
        });
        const started = performance.now();
        const results = [];
        for (const cube of cubes) {
            const options = {
                tables,
                lowerBound: layered.lowerBound,
                maxDepth,
                nodeLimit,
                timeLimitMs: 0,
            };
            results.push(mode === "fixed"
                ? searchHtmOptimal(cube, options)
                : await searchHtmOptimalAsync(cube, {
                    ...options,
                    prefetch: layered.prefetch,
                    whenIdle: layered.whenIdle,
                    waitBudgetMs,
                }));
        }
        const elapsedMs = Math.round(performance.now() - started);
        const stats = sharded.stats();
        sharded.dispose();
        return {
            mode,
            budgetBytes: budget === Infinity ? null : budget,
            preloadMs,
            elapsedMs,
            shardRequests: counters.requests,
            shardBytes: counters.bytes,
            shardsLoaded: stats.shardsLoaded,
            shardCount: stats.shardCount,
            loadAttempts: stats.loadAttempts,
            searches: summarize(results),
        };
    }

    const rows = [];
    for (const budget of budgets) {
        rows.push(await runMode("fixed", budget));
        rows.push(await runMode("frontier", budget));
    }

    const report = {
        generatedAt: new Date().toISOString(),
        seed,
        sampleCount,
        nodeLimit,
        maxDepth,
        waitBudgetMs,
        maxShardLoads,
        samples: describeSamples(samples),
        baseline,
        rows,
    };

    const label = (budget) => (budget === null ? "full" : `${(budget / 2 ** 20).toFixed(0)} MiB`);
    process.stdout.write(`样本 ${sampleCount} 例（seed ${seed}，${nodeLimit} 节点/例，深度 ${maxDepth}）\n`);
    process.stdout.write(`基础下界：证明 ${baseline.proven}/${sampleCount}，节点 ${baseline.nodes}，${baseline.elapsedMs} ms\n`);
    for (const row of rows) {
        process.stdout.write(
            `${label(row.budgetBytes)} ${row.mode.padEnd(8)}：`
            + `预载 ${row.preloadMs} ms，搜索 ${row.elapsedMs} ms，节点 ${row.searches.nodes}，`
            + `证明 ${row.searches.proven}/${sampleCount}，片 ${row.shardRequests} / `
            + `${(row.shardBytes / 2 ** 20).toFixed(1)} MiB，`
            + `载入 ${row.shardsLoaded}/${row.shardCount}，等待 ${row.searches.waits} 次 / ${row.searches.waitMs} ms\n`,
        );
    }
    // 同一预算下 fixed / frontier 都应给出相同解长；基础已证明的样本还必须与基础一致。
    let lengthMismatches = 0;
    for (let index = 0; index < rows.length; index += 2) {
        const fixed = rows[index];
        const frontier = rows[index + 1];
        for (let sample = 0; sample < sampleCount; sample++) {
            const left = fixed.searches.lengths[sample];
            const right = frontier.searches.lengths[sample];
            if (left !== null && right !== null && left !== right) lengthMismatches++;
            const base = baseline.lengths[sample];
            if (base !== null && ((left !== null && left !== base) || (right !== null && right !== base))) {
                lengthMismatches++;
            }
        }
    }
    process.stdout.write(`解长一致：${lengthMismatches === 0 ? "是" : `否（${lengthMismatches} 处）`}\n`);

    if (jsonPath) {
        const target = path.resolve(repoRoot, jsonPath);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, `${JSON.stringify(report, null, 2)}\n`);
        process.stdout.write(`写入 ${path.relative(repoRoot, target)}\n`);
    }
} finally {
    child.kill();
}
