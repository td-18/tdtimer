#!/usr/bin/env node

// 对比基础下界与参考口径三张大表（角排列 + 朝向、双六棱位置 + 朝向）。
// 样本口径与其它基准一致：随机 HTM 动作串，禁止相邻同面。
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { applyMoves, CubieCube, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { createReferenceHtmLowerBound, htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { loadReferencePdbTables } from "../src/solver/optimal/referencePdbData.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const SEED = 20261212;
const SAMPLE_COUNT = 60;
const NODE_LIMIT = 2_000_000;
const MAX_DEPTH = 12;
const DATA_DIR = path.resolve("data/333-reference-pdb");

const samples = buildBenchmarkSamples(createSeededRng(SEED), SAMPLE_COUNT);
const tables = await getTables();
const reference = await loadReferencePdbTables((file) => readFile(path.join(DATA_DIR, file)));
const referenceBound = createReferenceHtmLowerBound(tables, {
    cornerPdb: reference.corner,
    edgePdbs: [reference.edgeA, reference.edgeB],
});

function runSearch(cube, lowerBound) {
    const result = searchHtmOptimal(cube, {
        tables,
        lowerBound,
        maxDepth: MAX_DEPTH,
        nodeLimit: NODE_LIMIT,
        timeLimitMs: 0,
    });
    assert.equal(result.provenOptimal, result.status === "optimal");
    if (result.moves) assert.ok(isSolved(applyMoves(cube, result.moves)), "解未还原");
    return {
        status: result.status,
        length: result.length,
        completedDepth: result.completedDepth,
        nodes: result.nodes,
        elapsedMs: result.elapsedMs,
        reason: result.reason,
    };
}

const rows = [];
for (const sample of samples) {
    const cube = applyMoves(new CubieCube(), sample.moves);
    const base = runSearch(cube, (state) => htmLowerBound(state, tables));
    const referenceRow = runSearch(cube, referenceBound);
    if (base.status === "optimal" && referenceRow.status === "optimal") {
        assert.equal(base.length, referenceRow.length, `样例 ${sample.index} 的最优解长度不一致`);
    }
    rows.push({ index: sample.index, scrambleLength: sample.nominal, base, reference: referenceRow });
    process.stderr.write(`\r${sample.index}/${SAMPLE_COUNT}`);
}
process.stderr.write("\n");

const total = (pick) => rows.reduce((sum, row) => sum + pick(row), 0);
const baseNodes = total((row) => row.base.nodes);
const referenceNodes = total((row) => row.reference.nodes);

console.log(JSON.stringify({
    seed: SEED,
    sampleCount: SAMPLE_COUNT,
    lengthPattern: "10 / 11 / 12",
    samples: describeSamples(samples),
    maxDepth: MAX_DEPTH,
    nodeLimit: NODE_LIMIT,
    referenceTables: {
        corner: reference.corner.stateCount,
        edgeA: reference.edgeA.stateCount,
        edgeB: reference.edgeB.stateCount,
        totalBytes: reference.corner.distance.length
            + reference.edgeA.distance.length
            + reference.edgeB.distance.length,
    },
    summary: {
        baseNodes,
        referenceNodes,
        reductionPercent: (100 * (baseNodes - referenceNodes)) / baseNodes,
        baseComplete: rows.filter((row) => row.base.status === "optimal").length,
        referenceComplete: rows.filter((row) => row.reference.status === "optimal").length,
        baseElapsedMs: Math.round(total((row) => row.base.elapsedMs)),
        referenceElapsedMs: Math.round(total((row) => row.reference.elapsedMs)),
        worstReferenceNodes: Math.max(...rows.map((row) => row.reference.nodes)),
        worstReferenceMs: Math.round(Math.max(...rows.map((row) => row.reference.elapsedMs))),
    },
    rows,
}, null, 2));
