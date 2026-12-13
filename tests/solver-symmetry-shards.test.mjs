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
    loadSymmetryCornerPdb,
    symmetryCornerBoundLayer,
} from "../src/solver/optimal/symmetryCornerPdb.js";
import {
    SYMMETRY_CORNER_RANK_ENTRIES,
    SYMMETRY_CORNER_RANKS_FILE,
    SYMMETRY_CORNER_SHARD_MANIFEST_FILE,
    createShardedSymmetryCorner,
    verifySymmetryCornerRanks,
} from "../src/solver/optimal/symmetryCornerShards.js";

const SHARD_DIR = fileURLToPath(new URL("../data/333-symmetry-pdb/", import.meta.url));

async function readRanks() {
    return new Uint8Array(await readFile(path.join(SHARD_DIR, SYMMETRY_CORNER_RANKS_FILE)));
}

function diskLoader() {
    return async (shard) => {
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

async function loadSharded(options = {}) {
    const manifest = JSON.parse(
        await readFile(path.join(SHARD_DIR, SYMMETRY_CORNER_SHARD_MANIFEST_FILE), "utf8"),
    );
    return createShardedSymmetryCorner(manifest, {
        ranksBytes: await readRanks(),
        loadShard: diskLoader(),
        ...options,
    });
}

function randomCubes(count, seed) {
    const rng = createSeededRng(seed);
    return Array.from({ length: count }, () => randomCube((max) => rng.nextInt(max)));
}

test("rank 前缀文件与清单一致", async () => {
    const manifest = JSON.parse(
        await readFile(path.join(SHARD_DIR, SYMMETRY_CORNER_SHARD_MANIFEST_FILE), "utf8"),
    );
    const ranks = await readRanks();
    assert.equal(manifest.ranks.entries, SYMMETRY_CORNER_RANK_ENTRIES);
    assert.equal(ranks.length, SYMMETRY_CORNER_RANK_ENTRIES * 4);
    await verifySymmetryCornerRanks(manifest, ranks);

    const tampered = new Uint8Array(ranks);
    tampered[0] ^= 0xff;
    await assert.rejects(() => verifySymmetryCornerRanks(manifest, tampered), /SHA-256/);
});

test("完整预算的分片角表与整表逐例一致", async () => {
    const sharded = await loadSharded();
    await sharded.preload();
    for (const table of sharded.stats()) {
        assert.equal(table.shardsLoaded, table.shardCount, `${table.name} 应全部加载`);
    }

    const full = await loadSymmetryCornerPdb(
        (fileName) => readFile(path.join(SHARD_DIR, fileName)),
    );
    let mismatches = 0;
    for (const cube of randomCubes(200, 20261250)) {
        const actual = sharded.query(cube);
        assert.notEqual(actual, null, "完整预算下所有分片都应已加载");
        if (actual !== full.query(cube)) mismatches++;
    }
    assert.equal(mismatches, 0, "分片查询必须与整表逐例一致");
    sharded.dispose();
});

test("预算不足时只返回 null，不返回错误距离", async () => {
    const sharded = await loadSharded({ byteBudgetBytes: 2 * 1024 * 1024 });
    await sharded.preload();
    const full = await loadSymmetryCornerPdb(
        (fileName) => readFile(path.join(SHARD_DIR, fileName)),
    );
    let unavailable = 0;
    for (const cube of randomCubes(120, 20261251)) {
        const value = sharded.query(cube);
        if (value === null) {
            unavailable++;
        } else {
            assert.equal(value, full.query(cube), "可用的分片值必须与整表一致");
        }
    }
    assert.ok(unavailable > 0, "超出预算的状态应返回 null 而不是猜测值");
    assert.ok(sharded.stats().some((table) => table.shardsLoaded < table.shardCount));
    sharded.dispose();
});

test("异步搜索按节点补齐位图与距离分片", async () => {
    const tables = await getTables();
    const cube = applyMoves(new CubieCube(), stringToMoves("R U R' U'"));
    const baseline = searchHtmOptimal(cube, {
        tables,
        maxDepth: 4,
        nodeLimit: 300_000,
        timeLimitMs: 0,
    });
    assert.equal(baseline.status, "optimal");

    const sharded = await loadSharded();
    const layered = createLayeredHtmBound({
        layers: [existingTablesBoundLayer(tables), symmetryCornerBoundLayer(sharded)],
    });
    assert.equal(typeof layered.prefetch, "function");
    const enhanced = await searchHtmOptimalAsync(cube, {
        tables,
        lowerBound: layered.lowerBound,
        prefetch: layered.prefetch,
        whenIdle: layered.whenIdle,
        maxDepth: 4,
        nodeLimit: 300_000,
        timeLimitMs: 0,
        waitBudgetMs: 10_000,
    });
    assert.equal(enhanced.status, "optimal");
    assert.equal(enhanced.length, baseline.length);
    assert.ok(enhanced.shardWaits > 0, "搜索应在节点内等待分片");
    sharded.dispose();
});

test("坏片降级为 null 且分层下界退回基础层", async () => {
    const manifest = JSON.parse(
        await readFile(path.join(SHARD_DIR, SYMMETRY_CORNER_SHARD_MANIFEST_FILE), "utf8"),
    );
    const sharded = createShardedSymmetryCorner(manifest, {
        ranksBytes: await readRanks(),
        loadShard: async (shard) => {
            const bytes = new Uint8Array(await diskLoader()(shard));
            bytes[0] ^= 0xff;
            return bytes;
        },
        byteBudgetBytes: 4 * 1024 * 1024,
    });
    await sharded.preload();
    assert.ok(
        sharded.stats().every((table) => table.shardsLoaded === 0),
        "坏片不应进入缓存",
    );

    const tables = await getTables();
    const rng = createSeededRng(20261252);
    const cube = randomCube((max) => rng.nextInt(max));
    const layered = createLayeredHtmBound({
        layers: [
            { name: "base", admissible: true, query: (state) => htmLowerBound(state, tables) },
            symmetryCornerBoundLayer(sharded.query),
        ],
    });
    assert.equal(layered.lowerBound(cube), htmLowerBound(cube, tables));
    sharded.dispose();
});
