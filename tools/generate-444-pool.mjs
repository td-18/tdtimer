#!/usr/bin/env node

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism, cpus } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";

import { MOVE_NAMES, moveNamesFingerprint } from "../src/scramble/wca/puzzles/444/alphabet.js";
import { encodeScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";

export function parseArgs(argv) {
    const values = new Map();
    for (let index = 0; index < argv.length; index += 2) {
        const key = argv[index];
        const value = argv[index + 1];
        if (!key || !key.startsWith("--") || value === undefined) {
            throw new Error(`参数格式错误: ${key || "(空)"}`);
        }
        values.set(key, value);
    }

    const numberOption = (key, fallback) => {
        const raw = values.get(key);
        return raw === undefined ? fallback : Number(raw);
    };

    const poolSize = numberOption("--pool-size", 10000);
    const chunkSize = numberOption("--chunk-size", 1000);
    const taskSize = numberOption("--task-size", 100);
    const defaultWorkers = Math.max(
        1,
        Math.min(
            8,
            typeof availableParallelism === "function"
                ? availableParallelism()
                : cpus().length
        )
    );
    const workers = numberOption("--workers", defaultWorkers);
    const rawSeed = values.get("--seed");
    const seed = rawSeed === undefined ? Date.now() >>> 0 : Number(rawSeed);
    const taskTimeoutSeconds = numberOption("--task-timeout", 300);
    const output = path.resolve(values.get("--output") || "data/scramble-pools/444");

    if (!Number.isInteger(poolSize) || poolSize < 1) {
        throw new Error("--pool-size 必须是正整数");
    }
    if (!Number.isInteger(chunkSize) || chunkSize < 1 || chunkSize > 1000) {
        throw new Error("--chunk-size 必须在 1..1000");
    }
    if (!Number.isInteger(taskSize) || taskSize < 1) {
        throw new Error("--task-size 必须是正整数");
    }
    if (!Number.isInteger(workers) || workers < 1) {
        throw new Error("--workers 必须是正整数");
    }
    if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) {
        throw new Error("--seed 必须在 uint32 范围 0..4294967295");
    }
    if (!Number.isFinite(taskTimeoutSeconds) || taskTimeoutSeconds < 0) {
        throw new Error("--task-timeout 必须是大于等于 0 的秒数");
    }
    return {
        poolSize,
        chunkSize,
        taskSize,
        workers,
        seed: seed >>> 0,
        taskTimeoutMs: taskTimeoutSeconds * 1000,
        output,
    };
}

export class WorkerRunner {
    constructor(workerIndex, seed, options = {}) {
        this.workerIndex = workerIndex;
        this.nextTaskId = 1;
        this.pending = new Map();
        this.initReport = null;
        this.lastError = null;
        this.taskTimeoutMs = options.taskTimeoutMs ?? 300000;
        this.terminationPromise = null;
        const workerData = {
            workerIndex,
            // 每个 worker 使用确定性的独立种子；静态任务映射保证调度不影响产物。
            seed: (seed + workerIndex * 1000) >>> 0,
        };
        this.worker = typeof options.workerFactory === "function"
            ? options.workerFactory(workerData)
            : new Worker(new URL("./generate-444-pool-worker.mjs", import.meta.url), {
                workerData,
            });

        this.ready = new Promise((resolve, reject) => {
            let settled = false;
            const rejectReady = (error) => {
                if (settled) return;
                settled = true;
                reject(error);
            };
            const onReadyError = (error) => rejectReady(error);
            const onReadyExit = (code) => {
                rejectReady(
                    new Error(`worker ${workerIndex} 在 ready 前退出，退出码 ${code}`)
                );
            };
            this.worker.once("error", onReadyError);
            this.worker.once("exit", onReadyExit);
            this.worker.on("message", (message) => {
                if (message && message.type === "ready" && !settled) {
                    settled = true;
                    this.initReport = message;
                    this.worker.off("error", onReadyError);
                    this.worker.off("exit", onReadyExit);
                    resolve(message);
                    return;
                }
                this.handleMessage(message);
            });
        });

        this.worker.on("error", (error) => {
            this.lastError = error;
            this.rejectAll(error);
        });
        this.worker.on("exit", (code) => {
            const error = this.lastError ||
                new Error(`分片 worker ${workerIndex} 退出码 ${code}`);
            this.rejectAll(error);
        });
    }

    handleMessage(message) {
        const pending = this.pending.get(message && message.taskId);
        if (!pending) return;
        this.pending.delete(message.taskId);
        if (message.type === "error") pending.reject(new Error(message.error));
        else pending.resolve(message);
    }

    rejectAll(error) {
        for (const pending of this.pending.values()) pending.reject(error);
        this.pending.clear();
    }

    request(message, label) {
        const taskId = this.nextTaskId++;
        return new Promise((resolve, reject) => {
            let timer = null;
            const settleResolve = (value) => {
                if (timer) clearTimeout(timer);
                resolve(value);
            };
            const settleReject = (error) => {
                if (timer) clearTimeout(timer);
                reject(error);
            };
            this.pending.set(taskId, {
                resolve: settleResolve,
                reject: settleReject,
            });

            if (this.taskTimeoutMs > 0) {
                timer = setTimeout(() => {
                    if (!this.pending.delete(taskId)) return;
                    const error = new Error(
                        `worker ${this.workerIndex} ${label}超时 ` +
                        `(${this.taskTimeoutMs.toFixed(0)} ms)`
                    );
                    this.lastError = error;
                    settleReject(error);
                    void this.terminate().catch(() => {});
                }, this.taskTimeoutMs);
            }

            try {
                this.worker.postMessage({ ...message, taskId });
            } catch (error) {
                if (this.pending.delete(taskId)) settleReject(error);
            }
        });
    }

    async run(task) {
        await this.ready;
        return this.request({
            type: "generate",
            chunkIndex: task.chunkIndex,
            count: task.count,
        }, "任务");
    }

    async getStats() {
        await this.ready;
        return this.request({
            type: "stats",
        }, "统计请求");
    }

    async terminate() {
        if (!this.terminationPromise) {
            this.terminationPromise = Promise.resolve(this.worker.terminate());
        }
        return this.terminationPromise;
    }
}

export async function startWorkerRunners(options, createRunner) {
    const runners = [];
    const factory = createRunner || ((workerIndex) => new WorkerRunner(
        workerIndex,
        options.seed,
        { taskTimeoutMs: options.taskTimeoutMs }
    ));
    try {
        for (let workerIndex = 0; workerIndex < options.workerCount; workerIndex++) {
            runners.push(factory(workerIndex));
        }
        return runners;
    } catch (error) {
        await Promise.allSettled(
            runners.map((runner) => runner.terminate())
        );
        throw error;
    }
}

export async function assembleGeneratedShards({
    options,
    tasks,
    taskIdsByChunk,
    chunkCount,
    runners,
    generated,
}) {
    if (!runners.length) throw new Error("没有可用的生成 worker");
    const shards = new Array(chunkCount);
    const allScrambles = new Set();
    let duplicateCount = 0;

    for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
        const chunkStartedAt = performance.now();
        const chunkTasks = taskIdsByChunk[chunkIndex].map((taskId) => tasks[taskId]);
        const chunkResults = taskIdsByChunk[chunkIndex].map((taskId) => generated[taskId]);
        const entries = [];
        let attempts = 0;
        let chunkWorkerBusyMs = 0;
        let chunkPeakRssBytes = 0;
        for (const result of chunkResults) {
            attempts += result.attempts;
            chunkWorkerBusyMs += result.generationMs;
            chunkPeakRssBytes = Math.max(chunkPeakRssBytes, result.peakRssBytes);
            for (const entry of result.entries) entries.push(entry);
        }

        const chunkSeen = new Set();
        const runner = runners[chunkIndex % runners.length];

        for (let entryIndex = 0; entryIndex < entries.length; entryIndex++) {
            let key = entries[entryIndex].join(",");
            let replacements = 0;
            while (allScrambles.has(key) || chunkSeen.has(key)) {
                duplicateCount++;
                replacements++;
                if (replacements > options.chunkSize * 20) {
                    throw new Error(
                        `分片 ${chunkIndex} 连续补条目失败，疑似随机源异常`
                    );
                }
                const replacement = await runner.run({
                    chunkIndex,
                    count: 1,
                });
                attempts += replacement.attempts;
                entries[entryIndex] = replacement.entries[0];
                key = entries[entryIndex].join(",");
            }
            chunkSeen.add(key);
            allScrambles.add(key);
        }

        const bytes = encodeScrambleShard(entries, chunkIndex);
        const file = `${String(chunkIndex).padStart(3, "0")}.bin`;
        writeFileSync(path.join(options.output, file), bytes);
        shards[chunkIndex] = {
            file,
            chunkIndex,
            count: entries.length,
            bytes: bytes.length,
            sha256: createHash("sha256").update(bytes).digest("hex"),
            attempts,
            taskCount: chunkTasks.length,
            generationMs: Number(chunkWorkerBusyMs.toFixed(1)),
            sampledPeakRssBytes: chunkPeakRssBytes,
        };

        for (const taskId of taskIdsByChunk[chunkIndex]) generated[taskId] = null;
        console.log(
            `分片 ${chunkIndex + 1}/${chunkCount}: ${entries.length} 条，` +
            `${bytes.length} bytes，${chunkTasks.length} tasks，` +
            `累计 busy ${chunkWorkerBusyMs.toFixed(0)} ms，` +
            `采样峰值进程 RSS ${(chunkPeakRssBytes / 1048576).toFixed(1)} MB，` +
            `父进程组装 ${(performance.now() - chunkStartedAt).toFixed(0)} ms`
        );
    }

    if (duplicateCount) {
        console.warn(`跨任务重复 ${duplicateCount} 条，已按固定 worker 映射补生成`);
    }
    return { shards, duplicateCount };
}

export function createPoolManifest({ options, chunkCount, workerCount, shards }) {
    return {
        version: 1,
        poolSize: options.poolSize,
        chunkSize: options.chunkSize,
        chunkCount,
        taskSize: options.taskSize,
        workers: workerCount,
        generatedAt: new Date().toISOString(),
        source: "TDtimer 4x4 three-phase random-state solver",
        personalUseOnly: true,
        warning: "四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。",
        alphabetHash: moveNamesFingerprint(),
        generatorVersion: "tdtimer-444-three-phase-v1",
        nodeVersion: process.version,
        seed: options.seed,
        moveCount: MOVE_NAMES.length,
        shards,
    };
}

function buildTasks(poolSize, chunkSize, taskSize) {
    const chunkCount = Math.ceil(poolSize / chunkSize);
    const tasks = [];
    const taskIdsByChunk = Array.from({ length: chunkCount }, () => []);

    for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
        const remaining = poolSize - chunkIndex * chunkSize;
        const chunkEntries = Math.min(chunkSize, remaining);
        for (let offset = 0; offset < chunkEntries; offset += taskSize) {
            const taskId = tasks.length;
            tasks.push({
                taskId,
                chunkIndex,
                count: Math.min(taskSize, chunkEntries - offset),
                offset,
            });
            taskIdsByChunk[chunkIndex].push(taskId);
        }
    }
    return { chunkCount, tasks, taskIdsByChunk };
}

function formatSeconds(milliseconds) {
    return (milliseconds / 1000).toFixed(1);
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    const { chunkCount, tasks, taskIdsByChunk } = buildTasks(
        options.poolSize,
        options.chunkSize,
        options.taskSize
    );
    if (chunkCount > 256) throw new Error("分片数量不能超过 256");

    // 先按任务数收口，避免 workers 多于任务时白启动 worker、白初始化求解器。
    const workerCount = Math.min(options.workers, tasks.length);
    if (workerCount !== options.workers) {
        console.log(`任务数 ${tasks.length} 少于请求 worker 数，实际启动 ${workerCount} 个`);
    }
    mkdirSync(options.output, { recursive: true });

    const startedAt = performance.now();
    let processPeakRssBytes = process.memoryUsage().rss;
    const observeRss = () => {
        processPeakRssBytes = Math.max(processPeakRssBytes, process.memoryUsage().rss);
    };
    const rssSampler = setInterval(observeRss, 100);
    rssSampler.unref();

    let runners = [];
    const generated = new Array(tasks.length);

    try {
        runners = await startWorkerRunners({
            workerCount,
            seed: options.seed,
            taskTimeoutMs: options.taskTimeoutMs,
        });
        await Promise.all(runners.map((runner) => runner.ready));
        for (const runner of runners) {
            const report = runner.initReport;
            console.log(
                `worker ${runner.workerIndex}: init ${report.initCount} 次，` +
                `${report.initMs.toFixed(0)} ms，seed ${report.seed}`
            );
        }

        // taskId % workerCount 只取决于参数；完成顺序不会改变任务归属。
        const assignments = Array.from({ length: workerCount }, () => []);
        for (const task of tasks) {
            assignments[task.taskId % workerCount].push(task);
        }
        await Promise.all(
            runners.map(async (runner) => {
                for (const task of assignments[runner.workerIndex]) {
                    generated[task.taskId] = await runner.run(task);
                    observeRss();
                }
            })
        );
        const generationWallMs = performance.now() - startedAt;

        const workerStats = await Promise.all(runners.map((runner) => runner.getStats()));
        const aggregateBusyMs = workerStats.reduce(
            (sum, result) => sum + result.stats.busyMs,
            0
        );
        console.log(
            `生成阶段：墙钟 ${formatSeconds(generationWallMs)} s，` +
            `worker 累计 busy ${formatSeconds(aggregateBusyMs)} s，` +
            `并行利用率 ${(aggregateBusyMs / (generationWallMs * workerCount) * 100).toFixed(1)}%`
        );
        for (const result of workerStats) {
            const stats = result.stats;
            const workerActiveMs = stats.busyMs + stats.idleMs;
            const idlePercent = workerActiveMs > 0
                ? (stats.idleMs / workerActiveMs * 100).toFixed(1)
                : "0.0";
            console.log(
                `worker ${result.workerIndex}: busy ${formatSeconds(stats.busyMs)} s，` +
                `idle ${formatSeconds(stats.idleMs)} s，task ${stats.completedTasks} 个，` +
                `idle 占比 ${idlePercent}%，init ${stats.initCount} 次，` +
                `采样峰值进程 RSS ${(stats.peakRssBytes / 1048576).toFixed(1)} MB`
            );
        }

        const { shards } = await assembleGeneratedShards({
            options,
            tasks,
            taskIdsByChunk,
            chunkCount,
            runners,
            generated,
        });
        const manifest = createPoolManifest({
            options,
            chunkCount,
            workerCount,
            shards,
        });
        writeFileSync(
            path.join(options.output, "manifest.json"),
            `${JSON.stringify(manifest)}\n`
        );

        clearInterval(rssSampler);
        observeRss();
        const totalMs = performance.now() - startedAt;
        console.log(
            `完成 ${options.poolSize} 条，${chunkCount} 个分片，` +
            `${workerCount} workers，task-size ${options.taskSize}，seed ${options.seed}；` +
            `用时 ${formatSeconds(totalMs)} s，吞吐 ${(options.poolSize / (totalMs / 1000)).toFixed(2)} 条/秒，` +
            `峰值进程 RSS ${(processPeakRssBytes / 1048576).toFixed(1)} MB`
        );
    } finally {
        clearInterval(rssSampler);
        if (runners.length) {
            await Promise.all(runners.map((runner) => runner.terminate()));
        }
    }
}

const entryUrl = process.argv[1]
    ? pathToFileURL(path.resolve(process.argv[1])).href
    : "";
if (entryUrl === import.meta.url) {
    main().catch((error) => {
        console.error(error && error.stack ? error.stack : error);
        process.exitCode = 1;
    });
}
