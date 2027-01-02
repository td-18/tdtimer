// CubeRoot / cs0x7f cube48opt H48 原生剪枝表（Opt1–Opt5）的纯 JS 解码与下界。
//
// 表体由 MIT 许可的 cube48opt-wasm 生成器产出（见 data/333-native-opt/ 与
// THIRD_PARTY_NOTICES.md）。坐标小表来自同次 init 后的 WASM 线性内存前缀
// （small-memory.bin）。本模块不加载 WASM，只读落盘字节。
//
// 与 TDtimer CubieCube 的槽位/块编号映射 ρ（native→td）：
//   角 [0,2,5,7,4,6,1,3]、棱 [1,3,7,5,0,4,6,2,8,9,10,11]；
// 角朝向恒等；棱翻转需在原生槽/块编号上 XOR 规范差
//   [0,0,0,0,1,1,1,1,0,0,0,0]（Opt1 不读 EO，Opt2+ 必须）。
// 坐标打包只保留 11 位 EO（与上游 eo & 2047 一致）。
// Opt3–Opt5：orientationBits = 档位；坐标 LUT 偏移与 Opt2 同为 96；
// small-memory 文件更长（888,224），但坐标只读前 816,952 字节。

import { CubieCube, getMoveCubes } from "../../scramble/wca/puzzles/333/cubie.js";

export const NATIVE_H48_VARIANTS = Object.freeze({
    1: Object.freeze({
        id: 1,
        label: "Opt1",
        directory: "opt1",
        tableFile: "h48prun01.dat",
        smallFile: "small-memory.bin",
        tableBytes: 30_401_280,
        smallBytes: 816_856,
        xorChecksum: 0x780e1cba,
        maxBound: 10,
        orientationBits: 0,
        memoryShift: 0,
        separationShift: 0,
        // 实验勾选门禁：约 30 MiB 表 + 小表；低于此设备内存时拒绝加载。
        minDeviceMemoryGiB: 1,
    }),
    2: Object.freeze({
        id: 2,
        label: "Opt2",
        directory: "opt2",
        tableFile: "h48prun31h2.dat",
        smallFile: "small-memory.bin",
        tableBytes: 121_605_120,
        smallBytes: 816_952,
        xorChecksum: 0xb3cd3a38,
        maxBound: 11,
        orientationBits: 2,
        memoryShift: 96,
        separationShift: 96,
        minDeviceMemoryGiB: 2,
    }),
    3: Object.freeze({
        id: 3,
        label: "Opt3",
        directory: "opt3",
        tableFile: "h48prun31h3.dat",
        smallFile: "small-memory.bin",
        tableBytes: 243_210_240,
        smallBytes: 888_224,
        xorChecksum: 0x8185c3b4,
        maxBound: 11,
        orientationBits: 3,
        memoryShift: 96,
        separationShift: 96,
        minDeviceMemoryGiB: 4,
    }),
    4: Object.freeze({
        id: 4,
        label: "Opt4",
        directory: "opt4",
        tableFile: "h48prun31h4.dat",
        smallFile: "small-memory.bin",
        tableBytes: 486_420_480,
        smallBytes: 888_224,
        xorChecksum: 0xe03723c6,
        maxBound: 12,
        orientationBits: 4,
        memoryShift: 96,
        separationShift: 96,
        minDeviceMemoryGiB: 8,
    }),
    5: Object.freeze({
        id: 5,
        label: "Opt5",
        directory: "opt5",
        tableFile: "h48prun31h5.dat",
        smallFile: "small-memory.bin",
        tableBytes: 972_840_960,
        smallBytes: 888_224,
        xorChecksum: 0x456aa3c7,
        maxBound: 12,
        orientationBits: 5,
        memoryShift: 96,
        separationShift: 96,
        minDeviceMemoryGiB: 8,
    }),
});

export const CORNER_NATIVE_TO_TD = Object.freeze([0, 2, 5, 7, 4, 6, 1, 3]);
export const EDGE_NATIVE_TO_TD = Object.freeze([1, 3, 7, 5, 0, 4, 6, 2, 8, 9, 10, 11]);
export const CORNER_TD_TO_NATIVE = Object.freeze((() => {
    const inv = new Array(8);
    CORNER_NATIVE_TO_TD.forEach((td, native) => { inv[td] = native; });
    return inv;
})());
export const EDGE_TD_TO_NATIVE = Object.freeze((() => {
    const inv = new Array(12);
    EDGE_NATIVE_TO_TD.forEach((td, native) => { inv[td] = native; });
    return inv;
})());
// 原生棱翻转规范差：flipNative = eo_td XOR a[nativeSlot] XOR b[nativePiece]。
// 与 CubeRoot 物理映射一致；复原态下 a[i]^b[i]=0，故恒等排列仍为 0。
export const NATIVE_EDGE_FLIP_DELTA = Object.freeze([0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0]);

export const NATIVE_H48_CORNER_RAW_COUNT = 70 * 2187; // 153,090
export const NATIVE_H48_CORNER_CLASSES = 3393;
export const NATIVE_H48_EDGE_STRIDE = 70 * 512;

const SNAPSHOT_BASE = 816_856;

function asUint8Array(bytes) {
    if (bytes instanceof Uint8Array) return bytes;
    throw new TypeError("原生表数据必须是 Uint8Array");
}

function readU32LE(bytes, offset) {
    return bytes[offset]
        | (bytes[offset + 1] << 8)
        | (bytes[offset + 2] << 16)
        | (bytes[offset + 3] << 24);
}

function readU16LE(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
}

async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function variantMeta(variant) {
    const meta = NATIVE_H48_VARIANTS[variant];
    if (!meta) throw new RangeError(`不支持的原生表档位：${variant}`);
    return meta;
}

/** 设备内存门禁：有 navigator.deviceMemory 时按 GiB 拒绝；未知则放行由体积校验兜底。 */
export function nativeH48MemoryGate(variant, { deviceMemoryGiB = null } = {}) {
    const meta = variantMeta(variant);
    const memory = deviceMemoryGiB == null
        ? (typeof navigator !== "undefined" && typeof navigator.deviceMemory === "number"
            ? navigator.deviceMemory
            : null)
        : deviceMemoryGiB;
    if (memory == null) return { ok: true, reason: null, requiredGiB: meta.minDeviceMemoryGiB };
    if (memory < meta.minDeviceMemoryGiB) {
        return {
            ok: false,
            reason: `${meta.label} 需要约 ≥${meta.minDeviceMemoryGiB} GiB deviceMemory，当前 ${memory}`,
            requiredGiB: meta.minDeviceMemoryGiB,
        };
    }
    return { ok: true, reason: null, requiredGiB: meta.minDeviceMemoryGiB };
}

/**
 * 把 TDtimer CubieCube 编成原生 8 角 + 12 棱字节（与 cube48opt cubie 一致）。
 * 可传入可复用的 corners/edges 缓冲以避免热路径分配。
 */
export function cubieToNativeBytes(cube, corners = new Uint8Array(8), edges = new Uint8Array(12)) {
    for (let nativeSlot = 0; nativeSlot < 8; nativeSlot++) {
        const tdSlot = CORNER_NATIVE_TO_TD[nativeSlot];
        corners[nativeSlot] = (cube.co[tdSlot] << 3) | CORNER_TD_TO_NATIVE[cube.cp[tdSlot]];
    }
    for (let nativeSlot = 0; nativeSlot < 12; nativeSlot++) {
        const tdSlot = EDGE_NATIVE_TO_TD[nativeSlot];
        const nativePiece = EDGE_TD_TO_NATIVE[cube.ep[tdSlot]];
        const flip = cube.eo[tdSlot]
            ^ NATIVE_EDGE_FLIP_DELTA[nativeSlot]
            ^ NATIVE_EDGE_FLIP_DELTA[nativePiece];
        edges[nativeSlot] = (nativePiece << 1) | flip;
    }
    return { corners, edges };
}

/** 从 small-memory.bin 解析坐标 LUT（Opt1 无偏移；Opt2+ 偏移 96）。 */
export function createNativeH48CoordTables(smallBytes, variant = 1) {
    const meta = variantMeta(variant);
    const small = asUint8Array(smallBytes);
    if (small.length !== meta.smallBytes) {
        throw new RangeError(`${meta.label} small-memory 长度 ${small.length} 与 ${meta.smallBytes} 不符`);
    }
    const delta = meta.memoryShift;
    const sepDelta = meta.separationShift;
    // Opt2 文件恰为 SNAPSHOT_BASE+96；Opt3+ 同布局但文件更长，坐标只读前缀。
    if (small.length < SNAPSHOT_BASE + delta) {
        throw new RangeError(`${meta.label} small-memory 短于坐标前缀 ${SNAPSHOT_BASE + delta}`);
    }

    const cornerClass = new Uint32Array(NATIVE_H48_CORNER_RAW_COUNT);
    const cornerOff = 204_496 + delta;
    for (let i = 0; i < NATIVE_H48_CORNER_RAW_COUNT; i++) {
        const value = readU32LE(small, cornerOff + i * 4) >>> 0;
        const cls = value >>> 6;
        const sym = value & 63;
        if (cls >= NATIVE_H48_CORNER_CLASSES || sym >= 48) {
            throw new RangeError(`${meta.label} cornerRawToSym 含非法项`);
        }
        cornerClass[i] = value;
    }

    const symmetries = Array.from({ length: 48 }, (_, index) => {
        const offset = 189_856 + delta + 20 * index;
        return Uint8Array.from(small.subarray(offset, offset + 20));
    });
    const symmetriesFlat = Uint8Array.from(small.subarray(189_856 + delta, 189_856 + delta + 48 * 20));
    const symmetryInverse = Uint8Array.from(small.subarray(195_792 + delta, 195_840 + delta));
    if (symmetryInverse.some((value) => value >= 48)) {
        throw new RangeError(`${meta.label} symmetryInverse 非法`);
    }

    const separation8 = Uint8Array.from(small.subarray(6_560 + sepDelta, 6_688 + sepDelta));
    const separation12 = new Uint16Array(2048);
    const sep12Off = 6_688 + sepDelta;
    for (let i = 0; i < 2048; i++) {
        separation12[i] = readU16LE(small, sep12Off + i * 2);
    }

    // 独立重建 4-of-8 / 4-of-12 填充映射，防止错档小表。
    let rank8 = 0;
    let rank12 = 2;
    for (let mask = 4095; mask >= 0; mask--) {
        let bits = 0;
        for (let value = mask; value; value &= value - 1) bits += 1;
        if (bits !== 4) continue;
        if (mask < 256) {
            if (separation8[mask & 127] !== rank8) {
                throw new RangeError(`${meta.label} separation8 与重建映射不符`);
            }
            rank8 += 1;
        }
        if (separation12[mask & 2047] !== rank12) {
            throw new RangeError(`${meta.label} separation12 与重建映射不符`);
        }
        rank12 += 1;
        if ((rank12 & 63) === 0) rank12 += 2;
    }

    return {
        variant: meta.id,
        orientationBits: meta.orientationBits,
        cornerClass,
        symmetries,
        symmetriesFlat,
        symmetryInverse,
        separation8,
        separation12,
    };
}

/** 原生坐标：Opt1 为 orbit；Opt2+ 按 orientationBits 打包高位 EO（纯 32 位无符号运算，无 BigInt 分配）。 */
export function nativeH48Index(coords, corners, edges) {
    const c0 = corners[0];
    const c1 = corners[1];
    const c2 = corners[2];
    const c3 = corners[3];
    const c4 = corners[4];
    const c5 = corners[5];
    const c6 = corners[6];
    const c7 = corners[7];

    const co = (c0 >> 3)
        + (c1 >> 3) * 3
        + (c2 >> 3) * 9
        + (c3 >> 3) * 27
        + (c4 >> 3) * 81
        + (c5 >> 3) * 243
        + (c6 >> 3) * 729;
    const mask = ((c0 >> 2) & 1)
        | (((c1 >> 2) & 1) << 1)
        | (((c2 >> 2) & 1) << 2)
        | (((c3 >> 2) & 1) << 3)
        | (((c4 >> 2) & 1) << 4)
        | (((c5 >> 2) & 1) << 5)
        | (((c6 >> 2) & 1) << 6)
        | (((c7 >> 2) & 1) << 7);

    const entry = coords.cornerClass[co * 70 + coords.separation8[mask & 127]];
    const symmetryIndex = entry & 63;
    const symFlat = coords.symmetriesFlat;
    const symBase = symmetryIndex * 20 + 8;
    const invBase = coords.symmetryInverse[symmetryIndex] * 20 + 8;

    let outer = 0;
    let inner = 0;
    let innerPosition = 0;
    let eo = 0;
    const bits = coords.orientationBits;
    if (bits > 0) {
        for (let position = 0; position < 12; position++) {
            const symByte = symFlat[symBase + position];
            const edgeByte = edges[symByte >> 1];
            const invByte = symFlat[invBase + (edgeByte >> 1)];
            eo |= ((edgeByte ^ symByte ^ invByte) & 1) << position;
            const transformed = invByte >> 1;
            if (transformed & 8) outer |= 1 << position;
            else {
                inner |= ((transformed >> 2) & 1) << innerPosition;
                innerPosition += 1;
            }
        }
    } else {
        for (let position = 0; position < 12; position++) {
            const symByte = symFlat[symBase + position];
            const edgeByte = edges[symByte >> 1];
            const transformed = symFlat[invBase + (edgeByte >> 1)] >> 1;
            if (transformed & 8) outer |= 1 << position;
            else {
                inner |= ((transformed >> 2) & 1) << innerPosition;
                innerPosition += 1;
            }
        }
    }

    const orbit = ((entry >>> 6) * NATIVE_H48_EDGE_STRIDE
        + coords.separation8[inner & 127] * 512
        + coords.separation12[outer & 2047]) >>> 0;

    if (bits === 0) return orbit;
    // 上游只保留 11 位 EO（parity 使第 12 位冗余）；Opt2–Opt5 最大索引 < 2^32，可直接 32 位无符号打包。
    const eo11 = eo & 2047;
    return (((orbit & ~511) << bits) | ((eo11 >> (11 - bits)) << 9) | (orbit & 511)) >>> 0;
}

/** 2-bit 打包距离：码 0 读组首词低 4 bit，否则 base+code。 */
export function nativeH48Decode(words, index, maxBound) {
    const wordIndex = index >>> 4;
    const shift = (index & 15) << 1;
    const code = (words[wordIndex] >>> shift) & 3;
    if (code === 0) return words[wordIndex & ~3] & 15;
    return code + maxBound - 3;
}

// 角朝向加法查表：index = baseByte (0..23) + twistShift (0 / 8 / 16)，结果仍在 0..23。
const CORNER_ADD_TWIST = new Uint8Array(40);
for (let c = 0; c < 24; c++) {
    const piece = c & 7;
    const co = c >> 3;
    CORNER_ADD_TWIST[c] = c;
    CORNER_ADD_TWIST[c + 8] = (((co + 1) % 3) << 3) | piece;
    CORNER_ADD_TWIST[c + 16] = (((co + 2) % 3) << 3) | piece;
}

// 角朝向取逆查表：0->0, 1->2, 2->1（左移 3 位）。
const CORNER_INV_CO = new Uint8Array([0, 16, 8]);

let NATIVE_MOVE_TABLES = null;

/** 预计算 18 个 HTM 动作在原生 20 字节空间中的置换与朝向增量表。 */
export function getNativeMoveTables() {
    if (NATIVE_MOVE_TABLES) return NATIVE_MOVE_TABLES;
    const moveCubes = getMoveCubes();
    const moveCount = moveCubes.length;
    const cornerPerm = new Uint8Array(moveCount * 8);
    const cornerTwist = new Uint8Array(moveCount * 8);
    const edgePerm = new Uint8Array(moveCount * 12);
    const edgeFlip = new Uint8Array(moveCount * 12);
    const tmpC = new Uint8Array(8);
    const tmpE = new Uint8Array(12);

    for (let m = 0; m < moveCount; m++) {
        cubieToNativeBytes(moveCubes[m], tmpC, tmpE);
        const cOff = m * 8;
        const eOff = m * 12;
        for (let i = 0; i < 8; i++) {
            cornerPerm[cOff + i] = tmpC[i] & 7;
            cornerTwist[cOff + i] = (tmpC[i] >> 3) << 3;
        }
        for (let i = 0; i < 12; i++) {
            edgePerm[eOff + i] = tmpE[i] >> 1;
            edgeFlip[eOff + i] = tmpE[i] & 1;
        }
    }

    NATIVE_MOVE_TABLES = Object.freeze({
        cornerPerm,
        cornerTwist,
        edgePerm,
        edgeFlip,
        cornerAddTwist: CORNER_ADD_TWIST,
    });
    return NATIVE_MOVE_TABLES;
}

/** 在原生 20 字节表示上直接执行单个 HTM 动作：dst = src · move。 */
export function applyNativeMove(srcC, srcE, move, dstC, dstE, moveTables = getNativeMoveTables()) {
    const { cornerPerm, cornerTwist, edgePerm, edgeFlip, cornerAddTwist } = moveTables;
    const cOff = move * 8;
    dstC[0] = cornerAddTwist[srcC[cornerPerm[cOff]] + cornerTwist[cOff]];
    dstC[1] = cornerAddTwist[srcC[cornerPerm[cOff + 1]] + cornerTwist[cOff + 1]];
    dstC[2] = cornerAddTwist[srcC[cornerPerm[cOff + 2]] + cornerTwist[cOff + 2]];
    dstC[3] = cornerAddTwist[srcC[cornerPerm[cOff + 3]] + cornerTwist[cOff + 3]];
    dstC[4] = cornerAddTwist[srcC[cornerPerm[cOff + 4]] + cornerTwist[cOff + 4]];
    dstC[5] = cornerAddTwist[srcC[cornerPerm[cOff + 5]] + cornerTwist[cOff + 5]];
    dstC[6] = cornerAddTwist[srcC[cornerPerm[cOff + 6]] + cornerTwist[cOff + 6]];
    dstC[7] = cornerAddTwist[srcC[cornerPerm[cOff + 7]] + cornerTwist[cOff + 7]];

    const eOff = move * 12;
    dstE[0] = srcE[edgePerm[eOff]] ^ edgeFlip[eOff];
    dstE[1] = srcE[edgePerm[eOff + 1]] ^ edgeFlip[eOff + 1];
    dstE[2] = srcE[edgePerm[eOff + 2]] ^ edgeFlip[eOff + 2];
    dstE[3] = srcE[edgePerm[eOff + 3]] ^ edgeFlip[eOff + 3];
    dstE[4] = srcE[edgePerm[eOff + 4]] ^ edgeFlip[eOff + 4];
    dstE[5] = srcE[edgePerm[eOff + 5]] ^ edgeFlip[eOff + 5];
    dstE[6] = srcE[edgePerm[eOff + 6]] ^ edgeFlip[eOff + 6];
    dstE[7] = srcE[edgePerm[eOff + 7]] ^ edgeFlip[eOff + 7];
    dstE[8] = srcE[edgePerm[eOff + 8]] ^ edgeFlip[eOff + 8];
    dstE[9] = srcE[edgePerm[eOff + 9]] ^ edgeFlip[eOff + 9];
    dstE[10] = srcE[edgePerm[eOff + 10]] ^ edgeFlip[eOff + 10];
    dstE[11] = srcE[edgePerm[eOff + 11]] ^ edgeFlip[eOff + 11];
}

/** 在原生 20 字节表示上求逆状态：out = state⁻¹（零分配）。 */
export function invertNativeBytes(corners, edges, outCorners, outEdges) {
    for (let i = 0; i < 8; i++) {
        const v = corners[i];
        outCorners[v & 7] = CORNER_INV_CO[v >> 3] | i;
    }
    for (let i = 0; i < 12; i++) {
        const v = edges[i];
        outEdges[v >> 1] = (i << 1) | (v & 1);
    }
}

/** 检查原生 20 字节状态是否为复原态。 */
export function isNativeSolved(corners, edges) {
    return corners[0] === 0 && corners[1] === 1 && corners[2] === 2 && corners[3] === 3
        && corners[4] === 4 && corners[5] === 5 && corners[6] === 6 && corners[7] === 7
        && edges[0] === 0 && edges[1] === 2 && edges[2] === 4 && edges[3] === 6
        && edges[4] === 8 && edges[5] === 10 && edges[6] === 12 && edges[7] === 14
        && edges[8] === 16 && edges[9] === 18 && edges[10] === 20 && edges[11] === 22;
}

/** 校验表长与 XOR（与上游 init_prun 期望一致）。 */
export function verifyNativeH48Table(tableBytes, variant = 1) {
    const meta = variantMeta(variant);
    const bytes = asUint8Array(tableBytes);
    if (bytes.length !== meta.tableBytes) {
        throw new RangeError(`${meta.label} 表长 ${bytes.length} 与 ${meta.tableBytes} 不符`);
    }
    const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
    let checksum = 0;
    for (let i = 0; i < words.length; i++) checksum ^= words[i];
    checksum >>>= 0;
    if (checksum !== meta.xorChecksum) {
        throw new RangeError(
            `${meta.label} XOR 0x${checksum.toString(16)} 与 0x${meta.xorChecksum.toString(16)} 不符`,
        );
    }
    return { words, checksum };
}

/**
 * 组装可查询的原生表：coords + words + query(cube)。
 * query 复用内部 cubie 缓冲，适合搜索热路径。
 */
export function createNativeH48Pdb({ tableBytes, smallBytes, variant = 1 }) {
    const meta = variantMeta(variant);
    const coords = createNativeH48CoordTables(smallBytes, variant);
    const { words, checksum } = verifyNativeH48Table(tableBytes, variant);
    const corners = new Uint8Array(8);
    const edges = new Uint8Array(12);
    const invCorners = new Uint8Array(8);
    const invEdges = new Uint8Array(12);

    function queryNative(c, e) {
        const index = nativeH48Index(coords, c, e);
        return nativeH48Decode(words, index, meta.maxBound);
    }

    function query(cube) {
        cubieToNativeBytes(cube, corners, edges);
        return queryNative(corners, edges);
    }

    function queryDual(cube) {
        cubieToNativeBytes(cube, corners, edges);
        const direct = queryNative(corners, edges);
        if (direct >= meta.maxBound) return direct;
        invertNativeBytes(corners, edges, invCorners, invEdges);
        const inv = queryNative(invCorners, invEdges);
        return inv > direct ? inv : direct;
    }

    return {
        variant: meta.id,
        label: meta.label,
        maxBound: meta.maxBound,
        query,
        queryNative,
        queryDual,
        distance: query,
        coords,
        words,
        checksum,
        tableBytes: meta.tableBytes,
        smallBytes: meta.smallBytes,
    };
}

/**
 * 按需加载。readBinary(relativePath) 相对 data/333-native-opt/。
 * verifyChecksum 默认 true；deviceMemoryGiB 可注入以便测试门禁。
 */
export async function loadNativeH48Pdb(readBinary, variant = 1, {
    verifyChecksum = true,
    deviceMemoryGiB = null,
    expectedTableSha256 = null,
    expectedSmallSha256 = null,
} = {}) {
    if (typeof readBinary !== "function") throw new TypeError("必须提供 readBinary(path)");
    const meta = variantMeta(variant);
    const gate = nativeH48MemoryGate(variant, { deviceMemoryGiB });
    if (!gate.ok) throw new RangeError(gate.reason);

    const tablePath = `${meta.directory}/${meta.tableFile}`;
    const smallPath = `${meta.directory}/${meta.smallFile}`;
    const [tableBytes, smallBytes] = await Promise.all([
        Promise.resolve(readBinary(tablePath)).then(asUint8Array),
        Promise.resolve(readBinary(smallPath)).then(asUint8Array),
    ]);

    if (expectedTableSha256) {
        const actual = await sha256Hex(tableBytes);
        if (actual !== expectedTableSha256) {
            throw new RangeError(`${meta.tableFile} SHA-256 不符`);
        }
    }
    if (expectedSmallSha256) {
        const actual = await sha256Hex(smallBytes);
        if (actual !== expectedSmallSha256) {
            throw new RangeError(`${meta.smallFile} SHA-256 不符`);
        }
    }

    if (!verifyChecksum) {
        // 仍做长度检查，跳过 XOR 扫描（大表约 30 MiB–1 GiB）。
        if (tableBytes.length !== meta.tableBytes) {
            throw new RangeError(`${meta.label} 表长不符`);
        }
        if (smallBytes.length !== meta.smallBytes) {
            throw new RangeError(`${meta.label} small-memory 长度不符`);
        }
    }

    const pdb = createNativeH48Pdb({ tableBytes, smallBytes, variant });
    return pdb;
}

/** layeredBound 层包装。 */
export function nativeH48BoundLayer(query, name = "native-h48") {
    if (typeof query !== "function") throw new TypeError("原生表层需要 query(cube)");
    return {
        name,
        admissible: true,
        query(state) {
            const cube = state instanceof CubieCube ? state : state;
            return query(cube);
        },
    };
}
