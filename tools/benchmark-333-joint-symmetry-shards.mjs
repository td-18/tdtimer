#!/usr/bin/env node

// 联合表 / 对称角表分片基准（阶段 B 补齐）。
//
// 走本地 tools/serve.mjs 的 HTTP Range，语义与浏览器一致；不是真机浏览器测量。
// 对每档字节预算记录：预载墙钟、请求片数 / 字节、常驻字节、覆盖状态数，
// 以及随机样本上与整表下界的逐例一致性（未覆盖状态必须返回 null，不能给错值）。
//
// 用法：
//   node tools/benchmark-333-joint-symmetry-shards.mjs
//   node tools/benchmark-333-joint-symmetry-shards.mjs --samples 500 --budgets 4,8,13,full

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { randomCube } from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { CPERM_SLICE_FILE, cpermSliceIndex } from "../src/solver/optimal/jointPdb.js";
import {
    JOINT_PDB_SHARD_MANIFEST_FILE,
    createShardedCpermSlicePdb,
} from "../src/solver/optimal/jointPdbShards.js";
import {
    SYMMETRY_CORNER_RANKS_FILE,
    SYMMETRY_CORNER_SHARD_MANIFEST_FILE,
    createShardedSymmetryCorner,
    verifySymmetryCornerRanks,
} from "../src/solver/optimal/symmetryCornerShards.js";
import { parseShardManifest } from "../src/solver/optimal/shardedTable.js";

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sampleCount = Number(argValue("--samples") || 300);
const seed = Number(argValue("--seed") || 20261270);
const budgetArgs = (argValue("--budgets") || "4,8,19,full").split(",");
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
        const started = performance.now();
        counters.requests++;
        const response = await fetch(`${baseUrl}${shard.file}`, {
            headers: { Range: `bytes=${shard.offset}-${shard.offset + shard.bytes - 1}` },
        });
        if (response.status !== 206) throw new Error(`分片 HTTP ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        counters.bytes += bytes.length;
        counters.firstShardMs ??= Math.round(performance.now() - started);
        return bytes;
    };
}

const port = await freePort();
const child = spawn(process.execPath, [path.join(repoRoot, "tools/serve.mjs"), "--port", String(port)], {
    cwd: repoRoot,
    windowsHide: true,
    stdio: "ignore",
});
const origin = `http://127.0.0.1:${port}`;

try {
    await waitForServer(origin, child);

    const rng = createSeededRng(seed);
    const cubes = Array.from({ length: sampleCount }, () => randomCube((max) => rng.nextInt(max)));

    const jointBase = `http://127.0.0.1:${port}/data/333-joint-pdb/`;
    const jointManifest = parseShardManifest(
        JSON.parse(await readFile(path.join(repoRoot, "data/333-joint-pdb", JOINT_PDB_SHARD_MANIFEST_FILE), "utf8")),
    );
    const jointFull = new Uint8Array(await readFile(path.join(repoRoot, "data/333-joint-pdb", CPERM_SLICE_FILE)));
    const jointExpected = cubes.map((cube) => jointFull[cpermSliceIndex(cube)]);

    const symmetryBase = `http://127.0.0.1:${port}/data/333-symmetry-pdb/`;
    const symmetryManifest = parseShardManifest(
        JSON.parse(await readFile(path.join(repoRoot, "data/333-symmetry-pdb", SYMMETRY_CORNER_SHARD_MANIFEST_FILE), "utf8")),
    );
    const ranksBytes = new Uint8Array(
        await readFile(path.join(repoRoot, "data/333-symmetry-pdb", SYMMETRY_CORNER_RANKS_FILE)),
    );
    await verifySymmetryCornerRanks(symmetryManifest, ranksBytes);

    // 整表基准：直接读文件，作为“完整预算”的一致性对照。
    const { loadSymmetryCornerPdb } = await import("../src/solver/optimal/symmetryCornerPdb.js");
    const symmetryFull = await loadSymmetryCornerPdb(
        (fileName) => readFile(path.join(repoRoot, "data/333-symmetry-pdb", fileName)),
    );
    const symmetryExpected = cubes.map((cube) => symmetryFull.query(cube));

    function summarize(values, expected) {
        let covered = 0;
        let mismatches = 0;
        let sum = 0;
        for (let index = 0; index < values.length; index++) {
            const value = values[index];
            if (value === null) continue;
            covered++;
            sum += value;
            if (value !== expected[index]) mismatches++;
        }
        return {
            covered,
            nulls: values.length - covered,
            mismatches,
            mean: covered ? Number((sum / covered).toFixed(4)) : null,
        };
    }

    const jointRows = [];
    for (const budget of budgets) {
        const counters = { requests: 0, bytes: 0, firstShardMs: null };
        const started = performance.now();
        const sharded = createShardedCpermSlicePdb(jointManifest, {
            loadShard: rangeLoader(jointBase, counters),
            byteBudgetBytes: budget,
            maxConcurrent: 4,
        });
        const preload = await sharded.preload();
        const preloadMs = Math.round(performance.now() - started);
        const stats = sharded.stats();
        const values = cubes.map((cube) => sharded.pdb.distance[cpermSliceIndex(cube)]);
        jointRows.push({
            budgetBytes: budget === Infinity ? null : budget,
            preloadMs,
            firstShardMs: counters.firstShardMs,
            shardRequests: counters.requests,
            shardBytes: counters.bytes,
            residentBytes: stats.residentBytes,
            shardsLoaded: stats.shardsLoaded,
            shardCount: stats.shardCount,
            stoppedByBudget: preload.stoppedByBudget,
            samples: summarize(values, jointExpected),
        });
        sharded.dispose();
    }

    const symmetryRows = [];
    for (const budget of budgets) {
        const counters = { requests: 0, bytes: 0, firstShardMs: null };
        const started = performance.now();
        const sharded = createShardedSymmetryCorner(symmetryManifest, {
            ranksBytes,
            loadShard: rangeLoader(symmetryBase, counters),
            byteBudgetBytes: budget,
            maxConcurrent: 4,
        });
        const preload = await sharded.preload();
        const preloadMs = Math.round(performance.now() - started);
        const stats = sharded.stats();
        const values = cubes.map((cube) => sharded.query(cube));
        symmetryRows.push({
            budgetBytes: budget === Infinity ? null : budget,
            preloadMs,
            firstShardMs: counters.firstShardMs,
            shardRequests: counters.requests,
            shardBytes: counters.bytes,
            residentBytes: stats.reduce((sum, row) => sum + row.residentBytes, 0),
            shardsLoaded: stats.reduce((sum, row) => sum + row.shardsLoaded, 0),
            shardCount: stats.reduce((sum, row) => sum + row.shardCount, 0),
            stoppedByBudget: preload.tables.some((row) => row.stoppedByBudget),
            samples: summarize(values, symmetryExpected),
        });
        sharded.dispose();
    }

    const report = {
        generatedAt: new Date().toISOString(),
        seed,
        sampleCount,
        transfer: "node + tools/serve.mjs HTTP Range (not real-device browser)",
        joint: { tableBytes: jointFull.length, budgets: jointRows },
        symmetry: { tableBytes: symmetryFull.bytes.total, budgets: symmetryRows },
    };

    const fmt = (row) => {
        const budget = row.budgetBytes === null ? "full" : `${(row.budgetBytes / 2 ** 20).toFixed(0)} MiB`;
        return `${budget}: ${row.shardRequests} 片 / ${(row.shardBytes / 2 ** 20).toFixed(1)} MiB / `
            + `${row.preloadMs} ms（首片 ${row.firstShardMs} ms），常驻 ${(row.residentBytes / 2 ** 20).toFixed(1)} MiB，`
            + `覆盖 ${row.samples.covered}/${sampleCount}，均值 ${row.samples.mean ?? "-"}，`
            + `错值 ${row.samples.mismatches}`;
    };

    process.stdout.write(`样本 ${sampleCount} 例（seed ${seed}）\n`);
    process.stdout.write("联合表 cperm×slice：\n");
    for (const row of jointRows) process.stdout.write(`  ${fmt(row)}\n`);
    process.stdout.write("对称压缩角表：\n");
    for (const row of symmetryRows) process.stdout.write(`  ${fmt(row)}\n`);

    if (jsonPath) {
        const target = path.resolve(repoRoot, jsonPath);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, `${JSON.stringify(report, null, 2)}\n`);
        process.stdout.write(`写入 ${path.relative(repoRoot, target)}\n`);
    }
} finally {
    child.kill();
}
