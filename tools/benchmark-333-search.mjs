#!/usr/bin/env node

// 比较多个搜索实现。参数支持 search.js 路径或 git:<ref>，当前实现始终参与。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { applyMoves, CubieCube, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { buildCornerThreePositionEoPdb } from "../src/solver/optimal/cornerThreePositionEoPdb.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const variants = [];
for (const filename of process.argv.slice(2)) {
    let url;
    if (filename.startsWith("git:")) {
        const sourcePath = "src/solver/optimal/search.js";
        const source = execFileSync("git", ["show", `${filename.slice(4)}:${sourcePath}`], { encoding: "utf8" });
        const modulePath = path.join(process.env.LOCALAPPDATA, "Temp/opencode", `tdtimer-htm-${filename.slice(4).replaceAll(/[^a-zA-Z0-9_-]/g, "_")}.mjs`);
        const resolved = source.replace(/from "([^"]+)"/g, (_, spec) =>
            `from "${pathToFileURL(path.resolve("src/solver/optimal", spec)).href}"`);
        await import("node:fs/promises").then(({ writeFile }) => writeFile(modulePath, resolved));
        url = pathToFileURL(modulePath).href;
    } else {
        url = pathToFileURL(path.resolve(filename)).href;
    }
    const module = await import(url);
    variants.push({ name: path.basename(filename), search: module.searchHtmOptimal });
}
variants.push({ name: "current", search: searchHtmOptimal });

const seed = 20261212;
const sampleCount = 60;
const rounds = 3;
const rng = createSeededRng(seed);
const samples = buildBenchmarkSamples(rng, sampleCount);
const cubes = samples.map((sample) => applyMoves(new CubieCube(), sample.moves));
const tables = await getTables();
const cornerThreePositionEoPdb = buildCornerThreePositionEoPdb();
const options = {
    tables,
    cornerThreePositionEoPdb,
    maxDepth: 12,
    nodeLimit: 2_000_000,
    timeLimitMs: 0,
};
const rows = [];
const knownLengths = new Map();

// 每个实现先做相同的预热，再轮换执行顺序。
for (const variant of variants) variant.search(cubes[0], options);
for (let round = 0; round < rounds; round++) {
    for (let index = 0; index < sampleCount; index++) {
        const cube = cubes[index];
        const before = JSON.stringify(cube);
        for (let offset = 0; offset < variants.length; offset++) {
            const variant = variants[(offset + round + index) % variants.length];
            const answer = variant.search(cube, options);
            assert.equal(JSON.stringify(cube), before, "搜索修改了输入状态");
            assert.equal(answer.provenOptimal, answer.status === "optimal");
            if (answer.moves) {
                assert.ok(isSolved(applyMoves(cube, answer.moves)));
                if (knownLengths.has(index)) assert.equal(answer.length, knownLengths.get(index));
                knownLengths.set(index, answer.length);
            }
            rows.push({ round, sample: index + 1, variant: variant.name, ...answer });
        }
    }
    process.stderr.write(`完成 ${round + 1}/${rounds} 轮\n`);
}

const summaries = variants.map(({ name }) => {
    const perRound = Array.from({ length: rounds }, (_, round) => {
        const results = rows.filter((row) => row.variant === name && row.round === round);
        return {
            nodes: results.reduce((total, row) => total + row.nodes, 0),
            elapsedMs: results.reduce((total, row) => total + row.elapsedMs, 0),
            complete: results.filter((row) => row.provenOptimal).length,
        };
    });
    const times = perRound.map((row) => row.elapsedMs).sort((a, b) => a - b);
    return { name, perRound, medianElapsedMs: times[1] };
});
console.log(JSON.stringify({
    seed,
    sampleCount,
    rounds,
    nodeLimit: options.nodeLimit,
    timeLimitMs: 0,
    samples: describeSamples(samples),
    summaries,
    rows,
}, null, 2));
