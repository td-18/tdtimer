#!/usr/bin/env node
// 3x3 坐标级统计：本机 JS 引擎 + 可选原生 Opt 表对照
//
// 用法:
//   node tools/analyze-333.mjs
//   node tools/analyze-333.mjs --json > report.json
//   node tools/analyze-333.mjs --native <原生报告.json>
//
// --native 接受 native-333.mjs 生成的报告，只对照两边同名剪枝表的
// states/covered/max/histogram。

import { readFileSync } from "node:fs";
import { analyzeThreeByThree, compareAnalyzeReports } from "../src/scramble/wca/puzzles/333/analyze.js";

function parseArgs(argv) {
    const out = { json: false, native: null, quiet: false };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--json") out.json = true;
        else if (arg === "--quiet") out.quiet = true;
        else if (arg === "--native") out.native = argv[++i] || null;
    }
    return out;
}

function formatTable(row) {
    const coverage = row.coverage.toFixed(2);
    const spread = row.histogram.map(([depth, count]) => depth + ":" + count).join(" ");
    return row.name.padEnd(24)
        + " states=" + String(row.states).padStart(9)
        + " covered=" + String(row.covered).padStart(9)
        + " coverage=" + coverage + "% max=" + row.max
        + "\n    " + spread;
}

const args = parseArgs(process.argv.slice(2));
const report = await analyzeThreeByThree(args.quiet ? {} : {
    onProgress: (p) => process.stderr.write("\r[build] " + p.table + " " + Math.round(p.percent) + "%   "),
});

if (args.native) {
    const native = JSON.parse(readFileSync(args.native, "utf8"));
    report.comparison = compareAnalyzeReports(report, native);
}

if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else {
    process.stderr.write("\r");
    console.log("3x3 坐标级统计 · " + report.engine);
    console.log("建表 " + report.buildMs + " ms · " + report.summary.statesPerSec + " 态/秒 · 总覆盖 " + report.summary.coverage.toFixed(2) + "%\n");
    for (const row of report.tables) console.log(formatTable(row) + "\n");
    if (report.comparison) {
        console.log(report.comparison.match ? "与原生报告：逐表一致" : "与原生报告：存在差异");
        for (const row of report.comparison.rows) console.log("  " + row.status.padEnd(16) + " " + row.name);
    }
}
