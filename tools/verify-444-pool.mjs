#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { MOVE_NAMES, moveNamesFingerprint } from "../src/scramble/wca/puzzles/444/alphabet.js";
import { decodeScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";
import { validateScramble } from "../src/scramble/wca/rules.js";

function parseArgs(argv) {
    let root = "data/scramble-pools/444";
    let sample = null;
    let requireStandard = false;

    for (let index = 0; index < argv.length; index++) {
        const item = argv[index];
        if (item === "--sample") {
            sample = Number(argv[++index]);
        } else if (item === "--require-standard") {
            requireStandard = true;
        } else if (item.startsWith("--")) {
            throw new Error(`未知参数: ${item}`);
        } else {
            root = item;
        }
    }
    if (sample !== null && (!Number.isInteger(sample) || sample < 1)) {
        throw new Error("--sample 必须是正整数");
    }
    return { root: path.resolve(root), sample, requireStandard };
}

function assertManifest(manifest, requireStandard) {
    if (manifest.version !== 1) {
        throw new Error(`不支持的 manifest version: ${manifest.version}`);
    }
    for (const key of ["poolSize", "chunkSize", "chunkCount"]) {
        if (!Number.isInteger(manifest[key]) || manifest[key] < 1) {
            throw new Error(`manifest.${key} 非法: ${manifest[key]}`);
        }
    }
    if (!Array.isArray(manifest.shards) || manifest.shards.length !== manifest.chunkCount) {
        throw new Error("manifest.shards 数量与 chunkCount 不一致");
    }

    let declaredTotal = 0;
    for (let chunkIndex = 0; chunkIndex < manifest.shards.length; chunkIndex++) {
        const shard = manifest.shards[chunkIndex];
        if (
            !shard ||
            shard.chunkIndex !== chunkIndex ||
            !Number.isInteger(shard.count) ||
            shard.count < 1 ||
            shard.count > manifest.chunkSize
        ) {
            throw new Error(`manifest 分片元数据不一致: ${chunkIndex}`);
        }
        declaredTotal += shard.count;
    }
    if (declaredTotal !== manifest.poolSize) {
        throw new Error(`manifest 分片条目和 ${declaredTotal} != poolSize ${manifest.poolSize}`);
    }

    if (requireStandard) {
        if (
            manifest.poolSize !== 10000 ||
            manifest.chunkSize !== 1000 ||
            manifest.chunkCount !== 10 ||
            manifest.personalUseOnly !== true
        ) {
            throw new Error("manifest 不是标准 10,000 条 / 10 片个人计时池");
        }
    }
    if (manifest.alphabetHash === undefined) {
        console.warn("manifest 缺少 alphabetHash，按旧版 manifest 兼容继续");
    } else if (manifest.alphabetHash !== moveNamesFingerprint()) {
        throw new Error(
            `manifest alphabetHash 不匹配: ${manifest.alphabetHash} != ${moveNamesFingerprint()}`
        );
    }
    if (manifest.seed === undefined) {
        console.warn("manifest 缺少 seed，按旧版 manifest 兼容继续");
    }
    if (manifest.generatorVersion === undefined) {
        console.warn("manifest 缺少 generatorVersion，按旧版 manifest 兼容继续");
    }
}

function sampleOrdinals(total, count) {
    if (count === null) return null;
    if (count > total) {
        throw new Error(`--sample ${count} 超过池总数 ${total}，请缩小抽样数`);
    }
    const selected = new Set();
    for (let index = 0; index < count; index++) {
        selected.add(Math.floor((index * total) / count));
    }
    return selected;
}

const options = parseArgs(process.argv.slice(2));
const manifestPath = path.join(options.root, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
assertManifest(manifest, options.requireStandard);

const selected = sampleOrdinals(manifest.poolSize, options.sample);
const startedAt = performance.now();
const seen = new Set();
let ordinal = 0;
let verified = 0;
let maxBytes = 0;

for (const shard of manifest.shards) {
    const bytes = readFileSync(path.join(options.root, shard.file));
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== shard.sha256) {
        throw new Error(`${shard.file} SHA-256 与 manifest 不一致`);
    }
    maxBytes = Math.max(maxBytes, bytes.length);

    const decoded = decodeScrambleShard(bytes);
    if (decoded.chunkIndex !== shard.chunkIndex) {
        throw new Error(`${shard.file} 块序号不匹配`);
    }
    if (decoded.entries.length !== shard.count) {
        throw new Error(`${shard.file} 条目数与 manifest 不一致`);
    }

    for (let entryIndex = 0; entryIndex < decoded.entries.length; entryIndex++, ordinal++) {
        const entry = decoded.entries[entryIndex];
        const key = entry.join(",");
        if (seen.has(key)) throw new Error(`${shard.file}:${entryIndex} 出现全局重复打乱`);
        seen.add(key);
        if (selected && !selected.has(ordinal)) continue;

        const alg = entry.map((move) => MOVE_NAMES[move]).join(" ");
        const notation = validateScramble("444", alg);
        if (!notation.ok) {
            throw new Error(`${shard.file}:${entryIndex} 记法校验失败: ${alg}`);
        }
        const result = verifyScramble(alg);
        if (!result.ok) {
            throw new Error(
                `${shard.file}:${entryIndex} 全模型校验失败: ${alg} :: ` +
                JSON.stringify(result.errors)
            );
        }
        verified++;
    }
    if (!selected || selected.has(ordinal - 1)) {
        const percentage = ((ordinal / manifest.poolSize) * 100).toFixed(0);
        console.log(`${percentage}%`);
    }
}

if (ordinal !== manifest.poolSize || seen.size !== manifest.poolSize) {
    throw new Error(`实际条目数 ${seen.size}/${ordinal}，manifest 为 ${manifest.poolSize}`);
}

const duration = (performance.now() - startedAt) / 1000;
console.log(
    `4x4 pool OK: ${manifest.poolSize} 条唯一，校验 ${verified} 条，` +
    `${manifest.chunkCount} 个分片，最大 ${maxBytes} bytes，用时 ${duration.toFixed(2)} s`
);
