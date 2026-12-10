// 参考口径三张大表的落盘数据入口。
// 数据目录 data/333-reference-pdb/ 由 tools/build-333-reference-pdbs.mjs 生成；
// 每个文件是 1 字节/状态的 HTM 投影距离，索引与各 PDB 模块的查询函数一致。

export const REFERENCE_PDB_FILES = Object.freeze({
    corner: Object.freeze({
        file: "corner-permutation-orientation.bin",
        stateCount: 88_179_840,
    }),
    edgeA: Object.freeze({
        file: "six-edge-permutation-orientation-a.bin",
        stateCount: 42_577_920,
        edges: Object.freeze([0, 1, 2, 3, 4, 5]),
    }),
    edgeB: Object.freeze({
        file: "six-edge-permutation-orientation-b.bin",
        stateCount: 42_577_920,
        edges: Object.freeze([6, 7, 8, 9, 10, 11]),
    }),
});

// 直接复用一个已载入的字节数组，不做拷贝；长度不符时拒绝。
export function createReferencePdb(kind, bytes) {
    const meta = REFERENCE_PDB_FILES[kind];
    if (!meta) throw new RangeError(`未知参考表：${kind}`);
    if (!(bytes instanceof Uint8Array)) throw new TypeError("参考表数据必须是 Uint8Array");
    if (bytes.length !== meta.stateCount) {
        throw new RangeError(`${meta.file} 长度 ${bytes.length} 与 ${meta.stateCount} 不符`);
    }
    return {
        name: kind,
        distance: bytes,
        stateCount: meta.stateCount,
        edges: meta.edges ? [...meta.edges] : undefined,
    };
}

/**
 * 读取三张表。readBinary(fileName) 返回 Uint8Array / Buffer，可为异步。
 * 返回 { corner, edgeA, edgeB }，可直接传给各 LowerBound 查询或 createReferenceHtmLowerBound。
 */
export async function loadReferencePdbTables(readBinary) {
    if (typeof readBinary !== "function") throw new TypeError("必须提供 readBinary(fileName)");
    const kinds = Object.keys(REFERENCE_PDB_FILES);
    const loaded = await Promise.all(kinds.map((kind) => readBinary(REFERENCE_PDB_FILES[kind].file)));
    const tables = {};
    for (let index = 0; index < kinds.length; index++) {
        tables[kinds[index]] = createReferencePdb(kinds[index], loaded[index]);
    }
    return tables;
}
