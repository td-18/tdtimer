// @guard-registry
// 守卫：数据台账与磁盘数据文件双向一致。
// 1) data/scramble-pools/444*/manifest.json 与 *.bin 分片：声明、文件、大小、SHA-256。
// 2) data/cuberoot/lsll.js 的 families[] 与 data/cuberoot/lsll-one-step/*.js：文件集合双向一致。
// 内容级校验仍由 tools/verify-444-pool.mjs 与 tests/lsll-data.test.mjs 负责，
// 这里只保证“台账改了、文件没跟上”这类漂移会在测试期直接失败。

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POOLS = [
    { label: "444", dir: "data/scramble-pools/444" },
    { label: "444-first", dir: "data/scramble-pools/444-first" },
];
const LSLL_DATA = "data/cuberoot/lsll.js";
const LSLL_DIR = "data/cuberoot/lsll-one-step";

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function listFileNames(relDir, suffix) {
    return readdirSync(path.join(repoRoot, relDir), { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(suffix))
        .map((entry) => entry.name)
        .sort();
}

for (const { label, dir } of POOLS) {
    const manifestPath = `${dir}/manifest.json`;
    const manifest = JSON.parse(readRepoFile(manifestPath));

    test(`${label} manifest 元数据自洽`, () => {
        assert.equal(manifest.version, 1, "manifest.version 必须为 1");
        for (const key of ["poolSize", "chunkSize", "chunkCount"]) {
            assert.ok(
                Number.isInteger(manifest[key]) && manifest[key] > 0,
                `manifest.${key} 必须是正整数`
            );
        }
        assert.equal(
            manifest.poolSize,
            manifest.chunkCount * manifest.chunkSize,
            "manifest.poolSize 必须等于 chunkCount * chunkSize"
        );
        assert.ok(Array.isArray(manifest.shards), "manifest.shards 必须是数组");
        assert.equal(
            manifest.shards.length,
            manifest.chunkCount,
            "manifest.shards 数量必须等于 chunkCount"
        );

        const seenFiles = new Set();
        let declaredTotal = 0;
        manifest.shards.forEach((shard, index) => {
            assert.ok(shard && typeof shard === "object", `manifest 缺少第 ${index} 个分片`);
            assert.equal(shard.chunkIndex, index, `第 ${index} 个分片的 chunkIndex 必须等于下标`);
            assert.equal(
                shard.file,
                path.posix.basename(String(shard.file)),
                `分片文件名不能带目录：${shard.file}`
            );
            assert.ok(!seenFiles.has(shard.file), `manifest 重复声明分片：${shard.file}`);
            seenFiles.add(shard.file);
            assert.ok(
                Number.isInteger(shard.count) && shard.count > 0 && shard.count <= manifest.chunkSize,
                `${shard.file} 的 count 必须在 1..chunkSize 之间`
            );
            assert.ok(Number.isInteger(shard.bytes) && shard.bytes > 0, `${shard.file} 缺少 bytes`);
            assert.match(String(shard.sha256), /^[0-9a-f]{64}$/, `${shard.file} 缺少合法的 sha256`);
            declaredTotal += shard.count;
        });
        assert.equal(declaredTotal, manifest.poolSize, "各分片 count 之和必须等于 poolSize");
    });

    test(`${label} manifest 与磁盘分片双向一致`, () => {
        const declared = manifest.shards.map((shard) => shard.file).sort();
        const actual = listFileNames(dir, ".bin");

        for (const file of declared) {
            assert.ok(actual.includes(file), `${manifestPath} 声明了不存在的分片：${file}`);
        }
        for (const file of actual) {
            assert.ok(declared.includes(file), `${dir} 存在未登记分片：${file}`);
        }
    });

    test(`${label} 分片大小与 SHA-256 和 manifest 一致`, () => {
        for (const shard of manifest.shards) {
            const bytes = readFileSync(path.join(repoRoot, dir, shard.file));
            assert.equal(
                bytes.length,
                shard.bytes,
                `${shard.file} 实际 ${bytes.length} bytes，manifest 记录 ${shard.bytes}`
            );
            const digest = createHash("sha256").update(bytes).digest("hex");
            assert.equal(digest, shard.sha256, `${shard.file} 的 SHA-256 与 manifest 不一致`);
        }
    });
}

test("LSLL families 与一步文件双向一致", () => {
    const sandbox = { window: {} };
    vm.runInNewContext(readRepoFile(LSLL_DATA), sandbox);
    const db = sandbox.window.LSLLDB;
    assert.ok(db && Array.isArray(db.families), `${LSLL_DATA} 缺少 families 数组`);

    const declared = db.families
        .map((family) => String(family.file || "").split("/").pop())
        .sort();
    const actual = listFileNames(LSLL_DIR, ".js");

    assert.equal(
        new Set(declared).size,
        declared.length,
        `${LSLL_DATA} 的 families 重复声明了同一个文件`
    );
    assert.ok(declared.length > 0, `${LSLL_DATA} 的 families 为空`);
    for (const file of declared) {
        assert.ok(file && actual.includes(file), `${LSLL_DATA} 声明了不存在的一步文件：${file}`);
    }
    for (const file of actual) {
        assert.ok(declared.includes(file), `${LSLL_DIR} 存在未登记到 families 的文件：${file}`);
    }
});
