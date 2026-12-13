// 对称压缩角表（角排列 + 朝向）：16 个「保留 U/D 轴」的符号翻转对称。
//
// 坐标变换是固定规则：槽位与角块编号按坐标符号翻转重排；co 在 det = -1（反射）
// 时 1↔2。规则已在完整角表上逐例核对（tools/build-333-symmetry-pdb.mjs）。
//
// 距离数据落在 data/333-symmetry-pdb/，三部分：
//   bitset     每 8 个状态 1 字节的「轨道代表」位图；
//   ranks      位图按 256 bit 分块的前缀计数（Uint32，块数 + 1）；
//   distances  轨道距离 4-bit 打包（两轨道一字节）。
// 查询：canonical key（16 个对称取最小）-> rank（位图前缀计数）-> 4-bit 距离。
import {
    CubieCube,
    N_PERM,
    N_TWIST,
    get8Perm,
    getCPerm,
    getTwist,
    set8Perm,
    setTwist,
} from "../../scramble/wca/puzzles/333/cubie.js";

export const SYMMETRY_CORNER_STATE_COUNT = N_PERM * N_TWIST; // 88,179,840
export const SYMMETRY_CORNER_GROUP_SIZE = 16;
export const SYMMETRY_CORNER_BLOCK_BITS = 256;
const BLOCK_WORDS = SYMMETRY_CORNER_BLOCK_BITS / 16;

const CORNER_COORDS = [
    [1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1],
    [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1],
];

const POPCOUNT16 = new Uint8Array(1 << 16);
for (let value = 1; value < POPCOUNT16.length; value++) {
    POPCOUNT16[value] = POPCOUNT16[value >> 1] + (value & 1);
}

function coordinateKey(value) {
    return value.join(",");
}

function permutationSign(values) {
    let swaps = 0;
    for (let i = 0; i < values.length; i++) {
        for (let j = i + 1; j < values.length; j++) {
            if (values[i] > values[j]) swaps++;
        }
    }
    return swaps % 2 === 0 ? 1 : -1;
}

// 保留 y 轴（U/D）的 16 个符号翻转矩阵：det = +1 是旋转，-1 是反射。
function buildSymmetryMatrices() {
    const matrices = [];
    for (const xzSwap of [false, true]) {
        for (let mask = 0; mask < 8; mask++) {
            const signs = [0, 1, 2].map((axis) => ((mask >> axis) & 1 ? -1 : 1));
            const permutation = xzSwap ? [2, 1, 0] : [0, 1, 2];
            const det = permutationSign(permutation) * signs[0] * signs[1] * signs[2];
            matrices.push({ permutation, signs, det });
        }
    }
    return matrices;
}

function cornerSlotMap(M) {
    const byCoordinate = new Map(CORNER_COORDS.map((value, index) => [coordinateKey(value), index]));
    return CORNER_COORDS.map((value) => {
        const moved = [
            M.signs[0] * value[M.permutation[0]],
            M.signs[1] * value[M.permutation[1]],
            M.signs[2] * value[M.permutation[2]],
        ];
        const index = byCoordinate.get(coordinateKey(moved));
        if (index === undefined) throw new Error("角槽坐标映射失败");
        return index;
    });
}

// 16 个对称在 (角排列, 角朝向) 坐标上的完整转移表：perm 40,320 × 16，twist 2,187 × 16。
export function buildSymmetryCornerTransforms() {
    const permutationTable = new Uint16Array(SYMMETRY_CORNER_GROUP_SIZE * N_PERM);
    const twistTable = new Uint16Array(SYMMETRY_CORNER_GROUP_SIZE * N_TWIST);
    const cube = new CubieCube();
    const mapped = new CubieCube();

    const matrices = buildSymmetryMatrices();
    if (matrices.length !== SYMMETRY_CORNER_GROUP_SIZE) {
        throw new Error(`对称矩阵数量 ${matrices.length} 与 ${SYMMETRY_CORNER_GROUP_SIZE} 不符`);
    }
    matrices.forEach((matrix, sym) => {
        const slotMap = cornerSlotMap(matrix);
        const orientationMap = matrix.det === 1 ? [0, 1, 2] : [0, 2, 1];
        for (let perm = 0; perm < N_PERM; perm++) {
            set8Perm(cube.cp, perm);
            for (let slot = 0; slot < 8; slot++) mapped.cp[slotMap[slot]] = slotMap[cube.cp[slot]];
            permutationTable[sym * N_PERM + perm] = get8Perm(mapped.cp);
        }
        for (let twist = 0; twist < N_TWIST; twist++) {
            setTwist(cube, twist);
            for (let slot = 0; slot < 8; slot++) {
                mapped.co[slotMap[slot]] = orientationMap[cube.co[slot]];
            }
            twistTable[sym * N_TWIST + twist] = getTwist(mapped);
        }

        if (sym === 0) {
            // 恒等对称必须逐项还原原坐标，防止矩阵生成出错导致整表塌缩。
            for (let perm = 0; perm < N_PERM; perm++) {
                if (permutationTable[perm] !== perm) throw new Error("恒等对称的排列转移表不是恒等");
            }
            for (let twist = 0; twist < N_TWIST; twist++) {
                if (twistTable[twist] !== twist) throw new Error("恒等对称的朝向转移表不是恒等");
            }
        }
    });

    return { permutationTable, twistTable };
}

// canonical key = 16 个对称变换后的 (perm × N_TWIST + twist) 取最小。
export function createSymmetryCornerCanonical(transforms) {
    const { permutationTable, twistTable } = transforms;
    return function canonicalCorner(perm, twist) {
        let best = Infinity;
        for (let sym = 0; sym < SYMMETRY_CORNER_GROUP_SIZE; sym++) {
            const key = permutationTable[sym * N_PERM + perm] * N_TWIST + twistTable[sym * N_TWIST + twist];
            if (key < best) best = key;
        }
        return best;
    };
}

// 位图 rank：blockRanks[b] = 前 b 块的置位数；rankOf(key) = key 之前的置位数。
export function createRankIndex(bits) {
    const bits16 = new Uint16Array(bits.buffer, bits.byteOffset, bits.length / 2);
    const blockCount = Math.ceil((bits.length * 8) / SYMMETRY_CORNER_BLOCK_BITS);
    const blockRanks = new Uint32Array(blockCount + 1);
    let total = 0;
    for (let block = 0; block < blockCount; block++) {
        blockRanks[block] = total;
        const startWord = block * BLOCK_WORDS;
        for (let word = startWord; word < startWord + BLOCK_WORDS && word < bits16.length; word++) {
            total += POPCOUNT16[bits16[word]];
        }
    }
    blockRanks[blockCount] = total;

    return {
        blockRanks,
        rankOf(key) {
            const block = key >>> 8;
            let count = blockRanks[block];
            const wordStart = block * BLOCK_WORDS;
            const wordEnd = key >>> 4;
            for (let word = wordStart; word < wordEnd; word++) count += POPCOUNT16[bits16[word]];
            const remainder = key & 15;
            if (remainder) count += POPCOUNT16[bits16[wordEnd] & ((1 << remainder) - 1)];
            return count;
        },
    };
}

// 完整查询：cube -> canonical key -> rank -> 4-bit 距离。
// bits 必须与建表时一致；rank 索引在创建时扫描一次位图（约 11 MB）。
export function createSymmetryCornerQuery({ transforms, bits, distances }) {
    const canonical = createSymmetryCornerCanonical(transforms);
    const { rankOf } = createRankIndex(bits);
    return function symmetryCornerDistance(cube) {
        const rank = rankOf(canonical(getCPerm(cube), getTwist(cube)));
        return (distances[rank >> 1] >> ((rank & 1) * 4)) & 0x0f;
    };
}

export const SYMMETRY_CORNER_PDB_FILES = Object.freeze({
    manifest: Object.freeze({ file: "manifest.json" }),
    bitset: Object.freeze({ file: "corner.bitset.bin" }),
    distances: Object.freeze({ file: "corner.distances.bin" }),
});

function expectedLengths(manifest) {
    return {
        bitset: Math.ceil(manifest.stateCount / 8),
        distances: Math.ceil(manifest.orbitCount / 2),
    };
}

async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function readManifestBytes(bytes) {
    const manifest = JSON.parse(new TextDecoder().decode(bytes));
    if (manifest?.kind !== "symmetry-corner-pdb" || manifest.version !== 1) {
        throw new RangeError("对称角表 manifest 版本或类型不符");
    }
    if (manifest.stateCount !== SYMMETRY_CORNER_STATE_COUNT
        || manifest.groupSize !== SYMMETRY_CORNER_GROUP_SIZE
        || manifest.blockBits !== SYMMETRY_CORNER_BLOCK_BITS) {
        throw new RangeError("对称角表 manifest 参数与实现不符");
    }
    if (!Number.isInteger(manifest.orbitCount) || manifest.orbitCount <= 0) {
        throw new RangeError("对称角表 manifest 缺少 orbitCount");
    }
    return manifest;
}

/**
 * 读取并校验 data/333-symmetry-pdb/ 下的对称角表。
 * readBinary(fileName) 返回 Uint8Array / Buffer，可为异步。
 * 校验 manifest 参数、三个文件长度与 SHA-256，然后返回 query(cube) 与元数据。
 */
export async function loadSymmetryCornerPdb(readBinary) {
    if (typeof readBinary !== "function") throw new TypeError("必须提供 readBinary(fileName)");
    const manifest = readManifestBytes(await readBinary(SYMMETRY_CORNER_PDB_FILES.manifest.file));
    const expected = expectedLengths(manifest);

    const entries = await Promise.all(["bitset", "distances"].map(async (kind) => {
        const bytes = await readBinary(SYMMETRY_CORNER_PDB_FILES[kind].file);
        const info = manifest.files?.[kind];
        if (!info || typeof info.bytes !== "number") {
            throw new RangeError(`manifest 缺少 ${kind} 的 bytes`);
        }
        if (bytes.length !== info.bytes) {
            throw new RangeError(`${kind} 长度 ${bytes.length} 与 manifest ${info.bytes} 不符`);
        }
        if (bytes.length !== expected[kind]) {
            throw new RangeError(`${kind} 长度 ${bytes.length} 与公式 ${expected[kind]} 不符`);
        }
        if (typeof info.sha256 === "string") {
            const actual = await sha256Hex(bytes);
            if (actual !== info.sha256) throw new RangeError(`${kind} SHA-256 不符`);
        } else {
            throw new RangeError(`manifest 缺少 ${kind} 的 sha256`);
        }
        return bytes;
    }));

    const [bits, distances] = entries;
    const transforms = buildSymmetryCornerTransforms();
    const query = createSymmetryCornerQuery({ transforms, bits, distances });
    return {
        query,
        distance: query,
        manifest,
        bytes: {
            bitset: bits.length,
            distances: distances.length,
            total: manifest.files.bitset.bytes + manifest.files.distances.bytes,
        },
    };
}

/**
 * 把对称角表 query 包装成 layeredBound 可用的 BoundLayer。
 * 可传入函数，或传入分片模块的 `{ query, prefetch, whenIdle }` 对象。
 */
export function symmetryCornerBoundLayer(source, name = "symmetry-corner") {
    const sourceObject = typeof source === "function" ? { query: source } : source;
    if (!sourceObject || typeof sourceObject.query !== "function") {
        throw new TypeError("对称角表层需要 query(cube)");
    }
    const layer = {
        name,
        admissible: true,
        query: sourceObject.query,
    };
    if (typeof sourceObject.prefetch === "function") layer.prefetch = sourceObject.prefetch;
    if (typeof sourceObject.whenIdle === "function") layer.whenIdle = sourceObject.whenIdle;
    return layer;
}

