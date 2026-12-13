#!/usr/bin/env node

// 生成对称角表的分片配套数据（阶段 B 补齐）：
//   data/333-symmetry-pdb/corner.ranks.bin  每 256 bit 块的前缀置位数（Uint32 LE）
//   data/333-symmetry-pdb/shards.json       位图与距离文件的 1 MiB 字节区间与每片 SHA-256
//
// 位图共 88,179,840 状态，整表 10.5 MiB；分片后查询不再要求整表常驻。
// rank 前缀是位图的派生物，单独落盘避免分片模式下扫描全量位图。
//
// 用法：
//   node tools/build-333-symmetry-shards.mjs
//   node tools/build-333-symmetry-shards.mjs --shard-size 2097152
//   node tools/build-333-symmetry-shards.mjs --check   # 只校验，不写文件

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
const dataDir = path.resolve(argValue("--data-dir") || path.join(repoRoot, "data/333-symmetry-pdb"));
const shardSize = Number(argValue("--shard-size") || 1_048_576);
const checkOnly = args.includes("--check");
const BLOCK_BITS = 256;
const BLOCK_BYTES = BLOCK_BITS / 8;

if (!Number.isInteger(shardSize) || shardSize <= 0) {
    throw new RangeError("--shard-size 必须是正整数");
}

function sha256(bytes) {
    return createHash("sha256").update(bytes).digest("hex");
}

function popcount8(value) {
    let count = 0;
    while (value) {
        count += value & 1;
        value >>= 1;
    }
    return count;
}

const POPCOUNT8 = Uint8Array.from({ length: 256 }, (_, value) => popcount8(value));

const manifest = JSON.parse(await readFile(path.join(dataDir, "manifest.json"), "utf8"));
if (manifest.kind !== "symmetry-corner-pdb" || manifest.version !== 1) {
    throw new RangeError("对称角表 manifest 版本或类型不符");
}

const files = {};
for (const kind of ["bitset", "distances"]) {
    const info = manifest.files?.[kind];
    if (!info || typeof info.file !== "string") throw new RangeError(`manifest 缺少 ${kind} 文件条目`);
    const bytes = await readFile(path.join(dataDir, info.file));
    if (bytes.length !== info.bytes) {
        throw new RangeError(`${kind} 长度 ${bytes.length} 与 manifest ${info.bytes} 不符`);
    }
    if (sha256(bytes) !== info.sha256) throw new RangeError(`${kind} SHA-256 不符`);
    files[kind] = { info, bytes };
}

const bits = files.bitset.bytes;
const blockCount = Math.ceil(manifest.stateCount / BLOCK_BITS);
const ranks = Buffer.alloc((blockCount + 1) * 4);
let total = 0;
for (let block = 0; block < blockCount; block++) {
    ranks.writeUInt32LE(total, block * 4);
    const start = block * BLOCK_BYTES;
    const end = Math.min(start + BLOCK_BYTES, bits.length);
    for (let offset = start; offset < end; offset++) total += POPCOUNT8[bits[offset]];
}
ranks.writeUInt32LE(total, blockCount * 4);
if (total !== manifest.orbitCount) {
    throw new RangeError(`rank 前缀总数 ${total} 与 manifest orbitCount ${manifest.orbitCount} 不符`);
}

function shardTable(kind, bytes) {
    const shards = [];
    for (let offset = 0, index = 0; offset < bytes.length; offset += shardSize, index++) {
        const slice = bytes.subarray(offset, Math.min(offset + shardSize, bytes.length));
        shards.push({ index, offset, bytes: slice.length, sha256: sha256(slice) });
    }
    return {
        name: kind,
        file: files[kind].info.file,
        bytes: bytes.length,
        bytesPerState: 1,
        sha256: files[kind].info.sha256,
        shards,
    };
}

const next = {
    version: 1,
    kind: "symmetry-corner-ranges",
    encoding: "byte-range",
    shardSize,
    totalBytes: bits.length + files.distances.bytes.length,
    ranks: {
        file: "corner.ranks.bin",
        entries: blockCount + 1,
        bytes: ranks.length,
        sha256: sha256(ranks),
        blockBits: BLOCK_BITS,
    },
    tables: [
        shardTable("bitset", bits),
        shardTable("distances", files.distances.bytes),
    ],
};

const shardsPath = path.join(dataDir, "shards.json");
const ranksPath = path.join(dataDir, "corner.ranks.bin");

if (checkOnly) {
    const current = JSON.parse(await readFile(shardsPath, "utf8"));
    const existingRanks = await readFile(ranksPath);
    if (!existingRanks.equals(ranks)) throw new Error("corner.ranks.bin 与位图不一致，请重新生成");
    const comparable = (value) => JSON.stringify(value);
    if (comparable(current) !== comparable(next)) {
        throw new Error("shards.json 与数据文件不一致，请重新生成");
    }
    process.stdout.write(`对称角表分片校验通过：${next.tables.length} 张表 / ${blockCount + 1} 个 rank 前缀\n`);
} else {
    await writeFile(ranksPath, ranks);
    await writeFile(shardsPath, `${JSON.stringify(next, null, 2)}\n`);
    process.stdout.write(
        `写入 ${path.relative(repoRoot, shardsPath)}：${next.tables.length} 张表 / `
        + `${next.tables.reduce((sum, table) => sum + table.shards.length, 0)} 片 / `
        + `${(next.totalBytes / 2 ** 20).toFixed(1)} MiB；`
        + `${path.relative(repoRoot, ranksPath)} ${(ranks.length / 2 ** 20).toFixed(2)} MiB\n`,
    );
}
