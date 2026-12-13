#!/usr/bin/env node

// 60 例固定样本上比较基础下界、完整角表与对称压缩角表。
//
// 口径与其它 333 HTM 基准一致：seed 20261212，10 / 11 / 12 步循环，
// 禁止相邻同面，2,000,000 节点 / 例，最大深度 12。
// 输出包含下界统计与（可选）全量搜索结果；节点数是主要比较口径，
// 墙钟受本机 JIT / GC 影响，至少跑 2–3 轮再下结论。
//
// 用法：
//   node tools/benchmark-333-corner-symmetry.mjs --stats
//   node tools/benchmark-333-corner-symmetry.mjs --search --runs 3
//   node tools/benchmark-333-corner-symmetry.mjs --probe 3
//   node tools/benchmark-333-corner-symmetry.mjs --search --json docs/...json
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyMoves, CubieCube, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import {
    cornerPermutationOrientationLowerBound,
} from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { createReferencePdb } from "../src/solver/optimal/referencePdbData.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { loadSymmetryCornerPdb } from "../src/solver/optimal/symmetryCornerPdb.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const DEFAULT_SEED = 20261212;
const DEFAULT_SAMPLE_COUNT = 60;
const DEFAULT_NODE_LIMIT = 2_000_000;
const DEFAULT_MAX_DEPTH = 12;
const DEFAULT_PROBE = 3;
const REFERENCE_DIR = path.resolve("data/333-reference-pdb");
const SYMMETRY_DIR = path.resolve("data/333-symmetry-pdb");

function parseArgs(argv) {
    const options = {
        mode: "stats",
        seed: DEFAULT_SEED,
        sampleCount: DEFAULT_SAMPLE_COUNT,
        nodeLimit: DEFAULT_NODE_LIMIT,
        maxDepth: DEFAULT_MAX_DEPTH,
        probe: DEFAULT_PROBE,
        runs: 1,
        json: null,
    };
    for (let index = 0; index < argv.length; index++) {
        const arg = argv[index];
        const next = () => {
            const value = argv[++index];
            if (value === undefined) throw new Error(`${arg} 缺少参数`);
            return value;
        };
        if (arg === "--stats") options.mode = "stats";
        else if (arg === "--search") options.mode = "search";
        else if (arg === "--probe") {
            options.mode = "probe";
            const peek = argv[index + 1];
            if (peek !== undefined && /^\d+$/.test(peek)) options.probe = Number(argv[++index]);
        } else if (arg === "--seed") options.seed = Number(next());
        else if (arg === "--samples") options.sampleCount = Number(next());
        else if (arg === "--node-limit") options.nodeLimit = Number(next());
        else if (arg === "--max-depth") options.maxDepth = Number(next());
        else if (arg === "--runs") options.runs = Number(next());
        else if (arg === "--json") options.json = next();
        else throw new Error(`未知参数：${arg}`);
    }
    if (!Number.isInteger(options.sampleCount) || options.sampleCount <= 0) throw new RangeError("--samples 必须是正整数");
    if (!Number.isInteger(options.runs) || options.runs <= 0) throw new RangeError("--runs 必须是正整数");
    if (!Number.isInteger(options.probe) || options.probe <= 0) throw new RangeError("--probe 必须是正整数");
    return options;
}

function histogramOf(values) {
    const histogram = {};
    for (const value of values) histogram[value] = (histogram[value] ?? 0) + 1;
    return histogram;
}

function summarizeBounds(values, baseValues) {
    return {
        mean: Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(4)),
        min: Math.min(...values),
        max: Math.max(...values),
        histogram: histogramOf(values),
        improvedOverBase: values.filter((value, index) => value > baseValues[index]).length,
        maxGainOverBase: Math.max(...values.map((value, index) => value - baseValues[index])),
    };
}

function summarizeSearch(rows, name) {
    const picked = rows.map((row) => row[name]);
    return {
        nodes: picked.reduce((sum, item) => sum + item.nodes, 0),
        elapsedMs: Math.round(picked.reduce((sum, item) => sum + item.elapsedMs, 0)),
        complete: picked.filter((item) => item.status === "optimal").length,
        worstNodes: Math.max(...picked.map((item) => item.nodes)),
        worstElapsedMs: Math.max(...picked.map((item) => item.elapsedMs)),
    };
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    const startedAt = Date.now();

    const samples = buildBenchmarkSamples(createSeededRng(options.seed), options.sampleCount);
    const cubes = samples.map((sample) => applyMoves(new CubieCube(), sample.moves));
    const tables = await getTables();
    const cornerBytes = await readFile(path.join(REFERENCE_DIR, "corner-permutation-orientation.bin"));
    const fullCorner = createReferencePdb("corner", cornerBytes);
    const symmetry = await loadSymmetryCornerPdb((file) => readFile(path.join(SYMMETRY_DIR, file)));
    const loadMs = Date.now() - startedAt;

    const baseQuery = (cube) => htmLowerBound(cube, tables);
    const fullCornerQuery = (cube) => Math.max(baseQuery(cube), cornerPermutationOrientationLowerBound(cube, fullCorner));
    const symmetryQuery = (cube) => Math.max(baseQuery(cube), symmetry.query(cube));

    const baseValues = cubes.map(baseQuery);
    const fullValues = cubes.map(fullCornerQuery);
    const symmetryValues = cubes.map(symmetryQuery);
    const bounds = {
        base: summarizeBounds(baseValues, baseValues),
        fullCorner: summarizeBounds(fullValues, baseValues),
        symmetryCorner: summarizeBounds(symmetryValues, baseValues),
        symmetryVsFullMismatches: symmetryValues.filter((value, index) => value !== fullValues[index]).length,
    };
    assert.equal(bounds.symmetryVsFullMismatches, 0, "压缩角表与完整角表的下界不一致");

    const output = {
        generatedAt: new Date().toISOString(),
        protocol: {
            seed: options.seed,
            sampleCount: options.sampleCount,
            nodeLimit: options.nodeLimit,
            maxDepth: options.maxDepth,
            mode: options.mode,
            runs: options.mode === "search" ? options.runs : 0,
            probe: options.mode === "probe" ? options.probe : 0,
        },
        samples: describeSamples(samples),
        tables: {
            fullCornerBytes: cornerBytes.length,
            symmetryCornerBytes: symmetry.bytes.total,
            loadMs,
        },
        bounds,
    };

    if (options.mode !== "stats") {
        const limit = options.mode === "probe" ? Math.min(options.probe, options.sampleCount) : options.sampleCount;
        const rounds = options.mode === "probe" ? 1 : options.runs;
        const runSummaries = [];
        let lastRows = null;

        for (let round = 0; round < rounds; round++) {
            const rows = [];
            for (let index = 0; index < limit; index++) {
                const cube = cubes[index];
                const row = { index: index + 1, nominal: samples[index].nominal };
                for (const [name, query] of [
                    ["base", baseQuery],
                    ["fullCorner", fullCornerQuery],
                    ["symmetryCorner", symmetryQuery],
                ]) {
                    const result = searchHtmOptimal(cube, {
                        tables,
                        lowerBound: query,
                        maxDepth: options.maxDepth,
                        nodeLimit: options.nodeLimit,
                        timeLimitMs: 0,
                    });
                    assert.equal(result.provenOptimal, result.status === "optimal");
                    if (result.moves) assert.ok(isSolved(applyMoves(cube, result.moves)), "搜索结果未还原魔方");
                    row[name] = {
                        status: result.status,
                        length: result.length,
                        completedDepth: result.completedDepth,
                        nodes: result.nodes,
                        elapsedMs: Number(result.elapsedMs.toFixed(1)),
                    };
                }
                rows.push(row);
                process.stderr.write(`\r${options.mode} ${index + 1}/${limit}（第 ${round + 1}/${rounds} 轮）`);
            }
            process.stderr.write("\n");

            const lengthDiffs = rows.filter((row) => row.base.length !== null
                && row.fullCorner.length !== null
                && row.base.length !== row.fullCorner.length).length;
            const symmetryNodeDiffs = rows.filter((row) => row.fullCorner.nodes !== row.symmetryCorner.nodes).length;
            assert.equal(lengthDiffs, 0, "基础与角表都证明最优的样例解长不一致");
            assert.equal(symmetryNodeDiffs, 0, "压缩角表与完整角表的节点数不一致");

            runSummaries.push({
                base: summarizeSearch(rows, "base"),
                fullCorner: summarizeSearch(rows, "fullCorner"),
                symmetryCorner: summarizeSearch(rows, "symmetryCorner"),
            });
            lastRows = rows;
        }

        output.search = {
            runs: runSummaries,
            rows: lastRows,
        };
    }

    const text = JSON.stringify(output, null, 2);
    if (options.json) await writeFile(options.json, `${text}\n`);
    console.log(text);
}

await main();
