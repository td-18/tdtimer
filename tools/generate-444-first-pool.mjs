#!/usr/bin/env node

// 生成 4x4 首把兜底池：200 条三阶段随机状态打乱，单分片。
// 用法：node tools/generate-444-first-pool.mjs [--count 200] [--seed 20261208] [--output <dir>]

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { MOVE_NAMES, moveNamesFingerprint } from "../src/scramble/wca/puzzles/444/alphabet.js";
import { encodeScrambleShard } from "../src/scramble/wca/puzzles/444/pool-format.js";
import {
    initFourByFourSolver,
    generateFourByFourScramble,
} from "../src/scramble/wca/puzzles/444/three-phase-solver.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";
import { validateScramble } from "../src/scramble/wca/rules.js";

const DEFAULT_COUNT = 200;
const DEFAULT_SEED = 20261208;
const DEFAULT_OUTPUT = "data/scramble-pools/444-first";
const DATA_MODULE = "src/scramble/wca/puzzles/444/first-pool-data.js";
const MOVE_INDEX = new Map(MOVE_NAMES.map((name, index) => [name, index]));

function mulberry32(seed) {
    let state = seed >>> 0;
    return function random() {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function parseArgs(argv) {
    const options = {
        count: DEFAULT_COUNT,
        seed: DEFAULT_SEED,
        output: DEFAULT_OUTPUT,
    };
    for (let index = 0; index < argv.length; index++) {
        const key = argv[index];
        const value = argv[++index];
        if (value === undefined) throw new Error(`${key} 缺少参数值`);
        if (key === "--count") options.count = Number(value);
        else if (key === "--seed") options.seed = Number(value);
        else if (key === "--output") options.output = value;
        else throw new Error(`未知参数: ${key}`);
    }
    if (!Number.isInteger(options.count) || options.count < 1) {
        throw new Error("--count 必须是正整数");
    }
    if (!Number.isInteger(options.seed) || options.seed < 0 || options.seed >= 2 ** 32) {
        throw new Error("--seed 必须在 uint32 范围 0..4294967295");
    }
    return options;
}

function toMoveIndices(alg) {
    return alg.split(/\s+/).filter(Boolean).map((token) => {
        const move = MOVE_INDEX.get(token);
        if (move === undefined) throw new Error(`求解器输出了未知动作: ${token}`);
        return move;
    });
}

function assertScramble(alg) {
    const rule = validateScramble("444", alg);
    if (!rule.ok) {
        throw new Error(`规则校验失败：${rule.errors.map((error) => error.message).join("; ")}`);
    }
    const verified = verifyScramble(alg);
    if (!verified.ok) {
        throw new Error(`独立模型校验失败：${(verified.errors || []).join("; ")}`);
    }
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    const outputDir = path.resolve(options.output);

    // vendor 在首次调用时用 Math.random / crypto.getRandomValues 给 ISAAC 取种；
    // 必须先替换再初始化，否则同 seed 不可复现。
    const deterministicRandom = mulberry32(options.seed);
    Math.random = deterministicRandom;
    if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
        globalThis.crypto.getRandomValues = (array) => {
            for (let index = 0; index < array.length; index++) {
                const maximum = 2 ** (array.BYTES_PER_ELEMENT * 8);
                array[index] = Math.floor(deterministicRandom() * maximum);
            }
            return array;
        };
    }
    initFourByFourSolver();

    const entries = [];
    const seen = new Set();
    let attempts = 0;
    const maxAttempts = Math.max(options.count * 20, 200);

    while (entries.length < options.count && attempts < maxAttempts) {
        attempts++;
        const alg = String(generateFourByFourScramble() || "")
            .trim()
            .replace(/\s+/g, " ");
        if (!alg || seen.has(alg)) continue;
        assertScramble(alg);
        entries.push(toMoveIndices(alg));
        seen.add(alg);
    }

    if (entries.length !== options.count) {
        throw new Error(
            `只生成 ${entries.length}/${options.count} 条不重复打乱（尝试 ${attempts} 次）`
        );
    }

    const bytes = encodeScrambleShard(entries, 0);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const manifest = {
        version: 1,
        poolSize: options.count,
        chunkSize: options.count,
        chunkCount: 1,
        generatedAt: new Date().toISOString(),
        source: "TDtimer 4x4 three-phase first-scramble fallback",
        personalUseOnly: true,
        warning: "四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。",
        alphabetHash: moveNamesFingerprint(),
        generatorVersion: "tdtimer-444-first-pool-v1",
        nodeVersion: process.version,
        seed: options.seed,
        moveCount: MOVE_NAMES.length,
        shards: [
            {
                file: "000.bin",
                chunkIndex: 0,
                count: entries.length,
                bytes: bytes.length,
                sha256,
                attempts,
            },
        ],
    };

    mkdirSync(outputDir, { recursive: true });
    writeFileSync(path.join(outputDir, "000.bin"), bytes);
    writeFileSync(path.join(outputDir, "manifest.json"), JSON.stringify(manifest));

    // 运行时直接 import 这段数据，避免首把再去 worker 里发 manifest / 分片请求。
    const dataModulePath = path.resolve(DATA_MODULE);
    mkdirSync(path.dirname(dataModulePath), { recursive: true });
    writeFileSync(
        dataModulePath,
        [
            "// 由 tools/generate-444-first-pool.mjs 生成，请勿手改。",
            "// TD44 v1 单分片，base64 内嵌；运行时由 first-pool.js 解码。",
            "",
            `export const FIRST_POOL_COUNT = ${entries.length};`,
            `export const FIRST_POOL_SHA256 = "${sha256}";`,
            `export const FIRST_POOL_BASE64 = "${Buffer.from(bytes).toString("base64")}";`,
            "",
        ].join("\n")
    );

    console.log(`已生成 ${entries.length} 条首把兜底池：${outputDir}`);
    console.log(`运行时数据模块：${dataModulePath}`);
    console.log(`分片 ${bytes.length} B，尝试 ${attempts} 次，seed ${options.seed}`);
}

main();
