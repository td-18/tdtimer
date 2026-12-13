// 对称压缩角表的分片入口（阶段 B 补齐）。
//
// `data/333-symmetry-pdb/shards.json` 由 tools/build-333-symmetry-shards.mjs 生成，
// 描述位图与 4-bit 距离文件的 1 MiB 字节区间；`corner.ranks.bin` 是每 256 bit
// 块的前缀置位数（Uint32 LE，1.31 MiB），避免分片模式下扫描全量位图。
//
// 查询链：cube -> canonical key（16 对称取最小）-> rank（rank 前缀 + 本块前缀）
// -> 4-bit 距离。任一所需字节未加载时返回 null，`createLayeredHtmBound` 跳过本层，
// 只退回较弱下界，绝不把缺片当剪枝依据。
//
// bitset 未加载 32 字节块时只需加载包含该块的分片；距离文件按 rank>>1 取单字节。

import { getCPerm, getTwist } from "../../scramble/wca/puzzles/333/cubie.js";
import {
    SYMMETRY_CORNER_BLOCK_BITS,
    SYMMETRY_CORNER_GROUP_SIZE,
    SYMMETRY_CORNER_STATE_COUNT,
    buildSymmetryCornerTransforms,
    createSymmetryCornerCanonical,
} from "./symmetryCornerPdb.js";
import { createShardedBlob, parseShardManifest } from "./shardedTable.js";

export const SYMMETRY_CORNER_SHARD_MANIFEST_FILE = "shards.json";
export const SYMMETRY_CORNER_SHARD_MANIFEST_KIND = "symmetry-corner-ranges";
export const SYMMETRY_CORNER_RANKS_FILE = "corner.ranks.bin";
export const SYMMETRY_CORNER_BLOCK_BYTES = SYMMETRY_CORNER_BLOCK_BITS / 8;
export const SYMMETRY_CORNER_RANK_ENTRIES =
    Math.ceil(SYMMETRY_CORNER_STATE_COUNT / SYMMETRY_CORNER_BLOCK_BITS) + 1;

const POPCOUNT16 = new Uint8Array(1 << 16);
for (let value = 1; value < POPCOUNT16.length; value++) {
    POPCOUNT16[value] = POPCOUNT16[value >> 1] + (value & 1);
}

function sha256Hex(bytes) {
    return crypto.subtle.digest("SHA-256", bytes).then((digest) => (
        Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("")
    ));
}

function findTable(manifest, kind) {
    const table = manifest.tables.find((row) => row.name === kind);
    if (!table) throw new RangeError(`对称角表分片清单缺少 ${kind}`);
    return table;
}

/**
 * 根据分片清单与 rank 前缀创建压缩角表查询对象。
 * `loadShard(shard, { signal })` 读取一个字节区间；`ranksBytes` 是 corner.ranks.bin。
 */
export function createShardedSymmetryCorner(manifestInput, {
    ranksBytes,
    loadShard,
    byteBudgetBytes = Infinity,
    maxShardLoads = Infinity,
    maxConcurrent = 4,
    signal = null,
    onEvent = null,
} = {}) {
    const manifest = parseShardManifest(manifestInput);
    if (manifest.kind !== SYMMETRY_CORNER_SHARD_MANIFEST_KIND) {
        throw new RangeError(`分片清单 kind ${manifest.kind} 不是 ${SYMMETRY_CORNER_SHARD_MANIFEST_KIND}`);
    }
    if (!(ranksBytes instanceof Uint8Array)) throw new TypeError("ranksBytes 必须是 Uint8Array");
    const expectedRanksBytes = SYMMETRY_CORNER_RANK_ENTRIES * 4;
    if (ranksBytes.length !== expectedRanksBytes) {
        throw new RangeError(`rank 前缀长度 ${ranksBytes.length} 与 ${expectedRanksBytes} 不符`);
    }
    if (manifest.ranks && typeof manifest.ranks.sha256 === "string") {
        // 同步入口无法 await，交给调用方在读取后校验；这里只核对声明的长度。
        if (manifest.ranks.bytes !== ranksBytes.length) {
            throw new RangeError(`rank 前缀长度 ${ranksBytes.length} 与清单 ${manifest.ranks.bytes} 不符`);
        }
        if (manifest.ranks.entries !== SYMMETRY_CORNER_RANK_ENTRIES) {
            throw new RangeError(`rank 条目数 ${manifest.ranks.entries} 与 ${SYMMETRY_CORNER_RANK_ENTRIES} 不符`);
        }
    }

    const bitsetMeta = findTable(manifest, "bitset");
    const distancesMeta = findTable(manifest, "distances");
    const totalBytes = bitsetMeta.bytes + distancesMeta.bytes;
    const budgetFor = (table) => (byteBudgetBytes === Infinity
        ? Infinity
        : Math.floor((byteBudgetBytes * table.bytes) / totalBytes));

    const bitset = createShardedBlob(bitsetMeta, {
        loadShard,
        byteBudgetBytes: budgetFor(bitsetMeta),
        maxShardLoads,
        maxConcurrent,
        signal,
        onEvent,
    });
    const distances = createShardedBlob(distancesMeta, {
        loadShard,
        byteBudgetBytes: budgetFor(distancesMeta),
        maxShardLoads,
        maxConcurrent,
        signal,
        onEvent,
    });

    const ranks = new DataView(ranksBytes.buffer, ranksBytes.byteOffset, ranksBytes.byteLength);
    const transforms = buildSymmetryCornerTransforms();
    if (transforms.permutationTable.length !== SYMMETRY_CORNER_GROUP_SIZE * 40_320) {
        throw new RangeError("对称变换表维度与实现不符");
    }
    const canonical = createSymmetryCornerCanonical(transforms);
    const bitsetBytes = bitsetMeta.bytes;

    function rankOf(key) {
        const block = key >>> 8;
        const blockOffset = block * SYMMETRY_CORNER_BLOCK_BYTES;
        const available = Math.min(SYMMETRY_CORNER_BLOCK_BYTES, bitsetBytes - blockOffset);
        const bytes = bitset.rangeAt(blockOffset, available);
        if (bytes === null) return null;

        // 按 16 bit 字读取，避免视图对齐要求；块内偏移 0..BLOCK_WORDS16-1。
        const wordCount = (key & (SYMMETRY_CORNER_BLOCK_BITS - 1)) >>> 4;
        const word = (index) => bytes[index * 2] | (bytes[index * 2 + 1] << 8);
        let count = 0;
        for (let index = 0; index < wordCount; index++) count += POPCOUNT16[word(index)];
        const remainder = key & 15;
        if (remainder) count += POPCOUNT16[word(wordCount) & ((1 << remainder) - 1)];
        return ranks.getUint32(block * 4, true) + count;
    }

    function query(cube) {
        const key = canonical(getCPerm(cube), getTwist(cube));
        const rank = rankOf(key);
        if (rank === null) return null;
        const packed = distances.byteAt(rank >> 1);
        if (packed === null) return null;
        return (packed >> ((rank & 1) * 4)) & 0x0f;
    }

    // 前沿预取：先补齐位图块，再按 rank 补齐距离字节；缺任何一块都返回 true。
    function prefetch(cube) {
        const key = canonical(getCPerm(cube), getTwist(cube));
        const blockOffset = (key >>> 8) * SYMMETRY_CORNER_BLOCK_BYTES;
        if (bitset.prefetchOffset(blockOffset)) return true;
        const rank = rankOf(key);
        if (rank === null) return true;
        return distances.prefetchOffset(rank >> 1);
    }

    function whenIdle() {
        return Promise.all([bitset.whenIdle(), distances.whenIdle()]).then(() => undefined);
    }

    async function preload() {
        const [bitsetResult, distancesResult] = await Promise.all([
            bitset.preload(),
            distances.preload(),
        ]);
        return {
            tables: [
                { name: bitset.name, ...bitsetResult },
                { name: distances.name, ...distancesResult },
            ],
        };
    }

    function stats() {
        return [
            { name: bitset.name, ...bitset.stats() },
            { name: distances.name, ...distances.stats() },
        ];
    }

    function dispose() {
        bitset.dispose("disposed");
        distances.dispose("disposed");
    }

    return Object.freeze({
        query,
        distance: query,
        prefetch,
        whenIdle,
        manifest,
        bitset,
        distances,
        readers: Object.freeze([bitset, distances]),
        preload,
        stats,
        dispose,
    });
}

/** 校验 rank 前缀文件与清单声明的 SHA-256 一致。 */
export async function verifySymmetryCornerRanks(manifest, ranksBytes) {
    if (!(ranksBytes instanceof Uint8Array)) throw new TypeError("ranksBytes 必须是 Uint8Array");
    if (manifest.ranks?.bytes !== ranksBytes.length) {
        throw new RangeError(`rank 前缀长度 ${ranksBytes.length} 与清单 ${manifest.ranks?.bytes} 不符`);
    }
    if (typeof manifest.ranks?.sha256 === "string") {
        const actual = await sha256Hex(ranksBytes);
        if (actual !== manifest.ranks.sha256) throw new RangeError("rank 前缀 SHA-256 不符");
    }
}
