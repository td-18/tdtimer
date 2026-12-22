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

import { CubieCube } from "../../scramble/wca/puzzles/333/cubie.js";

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
        symmetryInverse,
        separation8,
        separation12,
    };
}

/** 原生坐标：Opt1 为 orbit；Opt2+ 按 orientationBits 打包高位 EO。 */
export function nativeH48Index(coords, corners, edges) {
    let co = 0;
    let pow = 1;
    let mask = 0;
    for (let i = 0; i < 8; i++) {
        const corner = corners[i];
        if (i < 7) {
            co += (corner >> 3) * pow;
            pow *= 3;
        }
        mask |= ((corner >> 2) & 1) << i;
    }
    const entry = coords.cornerClass[co * 70 + coords.separation8[mask & 127]];
    const symmetryIndex = entry & 63;
    const symmetry = coords.symmetries[symmetryIndex];
    const inverse = coords.symmetries[coords.symmetryInverse[symmetryIndex]];

    let outer = 0;
    let inner = 0;
    let innerPosition = 0;
    let eo = 0;
    const withEo = coords.orientationBits > 0;
    for (let position = 0; position < 12; position++) {
        const source = symmetry[8 + position] >> 1;
        const identity = edges[source] >> 1;
        const transformed = inverse[8 + identity] >> 1;
        if (withEo) {
            const flip = (edges[source] ^ symmetry[8 + position] ^ inverse[8 + identity]) & 1;
            eo |= flip << position;
        }
        if (transformed & 8) outer |= 1 << position;
        else {
            inner |= ((transformed >> 2) & 1) << innerPosition;
            innerPosition += 1;
        }
    }

    const orbit = ((entry >>> 6) * NATIVE_H48_EDGE_STRIDE
        + coords.separation8[inner & 127] * 512
        + coords.separation12[outer & 2047]) >>> 0;

    const bits = coords.orientationBits;
    if (bits === 0) return orbit;
    // 上游只保留 11 位 EO（parity 使第 12 位冗余）；不掩码时 bit11 会与
    // (orbit&~511)<<bits 的低位重叠，导致坐标别名与不可采纳下界。
    const eo11 = eo & 2047;
    // ((orbit & ~511) << bits) | ((eo11 >> (11-bits)) << 9) | (orbit & 511)
    return Number(
        ((BigInt(orbit) & ~511n) << BigInt(bits))
        | (BigInt(eo11 >> (11 - bits)) << 9n)
        | BigInt(orbit & 511),
    );
}

/** 2-bit 打包距离：码 0 读组首词低 4 bit，否则 base+code。 */
export function nativeH48Decode(words, index, maxBound) {
    const wordIndex = Number(BigInt(index) >> 4n);
    const shift = Number(BigInt(index) & 15n) * 2;
    const code = (words[wordIndex] >>> shift) & 3;
    if (code === 0) return words[wordIndex & ~3] & 15;
    return code + maxBound - 3;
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

    function query(cube) {
        cubieToNativeBytes(cube, corners, edges);
        const index = nativeH48Index(coords, corners, edges);
        return nativeH48Decode(words, index, meta.maxBound);
    }

    return {
        variant: meta.id,
        label: meta.label,
        query,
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
