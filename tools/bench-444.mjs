#!/usr/bin/env node
// 4x4 打乱基准：代码体积、初始化、生成耗时和独立性校验。
//
//   node tools/bench-444.mjs
//   node tools/bench-444.mjs 50
//
// 这个脚本是后续自研求解器的对照基线：先用当前 csTimer 版本量出
// “加载体积 / 建表 / 单次生成”三项，再比较新实现是否真的更快更小。

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    initFourByFourSolver,
    generateFourByFourScramble,
} from "../src/scramble/wca/puzzles/444/solver.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";
import { createFourByFourPool } from "../src/scramble/wca/puzzles/444/pool.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "src/scramble/wca/puzzles/444");
const POOL_DIR = path.join(ROOT, "data/scramble-pools/444");
const COUNT = Math.max(1, Number(process.argv[2] || 20));

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function kb(bytes) {
    return `${(bytes / 1024).toFixed(1)} KB`;
}

function percentile(sorted, ratio) {
    if (!sorted.length) return 0;
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1));
    return sorted[index];
}

function directorySize(dir) {
    let total = 0;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        total += entry.isDirectory() ? directorySize(full) : statSync(full).size;
    }
    return total;
}

const solverSize = statSync(path.join(DIR, "solver.js")).size;
const providerSize = statSync(path.join(DIR, "provider.js")).size;
const poolSize = statSync(path.join(DIR, "pool.js")).size;
const poolFormatSize = statSync(path.join(DIR, "pool-format.js")).size;
const alphabetSize = statSync(path.join(DIR, "alphabet.js")).size;
const rngSize = statSync(path.join(DIR, "..", "..", "rng.js")).size;
const modelSize = statSync(path.join(DIR, "model.js")).size;
const piecesSize = statSync(path.join(DIR, "pieces.js")).size;
const randomSize = statSync(path.join(DIR, "random.js")).size;
const centersSize = statSync(path.join(DIR, "centers.js")).size;
const verifySize = statSync(path.join(DIR, "verify.js")).size;
const candidateSize = modelSize + piecesSize + randomSize + centersSize;
const developmentSolverSize = solverSize + providerSize;
const runtimeSize = providerSize + poolSize + poolFormatSize + alphabetSize + rngSize;
const totalSize = directorySize(DIR);

const heapBefore = process.memoryUsage();
const startedAt = now();
initFourByFourSolver();
const initMs = now() - startedAt;
const heapAfterInit = process.memoryUsage();

const scrambles = [];
const times = [];
let verifyPassed = 0;

for (let index = 0; index < COUNT; index++) {
    const begin = now();
    const scramble = generateFourByFourScramble();
    const duration = now() - begin;
    times.push(duration);
    scrambles.push(scramble);

    if (verifyScramble(scramble).ok) verifyPassed++;
}

const heapAfterGenerate = process.memoryUsage();
const sortedTimes = times.slice().sort((a, b) => a - b);
const lengths = scrambles.map((scramble) => scramble.split(/\s+/).filter(Boolean).length);
const totalLength = lengths.reduce((sum, length) => sum + length, 0);
const unique = new Set(scrambles).size;

const shardFiles = readdirSync(POOL_DIR)
    .filter((name) => name.endsWith(".bin"))
    .sort();
const maxShardBytes = Math.max(
    ...shardFiles.map((name) => statSync(path.join(POOL_DIR, name)).size)
);
const pool = createFourByFourPool({
    loadShard: async (chunkIndex) =>
        readFileSync(
            path.join(POOL_DIR, `${String(chunkIndex).padStart(3, "0")}.bin`)
        ),
});
const poolTimes = [];
let poolVerified = 0;
for (let index = 0; index < COUNT; index++) {
    const begin = now();
    const scramble = await pool.next();
    poolTimes.push(now() - begin);
    if (verifyScramble(scramble).ok) poolVerified++;
}
const sortedPoolTimes = poolTimes.slice().sort((a, b) => a - b);

console.log(
    `运行时（provider+pool+pool-format+alphabet+共享 rng）${kb(runtimeSize)}，` +
    `分片 ${shardFiles.length} 个，最大 ${kb(maxShardBytes)}`
);
console.log(
    `在线池 median ${percentile(sortedPoolTimes, 0.5).toFixed(1)} ms，p95 ${percentile(
        sortedPoolTimes,
        0.95
    ).toFixed(1)} ms，最大 ${sortedPoolTimes.at(-1).toFixed(1)} ms，${poolVerified}/${COUNT} 通过校验`
);

console.log(`4x4 打乱基准：${COUNT} 次`);
console.log(
    `代码体积：开发期（solver.js）${kb(developmentSolverSize)}（solver.js ${kb(
        solverSize
    )} + provider.js ${kb(providerSize)}），候选模块 ${kb(candidateSize)}（model ${kb(modelSize)} + pieces ${kb(
        piecesSize
    )} + random ${kb(randomSize)} + centers ${kb(centersSize)}），开发期 +${kb(
        verifySize
    )}（verify.js），目录合计 ${kb(totalSize)}`
);
console.log(
    `初始化：${initMs.toFixed(0)} ms，heap +${(
        (heapAfterInit.heapUsed - heapBefore.heapUsed) / 1048576
    ).toFixed(1)} MB，rss ${(heapAfterInit.rss / 1048576).toFixed(1)} MB`
);
console.log(
    `生成耗时：min ${sortedTimes[0].toFixed(0)} ms，median ${percentile(sortedTimes, 0.5).toFixed(
        0
    )} ms，p95 ${percentile(sortedTimes, 0.95).toFixed(0)} ms，max ${sortedTimes[
        sortedTimes.length - 1
    ].toFixed(0)} ms`
);
console.log(
    `长度：min ${Math.min(...lengths)}，max ${Math.max(...lengths)}，avg ${(
        totalLength / COUNT
    ).toFixed(1)}`
);
console.log(
    `结果：${unique}/${COUNT} 条不重复，${verifyPassed}/${COUNT} 条通过独立校验，heap ${(
        heapAfterGenerate.heapUsed / 1048576
    ).toFixed(1)} MB`
);

if (verifyPassed !== COUNT || poolVerified !== COUNT) process.exitCode = 1;
