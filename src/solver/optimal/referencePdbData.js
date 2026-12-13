// 参考口径三张大表的落盘数据入口。
// 数据目录 data/333-reference-pdb/ 由 tools/build-333-reference-pdbs.mjs 生成；
// 每个文件是 1 字节/状态的 HTM 投影距离，索引与各 PDB 模块的查询函数一致。

export const REFERENCE_PDB_MANIFEST_FILE = "manifest.json";

export const REFERENCE_PDB_FILES = Object.freeze({
    corner: Object.freeze({
        file: "corner-permutation-orientation.bin",
        stateCount: 88_179_840,
        manifestName: "corner-permutation-orientation",
    }),
    edgeA: Object.freeze({
        file: "six-edge-permutation-orientation-a.bin",
        stateCount: 42_577_920,
        edges: Object.freeze([0, 1, 2, 3, 4, 5]),
        manifestName: "six-edge-permutation-orientation-a",
    }),
    edgeB: Object.freeze({
        file: "six-edge-permutation-orientation-b.bin",
        stateCount: 42_577_920,
        edges: Object.freeze([6, 7, 8, 9, 10, 11]),
        manifestName: "six-edge-permutation-orientation-b",
    }),
});

export const REFERENCE_PDB_TOTAL_BYTES = 173_335_680;

async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function asUint8Array(bytes) {
    if (bytes instanceof Uint8Array) return bytes;
    throw new TypeError("参考表数据必须是 Uint8Array");
}

function readManifestBytes(bytes) {
    const manifest = JSON.parse(new TextDecoder().decode(asUint8Array(bytes)));
    if (manifest?.version !== 1 || manifest.encoding !== "distance-bytes") {
        throw new RangeError("参考三表 manifest 版本或编码不符");
    }
    if (!Array.isArray(manifest.tables) || manifest.tables.length !== 3) {
        throw new RangeError("参考三表 manifest 缺少三张表条目");
    }
    if (manifest.totalBytes !== REFERENCE_PDB_TOTAL_BYTES) {
        throw new RangeError(`参考三表 totalBytes ${manifest.totalBytes} 与 ${REFERENCE_PDB_TOTAL_BYTES} 不符`);
    }
    return manifest;
}

function manifestEntry(manifest, kind) {
    const meta = REFERENCE_PDB_FILES[kind];
    const entry = manifest.tables.find((row) => row.name === meta.manifestName || row.file === meta.file);
    if (!entry) throw new RangeError(`manifest 缺少 ${meta.manifestName}`);
    return entry;
}

// 直接复用一个已载入的字节数组，不做拷贝；长度不符时拒绝。
export function createReferencePdb(kind, bytes) {
    const meta = REFERENCE_PDB_FILES[kind];
    if (!meta) throw new RangeError(`未知参考表：${kind}`);
    const data = asUint8Array(bytes);
    if (data.length !== meta.stateCount) {
        throw new RangeError(`${meta.file} 长度 ${data.length} 与 ${meta.stateCount} 不符`);
    }
    return {
        name: kind,
        distance: data,
        stateCount: meta.stateCount,
        edges: meta.edges ? [...meta.edges] : undefined,
    };
}

/**
 * 读取三张表。readBinary(fileName) 返回 Uint8Array / Buffer，可为异步。
 * verifyManifest=true 时额外校验 manifest.json 的长度与 SHA-256（Worker 路径用）。
 * 返回 { corner, edgeA, edgeB, manifest? }。
 */
export async function loadReferencePdbTables(readBinary, { verifyManifest = false } = {}) {
    if (typeof readBinary !== "function") throw new TypeError("必须提供 readBinary(fileName)");
    const kinds = Object.keys(REFERENCE_PDB_FILES);
    let manifest = null;
    if (verifyManifest) {
        manifest = readManifestBytes(await readBinary(REFERENCE_PDB_MANIFEST_FILE));
    }

    const loaded = await Promise.all(kinds.map(async (kind) => {
        const meta = REFERENCE_PDB_FILES[kind];
        const bytes = asUint8Array(await readBinary(meta.file));
        if (manifest) {
            const entry = manifestEntry(manifest, kind);
            if (bytes.length !== entry.bytes) {
                throw new RangeError(`${meta.file} 长度 ${bytes.length} 与 manifest ${entry.bytes} 不符`);
            }
            if (typeof entry.sha256 !== "string") {
                throw new RangeError(`manifest 缺少 ${meta.manifestName} 的 sha256`);
            }
            const actual = await sha256Hex(bytes);
            if (actual !== entry.sha256) {
                throw new RangeError(`${meta.file} SHA-256 不符`);
            }
        }
        return createReferencePdb(kind, bytes);
    }));

    const tables = {};
    for (let index = 0; index < kinds.length; index++) {
        tables[kinds[index]] = loaded[index];
    }
    if (manifest) tables.manifest = manifest;
    return tables;
}
