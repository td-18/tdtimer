#!/usr/bin/env node
// 用 cs0x7f/cubeopt-wasm（MIT）离线生成本地 Opt 剪枝表与 small-memory 快照。
//
// 用法：
//   node tools/generate-333-native-opt.mjs [--variant 1|2|3|4|5|all|budget] [--out data/333-native-opt]
//
// - all（默认）：Opt1 + Opt2（与 npm run data:prepare 一致）
// - budget：Opt1–Opt5（当前站内容量上限；.dat 仍不入库）
//
// 需要网络以下载固定提交的 .mjs/.wasm（默认 1733d1f1…）。生成后写入
// data/333-native-opt/optN/{h48prun*.dat,small-memory.bin,manifest.json}。
// Opt2+ 的 .dat 体积大，默认不入库（.gitignore 已忽略）。

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const PIN = "1733d1f1ca0e7e7d9860d2b70662336ab4e6ff41";
const BASE = `https://raw.githubusercontent.com/cs0x7f/cubeopt-wasm/${PIN}`;
const BUDGET_MAX = 5;

const VARIANTS = {
    1: {
        id: 1,
        tableName: "h48prun01.dat",
        tableBytes: 30_401_280,
        smallBytes: 816_856,
        xor: 0x780e1cba,
    },
    2: {
        id: 2,
        tableName: "h48prun31h2.dat",
        tableBytes: 121_605_120,
        smallBytes: 816_952,
        xor: 0xb3cd3a38,
    },
    3: {
        id: 3,
        tableName: "h48prun31h3.dat",
        tableBytes: 243_210_240,
        smallBytes: 888_224,
        xor: 0x8185c3b4,
    },
    4: {
        id: 4,
        tableName: "h48prun31h4.dat",
        tableBytes: 486_420_480,
        smallBytes: 888_224,
        xor: 0xe03723c6,
    },
    5: {
        id: 5,
        tableName: "h48prun31h5.dat",
        tableBytes: 972_840_960,
        smallBytes: 888_224,
        xor: 0x456aa3c7,
    },
};

function parseArgs(argv) {
    let variant = "all";
    let out = join(ROOT, "data", "333-native-opt");
    let cache = join(ROOT, ".tmp", "cubeopt-wasm");
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--variant") variant = argv[++i];
        else if (argv[i] === "--out") out = resolve(argv[++i]);
        else if (argv[i] === "--cache") cache = resolve(argv[++i]);
    }
    let ids;
    if (variant === "all") ids = [1, 2];
    else if (variant === "budget") ids = [1, 2, 3, 4, 5];
    else ids = [Number(variant)];
    if (ids.some((id) => !VARIANTS[id])) {
        console.error("variant must be 1..5, all, or budget");
        process.exit(2);
    }
    return { ids, out, cache };
}

async function ensureUpstream(cache, id) {
    mkdirSync(cache, { recursive: true });
    for (const name of [`cube48opt${id}.mjs`, `cube48opt${id}.wasm`]) {
        const dest = join(cache, name);
        if (existsSync(dest)) continue;
        const url = `${BASE}/${name}`;
        console.log("download", url);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
        writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
    }
    return join(cache, `cube48opt${id}.mjs`);
}

function sha256(buf) {
    return createHash("sha256").update(buf).digest("hex");
}

async function generateOne(id, outRoot, cache) {
    const meta = VARIANTS[id];
    const modulePath = await ensureUpstream(cache, id);
    const threads = Math.max(1, Math.min(4, Number(process.env.CUBEOPT_THREADS) || 2));
    console.log(`Opt${id}: generate with ${threads} threads…`);
    const createModule = (await import(pathToFileURL(modulePath).href)).default;
    const Module = await createModule({
        print: (text) => console.log("[wasm]", text),
        printErr: (text) => console.error("[wasm-err]", text),
        locateFile: (file) => join(cache, file),
    });
    const tableBytes = Number(Module.get_table_size());
    if (tableBytes !== meta.tableBytes) {
        throw new Error(`unexpected table size ${tableBytes} (expected ${meta.tableBytes})`);
    }
    const status = Module.init(threads, threads);
    if (status !== 0) throw new Error(`init failed: ${status}`);

    const base = Number(Module._get_mem_ptr());
    if (base !== meta.smallBytes) {
        throw new Error(`unexpected small-memory size ${base} (expected ${meta.smallBytes})`);
    }
    const table = Buffer.from(Module.HEAPU8.buffer, Module.HEAPU8.byteOffset + base, meta.tableBytes);
    const words = new Uint32Array(table.buffer, table.byteOffset, table.length / 4);
    let xor = 0;
    for (let i = 0; i < words.length; i++) xor ^= words[i];
    xor >>>= 0;
    if (xor !== meta.xor) {
        throw new Error(`checksum 0x${xor.toString(16)} != 0x${meta.xor.toString(16)}`);
    }
    const small = Buffer.from(Module.HEAPU8.buffer, Module.HEAPU8.byteOffset, meta.smallBytes);

    const dir = join(outRoot, `opt${id}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, meta.tableName), table);
    writeFileSync(join(dir, "small-memory.bin"), small);
    const manifest = {
        version: 1,
        variant: id,
        encoding: "cube48opt-h48-2bit",
        source: `cs0x7f/cubeopt-wasm@${PIN}`,
        license: "MIT (Copyright (c) 2026 Chen Shuang)",
        table: {
            file: meta.tableName,
            bytes: meta.tableBytes,
            sha256: sha256(table),
            xorChecksum: `0x${meta.xor.toString(16)}`,
        },
        smallMemory: {
            file: "small-memory.bin",
            bytes: meta.smallBytes,
            sha256: sha256(small),
        },
        notes: id <= 2
            ? "Generated offline via WASM init; optional experimental solver bound only."
            : `Generated offline via WASM init; capacity budget includes Opt${BUDGET_MAX}; .dat stays local / untracked.`,
        generatedAt: new Date().toISOString(),
    };
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    console.log(JSON.stringify(manifest, null, 2));
}

const args = parseArgs(process.argv.slice(2));
for (const id of args.ids) {
    await generateOne(id, args.out, args.cache);
}
