// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 三子阶段求解器的 Node 适配层。
//
// 算法本体在 vendor/cstimer-scramble/（csTimer / 魔方根，GPLv3），
// 这里只按 vendor README 的加载顺序在 Node 主 realm 里求值，暴露和
// 旧 solver.js 相同的两个入口：
//   initFourByFourSolver()
//   generateFourByFourScramble()
//
// 仅用于离线生成打乱池 / 基准测试，不进入浏览器，也不被页面导入。
// 浏览器侧仍然只读预生成的 data/scramble-pools/444/*.bin。
//
// 注意：vendor 是 classic script，会在 globalThis 上挂 `$` / `scrMgr` /
// `mathlib` / `scramble_444` 等名字。因此本模块必须在“专用 Node 进程或
// worker”里使用，不要把 import 混进无关的应用进程。

import { readFileSync } from "node:fs";
import path from "node:path";
import { runInThisContext } from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VENDOR_DIR = path.resolve(HERE, "../../../../../vendor/cstimer-scramble");

// 与 vendor/cstimer-scramble/scrambler.worker.js 的加载顺序一致。
// 只加载 444wca 需要的最小子集，不加载 megascramble / sq1 / pyraminx 等。
const LOAD_ORDER = Object.freeze([
    "lib/utillib.js",
    "lib/isaac.js",
    "lib/mathlib.js",
    "lib/min2phase.js",
    "scramble/scramble.js",
    "scramble/scramble_333_edit.js",
    "scramble/scramble_444.js",
]);

let loaded = false;
let initialized = false;
let warmupScramble = null;

function loadVendor() {
    if (loaded) return;
    // utillib 用 `typeof require === 'function'` 判断 Node；ESM 里没有 require，
    // 临时补一个桩，加载完再删掉。
    const addedRequire = typeof globalThis.require !== "function";
    if (addedRequire) globalThis.require = () => ({});
    try {
        for (const name of LOAD_ORDER) {
            const file = path.join(VENDOR_DIR, name);
            runInThisContext(readFileSync(file, "utf8"), { filename: name });
        }
    } finally {
        if (addedRequire) delete globalThis.require;
    }
    loaded = true;
}

function callScrambler() {
    loadVendor();
    const scramble = globalThis.scrMgr.scramblers["444wca"]();
    if (typeof scramble !== "string" || scramble.length === 0) {
        throw new Error("4x4 三子阶段求解器没有返回打乱");
    }
    return scramble;
}

// 构建 Center1 / Center2 / Center3 / Edge3 剪枝表。约 2 秒，只做一次。
// vendor 的 scramble_444 没有暴露内部 init()，所以用第一条打乱触发表构建，
// 并把这条打乱缓存下来，避免白白浪费一次生成。
export function initFourByFourSolver() {
    if (initialized) return;
    warmupScramble = callScrambler();
    initialized = true;
}

// 返回一条 444wca 随机状态打乱（宽记号）。
export function generateFourByFourScramble() {
    if (!initialized) initFourByFourSolver();
    if (warmupScramble) {
        const first = warmupScramble;
        warmupScramble = null;
        return first;
    }
    return callScrambler();
}

// 供测试/调试：列出 vendor 注册的 4 阶系列求解器。
export function getThreePhaseScramblerKeys() {
    loadVendor();
    return Object.keys(globalThis.scrMgr.scramblers).filter(
        (key) => key.startsWith("444") || key.startsWith("4")
    );
}
