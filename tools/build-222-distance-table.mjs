// 构建二阶魔方全状态 4-bit 紧凑距离表（gzip 压缩）
//
// 产物：
//   data/222-distance-table/distance.bin.gz  (3,674,160 状态 -> 1,837,080 B -> ~0.89 MiB)
//   data/222-distance-table/manifest.json    (版本、编码、字节数与 SHA-256)
//
// 用法：
//   node tools/build-222-distance-table.mjs
//   node tools/build-222-distance-table.mjs --verify

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

import { CANONICAL_STATE_COUNT } from "../src/scramble/wca/puzzles/222/cubie.js";
import { getTables, packDistanceTable, unpackDistanceTable } from "../src/scramble/wca/puzzles/222/tables.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "data", "222-distance-table");
const BIN_NAME = "distance.bin.gz";
const BIN_PATH = path.join(OUT_DIR, BIN_NAME);
const MANIFEST_PATH = path.join(OUT_DIR, "manifest.json");

function sha256(buf) {
    return crypto.createHash("sha256").update(buf).digest("hex");
}

async function main() {
    const verifyOnly = process.argv.includes("--verify");

    if (verifyOnly) {
        const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
        const compressed = await fs.readFile(BIN_PATH);
        const raw = zlib.gunzipSync(compressed);
        if (compressed.byteLength !== manifest.compressedByteLength) {
            throw new Error(`压缩体积不匹配: ${compressed.byteLength} !== ${manifest.compressedByteLength}`);
        }
        if (sha256(compressed) !== manifest.compressedSha256) {
            throw new Error("压缩文件 SHA-256 不匹配");
        }
        if (raw.byteLength !== manifest.rawByteLength) {
            throw new Error(`解压体积不匹配: ${raw.byteLength} !== ${manifest.rawByteLength}`);
        }
        if (sha256(raw) !== manifest.rawSha256) {
            throw new Error("解压数据 SHA-256 不匹配");
        }
        const unpacked = unpackDistanceTable(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
        if (unpacked.length !== CANONICAL_STATE_COUNT || unpacked[0] !== 0) {
            throw new Error("解包校验失败");
        }
        console.log(`校验通过: ${BIN_NAME} (${compressed.byteLength} B -> ${raw.byteLength} B, ${unpacked.length} states)`);
        return;
    }

    const tables = await getTables(null, { forceBuild: true });
    const raw = packDistanceTable(tables.distance);
    const compressed = zlib.gzipSync(raw, { level: 9 });

    const manifest = {
        version: 1,
        puzzle: "222",
        encoding: "nibble-le-gzip",
        stateCount: CANONICAL_STATE_COUNT,
        maxDepth: tables.maxDepth,
        rawByteLength: raw.byteLength,
        compressedByteLength: compressed.byteLength,
        rawSha256: sha256(raw),
        compressedSha256: sha256(compressed),
        file: BIN_NAME,
    };

    await fs.mkdir(OUT_DIR, { recursive: true });
    await fs.writeFile(BIN_PATH, compressed);
    await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

    console.log(
        `已生成 ${path.relative(ROOT, BIN_PATH)}: ` +
        `raw=${raw.byteLength} B, gzip=${compressed.byteLength} B, ` +
        `maxDepth=${tables.maxDepth}, bfsMs=${Math.round(tables.buildMs)}`
    );
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
