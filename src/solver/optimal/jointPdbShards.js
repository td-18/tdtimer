// 联合表 cperm × slice 的分片入口（阶段 B 补齐）。
//
// `data/333-joint-pdb/shards.json` 由 tools/build-333-shard-manifests.mjs 生成，
// 只记录 cperm-slice.bin 的 1 MiB 字节区间与每片 SHA-256，不复制 19.0 MiB 数据。
// 浏览器用 HTTP Range 取片，Node 工具按文件偏移读。
//
// 返回的 pdb 兼容 `cpermSliceBoundLayer`：`distance[index]` 在分片未加载时返回
// null，`createLayeredHtmBound` 把它当作「本层当前不可用」跳过。

import { CPERM_SLICE_NAME, CPERM_SLICE_STATE_COUNT } from "./jointPdb.js";
import {
    createShardedDistanceFacade,
    createShardedTable,
    parseShardManifest,
} from "./shardedTable.js";

export const JOINT_PDB_SHARD_MANIFEST_FILE = "shards.json";
export const JOINT_PDB_SHARD_MANIFEST_KIND = "joint-pdb-ranges";

function findByMeta(manifest, file, stateCount) {
    const table = manifest.tables.find((row) => row.file === file || row.name === CPERM_SLICE_NAME);
    if (!table) throw new RangeError(`分片清单缺少 ${CPERM_SLICE_NAME}`);
    if (table.stateCount !== stateCount) {
        throw new RangeError(`${CPERM_SLICE_NAME} 状态数 ${table.stateCount} 与 ${stateCount} 不符`);
    }
    return table;
}

/**
 * 根据分片清单创建 cperm × slice 的可查询对象。
 * `loadShard(shard, { signal })` 负责真正读取一个字节区间。
 */
export function createShardedCpermSlicePdb(manifestInput, {
    loadShard,
    byteBudgetBytes = Infinity,
    maxShardLoads = Infinity,
    maxConcurrent = 4,
    signal = null,
    onEvent = null,
} = {}) {
    const manifest = parseShardManifest(manifestInput);
    if (manifest.kind !== JOINT_PDB_SHARD_MANIFEST_KIND) {
        throw new RangeError(`分片清单 kind ${manifest.kind} 不是 ${JOINT_PDB_SHARD_MANIFEST_KIND}`);
    }
    const tableToken = findByMeta(manifest, "cperm-slice.bin", CPERM_SLICE_STATE_COUNT);
    const reader = createShardedTable(tableToken, {
        loadShard,
        byteBudgetBytes,
        maxShardLoads,
        maxConcurrent,
        signal,
        onEvent,
    });
    const pdb = Object.freeze({
        name: CPERM_SLICE_NAME,
        stateCount: CPERM_SLICE_STATE_COUNT,
        sharded: true,
        reader,
        distance: createShardedDistanceFacade(reader),
    });

    return Object.freeze({
        pdb,
        manifest,
        reader,
        preload: (...args) => reader.preload(...args),
        stats: () => reader.stats(),
        dispose: () => reader.dispose(),
    });
}
