#!/usr/bin/env node

// cperm × slice 联合表接入基准：同一批 60 例上比较「基础 / +Opt1 / +Opt1+联合表」。
//
// 口径与其它基准一致（tools/lib/benchmark-samples.mjs）：随机 HTM 动作串，
// 禁止相邻同面；每例 200 万节点、最大深度 12，解长必须逐例一致。
// 联合表数据由 `tools/build-333-joint-pdbs.mjs` 生成。
// Opt1 表是可选项且不入库；没有放置实体时降级为「基础 / +联合表」并在报告标注原因。

import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { CubieCube, applyMoves, isSolved } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import { existingTablesBoundLayer } from "../src/solver/optimal/lowerBound.js";
import {
    CPERM_SLICE_NAME,
    createCpermSlicePdb,
    cpermSliceBoundLayer,
} from "../src/solver/optimal/jointPdb.js";
import { loadNativeH48Pdb, nativeH48BoundLayer } from "../src/solver/optimal/nativeH48Pdb.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const SEED = 20261213;
const SAMPLE_COUNT = 60;
const NODE_LIMIT = 2_000_000;
const MAX_DEPTH = 12;
const JOINT_DATA_DIR = path.resolve("data/333-joint-pdb");
const NATIVE_DATA_DIR = path.resolve("data/333-native-opt");

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}
const jsonPath = argValue("--json");

const samples = buildBenchmarkSamples(createSeededRng(SEED), SAMPLE_COUNT);
const tables = await getTables();

const jointBytes = new Uint8Array(await readFile(path.join(JOINT_DATA_DIR, "cperm-slice.bin")));
const joint = createCpermSlicePdb(jointBytes);

// Opt1 的 `.dat` 是可选项且不入库；没有放置实体时降级为「基础 / +联合表」两行并标注原因。
async function loadOpt1() {
    try {
        const tableBytes = new Uint8Array(await readFile(path.join(NATIVE_DATA_DIR, "opt1/h48prun01.dat")));
        const head = new TextDecoder().decode(tableBytes.subarray(0, 40));
        if (tableBytes.length < 1024 || head.startsWith("version https://git-lfs")) {
            return { pdb: null, reason: "Opt1 表未就绪，请按 data/333-native-opt/README.md 获取后重跑" };
        }
    } catch (error) {
        return { pdb: null, reason: error.message };
    }
    return {
        pdb: await loadNativeH48Pdb(
            (fileName) => readFile(path.join(NATIVE_DATA_DIR, fileName)),
            1,
            { verifyChecksum: true },
        ),
        reason: null,
    };
}

const opt1 = await loadOpt1();
const baseLayer = existingTablesBoundLayer(tables);
const jointLayer = cpermSliceBoundLayer(joint);
const variants = [
    { name: "base", layers: [baseLayer] },
];
if (opt1.pdb) {
    const opt1Layer = nativeH48BoundLayer(opt1.pdb.query, "native-h48-opt1");
    variants.push({ name: "base+opt1", layers: [baseLayer, opt1Layer] });
    variants.push({ name: "base+opt1+joint", layers: [baseLayer, opt1Layer, jointLayer] });
} else {
    variants.push({ name: "base+joint", layers: [baseLayer, jointLayer] });
}
for (const variant of variants) {
    variant.lowerBound = createLayeredHtmBound({ layers: variant.layers }).lowerBound;
}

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
const knownLengths = new Map();
for (const sample of samples) {
    const cube = applyMoves(new CubieCube(), sample.moves);
    const row = { index: sample.index, scrambleLength: sample.nominal };
    for (const variant of variants) {
        const answer = runSearch(cube, variant.lowerBound);
        // 解长一致性：同一状态下所有已完成的变体必须给出相同最优解长。
        if (answer.length !== null) {
            if (knownLengths.has(sample.index) && knownLengths.get(sample.index) !== answer.length) {
                throw new Error(`样例 ${sample.index} 解长不一致：${knownLengths.get(sample.index)} vs ${answer.length}（${variant.name}）`);
            }
            knownLengths.set(sample.index, answer.length);
        }
        row[variant.name] = answer;
    }
    rows.push(row);
    process.stderr.write(`\r${sample.index}/${SAMPLE_COUNT}`);
}
process.stderr.write("\n");

const total = (pick) => rows.reduce((sum, row) => sum + pick(row), 0);
const summary = {};
for (const variant of variants) {
    const list = rows.map((row) => row[variant.name]);
    summary[variant.name] = {
        nodes: total((row) => row[variant.name].nodes),
        elapsedMs: Math.round(total((row) => row[variant.name].elapsedMs)),
        proven: list.filter((item) => item.status === "optimal").length,
        completedDepthMean: +(
            list.reduce((sum, item) => sum + item.completedDepth, 0) / list.length
        ).toFixed(2),
        worstNodes: Math.max(...list.map((item) => item.nodes)),
    };
}

let jointMaxDistance = 0;
for (const value of joint.distance) {
    if (value > jointMaxDistance) jointMaxDistance = value;
}

const report = {
    seed: SEED,
    sampleCount: SAMPLE_COUNT,
    samples: describeSamples(samples),
    maxDepth: MAX_DEPTH,
    nodeLimit: NODE_LIMIT,
    jointPdb: {
        name: CPERM_SLICE_NAME,
        stateCount: joint.stateCount,
        maxDistance: jointMaxDistance,
    },
    opt1: opt1.pdb
        ? { available: true, label: opt1.pdb.label, tableBytes: opt1.pdb.tableBytes }
        : { available: false, reason: opt1.reason },
    summary,
    rows,
};

if (jsonPath) {
    const target = path.resolve(jsonPath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    process.stderr.write(`报告已写入 ${target}\n`);
}

console.log(JSON.stringify(report, null, 2));
