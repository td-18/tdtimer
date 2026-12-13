import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { open, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    applyMoves,
    randomCube,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import {
    cornerPermutationOrientationBoundLayer,
    cornerPermutationOrientationIndex,
} from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import {
    createShardedTable,
    parseShardManifest,
} from "../src/solver/optimal/shardedTable.js";
import {
    createShardedReferencePdbTables,
    REFERENCE_PDB_SHARD_MANIFEST_FILE,
} from "../src/solver/optimal/referencePdbShards.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";

const SHARD_DIR = fileURLToPath(new URL("../data/333-reference-pdb/", import.meta.url));

function sha256(bytes) {
    return createHash("sha256").update(bytes).digest("hex");
}

function makeSynthetic(size = 16, shardSize = 4) {
    const data = new Uint8Array(size);
    for (let index = 0; index < size; index++) data[index] = (index * 7) % 251;
    const shards = [];
    for (let offset = 0, index = 0; offset < size; offset += shardSize, index++) {
        const slice = data.subarray(offset, Math.min(offset + shardSize, size));
        shards.push({ index, offset, bytes: slice.length, sha256: sha256(slice) });
    }
    return {
        data,
        shardSize,
        manifest: {
            version: 1,
            kind: "reference-pdb-ranges",
            encoding: "distance-bytes",
            shardSize,
            totalBytes: size,
            tables: [{
                name: "synthetic",
                file: "synthetic.bin",
                stateCount: size,
                bytes: size,
                sha256: sha256(data),
                shards,
            }],
        },
    };
}

function diskLoader(calls = []) {
    return async (shard) => {
        calls.push(shard);
        const handle = await open(path.join(SHARD_DIR, shard.file), "r");
        try {
            const buffer = Buffer.alloc(shard.bytes);
            await handle.read(buffer, 0, shard.bytes, shard.offset);
            return buffer;
        } finally {
            await handle.close();
        }
    };
}

async function readByteAt(file, offset) {
    const handle = await open(path.join(SHARD_DIR, file), "r");
    try {
        const buffer = Buffer.alloc(1);
        await handle.read(buffer, 0, 1, offset);
        return buffer[0];
    } finally {
        await handle.close();
    }
}

test("分片清单校验偏移、分片数与哈希", () => {
    const { manifest } = makeSynthetic();
    const parsed = parseShardManifest(manifest);
    assert.equal(parsed.totalBytes, 16);
    assert.equal(parsed.tables[0].shards.length, 4);
    assert.equal(parsed.tables[0].shards[3].bytes, 4);

    const badOffset = structuredClone(manifest);
    badOffset.tables[0].shards[1].offset = 3;
    assert.throws(() => parseShardManifest(badOffset), /偏移/);

    const badCount = structuredClone(manifest);
    badCount.tables[0].shards.pop();
    assert.throws(() => parseShardManifest(badCount), /分片数/);

    const badHash = structuredClone(manifest);
    badHash.tables[0].shards[0].sha256 = "abc";
    assert.throws(() => parseShardManifest(badHash), /SHA-256/);

    const badTotal = structuredClone(manifest);
    badTotal.totalBytes = 1;
    assert.throws(() => parseShardManifest(badTotal), /totalBytes/);
});

test("未加载分片返回 null，加载后返回距离", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes),
    });
    assert.equal(table.get(0), null);
    const loaded = await table.loadIndex(5);
    assert.deepEqual(loaded, { ok: true, distance: data[5] });
    assert.equal(table.get(4), data[4]);
    assert.equal(table.get(7), data[7]);
    assert.equal(table.get(8), null);
    assert.equal(table.stats().shardsLoaded, 1);
});

test("同一分片的并发请求只读取一次", async () => {
    const { data, manifest } = makeSynthetic();
    let calls = 0;
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => {
            calls++;
            await new Promise((resolve) => setTimeout(resolve, 5));
            return data.subarray(shard.offset, shard.offset + shard.bytes);
        },
    });
    const results = await Promise.all([
        table.loadIndex(0),
        table.loadIndex(1),
        table.requestShard(0),
        table.loadIndex(3),
    ]);
    assert.ok(results.every((result) => result.ok));
    assert.equal(calls, 1);
    assert.equal(table.stats().verified, 1);
});

test("读取失败后删除 in-flight，允许重试", async () => {
    const { data, manifest } = makeSynthetic();
    let attempts = 0;
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => {
            attempts++;
            if (attempts === 1) throw new Error("网络中断");
            return data.subarray(shard.offset, shard.offset + shard.bytes);
        },
    });
    const first = await table.loadIndex(0);
    assert.equal(first.ok, false);
    assert.match(first.reason, /网络中断/);
    assert.equal(table.get(0), null);
    assert.match(table.failureReason(0), /网络中断/);

    const second = await table.loadIndex(0);
    assert.equal(second.ok, true);
    assert.equal(second.distance, data[0]);
    assert.equal(table.failureReason(0), null);
});

test("SHA-256 不符的分片按不可用处理", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => {
            const bytes = Uint8Array.from(data.subarray(shard.offset, shard.offset + shard.bytes));
            bytes[0] ^= 0xff;
            return bytes;
        },
    });
    const result = await table.loadIndex(0);
    assert.equal(result.ok, false);
    assert.match(result.reason, /SHA-256/);
    assert.equal(table.get(0), null);
    assert.equal(table.stats().shardsLoaded, 0);
});

test("字节预算按 LRU 驱逐，单片超预算直接不可用", async () => {
    const { data, manifest } = makeSynthetic();
    const parsed = parseShardManifest(manifest);
    const makeLoader = () => async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes);

    const table = createShardedTable(parsed.tables[0], {
        loadShard: makeLoader(),
        byteBudgetBytes: 8,
    });
    await table.loadIndex(0);
    await table.loadIndex(4);
    assert.equal(table.get(4), data[4]);
    await table.loadIndex(8);
    assert.equal(table.get(0), null, "最早的分片应被驱逐");
    assert.equal(table.get(4), data[4]);
    assert.ok(table.stats().evictions >= 1);
    assert.ok(table.stats().residentBytes <= 8);

    const tight = createShardedTable(parsed.tables[0], {
        loadShard: makeLoader(),
        byteBudgetBytes: 2,
    });
    const result = await tight.loadIndex(0);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "budget-exceeded");
    assert.equal(tight.stats().residentBytes, 0);
});

test("预载遵守预算并报告停止原因", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes),
        byteBudgetBytes: 8,
    });
    const result = await table.preload();
    assert.equal(result.requested, 2);
    assert.equal(result.stoppedByBudget, true);
    assert.equal(result.shardsLoaded, 2);
    assert.equal(table.get(0), data[0]);
    assert.equal(table.get(8), null);
});

test("dispose 取消排队请求并清空缓存", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        maxConcurrent: 1,
        loadShard: async (shard) => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            return data.subarray(shard.offset, shard.offset + shard.bytes);
        },
    });
    const pending = [table.requestShard(0), table.requestShard(1), table.requestShard(2)];
    table.dispose();
    const results = await Promise.all(pending);
    assert.ok(results.every((result) => result.ok === false));
    assert.equal(table.stats().shardsLoaded, 0);
    assert.equal(table.get(0), null);
});

test("abort 信号触发降级", async () => {
    const { data, manifest } = makeSynthetic();
    const controller = new AbortController();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        signal: controller.signal,
        loadShard: async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes),
    });
    controller.abort();
    const result = await table.loadIndex(0);
    assert.equal(result.ok, false);
    assert.equal(table.disposed, true);
});

test("越界索引返回 null 且不抛异常", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes),
    });
    for (const index of [-1, 16, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.equal(table.get(index), null);
    }
    assert.equal(table.stats().rejectedOutOfRange, 5);
    const result = await table.loadIndex(99);
    assert.equal(result.reason, "out-of-range");
});

test("参考三表分片清单与整表逐例一致", async () => {
    const manifestBytes = await readFile(path.join(SHARD_DIR, REFERENCE_PDB_SHARD_MANIFEST_FILE));
    const tables = createShardedReferencePdbTables(manifestBytes, {
        loadShard: diskLoader(),
        maxConcurrent: 4,
    });
    assert.equal(tables.manifest.totalBytes, 173_335_680);
    assert.equal(tables.manifest.tables.length, 3);
    assert.equal(tables.corner.sharded, true);

    const rng = createSeededRng(20261240);
    const samples = Array.from({ length: 30 }, () => randomCube((max) => rng.nextInt(max)));
    const seen = new Set();
    for (const cube of samples) {
        const index = cornerPermutationOrientationIndex(cube);
        const result = await tables.corner.reader.loadIndex(index);
        assert.equal(result.ok, true);
        const expected = await readByteAt("corner-permutation-orientation.bin", index);
        assert.equal(result.distance, expected, `角表索引 ${index} 分片值与整表不一致`);
        seen.add(Math.floor(index / tables.manifest.shardSize));
    }
    assert.ok(seen.size >= 2, "样本应落在多个分片");
    assert.equal(tables.corner.reader.stats().shardsLoaded, seen.size);
    tables.dispose();
});

test("分片列表层只取有效值，缺片退回基础下界", async () => {
    const manifestBytes = await readFile(path.join(SHARD_DIR, REFERENCE_PDB_SHARD_MANIFEST_FILE));
    const tables = createShardedReferencePdbTables(manifestBytes, {
        loadShard: diskLoader(),
        byteBudgetBytes: 2 * 1024 * 1024,
    });
    const base = await getTables();
    const rng = createSeededRng(20261241);
    const sample = randomCube((max) => rng.nextInt(max));

    const unloaded = createLayeredHtmBound({
        layers: [
            { name: "base", admissible: true, query: (cube) => htmLowerBound(cube, base) },
            cornerPermutationOrientationBoundLayer(tables.corner),
        ],
    });
    assert.equal(unloaded.lowerBound(sample), htmLowerBound(sample, base));

    const index = cornerPermutationOrientationIndex(sample);
    await tables.corner.reader.loadIndex(index);
    const expected = await readByteAt("corner-permutation-orientation.bin", index);
    assert.equal(
        unloaded.lowerBound(sample),
        Math.max(htmLowerBound(sample, base), expected),
    );
    tables.dispose();
});

test("缺片、坏片、超预算下解长与完整内存表一致", async () => {
    const base = await getTables();
    const manifestBytes = await readFile(path.join(SHARD_DIR, REFERENCE_PDB_SHARD_MANIFEST_FILE));
    const full = createShardedReferencePdbTables(manifestBytes, {
        loadShard: diskLoader(),
    });
    await full.corner.reader.preload();

    const partial = createShardedReferencePdbTables(manifestBytes, {
        loadShard: diskLoader(),
        byteBudgetBytes: 2 * 1024 * 1024,
    });
    await partial.corner.reader.preload();

    const corrupt = createShardedReferencePdbTables(manifestBytes, {
        loadShard: async (shard) => {
            const bytes = new Uint8Array(await diskLoader()(shard));
            bytes[0] ^= 0xff;
            return bytes;
        },
        byteBudgetBytes: 2 * 1024 * 1024,
    });

    const rng = createSeededRng(20261242);
    const samples = Array.from({ length: 3 }, () => applyMoves(
        new CubieCube(),
        Array.from({ length: 6 }, () => rng.nextInt(18)),
    ));

    const run = (cube, referenceTables) => {
        const layers = [
            { name: "base", admissible: true, query: (state) => htmLowerBound(state, base) },
        ];
        if (referenceTables) layers.push(cornerPermutationOrientationBoundLayer(referenceTables.corner));
        return searchHtmOptimal(cube, {
            tables: base,
            lowerBound: createLayeredHtmBound({ layers }).lowerBound,
            maxDepth: 10,
            nodeLimit: 4_000_000,
            timeLimitMs: 0,
        });
    };

    for (const cube of samples) {
        const expected = run(cube, null);
        const withFull = run(cube, full);
        const withPartial = run(cube, partial);
        const withCorrupt = run(cube, corrupt);
        assert.equal(withFull.status, "optimal");
        assert.equal(withFull.length, expected.length);
        assert.equal(withPartial.status, "optimal", "超预算只应增加节点，不应改变结论");
        assert.equal(withPartial.length, expected.length);
        assert.equal(withCorrupt.status, "optimal", "坏片应降级而不是剪错");
        assert.equal(withCorrupt.length, expected.length);
    }

    full.dispose();
    partial.dispose();
    corrupt.dispose();
});

test("maxShardLoads 限制总装载次数", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes),
        maxShardLoads: 2,
    });
    assert.equal((await table.loadIndex(0)).ok, true);
    assert.equal((await table.loadIndex(4)).ok, true);
    const third = await table.loadIndex(8);
    assert.equal(third.ok, false);
    assert.equal(third.reason, "load-budget-exceeded");
    assert.equal(table.stats().loadAttempts, 2);
});

test("前沿预取不重复装载已被驱逐的分片", async () => {
    const { data, manifest } = makeSynthetic();
    const table = createShardedTable(parseShardManifest(manifest).tables[0], {
        loadShard: async (shard) => data.subarray(shard.offset, shard.offset + shard.bytes),
        byteBudgetBytes: 4,
    });
    assert.equal(table.prefetchIndex(0), true);
    await table.whenIdle();
    assert.equal(table.prefetchIndex(0), false, "已加载的分片不应再预取");
    await table.loadIndex(4);
    assert.equal(table.get(0), null, "预算 4 字节时 shard 0 应被驱逐");
    assert.equal(table.prefetchIndex(0), false, "曾加载过的分片被驱逐后不再重复预取");
    assert.equal(table.prefetchIndex(8), true, "从未加载的分片仍可预取");
    table.dispose();
});

test("分片清单 kind 不符时拒绝装配", async () => {
    const manifestBytes = JSON.parse(
        await readFile(path.join(SHARD_DIR, REFERENCE_PDB_SHARD_MANIFEST_FILE), "utf8"),
    );
    manifestBytes.kind = "other";
    assert.throws(
        () => createShardedReferencePdbTables(manifestBytes, { loadShard: diskLoader() }),
        /kind/,
    );
});
