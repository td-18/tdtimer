#!/usr/bin/env node

// 构建参考口径的三张 HTM 全局 PDB（角排列 + 朝向、两组六棱位置 + 朝向），
// 输出建表规模、下界分布和搜索对比数据。仅供实验与外部核对，不进入页面入口。
//
// 用法：
//   node tools/build-333-reference-pdbs.mjs
//   node tools/build-333-reference-pdbs.mjs --json docs/superpowers/data/<dir>/reference-pdb.json
//   node tools/build-333-reference-pdbs.mjs --out <目录>   # 额外导出原始距离字节

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
    CubieCube,
    applyMoves,
    isSolved,
    moveInto,
    randomCube,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { createReferenceHtmLowerBound, htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import {
    CORNER_PERMUTATION_ORIENTATION_STATE_COUNT,
    buildCornerPermutationOrientationPdb,
    cornerPermutationOrientationIndex,
    cornerPermutationOrientationLowerBound,
} from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import {
    SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT,
    buildSixEdgePermutationOrientationPdb,
    sixEdgePermutationOrientationIndex,
    sixEdgePermutationOrientationLowerBound,
} from "../src/solver/optimal/sixEdgePermutationOrientationPdb.js";
import {
    buildCornerThreePositionEoPdb,
    cornerThreePositionEoLowerBound,
} from "../src/solver/optimal/cornerThreePositionEoPdb.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}
const jsonPath = argValue("--json");
const outDir = argValue("--out");
const boundSampleCount = Number(argValue("--samples") || 2000);
const searchRounds = Number(argValue("--rounds") || 3);
const searchSamples = Number(argValue("--search-samples") || 60);

function log(message) {
    process.stderr.write(`${message}\n`);
}

function rssMb() {
    return +(process.memoryUsage().rss / 2 ** 20).toFixed(1);
}

function sortedStats(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const sum = sorted.reduce((total, value) => total + value, 0);
    return {
        mean: +(sum / sorted.length).toFixed(4),
        p50: sorted[sorted.length >> 1],
        max: sorted[sorted.length - 1],
    };
}

const tables = await getTables();
log(`基础表就绪，RSS ${rssMb()} MB`);

const startedAt = performance.now();
const cornerPdb = buildCornerPermutationOrientationPdb();
log(`角排列 + 朝向表：${cornerPdb.stateCount} 状态，最大距离 ${cornerPdb.maxDistance}，${Math.round(cornerPdb.buildMs)} ms，RSS ${rssMb()} MB`);

const edgePdbA = buildSixEdgePermutationOrientationPdb({ edges: [0, 1, 2, 3, 4, 5] });
log(`六棱 A 表：${edgePdbA.stateCount} 状态，最大距离 ${edgePdbA.maxDistance}，${Math.round(edgePdbA.buildMs)} ms，RSS ${rssMb()} MB`);

const edgePdbB = buildSixEdgePermutationOrientationPdb({ edges: [6, 7, 8, 9, 10, 11] });
log(`六棱 B 表：${edgePdbB.stateCount} 状态，最大距离 ${edgePdbB.maxDistance}，${Math.round(edgePdbB.buildMs)} ms，RSS ${rssMb()} MB`);

const totalBuildMs = Math.round(performance.now() - startedAt);
const memoryAfterBuildMb = rssMb();

// 表状态数必须与参考公式一致。
const fact = (value) => {
    let result = 1;
    for (let i = 2; i <= value; i++) result *= i;
    return result;
};
const expectedCorner = fact(8) * 3 ** 7;
const expectedEdge = (fact(12) / fact(6)) * 2 ** 6;
if (cornerPdb.stateCount !== expectedCorner) throw new Error(`角表状态数不符：${cornerPdb.stateCount}`);
if (edgePdbA.stateCount !== expectedEdge) throw new Error(`六棱表状态数不符：${edgePdbA.stateCount}`);
if (CORNER_PERMUTATION_ORIENTATION_STATE_COUNT !== expectedCorner) throw new Error("角表常量不符");
if (SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT !== expectedEdge) throw new Error("六棱表常量不符");

// 起点必须是“复原态”经查询索引映射到的位置；分组不是 0–5 时，索引 0 不是复原态。
const solvedCube = new CubieCube();
const startPoints = {
    corner: cornerPdb.distance[cornerPermutationOrientationIndex(solvedCube)],
    edgeA: edgePdbA.distance[sixEdgePermutationOrientationIndex(solvedCube, edgePdbA)],
    edgeB: edgePdbB.distance[sixEdgePermutationOrientationIndex(solvedCube, edgePdbB)],
};
if (startPoints.corner !== 0 || startPoints.edgeA !== 0 || startPoints.edgeB !== 0) {
    throw new Error(`PDB 起点不是复原态：${JSON.stringify(startPoints)}`);
}
log(`起点检查：${JSON.stringify(startPoints)}`);

// 距离表不变量：复原态为 0；任取一步，距离最多变化 1。
const invariantRng = createSeededRng(20261220);
function checkInvariant(name, pdb, indexOf, samples = 300) {
    let violations = 0;
    let checked = 0;
    for (let sample = 0; sample < samples; sample++) {
        const length = invariantRng.nextInt(21);
        const cube = applyMoves(new CubieCube(), Array.from({ length }, () => invariantRng.nextInt(18)));
        const distance = pdb.distance[indexOf(cube)];
        for (let move = 0; move < 18; move++) {
            const moved = new CubieCube();
            moveInto(cube, move, moved);
            const nextDistance = pdb.distance[indexOf(moved)];
            checked++;
            if (Math.abs(distance - nextDistance) > 1) violations++;
        }
    }
    log(`距离不变量 ${name}: 检查 ${checked}，违规 ${violations}`);
    return { samples, checked, violations };
}
const invariants = {
    corner: checkInvariant("角排列 + 朝向", cornerPdb, cornerPermutationOrientationIndex),
    edgeA: checkInvariant("六棱 A", edgePdbA, (cube) => sixEdgePermutationOrientationIndex(cube, edgePdbA)),
    edgeB: checkInvariant("六棱 B", edgePdbB, (cube) => sixEdgePermutationOrientationIndex(cube, edgePdbB)),
};

// 随机路径上合并下界不得高于路径长度。
const pathRng = createSeededRng(20261221);
let pathViolations = 0;
let pathChecks = 0;
const referenceBound = createReferenceHtmLowerBound(tables, { cornerPdb, edgePdbs: [edgePdbA, edgePdbB] });
for (let length = 0; length <= 20; length++) {
    for (let sample = 0; sample < 50; sample++) {
        const cube = applyMoves(new CubieCube(), Array.from({ length }, () => pathRng.nextInt(18)));
        if (referenceBound(cube) > length) pathViolations++;
        pathChecks++;
    }
}

// 下界分布：均匀随机完整状态。
const sampleRng = createSeededRng(20261212);
const uniformStates = Array.from({ length: boundSampleCount }, () => randomCube((max) => sampleRng.nextInt(max)));
const baseValues = [];
const cornerValues = [];
const edgeAValues = [];
const edgeBValues = [];
const maxValues = [];
const sumValues = [];
for (const cube of uniformStates) {
    const base = htmLowerBound(cube, tables);
    const corner = cornerPermutationOrientationLowerBound(cube, cornerPdb);
    const edgeA = sixEdgePermutationOrientationLowerBound(cube, edgePdbA);
    const edgeB = sixEdgePermutationOrientationLowerBound(cube, edgePdbB);
    baseValues.push(base);
    cornerValues.push(corner);
    edgeAValues.push(edgeA);
    edgeBValues.push(edgeB);
    maxValues.push(Math.max(base, corner, edgeA, edgeB));
    sumValues.push(base + corner + edgeA + edgeB);
}
const baseStats = sortedStats(baseValues);
const maxStats = sortedStats(maxValues);
let improvedSamples = 0;
let maxSingleImprovement = 0;
for (let index = 0; index < maxValues.length; index++) {
    const delta = maxValues[index] - baseValues[index];
    if (delta > 0) {
        improvedSamples++;
        if (delta > maxSingleImprovement) maxSingleImprovement = delta;
    }
}
const distribution = {
    samples: boundSampleCount,
    base: baseStats,
    cornerPermutationOrientation: sortedStats(cornerValues),
    sixEdgeA: sortedStats(edgeAValues),
    sixEdgeB: sortedStats(edgeBValues),
    max: maxStats,
    sumForReferenceOnly: sortedStats(sumValues),
    improvedSamples,
    maxSingleImprovement,
};
log(`下界分布：基础 ${baseStats.mean}，合并 ${maxStats.mean}，提升样本 ${improvedSamples}/${boundSampleCount}`);

// 搜索对比：当前实验栈 vs 参考三表。同一批状态、同一预算。
const searchSeed = 20261212;
const searchRng = createSeededRng(searchSeed);
const searchStates = Array.from({ length: searchSamples }, (_, index) => applyMoves(
    new CubieCube(),
    Array.from({ length: 10 + index % 3 }, () => searchRng.nextInt(18)),
));
const cornerEoPdb = buildCornerThreePositionEoPdb();
const options = { maxDepth: 12, nodeLimit: 2_000_000, timeLimitMs: 0 };
const variants = [
    {
        name: "base",
        bound: (cube) => htmLowerBound(cube, tables),
    },
    {
        name: "base+cornerEo",
        bound: (cube) => Math.max(htmLowerBound(cube, tables), cornerThreePositionEoLowerBound(cube, cornerEoPdb)),
    },
    {
        name: "reference-3tables",
        bound: referenceBound,
    },
];
for (const variant of variants) variant.search = (cube) => searchHtmOptimal(cube, { ...options, lowerBound: variant.bound });
const searchRows = [];
const knownLengths = new Map();
for (const variant of variants) variant.search(searchStates[0]);
for (let round = 0; round < searchRounds; round++) {
    for (let index = 0; index < searchStates.length; index++) {
        const cube = searchStates[index];
        for (let offset = 0; offset < variants.length; offset++) {
            const variant = variants[(offset + round + index) % variants.length];
            const answer = variant.search(cube);
            if (answer.moves) {
                if (!isSolved(applyMoves(cube, answer.moves))) {
                    throw new Error(`${variant.name} 返回了未复核的解（样例 ${index + 1}）`);
                }
                if (knownLengths.has(index) && knownLengths.get(index) !== answer.length) {
                    throw new Error(`变体解长不一致：样例 ${index + 1}，${knownLengths.get(index)} vs ${answer.length}`);
                }
                knownLengths.set(index, answer.length);
            }
            searchRows.push({ round, sample: index + 1, variant: variant.name, ...answer });
        }
    }
    log(`搜索对比完成 ${round + 1}/${searchRounds} 轮`);
}
const searchSummaries = variants.map(({ name }) => {
    const perRound = Array.from({ length: searchRounds }, (_, round) => {
        const results = searchRows.filter((row) => row.variant === name && row.round === round);
        return {
            nodes: results.reduce((total, row) => total + row.nodes, 0),
            elapsedMs: Math.round(results.reduce((total, row) => total + row.elapsedMs, 0)),
            complete: results.filter((row) => row.provenOptimal).length,
        };
    });
    const times = perRound.map((row) => row.elapsedMs).sort((a, b) => a - b);
    const rows = searchRows.filter((row) => row.variant === name);
    return {
        name,
        perRound,
        medianElapsedMs: times[times.length >> 1],
        maxSampleNodes: Math.max(...rows.map((row) => row.nodes)),
        maxSampleElapsedMs: Math.round(Math.max(...rows.map((row) => row.elapsedMs))),
    };
});

const report = {
    generatedAt: new Date().toISOString(),
    metric: "HTM",
    node: process.version,
    tables: [
        { name: "corner-permutation-orientation", states: cornerPdb.stateCount, maxDistance: cornerPdb.maxDistance, buildMs: Math.round(cornerPdb.buildMs), distanceBytes: cornerPdb.distance.length },
        { name: "six-edge-permutation-orientation-a", edges: edgePdbA.edges, states: edgePdbA.stateCount, maxDistance: edgePdbA.maxDistance, buildMs: Math.round(edgePdbA.buildMs), distanceBytes: edgePdbA.distance.length },
        { name: "six-edge-permutation-orientation-b", edges: edgePdbB.edges, states: edgePdbB.stateCount, maxDistance: edgePdbB.maxDistance, buildMs: Math.round(edgePdbB.buildMs), distanceBytes: edgePdbB.distance.length },
    ],
    totalBuildMs,
    memory: {
        distanceTotalBytes: cornerPdb.distance.length + edgePdbA.distance.length + edgePdbB.distance.length,
        rssAfterBuildMb: memoryAfterBuildMb,
    },
    invariants,
    startPoints,
    pathAdmissibility: { checks: pathChecks, violations: pathViolations },
    boundDistribution: distribution,
    search: {
        seed: searchSeed,
        samples: searchSamples,
        rounds: searchRounds,
        maxDepth: options.maxDepth,
        nodeLimit: options.nodeLimit,
        summaries: searchSummaries,
    },
};

if (jsonPath) {
    const target = path.resolve(jsonPath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    log(`报告已写入 ${target}`);
}

if (outDir) {
    const target = path.resolve(outDir);
    await mkdir(target, { recursive: true });
    const entries = [
        ["corner-permutation-orientation", "corner-permutation-orientation.bin", cornerPdb],
        ["six-edge-permutation-orientation-a", "six-edge-permutation-orientation-a.bin", edgePdbA],
        ["six-edge-permutation-orientation-b", "six-edge-permutation-orientation-b.bin", edgePdbB],
    ];
    const manifest = {
        version: 1,
        metric: "HTM",
        encoding: "distance-bytes",
        moveCount: 18,
        generatedAt: report.generatedAt,
        nodeVersion: process.version,
        totalBytes: cornerPdb.distance.length + edgePdbA.distance.length + edgePdbB.distance.length,
        tables: [],
    };
    for (const [name, file, pdb] of entries) {
        const buffer = Buffer.from(pdb.distance.buffer, pdb.distance.byteOffset, pdb.distance.byteLength);
        await writeFile(path.join(target, file), buffer);
        manifest.tables.push({
            name,
            file,
            edges: pdb.edges ? [...pdb.edges] : undefined,
            stateCount: pdb.stateCount,
            maxDistance: pdb.maxDistance,
            bytes: buffer.length,
            sha256: createHash("sha256").update(buffer).digest("hex"),
        });
    }
    await writeFile(path.join(target, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    log(`表数据已写入 ${target}`);
}

console.log(JSON.stringify(report, null, 2));
