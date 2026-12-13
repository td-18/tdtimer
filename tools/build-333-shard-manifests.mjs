#!/usr/bin/env node

// 生成参考三表的分片清单 data/333-reference-pdb/shards.json（阶段 B）。
//
// 只读现有的三个 .bin，不复制数据：清单按固定字节区间记录每片的偏移、字节数和
// SHA-256。浏览器端用 HTTP Range 读取单片，Node 工具按偏移读同一文件。
//
// 用法：
//   node tools/build-333-shard-manifests.mjs
//   node tools/build-333-shard-manifests.mjs --shard-size 2097152
//   node tools/build-333-shard-manifests.mjs --check   # 只校验现有清单，不写文件
//   node tools/build-333-shard-manifests.mjs --data-dir data/333-joint-pdb --kind joint-pdb-ranges

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.resolve(argValue("--data-dir") || path.join(repoRoot, "data/333-reference-pdb"));
const manifestPath = path.join(dataDir, "manifest.json");
const shardsPath = path.join(dataDir, "shards.json");
const shardSize = Number(argValue("--shard-size") || 1_048_576);
const kind = argValue("--kind") || "reference-pdb-ranges";
const checkOnly = args.includes("--check");

if (!Number.isInteger(shardSize) || shardSize <= 0) {
    throw new RangeError("--shard-size 必须是正整数");
}

function sha256(bytes) {
    return createHash("sha256").update(bytes).digest("hex");
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
if (manifest.version !== 1 || manifest.encoding !== "distance-bytes") {
    throw new RangeError("参考三表 manifest 版本或编码不符");
}
if (!Array.isArray(manifest.tables)) throw new RangeError("参考三表 manifest 缺少 tables");

const tables = [];
let totalBytes = 0;
for (const row of manifest.tables) {
    const filePath = path.join(dataDir, row.file);
    const bytes = await readFile(filePath);
    if (bytes.length !== row.bytes) {
        throw new RangeError(`${row.file} 长度 ${bytes.length} 与 manifest ${row.bytes} 不符`);
    }
    const digest = sha256(bytes);
    if (digest !== row.sha256) throw new RangeError(`${row.file} 整体 SHA-256 不符`);

    const shards = [];
    for (let offset = 0, index = 0; offset < bytes.length; offset += shardSize, index++) {
        const end = Math.min(offset + shardSize, bytes.length);
        const slice = bytes.subarray(offset, end);
        shards.push({
            index,
            offset,
            bytes: slice.length,
            sha256: sha256(slice),
        });
    }
    tables.push({
        name: row.name,
        file: row.file,
        stateCount: row.stateCount,
        bytes: row.bytes,
        sha256: row.sha256,
        shards,
    });
    totalBytes += row.bytes;
}

const next = {
    version: 1,
    kind,
    encoding: "distance-bytes",
    shardSize,
    totalBytes,
    tables,
};

if (checkOnly) {
    const current = JSON.parse(await readFile(shardsPath, "utf8"));
    const comparable = (value) => JSON.stringify({
        version: value.version,
        kind: value.kind,
        encoding: value.encoding,
        shardSize: value.shardSize,
        totalBytes: value.totalBytes,
        tables: value.tables,
    });
    if (comparable(current) !== comparable(next)) {
        throw new Error("shards.json 与数据文件不一致，请重新生成");
    }
    process.stdout.write(`shards.json 校验通过：${tables.length} 张表 / ${tables.reduce((sum, table) => sum + table.shards.length, 0)} 片\n`);
} else {
    await writeFile(shardsPath, `${JSON.stringify(next, null, 2)}\n`);
    process.stdout.write(
        `写入 ${path.relative(repoRoot, shardsPath)}：${tables.length} 张表 / `
        + `${tables.reduce((sum, table) => sum + table.shards.length, 0)} 片 / `
        + `${(totalBytes / 2 ** 20).toFixed(1)} MiB / 单片 ${(shardSize / 2 ** 10).toFixed(0)} KiB\n`,
    );
}
