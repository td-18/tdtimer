#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createFourByFourPool } from "../src/scramble/wca/puzzles/444/pool.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const poolDir = path.join(root, "data/scramble-pools/444");
const count = Math.max(1, Number(process.argv[2] || 100));
const pool = createFourByFourPool({
    loadShard: async (chunkIndex) =>
        readFileSync(
            path.join(poolDir, `${String(chunkIndex).padStart(3, "0")}.bin`)
        ),
});

const times = [];
let verified = 0;
for (let index = 0; index < count; index++) {
    const startedAt = performance.now();
    const scramble = await pool.next();
    times.push(performance.now() - startedAt);
    if (verifyScramble(scramble).ok) verified++;
}

times.sort((a, b) => a - b);
const percentile = (ratio) =>
    times[Math.min(times.length - 1, Math.ceil(times.length * ratio) - 1)];
if (typeof global.gc === "function") global.gc();
const memory = process.memoryUsage();

console.log(
    JSON.stringify({
        count,
        verified,
        cachedChunks: pool.cachedChunkCount(),
        medianMs: Number(percentile(0.5).toFixed(2)),
        p95Ms: Number(percentile(0.95).toFixed(2)),
        maxMs: Number(times.at(-1).toFixed(2)),
        heapMB: Number((memory.heapUsed / 1048576).toFixed(1)),
        rssMB: Number((memory.rss / 1048576).toFixed(1)),
    })
);

if (verified !== count) process.exitCode = 1;
