#!/usr/bin/env node

// 阶段 C 基准：上界多策略 + 迭代预算预测。
//
// 三组口径，同一批样本上逐例对比：
// - base：只用二阶段上界，关闭预算预测（旧行为）；
// - greedy：二阶段 + 最佳优先贪心上界，关闭预算预测；
// - full：二阶段 + 贪心上界 + 预算预测（新默认）。
//
// 浅层样本与 tools/lib/benchmark-samples.mjs 一致；硬样本是 18 步随机动作串，
// 样本的逆序本身即解，不代表均匀随机完整状态。所有方案都在同一节点预算下运行，
// 只比较「证明数 / 完成层 / 节点 / 墙钟」，不把预算耗尽的结果当成最优。

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { CubieCube, applyMoves, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { runOptimalSearch } from "../src/solver/optimal/worker.js";
import {
    buildBenchmarkSamples,
    describeSamples,
    makeScrambleMoves,
} from "./lib/benchmark-samples.mjs";

const SEED = 20261213;
const HARD_SEED = 20261213;

const args = process.argv.slice(2);
function argValue(name, fallback) {
    const index = args.indexOf(name);
    return index >= 0 ? Number(args[index + 1]) : fallback;
}
function argPath(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

const jsonPath = argPath("--json");
const shallowCount = argValue("--samples", 60);
const hardCount = argValue("--hard", 6);
const shallowNodeLimit = argValue("--node-limit", 2_000_000);
const hardNodeLimit = argValue("--hard-node-limit", 3_000_000);

function stateData(cube) {
    return { cp: [...cube.cp], co: [...cube.co], ep: [...cube.ep], eo: [...cube.eo] };
}

const shallow = buildBenchmarkSamples(createSeededRng(SEED), shallowCount);
const hardRng = createSeededRng(HARD_SEED);
const hard = Array.from({ length: hardCount }, (_, index) => ({
    index: index + 1,
    moves: makeScrambleMoves(hardRng, 18),
    nominal: 18,
}));

const variants = [
    { name: "base", request: { greedyUpperBound: false, budgetProjection: false } },
    { name: "greedy", request: { budgetProjection: false } },
    { name: "full", request: {} },
];

async function runSuite(name, samples, maxDepth, nodeLimit) {
    const rows = [];
    for (const sample of samples) {
        const cube = applyMoves(new CubieCube(), sample.moves);
        const before = JSON.stringify(cube);
        for (const variant of variants) {
            const answer = await runOptimalSearch(
                {
                    start: stateData(cube),
                    maxDepth,
                    nodeLimit,
                    timeLimitMs: 0,
                    ...variant.request,
                },
                undefined,
                () => {},
            );
            assert.equal(JSON.stringify(cube), before, "搜索修改了输入状态");
            assert.equal(answer.provenOptimal, answer.status === "optimal");
            if (answer.moves) {
                assert.ok(isSolved(applyMoves(cube, answer.moves)), "返回解未还原");
            }
            rows.push({
                suite: name,
                sample: sample.index,
                variant: variant.name,
                status: answer.status,
                proof: answer.proof,
                length: answer.length,
                upperBoundLength: answer.upperBoundLength,
                upperBoundMs: answer.upperBoundMs,
                completedDepth: answer.completedDepth,
                nodes: answer.nodes,
                elapsedMs: answer.elapsedMs,
                reason: answer.reason,
                projection: answer.budgetProjection,
            });
        }

        const results = rows.filter((row) => row.suite === name && row.sample === sample.index);
        const byName = new Map(results.map((row) => [row.variant, row]));
        const base = byName.get("base");
        const full = byName.get("full");
        if (base.status === "optimal" && full.status === "optimal") {
            assert.equal(full.length, base.length, "同一状态下最优解长度必须一致");
        }
        if (full.status === "optimal") {
            assert.equal(base.status, "optimal", "新策略不能丢掉旧策略已经证明的最优性");
        }
    }

    const summaries = variants.map(({ name: variant }) => {
        const selected = rows.filter((row) => row.variant === variant);
        const incomplete = selected.filter((row) => row.status !== "optimal");
        return {
            variant,
            proofs: selected.filter((row) => row.status === "optimal").length,
            avgCompletedDepth: selected.reduce((sum, row) => sum + Math.max(0, row.completedDepth), 0) / selected.length,
            avgIncompleteDepth: incomplete.length
                ? incomplete.reduce((sum, row) => sum + Math.max(0, row.completedDepth), 0) / incomplete.length
                : 0,
            totalNodes: selected.reduce((sum, row) => sum + row.nodes, 0),
            totalElapsedMs: selected.reduce((sum, row) => sum + row.elapsedMs, 0),
            avgUpperBoundLength: selected.reduce((sum, row) => sum + (row.upperBoundLength ?? 0), 0) / selected.length,
            projectedStops: selected.filter((row) => row.reason === "budget-projection").length,
            avgUpperBoundMs: selected.reduce((sum, row) => sum + (row.upperBoundMs ?? 0), 0) / selected.length,
        };
    });

    return { name, samples: samples.length, maxDepth, nodeLimit, summaries, rows };
}

const suites = [];
if (shallow.length > 0) {
    suites.push(await runSuite("shallow", shallow, 12, shallowNodeLimit));
}
if (hard.length > 0) {
    suites.push(await runSuite("hard", hard, 20, hardNodeLimit));
}

const report = {
    generatedAt: new Date().toISOString(),
    seed: SEED,
    shallow: describeSamples(shallow),
    hard: { rule: "18-move, no adjacent same face", seed: HARD_SEED, samples: hard.length },
    suites,
};

for (const suite of suites) {
    process.stdout.write(`\n[${suite.name}] ${suite.samples} 例，最大深度 ${suite.maxDepth}，节点上限 ${suite.nodeLimit}\n`);
    for (const summary of suite.summaries) {
        process.stdout.write(
            `  ${summary.variant.padEnd(7)} 证明 ${summary.proofs}/${suite.samples}`
            + `，平均完成层 ${summary.avgCompletedDepth.toFixed(2)}`
            + `（未完成样本 ${summary.avgIncompleteDepth.toFixed(2)}）`
            + `，节点 ${summary.totalNodes}`
            + `，墙钟 ${(summary.totalElapsedMs / 1000).toFixed(2)}s`
            + `，平均上界 ${summary.avgUpperBoundLength.toFixed(1)}`
            + `，上界耗时 ${summary.avgUpperBoundMs.toFixed(0)}ms`
            + `，预测停止 ${summary.projectedStops}\n`,
        );
    }
}

if (jsonPath) {
    await mkdir(path.dirname(path.resolve(jsonPath)), { recursive: true });
    await writeFile(jsonPath, JSON.stringify(report, null, 2));
    process.stdout.write(`\n写入 ${jsonPath}\n`);
}
