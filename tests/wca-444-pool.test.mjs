import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
    CHUNK_COUNT,
    CHUNK_SIZE,
    DEFAULT_CACHE_LIMIT,
    POOL_SIZE,
    createFourByFourPool,
} from "../src/scramble/wca/puzzles/444/pool.js";
import { moveNamesFingerprint } from "../src/scramble/wca/puzzles/444/alphabet.js";
import {
    encodeScrambleShard,
} from "../src/scramble/wca/puzzles/444/pool-format.js";

function mulberry32(seed) {
    let state = seed >>> 0;
    return function random() {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function manifestFor(chunkSize, entries, overrides = {}) {
    return {
        version: 1,
        poolSize: chunkSize,
        chunkSize,
        chunkCount: 1,
        alphabetHash: moveNamesFingerprint(),
        shards: [{
            file: "000.bin",
            chunkIndex: 0,
            count: entries,
            sha256: "unused",
        }],
        ...overrides,
    };
}

function multiShardManifest(poolSize, chunkSize) {
    const chunkCount = Math.ceil(poolSize / chunkSize);
    return {
        version: 1,
        poolSize,
        chunkSize,
        chunkCount,
        alphabetHash: moveNamesFingerprint(),
        seed: "test",
        generatorVersion: "test",
        nodeVersion: process.version,
        shards: Array.from({ length: chunkCount }, (_, chunkIndex) => ({
            file: `${String(chunkIndex).padStart(3, "0")}.bin`,
            chunkIndex,
            count: Math.min(
                chunkSize,
                poolSize - chunkIndex * chunkSize
            ),
        })),
    };
}

test("4x4 打乱池：选择全局索引且只加载命中分片", async () => {
    const loads = [];
    const pool = createFourByFourPool({
        withoutReplacement: false,
        randomIndex: () => CHUNK_SIZE + 5,
        loadShard: async (chunkIndex) => {
            loads.push(chunkIndex);
            return Array.from({ length: CHUNK_SIZE }, () => [0, 1, 2]);
        },
    });

    assert.equal(await pool.next(), "U U2 U'");
    assert.deepEqual(loads, [1]);
    assert.equal(pool.cachedChunkCount(), 1);
});

test("4x4 打乱池：同一分片复用缓存并避免连续同题", async () => {
    const indexes = [7, 9, 5001];
    const loads = [];
    const pool = createFourByFourPool({
        withoutReplacement: false,
        randomIndex: () => indexes.shift(),
        loadShard: async (chunkIndex) => {
            loads.push(chunkIndex);
            return Array.from({ length: CHUNK_SIZE }, (_, index) => [index % 36]);
        },
    });

    assert.equal(await pool.next(), "F2");
    assert.equal(await pool.next(), "D");
    assert.equal(await pool.next(), "U2");
    assert.deepEqual(loads, [0, 5]);
});

test("4x4 打乱池：非法分片和空池明确失败", async () => {
    const bad = createFourByFourPool({
        randomIndex: () => 0,
        loadShard: async () => [],
    });
    await assert.rejects(() => bad.next(), /空分片/);

    const malformed = createFourByFourPool({
        randomIndex: () => 0,
        loadShard: async () =>
            Array.from({ length: CHUNK_SIZE }, () => [36]),
    });
    await assert.rejects(() => malformed.next(), /动作/);
});

test("4x4 打乱池：条目数不足声明时被拒绝", async () => {
    const pool = createFourByFourPool({
        poolSize: 3,
        chunkSize: 3,
        chunkCount: 1,
        loadManifest: async () => manifestFor(3, 3),
        randomIndex: () => 0,
        loadShard: async () => [[0], [1]],
    });
    await assert.rejects(() => pool.next(), /条目数.*2.*3/);
});

test("4x4 打乱池：SHA-256 或字母表指纹不一致时拒绝加载", async () => {
    const bytes = encodeScrambleShard([[0], [1]], 0);
    const wrongShaPool = createFourByFourPool({
        poolSize: 2,
        chunkSize: 2,
        chunkCount: 1,
        loadManifest: async () => ({
            ...manifestFor(2, 2),
            shards: [{
                file: "000.bin",
                chunkIndex: 0,
                count: 2,
                sha256: "0".repeat(64),
            }],
        }),
        randomIndex: () => 0,
        loadShard: async () => bytes,
    });
    await assert.rejects(() => wrongShaPool.next(), /SHA-256/);

    const wrongAlphabetPool = createFourByFourPool({
        poolSize: 2,
        chunkSize: 2,
        chunkCount: 1,
        loadManifest: async () => manifestFor(2, 2, { alphabetHash: "00000000" }),
        randomIndex: () => 0,
        loadShard: async () => bytes,
    });
    await assert.rejects(() => wrongAlphabetPool.next(), /alphabetHash/);
});

test("4x4 打乱池：默认池包含 10 个分片", () => {
    assert.equal(POOL_SIZE, 10000);
    assert.equal(CHUNK_SIZE, 1000);
    assert.equal(CHUNK_COUNT, 10);
    assert.equal(DEFAULT_CACHE_LIMIT, CHUNK_COUNT);
});

test("4x4 打乱池：分片缓存有上限，避免长会话累积整池", async () => {
    const indexes = [0, 1001, 2001, 3001, 4001];
    const pool = createFourByFourPool({
        maxCachedChunks: 2,
        withoutReplacement: false,
        randomIndex: () => indexes.shift(),
        loadShard: async (chunkIndex) =>
            Array.from({ length: CHUNK_SIZE }, () => [chunkIndex % 36]),
    });

    for (let index = 0; index < 5; index++) await pool.next();
    assert.equal(pool.cachedChunkCount(), 2);
});

test("4x4 打乱池：LRU 命中刷新最近使用序", async () => {
    const indexes = [0, 2, 0, 4, 2];
    const loads = [];
    const pool = createFourByFourPool({
        poolSize: 6,
        chunkSize: 2,
        chunkCount: 3,
        maxCachedChunks: 2,
        withoutReplacement: false,
        randomIndex: () => indexes.shift(),
        loadShard: async (chunkIndex) => {
            loads.push(chunkIndex);
            return [[chunkIndex * 2], [chunkIndex * 2 + 1]];
        },
    });

    for (let index = 0; index < 5; index++) await pool.next();

    assert.deepEqual(loads, [0, 1, 2, 1]);
    assert.equal(pool.cachedChunkCount(), 2);
});

test("4x4 打乱池：关闭无放回时连续冲突只重抽三次并接受重复", async () => {
    const pool = createFourByFourPool({
        poolSize: 500,
        chunkSize: 500,
        chunkCount: 1,
        withoutReplacement: false,
        randomIndex: () => 4,
        loadShard: async () => Array.from({ length: 500 }, () => [0]),
    });
    await pool.next();
    assert.equal(await pool.next(), "U");
});

test("4x4 打乱池：长会话 25,000 次不抛错且每轮内不重复", async () => {
    const poolSize = 257;
    const pool = createFourByFourPool({
        poolSize,
        chunkSize: poolSize,
        chunkCount: 1,
        withoutReplacement: true,
        loadShard: async () =>
            Array.from(
                { length: poolSize },
                (_, index) => [index % 36, Math.floor(index / 36) % 36]
            ),
    });

    const firstRound = new Set();
    for (let index = 0; index < poolSize; index++) {
        firstRound.add(await pool.next());
    }
    assert.equal(firstRound.size, poolSize);
    assert.equal(pool.drawnInRoundCount(), poolSize);
    assert.equal(pool.roundNumber(), 1);
    assert.equal(pool.remainingInRoundCount(), 0);

    await pool.next();
    assert.equal(pool.drawnInRoundCount(), 1);
    assert.equal(pool.usedIndexCount(), 1);
    assert.equal(pool.roundNumber(), 2);
    assert.equal(pool.remainingInRoundCount(), poolSize - 1);

    for (let index = poolSize + 1; index < 25000; index++) {
        await pool.next();
    }
    assert.equal(pool.usedIndexCount(), pool.drawnInRoundCount());
});

test("4x4 打乱池：跨轮允许出现重复", async () => {
    const pool = createFourByFourPool({
        poolSize: 1,
        chunkSize: 1,
        chunkCount: 1,
        withoutReplacement: true,
        loadShard: async () => [[0]],
    });

    assert.equal(await pool.next(), "U");
    assert.equal(await pool.next(), "U");
    assert.equal(pool.roundNumber(), 2);
});

test("4x4 打乱池：并发 next 调用同步推进洗牌游标，不产生重复", async () => {
    const pool = createFourByFourPool({
        poolSize: 20,
        chunkSize: 20,
        chunkCount: 1,
        withoutReplacement: true,
        loadShard: async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            return Array.from({ length: 20 }, (_, index) => [index]);
        },
    });

    const values = await Promise.all(Array.from({ length: 20 }, () => pool.next()));
    assert.equal(new Set(values).size, values.length);
});

test("4x4 打乱池：manifest 声明较小池时首把先同步尺寸再取索引", async () => {
    const loadedChunks = [];
    let randomIndexCalls = 0;
    const shuffleBounds = [];
    const pool = createFourByFourPool({
        randomIndex: () => {
            randomIndexCalls++;
            return 19000;
        },
        shuffleSource: (bound) => {
            shuffleBounds.push(bound);
            return bound - 1;
        },
        loadManifest: async () => manifestFor(1000, 1000, {
            poolSize: 4000,
            chunkCount: 4,
        }),
        loadShard: async (chunkIndex) => {
            loadedChunks.push(chunkIndex);
            return Array.from({ length: 1000 }, (_, index) => [index % 36]);
        },
    });

    assert.equal(typeof await pool.next(), "string");
    assert.deepEqual(loadedChunks, [0]);
    assert.equal(randomIndexCalls, 0, "无放回模式不调用 randomIndex");
    assert.equal(Math.max(...shuffleBounds), 4000, "洗牌源必须看到 manifest 尺寸");
});

test("4x4 打乱池：manifest 恢复较小池时清空旧失败队列且后续不越界", async () => {
    let manifestCalls = 0;
    const postRecoveryChunks = [];
    const random = mulberry32(143);
    const pool = createFourByFourPool({
        shuffleSource: (bound) => Math.floor(random() * bound),
        loadManifest: async () => {
            manifestCalls++;
            if (manifestCalls === 1) {
                throw new Error("manifest 暂不可用");
            }
            return multiShardManifest(4000, 1000);
        },
        loadShard: async (chunkIndex) => {
            if (manifestCalls === 1) {
                throw new Error("manifest 暂不可用时分片也不可用");
            }
            postRecoveryChunks.push(chunkIndex);
            return Array.from({ length: 1000 }, () => [0]);
        },
    });

    for (let index = 0; index < 20; index++) {
        await assert.rejects(() => pool.next(), /manifest 暂不可用/);
    }
    for (let index = 0; index < 5000; index++) {
        assert.equal(typeof await pool.next(), "string");
    }

    assert.ok(postRecoveryChunks.length > 0);
    assert.ok(postRecoveryChunks.every((chunkIndex) => chunkIndex < 4));
    assert.ok(pool.droppedIndexCount() > 0);
});

test("4x4 打乱池：永久坏分片按索引重试上限绕开后继续出乱", async () => {
    let successes = 0;
    const pool = createFourByFourPool({
        poolSize: 50,
        chunkSize: 10,
        chunkCount: 5,
        loadManifest: async () => multiShardManifest(50, 10),
        shuffleSource: (bound) => bound - 1,
        loadShard: async (chunkIndex) => {
            if (chunkIndex === 0) throw new Error("分片 0 永久损坏");
            return Array.from({ length: 10 }, () => [0]);
        },
    });

    for (let index = 0; index < 50; index++) {
        try {
            await pool.next();
            successes++;
        } catch (error) {
            assert.match(error.message, /分片 0 永久损坏/);
        }
    }

    assert.ok(successes > 0, "坏分片不能永久钉死采样队列");
    assert.ok(pool.droppedIndexCount() > 0);
});

test("4x4 打乱池：manifest 恢复后每个缓存分片只补验一次", async () => {
    let manifestCalls = 0;
    let loadShardCalls = 0;
    let digestCalls = 0;
    const encodedShard = encodeScrambleShard(
        Array.from({ length: 1000 }, () => [0]),
        0
    );
    const expectedSha = createHash("sha256").update(encodedShard).digest("hex");
    const subtle = globalThis.crypto.subtle;
    const originalDigest = subtle.digest;
    subtle.digest = function countedDigest(...args) {
        digestCalls++;
        return originalDigest.apply(this, args);
    };

    try {
        const pool = createFourByFourPool({
            shuffleSource: (bound) => bound - 1,
            loadManifest: async () => {
                manifestCalls++;
                if (manifestCalls === 1) {
                    throw new Error("manifest 暂时失败");
                }
                return {
                    ...multiShardManifest(POOL_SIZE, CHUNK_SIZE),
                    shards: [{
                        file: "000.bin",
                        chunkIndex: 0,
                        count: 1000,
                        sha256: expectedSha,
                    }],
                };
            },
            loadShard: async () => {
                loadShardCalls++;
                return encodedShard;
            },
        });

        assert.equal(await pool.next(), "U");
        for (let index = 0; index < 19; index++) await pool.next();
        assert.equal(digestCalls, 0);

        assert.equal(await pool.next(), "U");
        assert.equal(digestCalls, 1);
        for (let index = 0; index < 19; index++) await pool.next();

        assert.equal(manifestCalls, 2);
        assert.equal(loadShardCalls, 1);
        assert.equal(digestCalls, 1);
    } finally {
        subtle.digest = originalDigest;
    }
});

test("4x4 打乱池：manifest 缺 alphabetHash 每个实例只告警一次", async () => {
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));
    try {
        let cursor = 0;
        const pool = createFourByFourPool({
            poolSize: 3,
            chunkSize: 1,
            chunkCount: 3,
            withoutReplacement: false,
            randomIndex: () => cursor++,
            loadManifest: async () => ({
                version: 1,
                poolSize: 3,
                chunkSize: 1,
                chunkCount: 3,
                shards: [
                    { file: "000.bin", chunkIndex: 0, count: 1, sha256: "unused" },
                    { file: "001.bin", chunkIndex: 1, count: 1, sha256: "unused" },
                    { file: "002.bin", chunkIndex: 2, count: 1, sha256: "unused" },
                ],
            }),
            loadShard: async () => [[0]],
        });

        await pool.next();
        await pool.next();
        await pool.next();
    } finally {
        console.warn = originalWarn;
    }

    assert.equal(
        warnings.filter((message) => message.includes("alphabetHash")).length,
        1
    );
});

test("4x4 打乱池：manifest 瞬时失败不永久缓存并限流重试", async () => {
    let manifestCalls = 0;
    const pool = createFourByFourPool({
        poolSize: 1,
        chunkSize: 1,
        chunkCount: 1,
        loadManifest: async () => {
            manifestCalls++;
            if (manifestCalls === 1) throw new Error("瞬时网络失败");
            return manifestFor(1, 1, { poolSize: 1 });
        },
        loadShard: async () => [[0]],
    });

    assert.equal(await pool.next(), "U");
    assert.equal(manifestCalls, 1);
    for (let index = 0; index < 19; index++) await pool.next();
    assert.equal(manifestCalls, 1);
    await pool.next();
    assert.equal(manifestCalls, 2);
});

test("4x4 打乱池：manifest 缺全部可选字段时只告警并仍能出乱", async () => {
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));
    try {
        const pool = createFourByFourPool({
            poolSize: 2,
            chunkSize: 1,
            chunkCount: 2,
            withoutReplacement: false,
            randomIndex: (() => {
                const indexes = [0, 1];
                return () => indexes.shift();
            })(),
            loadManifest: async () => ({
                version: 1,
                poolSize: 2,
                chunkSize: 1,
                chunkCount: 2,
                shards: [
                    { file: "000.bin", chunkIndex: 0, count: 1 },
                    { file: "001.bin", chunkIndex: 1, count: 1 },
                ],
            }),
            loadShard: async (chunkIndex) => [[chunkIndex]],
        });

        assert.equal(await pool.next(), "U");
        assert.equal(await pool.next(), "U2");
    } finally {
        console.warn = originalWarn;
    }

    assert.ok(warnings.some((message) => message.includes("可选元数据")));
    assert.ok(warnings.some((message) => message.includes("alphabetHash")));
});

test("4x4 打乱池：options 与 manifest 尺寸矛盾时抛错", async () => {
    const pool = createFourByFourPool({
        poolSize: 2,
        chunkSize: 2,
        chunkCount: 1,
        loadManifest: async () => manifestFor(3, 3),
        loadShard: async () => [[0], [1], [2]],
    });
    await assert.rejects(() => pool.next(), /manifest 与显式 options/);
});

test("4x4 打乱池：withoutReplacement=false 连续重复不抛错", async () => {
    const pool = createFourByFourPool({
        poolSize: 1,
        chunkSize: 1,
        chunkCount: 1,
        withoutReplacement: false,
        randomIndex: () => 0,
        loadShard: async () => [[0]],
    });
    for (let index = 0; index < 10; index++) {
        assert.equal(await pool.next(), "U");
    }
    assert.equal(pool.usedIndexCount(), 0);
    assert.equal(pool.roundNumber(), 0);
});

test("4x4 打乱池：加载失败回滚后索引可再次使用", async () => {
    let shardCalls = 0;
    const pool = createFourByFourPool({
        poolSize: 2,
        chunkSize: 2,
        chunkCount: 1,
        withoutReplacement: true,
        loadShard: async () => {
            shardCalls++;
            if (shardCalls === 1) throw new Error("首次分片加载失败");
            return [[0], [1]];
        },
    });

    await assert.rejects(() => pool.next(), /首次分片加载失败/);
    assert.equal(pool.usedIndexCount(), 0);
    assert.equal(pool.remainingInRoundCount(), 2);

    assert.equal(typeof await pool.next(), "string");
    assert.equal(pool.usedIndexCount(), 1);
    assert.equal(pool.remainingInRoundCount(), 1);
});

test("4x4 打乱池：带放回加载失败不清除上次成功展示索引", async () => {
    const indexes = [0, 0, 1, 0, 1];
    let chunkOneLoads = 0;
    const pool = createFourByFourPool({
        poolSize: 3,
        chunkSize: 1,
        chunkCount: 3,
        withoutReplacement: false,
        randomIndex: () => indexes.shift(),
        loadShard: async (chunkIndex) => {
            if (chunkIndex === 1) {
                chunkOneLoads++;
                if (chunkOneLoads === 1) throw new Error("首次块加载失败");
            }
            return [[chunkIndex]];
        },
    });

    assert.equal(await pool.next(), "U");
    await assert.rejects(() => pool.next(), /首次块加载失败/);
    assert.equal(await pool.next(), "U2");
});

test("4x4 打乱池：并发请求同一分片只加载一次", async () => {
    let loadCalls = 0;
    const pool = createFourByFourPool({
        poolSize: 1000,
        chunkSize: 1000,
        chunkCount: 1,
        withoutReplacement: false,
        randomIndex: () => 0,
        loadShard: async () => {
            loadCalls++;
            await new Promise((resolve) => setTimeout(resolve, 5));
            return Array.from({ length: 1000 }, () => [0]);
        },
    });

    const values = await Promise.all(
        Array.from({ length: 20 }, () => pool.next())
    );
    assert.equal(loadCalls, 1);
    assert.equal(new Set(values).size, 1);
});

test("4x4 打乱池：分片 promise 失败后删除缓存并可再次加载", async () => {
    let loadCalls = 0;
    let shouldFail = true;
    const pool = createFourByFourPool({
        poolSize: 1000,
        chunkSize: 1000,
        chunkCount: 1,
        withoutReplacement: false,
        randomIndex: () => 0,
        loadShard: async () => {
            loadCalls++;
            await new Promise((resolve) => setTimeout(resolve, 5));
            if (shouldFail) throw new Error("瞬时分片失败");
            return Array.from({ length: 1000 }, () => [0]);
        },
    });

    const failures = await Promise.allSettled(
        Array.from({ length: 20 }, () => pool.next())
    );
    assert.ok(failures.every((result) => result.status === "rejected"));
    assert.equal(loadCalls, 1);
    assert.equal(pool.cachedChunkCount(), 0);

    shouldFail = false;
    assert.equal(await pool.next(), "U");
    assert.equal(loadCalls, 2);
});

test("4x4 打乱池：一轮完整排列且首次重复精确发生在 poolSize+1", async () => {
    const poolSize = 8;
    const chunkSize = 4;
    const swapOrder = [7, 6, 5, 4, 3, 2, 1];
    let shuffleCall = 0;
    const pool = createFourByFourPool({
        poolSize,
        chunkSize,
        chunkCount: 2,
        withoutReplacement: true,
        shuffleSource: () => swapOrder[shuffleCall++],
        loadShard: async (chunkIndex) =>
            Array.from(
                { length: chunkSize },
                (_, localIndex) => [chunkIndex * chunkSize + localIndex]
            ),
    });

    const values = [];
    for (let index = 0; index < poolSize + 2; index++) {
        values.push(await pool.next());
    }

    assert.equal(new Set(values.slice(0, poolSize)).size, poolSize);
    const firstSeen = new Set();
    let firstRepeatAt = -1;
    for (let index = 0; index < values.length; index++) {
        if (firstSeen.has(values[index])) {
            firstRepeatAt = index + 1;
            break;
        }
        firstSeen.add(values[index]);
    }
    assert.equal(firstRepeatAt, poolSize + 1);
});

test("4x4 打乱池：跨轮守卫避免相邻重复且每轮仍是完整排列", async () => {
    const poolSize = 8;
    const chunkSize = 4;
    const swapOrder = [
        7, 6, 5, 4, 3, 2, 1,
        0, 6, 5, 4, 3, 2, 1, 0,
    ];
    let shuffleCall = 0;
    const pool = createFourByFourPool({
        poolSize,
        chunkSize,
        chunkCount: 2,
        withoutReplacement: true,
        shuffleSource: () => swapOrder[shuffleCall++],
        loadShard: async (chunkIndex) =>
            Array.from(
                { length: chunkSize },
                (_, localIndex) => [chunkIndex * chunkSize + localIndex]
            ),
    });

    const values = [];
    for (let index = 0; index < poolSize * 2; index++) {
        values.push(await pool.next());
    }
    const firstRound = values.slice(0, poolSize);
    const secondRound = values.slice(poolSize);

    assert.equal(new Set(firstRound).size, poolSize);
    assert.equal(new Set(secondRound).size, poolSize);
    assert.deepEqual(new Set(secondRound), new Set(firstRound));
    assert.notEqual(values[poolSize - 1], values[poolSize]);
});

test("4x4 打乱池：poolSize=2 跨轮相邻不重复且每轮双射", async () => {
    const pool = createFourByFourPool({
        poolSize: 2,
        chunkSize: 2,
        chunkCount: 1,
        withoutReplacement: true,
        shuffleSource: (bound) => bound - 1,
        loadShard: async () => [[0], [1]],
    });

    const values = [];
    for (let index = 0; index < 4; index++) values.push(await pool.next());
    const firstRound = values.slice(0, 2);
    const secondRound = values.slice(2);

    assert.equal(new Set(firstRound).size, 2);
    assert.equal(new Set(secondRound).size, 2);
    assert.deepEqual(new Set(secondRound), new Set(firstRound));
    assert.notEqual(values[1], values[2]);
});
