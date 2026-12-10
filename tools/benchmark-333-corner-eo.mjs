#!/usr/bin/env node

import assert from "node:assert/strict";
import { applyMoves, CubieCube, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { buildCornerThreePositionEoPdb } from "../src/solver/optimal/cornerThreePositionEoPdb.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const SAMPLE_COUNT = 60;
const MAX_DEPTH = 12;
const NODE_LIMIT = 15_000_000;
const TIME_LIMIT_MS = 3_000;

const samples = buildBenchmarkSamples(createSeededRng(20261212), SAMPLE_COUNT);

function runSearch(cube, options) {
    const result = searchHtmOptimal(cube, {
        ...options,
        maxDepth: MAX_DEPTH,
        nodeLimit: NODE_LIMIT,
        timeLimitMs: TIME_LIMIT_MS,
    });
    assert.equal(result.provenOptimal, result.status === "optimal");
    if (result.moves) assert.ok(isSolved(applyMoves(cube, result.moves)));
    return { status: result.status, length: result.length, nodes: result.nodes, reason: result.reason };
}

const tables = await getTables();
const pdb = buildCornerThreePositionEoPdb();
const baseOptions = { tables };
const enhancedOptions = { tables, cornerThreePositionEoPdb: pdb };
const rows = [];

for (const sample of samples) {
    const cube = applyMoves(new CubieCube(), sample.moves);
    const base = runSearch(cube, baseOptions);
    const enhanced = runSearch(cube, enhancedOptions);
    if (base.status === "optimal" && enhanced.status === "optimal") {
        assert.equal(base.length, enhanced.length, `样例 ${sample.index} 的最优解长度不一致`);
    }
    rows.push({
        index: sample.index,
        scrambleLength: sample.nominal,
        base,
        enhanced,
        nodeReduction: base.nodes - enhanced.nodes,
    });
    process.stderr.write(`\r${sample.index}/${SAMPLE_COUNT}`);
}
process.stderr.write("\n");

const reductions = rows.map((row) => row.nodeReduction).sort((a, b) => a - b);
const baseNodes = rows.reduce((total, row) => total + row.base.nodes, 0);
const enhancedNodes = rows.reduce((total, row) => total + row.enhanced.nodes, 0);
const improved = rows.filter((row) => row.nodeReduction > 0).length;
const midpoint = (reductions.length - 1) / 2;
const median = (reductions[Math.floor(midpoint)] + reductions[Math.ceil(midpoint)]) / 2;

console.log(JSON.stringify({
    seed: 20261212,
    sampleCount: SAMPLE_COUNT,
    lengthPattern: "10 / 11 / 12",
    samples: describeSamples(samples),
    maxDepth: MAX_DEPTH,
    nodeLimit: NODE_LIMIT,
    timeLimitMs: TIME_LIMIT_MS,
    pdb: {
        states: pdb.distance.length,
        maxDistance: pdb.maxDistance,
        buildMs: pdb.buildMs,
    },
    summary: {
        baseNodes,
        enhancedNodes,
        reductionPercent: (100 * (baseNodes - enhancedNodes) / baseNodes),
        improved,
        unchanged: rows.filter((row) => row.nodeReduction === 0).length,
        worsened: rows.filter((row) => row.nodeReduction < 0).length,
        medianNodeReduction: median,
        baseComplete: rows.filter((row) => row.base.status === "optimal").length,
        enhancedComplete: rows.filter((row) => row.enhanced.status === "optimal").length,
    },
    rows,
}, null, 2));
