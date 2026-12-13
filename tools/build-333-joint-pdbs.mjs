#!/usr/bin/env node

// 构建第一张联合 PDB：cperm × slice（40,320 × 495 = 19,958,400 状态，19.0 MiB）。
//
// 坐标、动作定义与搜索侧共用 `src/scramble/wca/puzzles/333/cubie.js` 和
// `src/solver/optimal/jointPdb.js`，不另建编号体系。默认对全部状态 × 18 动作做
// 可采纳性检查；`--skip-verify` 只跳过这一步，报告会显式标注未检查。
//
// 用法：
//   node tools/build-333-joint-pdbs.mjs
//   node tools/build-333-joint-pdbs.mjs --out data/333-joint-pdb --json docs/superpowers/data/2026-12-13-333-joint-pdb/cperm-slice.json
//   node tools/build-333-joint-pdbs.mjs --skip-verify
//   node tools/build-333-joint-pdbs.mjs --out ""   # 只出报告，不写数据

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
    CPERM_SLICE_FILE,
    CPERM_SLICE_MANIFEST_FILE,
    CPERM_SLICE_NAME,
    CPERM_SLICE_STATE_COUNT,
    JOINT_PDB_COORDINATE_VERSION,
    jointPdbActionFingerprint,
} from "../src/solver/optimal/jointPdb.js";
import {
    buildCpermSlicePdb,
    verifyCpermSliceAdmissibility,
} from "./lib/build-333-joint-pdb.mjs";

const args = process.argv.slice(2);
function argValue(name, fallback) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
}

const outDir = argValue("--out", "data/333-joint-pdb");
const jsonPath = argValue("--json", "docs/superpowers/data/2026-12-13-333-joint-pdb/cperm-slice.json");
const skipVerify = args.includes("--skip-verify");

function log(message) {
    process.stderr.write(`${message}\n`);
}

function rssMb() {
    return +(process.memoryUsage().rss / 2 ** 20).toFixed(1);
}

const pdb = buildCpermSlicePdb({
    onProgress: ({ states, maxDistance }) => {
        log(`  BFS ${states.toLocaleString()} 状态，最大距离 ${maxDistance}，RSS ${rssMb()} MB`);
    },
});
log(`BFS 完成：${pdb.stateCount.toLocaleString()} 状态，最大距离 ${pdb.maxDistance}，${Math.round(pdb.buildMs)} ms，RSS ${rssMb()} MB`);

const verification = skipVerify
    ? { skipped: true, checked: 0, violations: null, dropViolations: null, verifyMs: 0 }
    : (() => {
        const result = verifyCpermSliceAdmissibility(pdb.distance, {
            onProgress: ({ states, violations, dropViolations }) => {
                log(`  校验 ${states.toLocaleString()} 状态，超界 ${violations}，骤降 ${dropViolations}`);
            },
        });
        log(`可采纳性检查：${result.checked.toLocaleString()} 次转移，超界 ${result.violations}，骤降 ${result.dropViolations}，${Math.round(result.verifyMs)} ms`);
        if (result.violations !== 0 || result.dropViolations !== 0) {
            throw new Error(`cperm × slice 距离表未通过检查：超界 ${result.violations}，骤降 ${result.dropViolations}`);
        }
        return result;
    })();

const actionFingerprint = await jointPdbActionFingerprint();
const bytes = Buffer.from(pdb.distance.buffer, pdb.distance.byteOffset, pdb.distance.byteLength);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const generatedAt = new Date().toISOString();

const report = {
    generatedAt,
    metric: "HTM",
    node: process.version,
    table: {
        name: CPERM_SLICE_NAME,
        file: CPERM_SLICE_FILE,
        stateCount: CPERM_SLICE_STATE_COUNT,
        maxDistance: pdb.maxDistance,
        bytes: bytes.length,
        sha256,
        coordinateVersion: JOINT_PDB_COORDINATE_VERSION,
        actionFingerprint,
    },
    buildMs: Math.round(pdb.buildMs),
    verification,
    memory: { rssAfterBuildMb: rssMb() },
};

if (outDir) {
    const manifest = {
        version: 1,
        kind: "joint-pdb",
        metric: "HTM",
        encoding: "distance-bytes",
        moveCount: 18,
        coordinateVersion: JOINT_PDB_COORDINATE_VERSION,
        coordinates: {
            cperm: { module: "cubie.js:getCPerm", stateCount: 40_320, encoding: "lehmer-8" },
            slice: { module: "cubie.js:getSlice", stateCount: 495, encoding: "combination-4-of-12" },
        },
        actionFingerprint,
        generatedAt,
        nodeVersion: process.version,
        totalBytes: bytes.length,
        tables: [
            {
                name: CPERM_SLICE_NAME,
                file: CPERM_SLICE_FILE,
                stateCount: CPERM_SLICE_STATE_COUNT,
                maxDistance: pdb.maxDistance,
                bytes: bytes.length,
                sha256,
            },
        ],
    };
    const target = path.resolve(outDir);
    await mkdir(target, { recursive: true });
    await writeFile(path.join(target, CPERM_SLICE_FILE), bytes);
    await writeFile(path.join(target, CPERM_SLICE_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    log(`数据已写入 ${target}`);
    report.outDir = outDir;
}

if (jsonPath) {
    const target = path.resolve(jsonPath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    log(`报告已写入 ${target}`);
}

console.log(JSON.stringify(report, null, 2));
