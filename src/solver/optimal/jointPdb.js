// cperm × slice 联合投影表：40,320 × 495 = 19,958,400 个状态。
//
// 坐标与动作定义直接复用 `cubie.js`：cperm 用 getCPerm 的 Lehmer 编号（0–40319），
// slice 用 getSlice 的 4-of-12 组合编号（0–494），联合索引 = cperm * 495 + slice。
// 本模块只做坐标计算与查询；数据加载、manifest 校验留给阶段 B 的分片读取器。

import { getCPerm, getMoveCubes, getSlice } from "../../scramble/wca/puzzles/333/cubie.js";

export const CPERM_SLICE_NAME = "cperm-slice";
export const CPERM_SLICE_FILE = "cperm-slice.bin";
export const CPERM_SLICE_MANIFEST_FILE = "manifest.json";
export const CPERM_SLICE_STATE_COUNT = 19_958_400;
export const JOINT_PDB_COORDINATE_VERSION = "cperm-slice-v1";

/** 联合索引：与 `tools/build-333-joint-pdbs.mjs` 的 BFS 编号完全一致。 */
export function cpermSliceIndex(cube) {
    return getCPerm(cube) * 495 + getSlice(cube);
}

async function sha256Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

/**
 * 18 个动作的块级定义指纹，供 manifest 记录与读取端复核。
 * 只依赖 `getMoveCubes()`，不依赖任何坐标表，改动动作定义会直接改变指纹。
 */
export function jointPdbActionFingerprint() {
    const text = getMoveCubes().map((cube) => [
        cube.cp.join(","),
        cube.co.join(","),
        cube.ep.join(","),
        cube.eo.join(","),
    ].join("|")).join("\n");
    return sha256Hex(text);
}

/** 校验并包装 1 字节/状态的落盘距离表；不做任何 I/O。 */
export function createCpermSlicePdb(bytes) {
    if (!(bytes instanceof Uint8Array)) {
        throw new TypeError("cperm-slice 数据必须是 Uint8Array");
    }
    if (bytes.length !== CPERM_SLICE_STATE_COUNT) {
        throw new RangeError(`cperm-slice 长度 ${bytes.length} 与 ${CPERM_SLICE_STATE_COUNT} 不符`);
    }
    return Object.freeze({
        name: CPERM_SLICE_NAME,
        stateCount: CPERM_SLICE_STATE_COUNT,
        distance: bytes,
    });
}

export function cpermSliceLowerBound(cube, pdb) {
    return pdb.distance[cpermSliceIndex(cube)];
}

// distance 可以是整表 Uint8Array，也可以是分片读取器的索引代理：
// 未加载分片返回 null，layeredBound 会跳过本层，不把缺片当剪枝依据。
export function cpermSliceBoundLayer(pdb) {
    if (!pdb || pdb.distance === null || pdb.distance === undefined) {
        throw new TypeError("cperm-slice 下界层需要 distance 数据");
    }
    const layer = {
        name: CPERM_SLICE_NAME,
        admissible: true,
        query: (cube) => cpermSliceLowerBound(cube, pdb),
    };
    // 分片表附带前沿预取与等待钩子；整表没有 reader，保持纯同步层。
    if (pdb.reader?.prefetchIndex) {
        layer.prefetch = (cube) => pdb.reader.prefetchIndex(cpermSliceIndex(cube));
        layer.whenIdle = () => pdb.reader.whenIdle();
    }
    return layer;
}
