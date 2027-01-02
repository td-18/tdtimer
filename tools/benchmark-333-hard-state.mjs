#!/usr/bin/env node

// 均匀随机完整状态（randomCube）上的硬状态验收：
// 下界统计 + 全局 HTM 最优搜索证明率 / 完成层 / 节点。
//
// 默认对照：基础 / 参考三表 / Opt1 / Opt2 / Opt2+参考三表。
// 也可经 --schemes 加入 Opt3–Opt5（需本地 .dat）。
//
//   node tools/benchmark-333-hard-state.mjs
//   node tools/benchmark-333-hard-state.mjs --bound-only
//   node tools/benchmark-333-hard-state.mjs --search-only --samples 4 --nodes 5000000
//   node tools/benchmark-333-hard-state.mjs --bound-only --schemes base,reference,opt3,opt4,opt5
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyMoves, isSolved, randomCube } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import {
    createReferenceHtmLowerBound,
    existingTablesBoundLayer,
    htmLowerBound,
} from "../src/solver/optimal/lowerBound.js";
import {
    loadNativeH48Pdb,
    nativeH48BoundLayer,
} from "../src/solver/optimal/nativeH48Pdb.js";
import { createNativeH48ParallelEngine } from "../src/solver/optimal/nativeH48Parallel.js";
import {
    createNativeH48WasmEngine,
    searchNativeH48Optimal,
} from "../src/solver/optimal/nativeH48Search.js";
import { loadReferencePdbTables } from "../src/solver/optimal/referencePdbData.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";

function parseArgs(argv) {
    const args = {
        boundSamples: 2000,
        boundSeed: 20261216,
        searchSamples: 16,
        searchSeed: 20261214,
        nodeLimit: 20_000_000,
        maxDepth: 20,
        timeLimitMs: 0,
        boundOnly: false,
        searchOnly: false,
        engine: "parallel",
        threads: null,
        schemes: null,
        outDir: path.resolve("docs/superpowers/data/2026-12-13-hard-state"),
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const next = () => {
            const value = argv[++i];
            if (value === undefined) throw new Error(`缺少 ${arg} 的值`);
            return value;
        };
        if (arg === "--bound-samples") args.boundSamples = Number(next());
        else if (arg === "--bound-seed") args.boundSeed = Number(next());
        else if (arg === "--samples") args.searchSamples = Number(next());
        else if (arg === "--search-seed") args.searchSeed = Number(next());
        else if (arg === "--nodes") args.nodeLimit = Number(next());
        else if (arg === "--max-depth") args.maxDepth = Number(next());
        else if (arg === "--time-ms") args.timeLimitMs = Number(next());
        else if (arg === "--bound-only") args.boundOnly = true;
        else if (arg === "--search-only") args.searchOnly = true;
        else if (arg === "--engine") args.engine = next();
        else if (arg === "--threads") args.threads = Number(next());
        else if (arg === "--schemes") args.schemes = next().split(",").map((s) => s.trim()).filter(Boolean);
        else if (arg === "--out") args.outDir = path.resolve(next());
        else if (arg === "--help" || arg === "-h") {
            console.log(`用法: node tools/benchmark-333-hard-state.mjs [选项]
  --bound-samples N   下界统计样本数（默认 2000）
  --bound-seed N      下界种子（默认 20261216）
  --samples N         搜索样本数（默认 16）
  --search-seed N     搜索种子（默认 20261214）
  --nodes N           单例节点上限（默认 20000000）
  --max-depth N       最大深度（默认 20）
  --time-ms N         单例墙钟上限，0=不限（默认 0）
  --engine MODE       原生 Opt 引擎：parallel|wasm|fast|legacy（默认 parallel）
  --threads N         parallel 引擎线程数（默认自动）
  --schemes a,b,...   子集：base,reference,opt1..opt5,opt2+reference
  --bound-only / --search-only
  --out DIR`);
            process.exit(0);
        } else {
            throw new Error(`未知参数: ${arg}`);
        }
    }
    return args;
}

function mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function histogram(values) {
    const counts = {};
    for (const value of values) {
        const key = String(value);
        counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
}

function summarizeSearch(rows, key) {
    const picked = rows.map((row) => row[key]);
    const complete = picked.filter((row) => row.status === "optimal");
    const depths = picked.map((row) => row.completedDepth);
    const totalNodes = picked.reduce((sum, row) => sum + row.nodes, 0);
    const totalMs = picked.reduce((sum, row) => sum + row.elapsedMs, 0);
    return {
        complete: complete.length,
        completeOf: picked.length,
        nodes: totalNodes,
        elapsedMs: Math.round(totalMs),
        meanElapsedMs: Math.round(totalMs / picked.length),
        meanNodesPerSec: totalMs > 0 ? Math.round((totalNodes * 1000) / totalMs) : 0,
        meanCompletedDepth: Number(mean(depths).toFixed(3)),
        completedDepthHistogram: histogram(depths),
        worstNodes: Math.max(...picked.map((row) => row.nodes)),
        worstMs: Math.round(Math.max(...picked.map((row) => row.elapsedMs))),
        lengthsWhenOptimal: complete.map((row) => row.length),
    };
}

async function loadSchemes(tables, wanted, { engineMode = "parallel", threads = null, boundOnly = false } = {}) {
    const referenceDir = path.resolve("data/333-reference-pdb");
    const nativeDir = path.resolve("data/333-native-opt");
    const need = new Set(wanted);

    const schemes = [];
    schemes.push({
        key: "base",
        label: "基础 twist/flip/slice",
        lowerBound: (cube) => htmLowerBound(cube, tables),
    });

    let reference = null;
    if ([...need].some((key) => key.includes("reference"))) {
        reference = await loadReferencePdbTables((file) => readFile(path.join(referenceDir, file)));
    }
    if (need.has("reference")) {
        schemes.push({
            key: "reference",
            label: "参考三表",
            lowerBound: createReferenceHtmLowerBound(tables, {
                cornerPdb: reference.corner,
                edgePdbs: [reference.edgeA, reference.edgeB],
            }),
        });
    }

    const nativePdbCache = new Map();
    async function nativePdb(variant) {
        if (nativePdbCache.has(variant)) return nativePdbCache.get(variant);
        const pdb = await loadNativeH48Pdb(
            (relative) => readFile(path.join(nativeDir, relative)),
            variant,
            { deviceMemoryGiB: 8 },
        );
        nativePdbCache.set(variant, pdb);
        return pdb;
    }

    async function buildNativeScheme(variant) {
        const pdb = await nativePdb(variant);
        const layered = createLayeredHtmBound({
            layers: [
                existingTablesBoundLayer(tables),
                nativeH48BoundLayer(pdb.query, `native-h48-opt${variant}`),
            ],
        });
        let runner = null;
        let engineLabel = "legacy";
        let engineThreads = 1;
        let dispose = null;

        if (!boundOnly && engineMode !== "legacy") {
            if (engineMode === "parallel") {
                const parallel = await createNativeH48ParallelEngine(pdb, { threads });
                if (parallel) {
                    engineLabel = `parallel-wasm-${parallel.threads}t`;
                    engineThreads = parallel.threads;
                    dispose = () => parallel.dispose();
                    runner = (cube, opts) => parallel.search(cube, {
                        maxDepth: opts.maxDepth,
                        nodeLimit: opts.nodeLimit,
                        timeLimitMs: opts.timeLimitMs,
                        minStartBound: htmLowerBound(cube, tables),
                    });
                }
            }
            if (!runner && (engineMode === "parallel" || engineMode === "wasm")) {
                const wasm = await createNativeH48WasmEngine(pdb);
                if (wasm) {
                    engineLabel = "wasm-simd128";
                    runner = (cube, opts) => wasm.search(cube, {
                        maxDepth: opts.maxDepth,
                        nodeLimit: opts.nodeLimit,
                        timeLimitMs: opts.timeLimitMs,
                        minStartBound: htmLowerBound(cube, tables),
                    });
                }
            }
            if (!runner) {
                engineLabel = "fast-js-dual";
                runner = (cube, opts) => searchNativeH48Optimal(cube, pdb, {
                    maxDepth: opts.maxDepth,
                    nodeLimit: opts.nodeLimit,
                    timeLimitMs: opts.timeLimitMs,
                    minStartBound: htmLowerBound(cube, tables),
                });
            }
        }

        return {
            key: `opt${variant}`,
            label: `Opt${variant} + 基础${engineLabel === "legacy" ? "" : ` (${engineLabel})`}`,
            engine: engineLabel,
            threads: engineThreads,
            lowerBound: layered.lowerBound,
            search: runner,
            dispose,
        };
    }

    for (const variant of [1, 2, 3, 4, 5]) {
        const key = `opt${variant}`;
        if (!need.has(key)) continue;
        schemes.push(await buildNativeScheme(variant));
    }
    if (need.has("opt2+reference")) {
        const pdb = await nativePdb(2);
        const layered = createLayeredHtmBound({
            layers: [
                existingTablesBoundLayer(tables),
                {
                    name: "reference-3tables",
                    admissible: true,
                    query: createReferenceHtmLowerBound(tables, {
                        cornerPdb: reference.corner,
                        edgePdbs: [reference.edgeA, reference.edgeB],
                    }),
                },
                nativeH48BoundLayer(pdb.query, "native-h48-opt2"),
            ],
        });
        schemes.push({
            key: "opt2+reference",
            label: "Opt2 + 参考三表 + 基础",
            lowerBound: layered.lowerBound,
        });
    }

    const byKey = new Map(schemes.map((scheme) => [scheme.key, scheme]));
    return wanted.map((key) => {
        const scheme = byKey.get(key);
        if (!scheme) throw new Error(`未知 scheme: ${key}`);
        return scheme;
    });
}

function runBoundStats(cubes, schemes, tables) {
    // 相对抬升一律对照基础 twist/flip/slice，即使 --schemes 未包含 base。
    const baseValues = cubes.map((cube) => htmLowerBound(cube, tables));
    const values = Object.fromEntries(schemes.map((scheme) => [scheme.key, []]));
    for (let index = 0; index < cubes.length; index++) {
        const cube = cubes[index];
        for (const scheme of schemes) {
            values[scheme.key].push(
                scheme.key === "base" ? baseValues[index] : scheme.lowerBound(cube),
            );
        }
    }

    const stats = {};
    for (const scheme of schemes) {
        const list = values[scheme.key];
        const gains = list.map((value, index) => value - baseValues[index]);
        const raised = gains.filter((gain) => gain > 0).length;
        stats[scheme.key] = {
            mean: Number(mean(list).toFixed(4)),
            min: Math.min(...list),
            max: Math.max(...list),
            histogram: histogram(list),
            raised,
            raisedPercent: Number(((100 * raised) / list.length).toFixed(2)),
            meanGain: Number(mean(gains).toFixed(4)),
            maxGain: Math.max(...gains),
        };
    }
    return stats;
}

async function readJsonIfExists(filePath) {
    try {
        return JSON.parse(await readFile(filePath, "utf8"));
    } catch (error) {
        if (error && error.code === "ENOENT") return null;
        throw error;
    }
}

function schemeMetaList(schemes) {
    return schemes.map(({ key, label }) => ({ key, label }));
}

/** 合并多阶段 schemes 列表；同 key 保留先出现的 label。 */
function mergeSchemeLists(...lists) {
    const byKey = new Map();
    for (const list of lists) {
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
            if (!entry || typeof entry.key !== "string") continue;
            if (!byKey.has(entry.key)) byKey.set(entry.key, { key: entry.key, label: entry.label || entry.key });
        }
    }
    return [...byKey.values()];
}

async function runSearch(cube, scheme, { tables, maxDepth, nodeLimit, timeLimitMs }) {
    const result = scheme.search
        ? await scheme.search(cube, { maxDepth, nodeLimit, timeLimitMs })
        : searchHtmOptimal(cube, {
            tables,
            lowerBound: scheme.lowerBound,
            maxDepth,
            nodeLimit,
            timeLimitMs,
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
        provenOptimal: result.provenOptimal,
    };
}

const args = parseArgs(process.argv.slice(2));
const defaultSchemes = ["base", "reference", "opt1", "opt2", "opt2+reference"];
const schemeKeys = args.schemes || defaultSchemes;

const tables = await getTables();
process.stderr.write(`加载下界方案: ${schemeKeys.join(", ")} (engine=${args.engine})\n`);
const schemes = await loadSchemes(tables, schemeKeys, {
    engineMode: args.engine,
    threads: args.threads,
    boundOnly: args.boundOnly,
});
process.stderr.write("下界方案就绪\n");

await mkdir(args.outDir, { recursive: true });
const generatedAt = new Date().toISOString();
const boundPath = path.join(args.outDir, "bound-stats.json");
const searchPath = path.join(args.outDir, "node-budget.json");
const fullPath = path.join(args.outDir, "hard-state.json");

// 分阶段复跑时保留另一阶段已有结果，避免 hard-state.json / node-budget 被单相覆盖。
const previousFull = await readJsonIfExists(fullPath);
const previousBoundFile = await readJsonIfExists(boundPath);
const previousSearchFile = await readJsonIfExists(searchPath);
const currentSchemes = schemeMetaList(schemes);
const retainedBoundStats = previousBoundFile
    ? {
        samples: previousBoundFile.samples,
        seed: previousBoundFile.seed,
        stats: previousBoundFile.stats,
        schemes: previousBoundFile.schemes || previousFull?.boundStats?.schemes || null,
    }
    : previousFull?.boundStats || null;
const retainedSearch = previousSearchFile
    ? {
        samples: previousSearchFile.samples,
        seed: previousSearchFile.seed,
        maxDepth: previousSearchFile.maxDepth,
        nodeLimit: previousSearchFile.nodeLimit,
        timeLimitMs: previousSearchFile.timeLimitMs,
        summary: previousSearchFile.summary,
        rows: previousSearchFile.rows,
        schemes: previousSearchFile.schemes || previousFull?.search?.schemes || null,
    }
    : previousFull?.search || null;

const report = {
    generatedAt,
    kind: "uniform-randomCube",
    note: "均匀随机合法状态；最优解无打乱长度上界，不能与 10/11/12 步样本直接比。",
    // 顶栏 schemes 在写盘前按两阶段结果并集重算，避免子集复跑盖掉保留阶段的方案列表。
    schemes: currentSchemes,
    boundStats: retainedBoundStats,
    search: retainedSearch,
};

if (!args.searchOnly) {
    process.stderr.write(`下界统计 ${args.boundSamples} 例 (seed ${args.boundSeed})…\n`);
    const boundRng = createSeededRng(args.boundSeed);
    const boundCubes = Array.from({ length: args.boundSamples }, () => (
        randomCube((max) => boundRng.nextInt(max))
    ));
    report.boundStats = {
        samples: args.boundSamples,
        seed: args.boundSeed,
        stats: runBoundStats(boundCubes, schemes, tables),
        schemes: currentSchemes,
    };
    await writeFile(boundPath, `${JSON.stringify({
        generatedAt,
        ...report.boundStats,
    }, null, 2)}\n`);
    process.stderr.write(`已写 ${boundPath}\n`);
    console.log(JSON.stringify({ phase: "boundStats", stats: report.boundStats.stats }, null, 2));
}

if (!args.boundOnly) {
    process.stderr.write(
        `搜索 ${args.searchSamples} 例 (seed ${args.searchSeed}, nodes≤${args.nodeLimit}, depth≤${args.maxDepth})…\n`,
    );
    const searchRng = createSeededRng(args.searchSeed);
    const searchCubes = Array.from({ length: args.searchSamples }, () => (
        randomCube((max) => searchRng.nextInt(max))
    ));
    const rows = [];
    for (let index = 0; index < searchCubes.length; index++) {
        const cube = searchCubes[index];
        const row = { index: index + 1 };
        const rootBounds = {};
        for (const scheme of schemes) {
            rootBounds[scheme.key] = scheme.lowerBound(cube);
        }
        row.rootBounds = rootBounds;
        for (const scheme of schemes) {
            process.stderr.write(`\r搜索 ${index + 1}/${searchCubes.length} ${scheme.key}…`);
            row[scheme.key] = await runSearch(cube, scheme, {
                tables,
                maxDepth: args.maxDepth,
                nodeLimit: args.nodeLimit,
                timeLimitMs: args.timeLimitMs,
            });
        }
        // 双方都证明时解长必须一致。
        const proven = schemes
            .map((scheme) => row[scheme.key])
            .filter((result) => result.status === "optimal");
        for (let i = 1; i < proven.length; i++) {
            assert.equal(proven[0].length, proven[i].length, `样例 ${index + 1} 最优长度不一致`);
        }
        rows.push(row);
    }
    process.stderr.write("\n");

    report.search = {
        samples: args.searchSamples,
        seed: args.searchSeed,
        maxDepth: args.maxDepth,
        nodeLimit: args.nodeLimit,
        timeLimitMs: args.timeLimitMs,
        summary: Object.fromEntries(schemes.map((scheme) => [
            scheme.key,
            summarizeSearch(rows, scheme.key),
        ])),
        rows,
        schemes: currentSchemes,
    };

    await writeFile(searchPath, `${JSON.stringify({
        generatedAt,
        kind: "uniform-randomCube",
        ...report.search,
        boundStats: report.boundStats || null,
    }, null, 2)}\n`);
    process.stderr.write(`已写 ${searchPath}\n`);
    console.log(JSON.stringify({ phase: "search", summary: report.search.summary }, null, 2));
} else if (report.boundStats && report.search) {
    // 只重跑下界时，同步刷新 node-budget 里嵌套的 boundStats，避免摘要过期；搜索 schemes 保持原样。
    await writeFile(searchPath, `${JSON.stringify({
        generatedAt: previousSearchFile?.generatedAt || generatedAt,
        kind: "uniform-randomCube",
        ...report.search,
        schemes: report.search.schemes || previousSearchFile?.schemes || currentSchemes,
        boundStats: report.boundStats,
    }, null, 2)}\n`);
    process.stderr.write(`已刷新 ${searchPath} 中的 boundStats\n`);
}

report.schemes = mergeSchemeLists(report.boundStats?.schemes, report.search?.schemes, currentSchemes);
await writeFile(fullPath, `${JSON.stringify(report, null, 2)}\n`);
process.stderr.write(`已写 ${fullPath}\n`);

for (const scheme of schemes) {
    if (scheme.dispose) await scheme.dispose();
}
