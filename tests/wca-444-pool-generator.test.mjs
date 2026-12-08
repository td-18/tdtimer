import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { decodeScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";
import { validateScramble } from "../src/scramble/wca/rules.js";
import { MOVE_NAMES as MOVE_NAMES_444 } from "../src/scramble/wca/puzzles/444/alphabet.js";
import {
    WorkerRunner,
    assembleGeneratedShards,
    createPoolManifest,
    parseArgs,
    startWorkerRunners,
} from "../tools/generate-444-pool.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function temporaryOutput() {
    return mkdtempSync(path.join(os.tmpdir(), "tdtimer-444-pool-"));
}

function runGenerator(output, extraArgs = []) {
    return new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [
                "tools/generate-444-pool.mjs",
                "--seed", "20261201",
                "--output", output,
                ...extraArgs,
            ],
            {
                cwd: ROOT,
                windowsHide: true,
                stdio: ["ignore", "pipe", "pipe"],
            }
        );
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", (chunk) => {
            stdout += chunk;
        });
        child.stderr.on("data", (chunk) => {
            stderr += chunk;
        });
        const timer = setTimeout(() => child.kill(), 55000);
        child.on("error", (error) => {
            clearTimeout(timer);
            reject(error);
        });
        child.on("exit", (code) => {
            clearTimeout(timer);
            if (code === 0) resolve({ stdout, stderr });
            else reject(new Error(`生成器退出码 ${code}\n${stderr || stdout}`));
        });
    });
}

function shardDigests(output) {
    const manifest = JSON.parse(readFileSync(path.join(output, "manifest.json"), "utf8"));
    return manifest.shards.map((shard) => {
        const bytes = readFileSync(path.join(output, shard.file));
        return {
            file: shard.file,
            sha256: createHash("sha256").update(bytes).digest("hex"),
        };
    });
}

test("4x4 池生成器：小规模分片、任务余数和 worker 收口", { timeout: 60000 }, async () => {
    const output = temporaryOutput();
    try {
        const result = await runGenerator(output, [
            "--pool-size", "8",
            "--chunk-size", "4",
            "--task-size", "3",
            "--workers", "8",
        ]);

        const shardPath = path.join(output, "000.bin");
        assert.equal(existsSync(shardPath), true);
        const decoded = decodeScrambleShard(readFileSync(shardPath));
        assert.equal(decoded.entries.length, 4);

        for (const entry of decoded.entries) {
            const alg = entry.map((move) => MOVE_NAMES_444[move]).join(" ");
            assert.ok(alg.split(/\s+/).length >= 20);
            assert.equal(validateScramble("444", alg).ok, true, alg);
        }

        const manifest = JSON.parse(readFileSync(path.join(output, "manifest.json"), "utf8"));
        assert.equal(manifest.poolSize, 8);
        assert.equal(manifest.chunkSize, 4);
        assert.equal(manifest.chunkCount, 2);
        assert.equal(manifest.taskSize, 3);
        assert.equal(manifest.workers, 4, "workers 必须收口到任务数");
        assert.equal(manifest.shards.length, 2);
        assert.deepEqual(manifest.shards.map((shard) => shard.count), [4, 4]);
        assert.deepEqual(manifest.shards.map((shard) => shard.taskCount), [2, 2]);
        assert.equal((result.stdout.match(/: init 1 次/g) || []).length, 4);
        assert.match(manifest.shards[0].sha256, /^[a-f0-9]{64}$/);
        assert.equal(manifest.alphabetHash, "e31003fd");
        assert.equal(manifest.moveCount, 36);
        assert.equal(manifest.generatorVersion, "tdtimer-444-three-phase-v1");
        assert.equal(manifest.nodeVersion, process.version);
        assert.equal(manifest.seed, 20261201);
    } finally {
        rmSync(output, { recursive: true, force: true });
    }
});

test("4x4 池生成器：同 seed 与同参数两次生成逐片字节一致", { timeout: 60000 }, async () => {
    const first = temporaryOutput();
    const second = temporaryOutput();
    try {
        const args = [
            "--pool-size", "8",
            "--chunk-size", "4",
            "--task-size", "2",
            "--workers", "2",
        ];
        await Promise.all([
            runGenerator(first, args),
            runGenerator(second, args),
        ]);

        const firstDigests = shardDigests(first);
        const secondDigests = shardDigests(second);
        assert.deepEqual(firstDigests, secondDigests);
        console.log(
            `同 seed SHA: ${firstDigests
                .map((item) => `${item.file}=${item.sha256}`)
                .join(", ")}`
        );
    } finally {
        rmSync(first, { recursive: true, force: true });
        rmSync(second, { recursive: true, force: true });
    }
});

test("4x4 池生成器：重复条目补齐成功并记录固定 runner 与 attempts", async () => {
    const output = temporaryOutput();
    try {
        const options = {
            poolSize: 4,
            chunkSize: 2,
            taskSize: 2,
            workers: 2,
            seed: 1,
            output,
        };
        const tasks = [
            { taskId: 0, chunkIndex: 0, count: 2, offset: 0 },
            { taskId: 1, chunkIndex: 1, count: 2, offset: 0 },
        ];
        const generated = [
            { entries: [[0], [1]], attempts: 2, generationMs: 1, peakRssBytes: 1 },
            { entries: [[2], [2]], attempts: 3, generationMs: 1, peakRssBytes: 1 },
        ];
        const runnerCalls = [];
        const runners = [
            {
                async run() {
                    runnerCalls.push(0);
                    throw new Error("分片 0 不应进入补齐");
                },
            },
            {
                async run() {
                    runnerCalls.push(1);
                    return {
                        entries: [[3]],
                        attempts: 5,
                        generationMs: 1,
                        peakRssBytes: 1,
                    };
                },
            },
        ];

        const assembled = await assembleGeneratedShards({
            options,
            tasks,
            taskIdsByChunk: [[0], [1]],
            chunkCount: 2,
            runners,
            generated,
        });

        assert.deepEqual(runnerCalls, [1]);
        assert.deepEqual(
            decodeScrambleShard(readFileSync(path.join(output, "001.bin"))).entries,
            [[2], [3]]
        );
        const manifest = createPoolManifest({
            options,
            chunkCount: 2,
            workerCount: 2,
            shards: assembled.shards,
        });
        assert.equal(manifest.shards[0].attempts, 2);
        assert.equal(manifest.shards[1].attempts, 8);
    } finally {
        rmSync(output, { recursive: true, force: true });
    }
});

test("4x4 池生成器：重复补齐超过 chunkSize*20 时熔断", async () => {
    const output = temporaryOutput();
    let replacementCalls = 0;
    try {
        await assert.rejects(
            () => assembleGeneratedShards({
                options: {
                    poolSize: 2,
                    chunkSize: 2,
                    taskSize: 2,
                    workers: 1,
                    seed: 1,
                    output,
                },
                tasks: [{ taskId: 0, chunkIndex: 0, count: 2, offset: 0 }],
                taskIdsByChunk: [[0]],
                chunkCount: 1,
                runners: [{
                    async run() {
                        replacementCalls++;
                        return {
                            entries: [[0]],
                            attempts: 1,
                            generationMs: 1,
                            peakRssBytes: 1,
                        };
                    },
                }],
                generated: [{
                    entries: [[0], [0]],
                    attempts: 1,
                    generationMs: 1,
                    peakRssBytes: 1,
                }],
            }),
            /连续补条目失败/
        );
        assert.equal(replacementCalls, 40);
    } finally {
        rmSync(output, { recursive: true, force: true });
    }
});

test("4x4 池生成器：seed 只接受 uint32 且 worker 种子可复现", () => {
    assert.throws(() => parseArgs(["--seed", "-1"]), /uint32/);
    assert.throws(() => parseArgs(["--seed", "4294967296"]), /uint32/);
    assert.equal(parseArgs(["--seed", "4294967295"]).seed, 4294967295);
    assert.equal(parseArgs(["--seed", "20261201"]).seed, 20261201);
    assert.ok(parseArgs([]).seed >= 0);
    assert.ok(parseArgs([]).seed < 2 ** 32);
});

test("4x4 池生成器：构造中途失败会终止此前创建的 worker", async () => {
    const terminated = [];
    await assert.rejects(
        () => startWorkerRunners(
            { workerCount: 3, seed: 1, taskTimeoutMs: 120000 },
            (workerIndex) => {
                if (workerIndex === 2) throw new Error("构造失败");
                return {
                    async terminate() {
                        terminated.push(workerIndex);
                    },
                };
            }
        ),
        /构造失败/
    );
    assert.deepEqual(terminated, [0, 1]);
});

test("4x4 池生成器：单任务超时会终止对应 worker", async () => {
    const fakeWorker = new EventEmitter();
    let terminated = false;
    fakeWorker.postMessage = () => {};
    fakeWorker.terminate = async () => {
        terminated = true;
        fakeWorker.emit("exit", 1);
    };
    const runner = new WorkerRunner(0, 1, {
        taskTimeoutMs: 20,
        workerFactory: () => fakeWorker,
    });
    queueMicrotask(() => {
        fakeWorker.emit("message", {
            type: "ready",
            workerIndex: 0,
            initCount: 1,
            initMs: 0,
            seed: 1,
        });
    });

    await assert.rejects(
        () => runner.run({ chunkIndex: 0, count: 1 }),
        /任务超时/
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(terminated, true);
});
