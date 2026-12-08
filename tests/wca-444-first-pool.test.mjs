// 4x4 首把兜底池的数据测试：manifest 自洽、分片完整、200 条全部合法且唯一。

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { MOVE_NAMES, moveNamesFingerprint } from "../src/scramble/wca/puzzles/444/alphabet.js";
import {
    createFirstScramblePool,
    FIRST_POOL_SIZE,
} from "../src/scramble/wca/puzzles/444/first-pool.js";
import {
    FIRST_POOL_BASE64,
    FIRST_POOL_COUNT,
    FIRST_POOL_SHA256,
} from "../src/scramble/wca/puzzles/444/first-pool-data.js";
import { decodeScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";
import { validateScramble } from "../src/scramble/wca/rules.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POOL_DIR = "data/scramble-pools/444-first";
const manifest = JSON.parse(readFileSync(path.join(repoRoot, POOL_DIR, "manifest.json"), "utf8"));

function formatEntry(entry) {
    return entry.map((move) => MOVE_NAMES[move]).join(" ");
}

test("首把池 manifest 是 200 条 / 单分片", () => {
    assert.equal(manifest.version, 1);
    assert.equal(manifest.poolSize, 200);
    assert.equal(manifest.chunkSize, 200);
    assert.equal(manifest.chunkCount, 1);
    assert.equal(manifest.personalUseOnly, true);
    assert.equal(manifest.alphabetHash, moveNamesFingerprint());
    assert.equal(manifest.shards.length, 1);

    const shard = manifest.shards[0];
    assert.equal(shard.chunkIndex, 0);
    assert.equal(shard.file, "000.bin");
    assert.equal(shard.count, 200);
    assert.ok(Number.isInteger(shard.bytes) && shard.bytes > 0);
    assert.match(shard.sha256, /^[0-9a-f]{64}$/);
});

test("首把池分片大小与 SHA-256 和 manifest 一致", () => {
    const bytes = readFileSync(path.join(repoRoot, POOL_DIR, manifest.shards[0].file));
    assert.equal(bytes.length, manifest.shards[0].bytes);
    const digest = createHash("sha256").update(bytes).digest("hex");
    assert.equal(digest, manifest.shards[0].sha256);
});

test("运行时内嵌数据与二进制分片一致", () => {
    const bytes = readFileSync(path.join(repoRoot, POOL_DIR, manifest.shards[0].file));
    const embedded = Buffer.from(FIRST_POOL_BASE64, "base64");
    assert.equal(FIRST_POOL_COUNT, 200);
    assert.deepEqual(embedded, bytes);
    assert.equal(FIRST_POOL_SHA256, manifest.shards[0].sha256);
    assert.equal(createHash("sha256").update(embedded).digest("hex"), FIRST_POOL_SHA256);
});

test("首把池客户端返回池内合法打乱", async () => {
    const bytes = readFileSync(path.join(repoRoot, POOL_DIR, manifest.shards[0].file));
    const parsed = decodeScrambleShard(bytes, 0);
    const pool = new Set(parsed.entries.map(formatEntry));

    const client = createFirstScramblePool();
    assert.equal(client.size, FIRST_POOL_SIZE);
    assert.equal(client.size, 200);
    for (let index = 0; index < 20; index++) {
        const text = await client.next();
        assert.ok(pool.has(text), `首把池返回了池外打乱：${text}`);
        assert.equal(validateScramble("444", text).ok, true);
        assert.equal(verifyScramble(text).ok, true);
    }
});

test("首把池 200 条打乱全部通过结构校验与独立模型校验", () => {
    const bytes = readFileSync(path.join(repoRoot, POOL_DIR, manifest.shards[0].file));
    const parsed = decodeScrambleShard(bytes, 0);
    assert.equal(parsed.entries.length, 200);

    const seen = new Set();
    for (const entry of parsed.entries) {
        const alg = formatEntry(entry);
        assert.ok(alg, "首把池存在空打乱");
        assert.ok(!seen.has(alg), `首把池存在重复打乱：${alg}`);
        seen.add(alg);

        const rule = validateScramble("444", alg);
        assert.equal(rule.ok, true, `规则校验失败：${rule.errors.map((error) => error.message).join("; ")}`);
        const verified = verifyScramble(alg);
        assert.equal(verified.ok, true, `独立模型校验失败：${(verified.errors || []).join("; ")}`);
    }
});
