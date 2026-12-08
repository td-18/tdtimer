// 发布校验：读取仓库内真实 4x4 打乱池，确认发布所需的全部静态数据完整。
// 该测试会解码 10,000 条并计算 10 个 SHA-256，通常需要数秒。
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { moveNamesFingerprint } from "../src/scramble/wca/puzzles/444/alphabet.js";
import { createFourByFourPool } from "../src/scramble/wca/puzzles/444/pool.js";
import { decodeScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const POOL_DIR = path.join(ROOT, "data/scramble-pools/444");
const MISSING_POOL_MESSAGE =
    "4x4 打乱池未提交或文件缺失；请运行 node tools/generate-444-pool.mjs 生成后再测试";

test("4x4 真实发布池：全部分片、SHA-256、条目和全局唯一性", { timeout: 60000 }, () => {
    const manifestPath = path.join(POOL_DIR, "manifest.json");
    assert.equal(existsSync(manifestPath), true, `${MISSING_POOL_MESSAGE}: ${manifestPath}`);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

    assert.equal(manifest.version, 1);
    assert.equal(manifest.poolSize, 10000);
    assert.equal(manifest.chunkCount, 10);
    assert.equal(manifest.chunkCount, manifest.shards.length);
    assert.equal(manifest.poolSize, manifest.chunkCount * manifest.chunkSize);
    assert.equal(
        manifest.alphabetHash,
        moveNamesFingerprint(),
        "manifest.alphabetHash 必须与当前动作字母表指纹一致"
    );

    const seen = new Set();
    let total = 0;
    for (const shard of manifest.shards) {
        const filePath = path.join(POOL_DIR, shard.file);
        assert.equal(
            existsSync(filePath),
            true,
            `${MISSING_POOL_MESSAGE}: ${shard.file}`
        );
        const bytes = readFileSync(filePath);
        const digest = createHash("sha256").update(bytes).digest("hex");
        assert.equal(digest, shard.sha256, `${shard.file} SHA-256 与 manifest 不一致`);

        const decoded = decodeScrambleShard(bytes);
        assert.equal(decoded.chunkIndex, shard.chunkIndex, `${shard.file} 块序号不一致`);
        assert.equal(decoded.entries.length, shard.count, `${shard.file} 条目数不一致`);
        assert.equal(decoded.entries.length, manifest.chunkSize, `${shard.file} 非完整分片`);

        for (const entry of decoded.entries) {
            assert.ok(entry.length > 0, `${shard.file} 含空打乱`);
            assert.ok(
                entry.every((move) => Number.isInteger(move) && move >= 0 && move < 36),
                `${shard.file} 含非法动作下标`
            );
            const key = entry.join(",");
            assert.equal(seen.has(key), false, `${shard.file} 出现全局重复打乱`);
            seen.add(key);
        }
        total += decoded.entries.length;
    }

    assert.equal(total, manifest.poolSize, "分片总条目数与 manifest.poolSize 不一致");
    assert.equal(seen.size, manifest.poolSize, "整池必须没有重复打乱");
});

test("4x4 真实发布池：加载三片时不产生 alphabetHash 告警", async () => {
    const manifest = JSON.parse(readFileSync(path.join(POOL_DIR, "manifest.json"), "utf8"));
    const indexes = [0, 5000, 9999];
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));
    try {
        const pool = createFourByFourPool({
            withoutReplacement: false,
            randomIndex: () => indexes.shift(),
            loadManifest: async () => manifest,
            loadShard: async (chunkIndex) =>
                readFileSync(path.join(POOL_DIR, manifest.shards[chunkIndex].file)),
        });
        await pool.next();
        await pool.next();
        await pool.next();
    } finally {
        console.warn = originalWarn;
    }
    assert.equal(
        warnings.filter((message) => message.includes("alphabetHash")).length,
        0
    );
});

test("4x4 发布校验：--sample 超过总数时明确报错", { timeout: 10000 }, () => {
    const result = spawnSync(
        process.execPath,
        ["tools/verify-444-pool.mjs", "--sample", "10001"],
        {
            cwd: ROOT,
            encoding: "utf8",
            timeout: 8000,
        }
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /--sample 10001 超过池总数 10000/);
});
