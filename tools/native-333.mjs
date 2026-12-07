#!/usr/bin/env node
// 原生 cube48opt 表 ↔ 本机 3x3 引擎：抽样求解、统计、交叉验证
//
// 用法:
//   node tools/native-333.mjs --json
//   node tools/native-333.mjs --samples 8 --threads 6 --native-dir <opt6 目录>
//
// 需要先按原生流程建表（cube48opt-research init --memory 2G）。
// 每条原生解都用本机引擎的 verifySolution 复核，验证两边 cube/动作表示一致。
//
// Linux / macOS：Windows 默认路径不存在时自动探测 KESU 移动硬盘上的
// cuberoot-native 目录（NTFS 挂载点随用户名变化，用 glob 兜底）；
// 也可显式传 --native-dir / --bin 或设 CUBE48OPT_BIN 环境变量。
// 注意：硬盘上是 Windows .exe，Linux 下需先装 wine，并用 --bin 指向它；
// 未装 wine 时本脚本会报"缺少原生可执行文件"退出（详见 README）。

import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { globSync } from "node:fs";
import { join } from "node:path";
import { CubieCube, applyMoves, isSolved, stringToMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import { solveCube, verifySolution } from "../src/scramble/wca/puzzles/333/search.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";

const WINDOWS_NATIVE_DIR = "C:/Users/Administrator/Documents/cuberoot-native/solver/tables/cubeopt/opt6";
const WINDOWS_BIN = "C:/Users/Administrator/Documents/cuberoot-native/solver/experiments/cube48opt-rust/target/init-cli/release/cube48opt-research.exe";

// 跨平台默认路径：优先原生位置；Linux 下探测移动硬盘（KESU）上的 Windows 目录。
function findOnDrive(rel) {
    const patterns = [
        `/run/media/*/*/cuberoot-native/${rel}`,
        `/media/*/KESU/Documents/cuberoot-native/${rel}`,
        `/mnt/*/cuberoot-native/${rel}`,
    ];
    for (const pattern of patterns) {
        try {
            const hit = globSync(pattern, { nodir: false })[0];
            if (hit && existsSync(hit)) return hit;
        } catch { /* 忽略不可读挂载点 */ }
    }
    return null;
}

const NATIVE_ROOT_WIN = "solver/tables/cubeopt/opt6";
const DEFAULT_NATIVE_DIR = existsSync(WINDOWS_NATIVE_DIR)
    ? WINDOWS_NATIVE_DIR
    : (findOnDrive(NATIVE_ROOT_WIN) || WINDOWS_NATIVE_DIR);
const WINDOWS_BIN_FOUND = existsSync(WINDOWS_BIN) ? WINDOWS_BIN : null;
const DRIVE_BIN = findOnDrive("solver/experiments/cube48opt-rust/target/init-cli/release/cube48opt-research.exe");
const DEFAULT_BIN = WINDOWS_BIN_FOUND
    || (DRIVE_BIN && process.platform === "win32" ? DRIVE_BIN : null)
    || (process.platform !== "win32" && DRIVE_BIN ? "wine " + DRIVE_BIN : WINDOWS_BIN);
const FACES = ["R", "L", "U", "D", "F", "B"];
const SUFFIX = ["", "2", "'"];
const AXIS = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 };

function parseArgs(argv) {
    const out = {
        json: false,
        samples: 8,
        threads: 0,
        length: 20,
        seed: 20261125,
        nativeDir: DEFAULT_NATIVE_DIR,
        bin: process.env.CUBE48OPT_BIN || DEFAULT_BIN,
        variant: 6,
        compareJs: false,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--json") out.json = true;
        else if (arg === "--samples") out.samples = Number(argv[++i]);
        else if (arg === "--threads") out.threads = Number(argv[++i]);
        else if (arg === "--length") out.length = Number(argv[++i]);
        else if (arg === "--seed") out.seed = Number(argv[++i]);
        else if (arg === "--variant") out.variant = Number(argv[++i]);
        else if (arg === "--native-dir") out.nativeDir = argv[++i];
        else if (arg === "--bin") out.bin = argv[++i];
        else if (arg === "--compare-js") out.compareJs = true;
    }
    return out;
}

function makeRng(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state / 0x80000000;
    };
}

function randomScramble(rnd, length) {
    const moves = [];
    let lastAxis = -1;
    while (moves.length < length) {
        const face = FACES[Math.floor(rnd() * 6)];
        if (AXIS[face] === lastAxis) continue;
        moves.push(face + SUFFIX[Math.floor(rnd() * 3)]);
        lastAxis = AXIS[face];
    }
    return moves.join(" ");
}

function nativeTablePath(dir, variant) {
    const exact = join(dir, "h48prun31h" + variant + ".dat");
    return existsSync(exact) ? exact : null;
}

const args = parseArgs(process.argv.slice(2));
const smallPath = join(args.nativeDir, "small-memory.bin");
const tablePath = nativeTablePath(args.nativeDir, args.variant);
// "--bin wine /path/x.exe" 这类带前置命令的写法拆成 argv。
const nativeBin = String(args.bin).trim().split(/\s+/);
if (nativeBin.length > 1 && !existsSync(nativeBin[0]) && spawnSync(nativeBin[0], ["--version"], { encoding: "utf8" }).error) {
    console.error("缺少原生执行器 " + nativeBin[0] + "（Linux 运行硬盘上的 Windows .exe 需先安装 wine）");
    process.exit(2);
}

for (const [label, file] of [["small-memory.bin", smallPath], ["原生剪枝表", tablePath], ["原生可执行文件", nativeBin[nativeBin.length - 1]]]) {
    if (!file || !existsSync(file)) {
        console.error("缺少 " + label + ": " + file);
        process.exit(2);
    }
}

const rnd = makeRng(args.seed);
const scrambles = [];
for (let i = 0; i < args.samples; i += 1) scrambles.push(randomScramble(rnd, args.length));
const input = scrambles.map((scramble, index) => (index + 1) + "\t" + scramble + "\n").join("");

const threads = args.threads > 0 ? args.threads : 1;
const env = {
    ...process.env,
    CUBEOPT_VARIANT: String(args.variant),
    CUBEOPT_SEARCH_THREADS: String(threads),
};

const startedAt = Date.now();
const run = spawnSync(nativeBin[0], [...nativeBin.slice(1), "solve", smallPath, tablePath, "8", "20", "0"], {
    input,
    env,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    timeout: 6 * 60 * 60 * 1000,
});
const wallMs = Date.now() - startedAt;

if (run.error) {
    console.error("原生进程失败: " + run.error.message);
    process.exit(3);
}
if (run.status !== 0) {
    console.error("原生进程退出码 " + run.status + "\n" + String(run.stderr || "").slice(0, 800));
    process.exit(3);
}

const results = String(run.stdout || "")
    .split(/\r?\n/)
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));

const failures = [];
let verified = 0;
for (const result of results) {
    const index = Number(result.id) - 1;
    const scrambleMoves = stringToMoves(scrambles[index]);
    const cube = applyMoves(new CubieCube(), scrambleMoves);
    const solutionMoves = stringToMoves(result.solution);
    const ok = verifySolution(cube, solutionMoves) && isSolved(applyMoves(cube, solutionMoves));
    if (ok) verified += 1;
    else failures.push({ id: result.id, scramble: scrambles[index], solution: result.solution });
}

const lengths = results.map((row) => row.length).sort((a, b) => a - b);
const histogram = {};
for (const length of lengths) histogram[length] = (histogram[length] || 0) + 1;
const totalNodes = results.reduce((acc, row) => acc + row.nodes, 0);
const simd = (String(run.stderr || "").match(/avx2|avx512|scalar/i) || ["unknown"])[0];

const report = {
    schema: "tdtimer.333.native-stats.v1",
    engine: "cube48opt-native",
    variant: args.variant,
    native: {
        tablePath,
        tableBytes: statSync(tablePath).size,
        smallPath,
        smallBytes: statSync(smallPath).size,
        simd,
        threads,
    },
    samples: results.length,
    scramble: { length: args.length, seed: args.seed },
    verification: {
        engine: "kociemba-two-phase-raw",
        passed: verified,
        failed: failures.length,
        failures: failures.slice(0, 5),
    },
    length: {
        min: lengths[0],
        max: lengths[lengths.length - 1],
        mean: Number((lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length)).toFixed(2)),
        histogram,
    },
    perf: {
        wallMs,
        msPerSolve: Number((wallMs / Math.max(1, results.length)).toFixed(1)),
        totalNodes,
        nodesPerSec: wallMs > 0 ? Math.round(totalNodes / (wallMs / 1000)) : null,
        reportedSeconds: Number(results.reduce((acc, row) => acc + row.seconds, 0).toFixed(3)),
    },
    generatedAt: new Date().toISOString(),
};

if (args.compareJs) {
    const tables = await getTables();
    const started = Date.now();
    const local = [];
    for (const scramble of scrambles) {
        const cube = applyMoves(new CubieCube(), stringToMoves(scramble));
        const solution = solveCube(cube, tables, {
            maxTotal: 21,
            maxPhase1Depth: 13,
            maxPhase1Solutions: 64,
            nodeLimit: 8000000,
            timeLimitMs: 1200,
        });
        const moves = solution && solution.moves ? solution.moves : [];
        local.push({
            length: moves.length,
            verified: moves.length > 0 && verifySolution(cube, moves),
            nodes: solution && solution.nodes ? solution.nodes : 0,
        });
    }
    const localMs = Date.now() - started;
    const localLengths = local.map((row) => row.length).filter((value) => value > 0);
    const paired = results.map((row, index) => ({
        scramble: scrambles[index],
        native: row.length,
        local: local[index].length,
        localVerified: local[index].verified,
    }));
    report.comparison = {
        engine: "kociemba-two-phase-raw",
        buildMs: tables.buildMs,
        wallMs: localMs,
        msPerSolve: Number((localMs / Math.max(1, local.length)).toFixed(1)),
        verified: local.filter((row) => row.verified).length,
        length: localLengths.length ? {
            min: Math.min(...localLengths),
            max: Math.max(...localLengths),
            mean: Number((localLengths.reduce((a, b) => a + b, 0) / localLengths.length).toFixed(2)),
        } : null,
        pairs: paired,
        nativeFasterRatio: localMs > 0 ? Number((localMs / Math.max(1, report.perf.wallMs)).toFixed(2)) : null,
    };
}

if (args.json) process.stdout.write(JSON.stringify(report, null, 2) + "\n");
else {
    console.log("原生 " + report.engine + " · Opt" + args.variant + " · " + simd + " · " + threads + " 线程");
    console.log("样本 " + report.samples + " 条，长度 " + report.length.min + "-" + report.length.max + "，均值 " + report.length.mean);
    console.log("交叉验证 通过 " + report.verification.passed + " / 失败 " + report.verification.failed);
    console.log("耗时 " + report.perf.wallMs + " ms，单次 " + report.perf.msPerSolve + " ms，吞吐 " + report.perf.nodesPerSec + " 节点/秒");
}
if (report.verification.failed > 0) process.exitCode = 4;
