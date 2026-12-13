#!/usr/bin/env node
// 用 cs0x7f/cubeopt-wasm（MIT）离线生成 Opt1 / Opt2 剪枝表与 small-memory 快照。
//
// 用法：
//   node tools/generate-333-native-opt.mjs [--variant 1|2|all] [--out data/333-native-opt]
//
// 需要网络以下载固定提交的 .mjs/.wasm（默认 1733d1f1…）。生成后写入
// data/333-native-opt/optN/{h48prun*.dat,small-memory.bin,manifest.json}。
// Opt2 的 .dat 超过 GitHub 100 MiB，入库前需 git lfs track。

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const PIN = "1733d1f1ca0e7e7d9860d2b70662336ab4e6ff41";
const BASE = `https://raw.githubusercontent.com/cs0x7f/cubeopt-wasm/${PIN}`;

const VARIANTS = {
    1: {
        id: 1,
        tableName: "h48prun01.dat",
        tableBytes: 30_401_280,
        smallBytes: 816_856,
        xor: 0x780e1cba,
        shift: 0,
    },
    2: {
        id: 2,
        tableName: "h48prun31h2.dat",
        tableBytes: 121_605_120,
        smallBytes: 816_952,
        xor: 0xb3cd3a38,
        shift: 96,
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
    const ids = variant === "all" ? [1, 2] : [Number(variant)];
    if (ids.some((id) => !VARIANTS[id])) {
        console.error("variant must be 1, 2, or all");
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
    if (Number(Module.get_table_size()) !== meta.tableBytes) {
        throw new Error(`unexpected table size ${Module.get_table_size()}`);
    }
    const status = Module.init(threads, threads);
    if (status !== 0) throw new Error(`init failed: ${status}`);

    const base = Number(Module._get_mem_ptr());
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
        notes: "Generated offline via WASM init; optional experimental solver bound only.",
        generatedAt: new Date().toISOString(),
    };
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    console.log(JSON.stringify(manifest, null, 2));
}

const args = parseArgs(process.argv.slice(2));
for (const id of args.ids) {
    await generateOne(id, args.out, args.cache);
}
