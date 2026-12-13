// 参考口径三表的分片入口（阶段 B）。
//
// `data/333-reference-pdb/shards.json` 由 tools/build-333-shard-manifests.mjs 生成，
// 只记录每张表的文件、状态数、整体 SHA-256，以及按固定字节区间切分的每片哈希。
// 数据文件仍是原来的三个 .bin，分片通过 HTTP Range / 文件偏移按需读取，
// 不复制 165 MiB 的数据，也不改变现有整表加载路径。
//
// 返回的 pdb 对象兼容现有 BoundLayer 构造函数：`distance[index]` 在分片未加载时
// 返回 null，`createLayeredHtmBound` 会把它当作「本层当前不可用」跳过。

import { createShardedTable, parseShardManifest } from "./shardedTable.js";
import { REFERENCE_PDB_FILES } from "./referencePdbData.js";

export const REFERENCE_PDB_SHARD_MANIFEST_FILE = "shards.json";
export const REFERENCE_PDB_SHARD_MANIFEST_KIND = "reference-pdb-ranges";

/** 把索引读取包装成现有 PDB 层的 `distance[index]` 形态。 */
function createDistanceFacade(table) {
    return new Proxy(Object.create(null), {
        get(_target, property) {
            if (typeof property === "symbol") return undefined;
            const index = Number(property);
            if (!Number.isInteger(index) || index < 0) return undefined;
            return table.get(index);
        },
    });
}

function tableByName(manifest, meta) {
    const table = manifest.tables.find((row) => row.name === meta.manifestName || row.file === meta.file);
    if (!table) throw new RangeError(`分片清单缺少 ${meta.manifestName}`);
    if (table.stateCount !== meta.stateCount) {
        throw new RangeError(`${meta.manifestName} 状态数 ${table.stateCount} 与 ${meta.stateCount} 不符`);
    }
    return table;
}

/**
 * 根据分片清单创建参考三表的可查询对象。
 * `loadShard(shard, { signal })` 负责真正读取一个字节区间。
 */
export function createShardedReferencePdbTables(manifestInput, {
    loadShard,
    byteBudgetBytes = Infinity,
    maxConcurrent = 4,
    signal = null,
    onEvent = null,
} = {}) {
    const manifest = parseShardManifest(manifestInput);
    if (manifest.kind !== REFERENCE_PDB_SHARD_MANIFEST_KIND) {
        throw new RangeError(`分片清单 kind ${manifest.kind} 不是 ${REFERENCE_PDB_SHARD_MANIFEST_KIND}`);
    }

    const tables = {};
    const readers = [];
    const totalBytes = manifest.totalBytes;
    for (const kind of Object.keys(REFERENCE_PDB_FILES)) {
        const meta = REFERENCE_PDB_FILES[kind];
        const tableMeta = tableByName(manifest, meta);
        // 预算按表字节占比分配，避免一张表吃掉全部额度。
        const tableBudget = byteBudgetBytes === Infinity
            ? Infinity
            : Math.floor((byteBudgetBytes * tableMeta.bytes) / totalBytes);
        const reader = createShardedTable(tableMeta, {
            loadShard,
            byteBudgetBytes: tableBudget,
            maxConcurrent,
            signal,
            onEvent,
        });
        readers.push(reader);
        tables[kind] = {
            name: kind,
            stateCount: meta.stateCount,
            edges: meta.edges ? [...meta.edges] : undefined,
            sharded: true,
            reader,
            distance: createDistanceFacade(reader),
        };
    }

    async function preload() {
        const results = await Promise.all(readers.map((reader) => reader.preload()));
        return {
            tables: readers.map((reader, index) => ({
                name: reader.name,
                ...results[index],
            })),
        };
    }

    function stats() {
        return readers.map((reader) => ({ name: reader.name, ...reader.stats() }));
    }

    function dispose() {
        for (const reader of readers) reader.dispose();
    }

    return Object.freeze({
        corner: tables.corner,
        edgeA: tables.edgeA,
        edgeB: tables.edgeB,
        manifest,
        readers: Object.freeze(readers),
        preload,
        stats,
        dispose,
    });
}
