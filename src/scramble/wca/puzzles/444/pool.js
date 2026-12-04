// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 离线随机状态池客户端：按需加载分片，并校验 manifest 完整性。

import { randomInt } from "../../rng.js";
import { MOVE_NAMES, moveNamesFingerprint } from "./alphabet.js";
import { parseScrambleShard } from "./pool-format.js";

export const POOL_SIZE = 20000;
export const CHUNK_SIZE = 1000;
export const CHUNK_COUNT = POOL_SIZE / CHUNK_SIZE;
// 默认上限等于分片总数；裁剪在 await 完成后同步执行，因此缓存不会瞬时超过上限。
// 整池 20 片原始字节实测 918,921 B，全部保留仍远低于反复解码产生的垃圾。
export const DEFAULT_CACHE_LIMIT = CHUNK_COUNT;
const DEFAULT_BASE_URL = new URL("../../../../../data/scramble-pools/444/", import.meta.url);
const MANIFEST_RETRY_CALLS = 20;
const MANIFEST_RETRY_MS = 60000;
const FAILED_INDEX_RETRY_LIMIT = 2;

function shardName(chunkIndex) {
    return `${String(chunkIndex).padStart(3, "0")}.bin`;
}

function positiveInteger(value, fallback, name) {
    const resolved = value === undefined ? fallback : Number(value);
    if (!Number.isInteger(resolved) || resolved < 1) {
        throw new RangeError(`${name} 必须是正整数: ${value}`);
    }
    return resolved;
}

function hexOf(buffer) {
    return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function normalizeChunk(value, chunkIndex) {
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
        const parsed = parseScrambleShard(value, chunkIndex);
        return {
            count: parsed.count,
            bytes: parsed.bytes,
            entryOffsets: parsed.entryOffsets,
            entryLengths: parsed.entryLengths,
        };
    }
    if (!Array.isArray(value)) throw new TypeError("打乱池加载器必须返回分片数据");
    return {
        count: value.length,
        entries: value,
    };
}

function formatEntry(entry) {
    if (!Array.isArray(entry) || entry.length < 1) throw new Error("打乱池存在空动作");
    return entry
        .map((move) => {
            if (!Number.isInteger(move) || move < 0 || move >= MOVE_NAMES.length) {
                throw new Error(`打乱池包含非法动作: ${move}`);
            }
            return MOVE_NAMES[move];
        })
        .join(" ");
}

function formatMoves(chunk, localIndex) {
    if (chunk.entries) return formatEntry(chunk.entries[localIndex]);
    if (localIndex < 0 || localIndex >= chunk.count) return null;

    const offset = chunk.entryOffsets[localIndex];
    const length = chunk.entryLengths[localIndex];
    if (length < 1) throw new Error("打乱池存在空动作");

    const moves = new Array(length);
    for (let index = 0; index < length; index++) {
        const move = chunk.bytes[offset + index];
        if (!Number.isInteger(move) || move < 0 || move >= MOVE_NAMES.length) {
            throw new Error(`打乱池包含非法动作: ${move}`);
        }
        moves[index] = MOVE_NAMES[move];
    }
    return moves.join(" ");
}

/**
 * 创建四阶离线池客户端。
 *
 * `randomIndex` 只影响带放回模式；默认无放回模式改用
 * `shuffleSource(bound)` 生成整轮 Fisher–Yates 顺序，便于测试和复现。
 * 失败索引最多重试 2 次，之后丢弃并通过 `droppedIndexCount()` 观测。
 */
export function createFourByFourPool(options = {}) {
    let resolvedPoolSize = positiveInteger(options.poolSize, POOL_SIZE, "poolSize");
    let resolvedChunkSize = positiveInteger(options.chunkSize, CHUNK_SIZE, "chunkSize");
    let resolvedChunkCount = positiveInteger(
        options.chunkCount,
        Math.ceil(resolvedPoolSize / resolvedChunkSize),
        "chunkCount"
    );
    const explicitPoolSize = options.poolSize !== undefined;
    const explicitChunkSize = options.chunkSize !== undefined;
    const explicitChunkCount = options.chunkCount !== undefined;
    const withoutReplacement = options.withoutReplacement !== false;
    // randomIndex 只服务带放回模式；无放回模式通过 shuffleSource 固定整轮顺序。
    const randomIndex = typeof options.randomIndex === "function"
        ? options.randomIndex
        : () => randomInt(resolvedPoolSize);
    const shuffleSource = typeof options.shuffleSource === "function"
        ? options.shuffleSource
        : randomInt;
    const baseUrl = options.baseUrl || DEFAULT_BASE_URL;
    const fetchImpl = options.fetchImpl || globalThis.fetch;
    const maxCachedChunks = Number.isFinite(options.maxCachedChunks)
        ? Math.max(1, Math.floor(options.maxCachedChunks))
        : DEFAULT_CACHE_LIMIT;
    const loadShard = typeof options.loadShard === "function"
        ? options.loadShard
        : async (chunkIndex) => {
            if (typeof fetchImpl !== "function") throw new Error("当前环境不支持 fetch");
            const response = await fetchImpl(new URL(shardName(chunkIndex), baseUrl));
            if (!response.ok) {
                throw new Error(`4x4 打乱池分片加载失败: HTTP ${response.status}`);
            }
            return response.arrayBuffer();
        };
    const customShardLoader = typeof options.loadShard === "function";
    const loadManifest = typeof options.loadManifest === "function"
        ? options.loadManifest
        : !customShardLoader && typeof fetchImpl === "function"
            ? async () => {
                const response = await fetchImpl(new URL("manifest.json", baseUrl));
                if (!response.ok) {
                    throw new Error(`4x4 打乱池 manifest 加载失败: HTTP ${response.status}`);
                }
                return response.json();
            }
            : null;

    const cache = new Map();
    let shuffleOrder = null;
    let shufflePoolSize = 0;
    let shuffleCursor = 0;
    const failedShuffleIndexes = [];
    let droppedIndexes = 0;
    let warnedDroppedIndexes = false;
    let shuffleRound = 0;
    let previousIndex = -1;
    let manifestPromise = null;
    let manifestValue = null;
    let manifestLoaded = false;
    let manifestDisabled = false;
    let manifestAttempts = 0;
    let manifestLastAttemptAt = 0;
    let manifestCallsSinceFailure = 0;
    let warnedMissingAlphabetHash = false;
    let warnedMissingOptionalMetadata = false;

    function warn(message, error) {
        console.warn(`[4x4 打乱池] ${message}`, error ? String(error) : "");
    }

    function validateManifest(manifest) {
        if (!manifest || typeof manifest !== "object") {
            warn("manifest 不可用，按未验证池继续");
            return null;
        }

        const required = ["version", "poolSize", "chunkSize", "chunkCount", "shards"];
        const missing = required.filter((key) => manifest[key] === undefined);
        if (missing.length) {
            throw new Error(`4x4 打乱池 manifest 缺少必需字段: ${missing.join(", ")}`);
        }
        if (manifest.version !== 1) {
            throw new Error(`不支持的 4x4 打乱池 manifest version: ${manifest.version}`);
        }

        const poolSize = positiveInteger(manifest.poolSize, 0, "manifest.poolSize");
        const chunkSize = positiveInteger(manifest.chunkSize, 0, "manifest.chunkSize");
        const chunkCount = positiveInteger(manifest.chunkCount, 0, "manifest.chunkCount");
        if (poolSize !== chunkCount * chunkSize) {
            throw new Error(
                `4x4 打乱池 manifest 不一致: ${poolSize} != ${chunkCount} * ${chunkSize}`
            );
        }
        if (
            (explicitPoolSize && poolSize !== resolvedPoolSize) ||
            (explicitChunkSize && chunkSize !== resolvedChunkSize) ||
            (explicitChunkCount && chunkCount !== resolvedChunkCount)
        ) {
            throw new Error("4x4 打乱池 manifest 与显式 options 参数不一致");
        }

        const poolSizeChanged = poolSize !== resolvedPoolSize;
        resolvedPoolSize = poolSize;
        resolvedChunkSize = chunkSize;
        resolvedChunkCount = chunkCount;
        if (poolSizeChanged) {
            // manifest 晚到或尺寸变化后，旧尺寸下积累的失败索引已经失效。
            failedShuffleIndexes.length = 0;
        }
        return manifest;
    }

    function manifestHasOptionalMetadata(manifest) {
        return (
            manifest.alphabetHash !== undefined &&
            manifest.seed !== undefined &&
            manifest.generatorVersion !== undefined &&
            manifest.nodeVersion !== undefined
        );
    }

    function noteManifestFailure(error) {
        manifestAttempts++;
        manifestLastAttemptAt = Date.now();
        manifestCallsSinceFailure = 0;
        warn("manifest 拉取失败，按未验证池继续并稍后重试", error);
    }

    function getManifest() {
        if (manifestLoaded) return Promise.resolve(manifestValue);
        if (manifestDisabled) return Promise.resolve(null);
        if (manifestPromise) return manifestPromise;

        if (manifestAttempts > 0) {
            manifestCallsSinceFailure++;
            const retryByCalls = manifestCallsSinceFailure >= MANIFEST_RETRY_CALLS;
            const retryByTime = Date.now() - manifestLastAttemptAt >= MANIFEST_RETRY_MS;
            if (!retryByCalls && !retryByTime) return Promise.resolve(null);
        }

        if (!loadManifest) {
            manifestDisabled = true;
            if (!customShardLoader) warn("没有 manifest 加载器，按未验证池继续");
            return Promise.resolve(null);
        }

        manifestPromise = (async () => {
            let manifest;
            try {
                manifest = await loadManifest();
            } catch (error) {
                noteManifestFailure(error);
                return null;
            }

            // 版本、字段矛盾等永久错误继续抛出；缺可选元数据时仅本轮使用，
            // 下一轮按调用次数或时间上限重新拉取，避免瞬时部署不完整永久关闭校验。
            const validated = validateManifest(manifest);
            if (!manifestHasOptionalMetadata(validated)) {
                if (!warnedMissingOptionalMetadata) {
                    warnedMissingOptionalMetadata = true;
                    warn("manifest 缺少可选元数据，按未验证池继续");
                }
                manifestAttempts++;
                manifestLastAttemptAt = Date.now();
                manifestCallsSinceFailure = 0;
                return validated;
            }

            manifestValue = validated;
            manifestLoaded = true;
            return validated;
        })().finally(() => {
            manifestPromise = null;
        });
        return manifestPromise;
    }

    async function validateShard(manifest, chunkIndex, chunk) {
        if (!chunk.count) throw new Error(`4x4 打乱池空分片: ${chunkIndex}`);
        const expectedCount =
            chunkIndex === resolvedChunkCount - 1 &&
            resolvedPoolSize % resolvedChunkSize !== 0
                ? resolvedPoolSize - chunkIndex * resolvedChunkSize
                : resolvedChunkSize;
        if (chunk.count !== expectedCount) {
            throw new Error(
                `4x4 打乱池条目数不匹配: 分片 ${chunkIndex} 为 ${chunk.count}，期望 ${expectedCount}`
            );
        }
        if (!manifest) return false;

        const shard = manifest.shards.find((item) => item && item.chunkIndex === chunkIndex);
        if (!shard) {
            warn(`manifest 未声明分片 ${chunkIndex}，按未验证池继续`);
            return false;
        }
        if (shard.count !== chunk.count) {
            throw new Error(
                `4x4 打乱池分片条目数与 manifest 不一致: ${shard.count} != ${chunk.count}`
            );
        }
        if (manifest.alphabetHash === undefined) {
            if (!warnedMissingAlphabetHash) {
                warnedMissingAlphabetHash = true;
                warn("manifest 缺少 alphabetHash，按未验证字母表继续");
            }
        } else if (manifest.alphabetHash !== moveNamesFingerprint()) {
            throw new Error(
                `4x4 打乱池 alphabetHash 不匹配: ${manifest.alphabetHash} != ${moveNamesFingerprint()}`
            );
        }

        const bytes = chunk.bytes || null;
        if (!bytes) {
            warn(`分片 ${chunkIndex} 不是二进制数据，跳过 SHA-256`);
            return false;
        }
        if (!shard.sha256) {
            warn(`分片 ${chunkIndex} 缺少 sha256，按未验证分片继续`);
            return false;
        }
        if (!globalThis.crypto || !globalThis.crypto.subtle) {
            warn("当前环境不支持 crypto.subtle，跳过 SHA-256");
            return false;
        }
        const digest = hexOf(
            await globalThis.crypto.subtle.digest(
                "SHA-256",
                bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
            )
        );
        if (digest !== shard.sha256) {
            throw new Error(
                `4x4 打乱池分片 ${chunkIndex} SHA-256 不匹配: ${digest} != ${shard.sha256}`
            );
        }
        return true;
    }

    async function ensureManifestValidation(chunkIndex, promise, manifest) {
        const cached = await promise;
        if (!manifest || cached.checkedManifest) return cached;

        if (!cached.validationPromise) {
            cached.validationPromise = validateShard(
                manifest,
                chunkIndex,
                cached.chunk
            )
                .then((verified) => {
                    cached.verified = verified;
                    cached.checkedManifest = true;
                })
                .catch((error) => {
                    if (cache.get(chunkIndex) === promise) cache.delete(chunkIndex);
                    throw error;
                })
                .finally(() => {
                    cached.validationPromise = null;
                });
        }
        await cached.validationPromise;
        return cached;
    }

    async function getChunk(chunkIndex, manifest) {
        let promise = cache.get(chunkIndex);
        if (!promise) {
            promise = (async () => {
                const loaded = await loadShard(chunkIndex);
                const chunk = normalizeChunk(loaded, chunkIndex);
                const verified = await validateShard(manifest, chunkIndex, chunk);
                return {
                    chunk,
                    verified,
                    checkedManifest: Boolean(manifest),
                    validationPromise: null,
                };
            })();
            cache.set(chunkIndex, promise);
        }

        try {
            const cached = await ensureManifestValidation(
                chunkIndex,
                promise,
                manifest
            );
            cache.delete(chunkIndex);
            cache.set(chunkIndex, promise);
            while (cache.size > maxCachedChunks) {
                cache.delete(cache.keys().next().value);
            }
            return cached.chunk;
        } catch (error) {
            if (cache.get(chunkIndex) === promise) cache.delete(chunkIndex);
            throw error;
        }
    }

    function noteDroppedIndex() {
        droppedIndexes++;
        const warnThreshold = Math.max(1, Math.ceil(resolvedPoolSize * 0.05));
        if (!warnedDroppedIndexes && droppedIndexes > warnThreshold) {
            warnedDroppedIndexes = true;
            warn("池存在持续损坏的分片，已自动绕开超过 5% 的失败索引");
        }
    }

    function rebuildShuffleOrder() {
        const order = resolvedPoolSize <= 0x10000
            ? new Uint16Array(resolvedPoolSize)
            : new Uint32Array(resolvedPoolSize);
        for (let index = 0; index < resolvedPoolSize; index++) order[index] = index;

        // 标准 20,000 条池只占 40 KB。每轮一次性 Fisher–Yates 洗牌，
        // 之后每次仅同步推进游标，同一轮内不存在冲突和重抽预算。
        for (let index = resolvedPoolSize - 1; index > 0; index--) {
            const swapIndex = shuffleSource(index + 1);
            const value = order[index];
            order[index] = order[swapIndex];
            order[swapIndex] = value;
        }
        if (
            resolvedPoolSize > 1 &&
            previousIndex >= 0 &&
            order[0] === previousIndex
        ) {
            const candidate = shuffleSource(resolvedPoolSize - 1);
            if (
                !Number.isInteger(candidate) ||
                candidate < 0 ||
                candidate >= resolvedPoolSize - 1
            ) {
                throw new RangeError(`4x4 打乱池跨轮交换位置越界: ${candidate}`);
            }
            const swapIndex = candidate + 1;
            const value = order[0];
            order[0] = order[swapIndex];
            order[swapIndex] = value;
        }

        shuffleOrder = order;
        shufflePoolSize = resolvedPoolSize;
        shuffleCursor = 0;
        failedShuffleIndexes.length = 0;
        shuffleRound++;
    }

    function reserveIndex() {
        if (!withoutReplacement) {
            let index = previousIndex;
            for (let attempt = 0; attempt < 3; attempt++) {
                const candidate = randomIndex();
                if (
                    !Number.isInteger(candidate) ||
                    candidate < 0 ||
                    candidate >= resolvedPoolSize
                ) {
                    throw new RangeError(`4x4 打乱池索引越界: ${candidate}`);
                }
                index = candidate;
                if (index !== previousIndex || attempt === 2) break;
            }
            return { index, retries: 0 };
        }

        // 分片加载失败时把已抽到的索引放回待取队列，下一次重试仍可使用它。
        while (failedShuffleIndexes.length) {
            const failed = failedShuffleIndexes.pop();
            if (failed.index >= resolvedPoolSize) {
                noteDroppedIndex();
                continue;
            }
            return failed;
        }
        if (
            !shuffleOrder ||
            shufflePoolSize !== resolvedPoolSize ||
            shuffleCursor >= shuffleOrder.length
        ) {
            rebuildShuffleOrder();
        }

        const index = shuffleOrder[shuffleCursor++];
        return { index, retries: 0 };
    }

    return {
        async next() {
            // 必须先等 manifest 确定本轮池尺寸，再同步推进游标占位。
            const manifest = await getManifest();
            const { index, retries } = reserveIndex();
            try {
                const chunkIndex = Math.floor(index / resolvedChunkSize);
                const localIndex = index % resolvedChunkSize;
                if (chunkIndex >= resolvedChunkCount) {
                    throw new RangeError(
                        `4x4 打乱池索引超出 manifest 分片范围: ${index}`
                    );
                }
                const chunk = await getChunk(chunkIndex, manifest);
                if (localIndex >= chunk.count) {
                    throw new Error(
                        `4x4 打乱池条目不存在: ${chunkIndex}/${localIndex}`
                    );
                }
                const text = formatMoves(chunk, localIndex);
                if (!text) {
                    throw new Error(
                        `4x4 打乱池条目不存在: ${chunkIndex}/${localIndex}`
                    );
                }
                previousIndex = index;
                return text;
            } catch (error) {
                if (withoutReplacement) {
                    if (retries < FAILED_INDEX_RETRY_LIMIT) {
                        failedShuffleIndexes.push({
                            index,
                            retries: retries + 1,
                        });
                    } else {
                        noteDroppedIndex();
                    }
                }
                throw error;
            }
        },

        cachedChunkCount() {
            return cache.size;
        },

        droppedIndexCount() {
            return droppedIndexes;
        },

        usedIndexCount() {
            return withoutReplacement
                ? shuffleCursor - failedShuffleIndexes.length
                : 0;
        },

        drawnInRoundCount() {
            return withoutReplacement
                ? shuffleCursor - failedShuffleIndexes.length
                : 0;
        },

        roundNumber() {
            return withoutReplacement ? shuffleRound : 0;
        },

        remainingInRoundCount() {
            return withoutReplacement && shuffleOrder
                ? shuffleOrder.length - shuffleCursor + failedShuffleIndexes.length
                : resolvedPoolSize;
        },
    };
}
