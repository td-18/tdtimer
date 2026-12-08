#!/usr/bin/env node

import { parentPort, workerData } from "node:worker_threads";

function mulberry32(seed) {
    let state = seed >>> 0;
    return function random() {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

// 三阶段 vendor 在 init 时用 Math.random / crypto 取种；必须先替换再加载。
const deterministicRandom = mulberry32(workerData.seed);
Math.random = deterministicRandom;
if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues = (array) => {
        for (let index = 0; index < array.length; index++) {
            const maximum = 2 ** (array.BYTES_PER_ELEMENT * 8);
            array[index] = Math.floor(deterministicRandom() * maximum);
        }
        return array;
    };
}

const solver = await import("../src/scramble/wca/puzzles/444/three-phase-solver.js");
const { MOVE_NAMES } = await import("../src/scramble/wca/puzzles/444/alphabet.js");
const { verifyScramble } = await import("../src/scramble/wca/puzzles/444/verify.js");

const MOVE_INDEX = new Map(MOVE_NAMES.map((name, index) => [name, index]));
let initCount = 0;
let initMs = 0;
let busyMs = 0;
let completedTasks = 0;
let peakRssBytes = process.memoryUsage().rss;
let readyAt = 0;

function observeRss() {
    peakRssBytes = Math.max(peakRssBytes, process.memoryUsage().rss);
}

function initialize() {
    const startedAt = performance.now();
    solver.initFourByFourSolver();
    initMs = performance.now() - startedAt;
    initCount++;
}

function toMoveIndices(alg) {
    return alg.split(/\s+/).filter(Boolean).map((token) => {
        const move = MOVE_INDEX.get(token);
        if (move === undefined) throw new Error(`求解器输出了未知动作: ${token}`);
        return move;
    });
}

function generateEntries(count) {
    const entries = [];
    const seen = new Set();
    let attempts = 0;
    const maxAttempts = Math.max(100, count * 20);

    while (entries.length < count && attempts < maxAttempts) {
        attempts++;
        if (attempts % 16 === 0) observeRss();
        const alg = String(solver.generateFourByFourScramble() || "")
            .trim()
            .replace(/\s+/g, " ");
        if (!alg || seen.has(alg)) continue;
        if (!verifyScramble(alg).ok) continue;
        const entry = toMoveIndices(alg);
        if (entry.length < 1 || entry.length > 255) continue;
        seen.add(alg);
        entries.push(entry);
    }

    if (entries.length !== count) {
        throw new Error(`只生成 ${entries.length}/${count} 条不重复打乱`);
    }
    return { entries, attempts };
}

initialize();
readyAt = performance.now();
observeRss();
parentPort.postMessage({
    type: "ready",
    workerIndex: workerData.workerIndex,
    initCount,
    initMs,
    seed: workerData.seed,
});

parentPort.on("message", (message) => {
    if (!message) return;
    if (message.type === "stats") {
        parentPort.postMessage({
            type: "stats",
            taskId: message.taskId,
            workerIndex: workerData.workerIndex,
            stats: {
                busyMs,
                // idle 从 ready 后开始计，父进程组装/写盘期间也计入空闲。
                idleMs: Math.max(0, performance.now() - readyAt - busyMs),
                completedTasks,
                initCount,
                // worker 与父进程共享进程 RSS；这里是该 worker 采样到的进程峰值。
                peakRssBytes,
            },
        });
        return;
    }
    if (message.type !== "generate") return;
    try {
        const startedAt = performance.now();
        const result = generateEntries(message.count);
        const generationMs = performance.now() - startedAt;
        busyMs += generationMs;
        completedTasks++;
        observeRss();
        parentPort.postMessage({
            type: "result",
            taskId: message.taskId,
            chunkIndex: message.chunkIndex,
            entries: result.entries,
            attempts: result.attempts,
            generationMs,
            // worker_threads 共享同一进程 RSS；该值表示本轮 task 内采样到的进程峰值。
            peakRssBytes,
        });
    } catch (error) {
        observeRss();
        parentPort.postMessage({
            type: "error",
            taskId: message.taskId,
            chunkIndex: message.chunkIndex,
            error: error && error.stack ? error.stack : String(error),
        });
    }
});
