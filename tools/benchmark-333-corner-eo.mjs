#!/usr/bin/env node

import assert from "node:assert/strict";
import { applyMoves, CubieCube, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { buildCornerThreePositionEoPdb } from "../src/solver/optimal/cornerThreePositionEoPdb.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";

const SAMPLE_COUNT = 60;
const MAX_DEPTH = 12;
const NODE_LIMIT = 15_000_000;
const TIME_LIMIT_MS = 3_000;

function makeSamples() {
    const rng = createSeededRng(20261212);
    return Array.from({ length: SAMPLE_COUNT }, (_, index) => {
        const length = 10 + (index % 3);
        return Array.from({ length }, () => rng.nextInt(18));
    });
}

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

for (const [index, moves] of makeSamples().entries()) {
    const cube = applyMoves(new CubieCube(), moves);
    const base = runSearch(cube, baseOptions);
    const enhanced = runSearch(cube, enhancedOptions);
    if (base.status === "optimal" && enhanced.status === "optimal") {
        assert.equal(base.length, enhanced.length, `样例 ${index + 1} 的最优解长度不一致`);
    }
    rows.push({
        index: index + 1,
        scrambleLength: moves.length,
        base,
        enhanced,
        nodeReduction: base.nodes - enhanced.nodes,
    });
    process.stderr.write(`\r${index + 1}/${SAMPLE_COUNT}`);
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
