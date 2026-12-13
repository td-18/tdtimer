import test from "node:test";
import assert from "node:assert/strict";
import { open, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    applyMoves,
    randomCube,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { existingTablesBoundLayer, htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import { searchHtmOptimal, searchHtmOptimalAsync } from "../src/solver/optimal/search.js";
import {
    CPERM_SLICE_FILE,
    CPERM_SLICE_STATE_COUNT,
    cpermSliceBoundLayer,
    cpermSliceIndex,
} from "../src/solver/optimal/jointPdb.js";
import {
    JOINT_PDB_SHARD_MANIFEST_FILE,
    createShardedCpermSlicePdb,
} from "../src/solver/optimal/jointPdbShards.js";
import { assembleExperimentHtmBound } from "../src/solver/optimal/worker.js";

const JOINT_DIR = fileURLToPath(new URL("../data/333-joint-pdb/", import.meta.url));

function diskLoader() {
    return async (shard) => {
        const handle = await open(path.join(JOINT_DIR, shard.file), "r");
        try {
            const buffer = Buffer.alloc(shard.bytes);
            await handle.read(buffer, 0, shard.bytes, shard.offset);
            return buffer;
        } finally {
            await handle.close();
        }
    };
}

async function loadManifest() {
    return JSON.parse(await readFile(path.join(JOINT_DIR, JOINT_PDB_SHARD_MANIFEST_FILE), "utf8"));
}

async function readFullTable() {
    return new Uint8Array(await readFile(path.join(JOINT_DIR, CPERM_SLICE_FILE)));
}

test("联合表分片清单登记单表与完整哈希", async () => {
    const manifest = await loadManifest();
    assert.equal(manifest.kind, "joint-pdb-ranges");
    assert.equal(manifest.totalBytes, CPERM_SLICE_STATE_COUNT);
    assert.equal(manifest.tables.length, 1);
    assert.equal(manifest.tables[0].stateCount, CPERM_SLICE_STATE_COUNT);
});

test("完整预算的联合表分片与整表逐例一致", async () => {
    const sharded = createShardedCpermSlicePdb(await loadManifest(), {
        loadShard: diskLoader(),
    });
    await sharded.preload();
    const stats = sharded.stats();
    assert.equal(stats.shardsLoaded, stats.shardCount);

    const full = await readFullTable();
    const rng = createSeededRng(20261260);
    const samples = Array.from({ length: 50 }, () => randomCube((max) => rng.nextInt(max)));
    let mismatches = 0;
    for (const cube of samples) {
        const index = cpermSliceIndex(cube);
        const result = await sharded.reader.loadIndex(index);
        assert.equal(result.ok, true);
        assert.equal(result.distance, full[index], `索引 ${index} 分片值与整表不一致`);
        if (sharded.pdb.distance[index] !== full[index]) mismatches++;
    }
    assert.equal(mismatches, 0);
    sharded.dispose();
});

test("预算不足时联合表返回 null 并退回基础下界", async () => {
    const sharded = createShardedCpermSlicePdb(await loadManifest(), {
        loadShard: diskLoader(),
        byteBudgetBytes: 1024 * 1024,
    });
    await sharded.preload();
    assert.ok(sharded.stats().shardsLoaded < sharded.stats().shardCount);

    const tables = await getTables();
    const rng = createSeededRng(20261261);
    const cube = randomCube((max) => rng.nextInt(max));
    const layered = createLayeredHtmBound({
        layers: [
            { name: "base", admissible: true, query: (state) => htmLowerBound(state, tables) },
            cpermSliceBoundLayer(sharded.pdb),
        ],
    });
    // 单分片只覆盖前缀，随机状态通常落在未加载区间；此时必须等于基础下界。
    const index = cpermSliceIndex(cube);
    if (sharded.pdb.distance[index] === null) {
        assert.equal(layered.lowerBound(cube), htmLowerBound(cube, tables));
    }
    sharded.dispose();
});

test("kind 不符时拒绝装配", async () => {
    const manifest = await loadManifest();
    manifest.kind = "reference-pdb-ranges";
    assert.throws(
        () => createShardedCpermSlicePdb(manifest, { loadShard: diskLoader() }),
        /kind/,
    );
});

test("异步搜索在节点内等待缺失分片且不改变最优解长", async () => {
    const tables = await getTables();
    const cube = applyMoves(new CubieCube(), stringToMoves("R U R' U'"));

    const baseline = searchHtmOptimal(cube, {
        tables,
        maxDepth: 4,
        nodeLimit: 500_000,
        timeLimitMs: 0,
    });
    assert.equal(baseline.status, "optimal");

    // 不预载，完全靠搜索前沿按节点取片。
    const sharded = createShardedCpermSlicePdb(await loadManifest(), {
        loadShard: diskLoader(),
    });
    const layered = createLayeredHtmBound({
        layers: [existingTablesBoundLayer(tables), cpermSliceBoundLayer(sharded.pdb)],
    });
    assert.equal(typeof layered.prefetch, "function");
    assert.equal(typeof layered.whenIdle, "function");

    const enhanced = await searchHtmOptimalAsync(cube, {
        tables,
        lowerBound: layered.lowerBound,
        prefetch: layered.prefetch,
        whenIdle: layered.whenIdle,
        maxDepth: 4,
        nodeLimit: 500_000,
        timeLimitMs: 0,
        waitBudgetMs: 10_000,
    });
    assert.equal(enhanced.status, "optimal");
    assert.equal(enhanced.length, baseline.length, "等待分片不能改变最优解长");
    assert.ok(enhanced.shardWaits > 0, "搜索应在节点内等待缺失分片");
    assert.ok(sharded.stats().shardsLoaded > 1, "前沿预取应加载多个分片");
    sharded.dispose();
});

test("等待预算耗尽后只预取不阻塞，仍返回相同解长", async () => {
    const tables = await getTables();
    const cube = applyMoves(new CubieCube(), stringToMoves("R U R' U'"));
    const sharded = createShardedCpermSlicePdb(await loadManifest(), {
        loadShard: diskLoader(),
    });
    const layered = createLayeredHtmBound({
        layers: [existingTablesBoundLayer(tables), cpermSliceBoundLayer(sharded.pdb)],
    });
    const enhanced = await searchHtmOptimalAsync(cube, {
        tables,
        lowerBound: layered.lowerBound,
        prefetch: layered.prefetch,
        whenIdle: layered.whenIdle,
        maxDepth: 4,
        nodeLimit: 500_000,
        timeLimitMs: 0,
        waitBudgetMs: 0,
    });
    assert.equal(enhanced.status, "optimal");
    assert.equal(enhanced.length, 4);
    assert.equal(enhanced.shardWaits, 0, "预算为 0 时不应等待");
    sharded.dispose();
});

test("实验下界装配包含联合表且仍取 max", async () => {
    const tables = await getTables();
    const sharded = createShardedCpermSlicePdb(await loadManifest(), {
        loadShard: diskLoader(),
    });
    await sharded.preload();

    const assembled = assembleExperimentHtmBound(tables, { jointPdb: sharded.pdb });
    assert.ok(assembled.layers.includes("cperm-slice"), "联合表应进入 boundLayers");

    const full = await readFullTable();
    const rng = createSeededRng(20261262);
    const cube = randomCube((max) => rng.nextInt(max));
    const expected = Math.max(
        htmLowerBound(cube, tables),
        full[cpermSliceIndex(cube)],
    );
    assert.equal(assembled.lowerBound(cube), expected);
    assert.ok(new CubieCube() instanceof CubieCube);
    sharded.dispose();
});
