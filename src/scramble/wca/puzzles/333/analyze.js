// 3x3 坐标级统计分析（原生分析器的 JS 对应实现）
//
// 只读现有引擎：不修改 cubie/tables/search/provider，也不改变计时或打乱规则。
// 产出与 cuberoot 原生分析器同一套报告字段（name/states/covered/coverage/max/histogram），
// 便于把「本机 JS 引擎」和「原生 Opt 表」两边的数字直接对照。

import { getTables } from "./tables.js";

const INF = 255;

const PRUNE_TABLES = Object.freeze([
    { key: "twistSlice", name: "twist x slice (phase1)", label: "角翻转 x 中层" },
    { key: "flipSlice", name: "flip x slice (phase1)", label: "棱翻转 x 中层" },
    { key: "cpermSperm", name: "cperm x sperm (phase2)", label: "角排列 x 中层排列" },
    { key: "epermSperm", name: "eperm x sperm (phase2)", label: "棱排列 x 中层排列" },
]);

function histogramOf(table) {
    const histogram = new Map();
    let covered = 0;
    let max = 0;
    for (let i = 0; i < table.length; i += 1) {
        const depth = table[i];
        if (depth === INF) continue;
        covered += 1;
        if (depth > max) max = depth;
        histogram.set(depth, (histogram.get(depth) || 0) + 1);
    }
    const pairs = [...histogram.entries()].sort((a, b) => a[0] - b[0]);
    return { covered, max, histogram: pairs };
}

/**
 * 统计本机 3x3 引擎的坐标级分布。
 * @param {{ onProgress?: (stage: string, percent: number) => void }} [options]
 */
export async function analyzeThreeByThree(options = {}) {
    const startedAt = Date.now();
    const tables = await getTables(options.onProgress);
    const buildMs = Date.now() - startedAt;

    const reports = [];
    let totalStates = 0;
    let totalCovered = 0;

    for (const spec of PRUNE_TABLES) {
        const table = tables[spec.key];
        if (!table) throw new Error(`缺少剪枝表: ${spec.key}`);
        const { covered, max, histogram } = histogramOf(table);
        totalStates += table.length;
        totalCovered += covered;
        reports.push({
            key: spec.key,
            name: spec.name,
            label: spec.label,
            states: table.length,
            covered,
            coverage: table.length === 0 ? 0 : (covered / table.length) * 100,
            max,
            histogram,
        });
    }

    return {
        schema: "tdtimer.333.analyze.v1",
        engine: "kociemba-two-phase-raw",
        generatedAt: new Date().toISOString(),
        buildMs,
        reportedBuildMs: tables.buildMs,
        tables: reports,
        summary: {
            tables: reports.length,
            totalStates,
            totalCovered,
            coverage: totalStates === 0 ? 0 : (totalCovered / totalStates) * 100,
            maxDepth: reports.reduce((acc, item) => Math.max(acc, item.max), 0),
            statesPerSec: buildMs > 0 ? Math.round(totalStates / (buildMs / 1000)) : null,
        },
    };
}

function histogramToMap(pairs) {
    const map = new Map();
    for (const [depth, count] of pairs || []) map.set(depth, count);
    return map;
}

/**
 * 把 JS 报告与原生报告（同一 schema）逐表对照，返回差异。
 * 原生报告只要包含 tables[{name,states,covered,max,histogram}] 即可。
 */
export function compareAnalyzeReports(jsReport, nativeReport) {
    const nativeByName = new Map();
    for (const item of nativeReport?.tables || []) nativeByName.set(item.name, item);

    const rows = [];
    for (const item of jsReport.tables) {
        const other = nativeByName.get(item.name);
        if (!other) {
            rows.push({ name: item.name, status: "missing-in-native" });
            continue;
        }
        const a = histogramToMap(item.histogram);
        const b = histogramToMap(other.histogram);
        const depths = new Set([...a.keys(), ...b.keys()]);
        const histogramDiffs = [];
        for (const depth of [...depths].sort((x, y) => x - y)) {
            const left = a.get(depth) || 0;
            const right = b.get(depth) || 0;
            if (left !== right) histogramDiffs.push({ depth, js: left, native: right });
        }
        const identical = item.states === other.states
            && item.covered === other.covered
            && item.max === other.max
            && histogramDiffs.length === 0;
        rows.push({
            name: item.name,
            status: identical ? "match" : "diff",
            js: { states: item.states, covered: item.covered, max: item.max },
            native: { states: other.states, covered: other.covered, max: other.max },
            histogramDiffs: histogramDiffs.slice(0, 32),
        });
    }

    return {
        schema: "tdtimer.333.analyze-compare.v1",
        match: rows.every((row) => row.status === "match"),
        rows,
    };
}
