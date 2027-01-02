// 2x2 全状态距离表（M1）
//
// 直接在 3,674,160 个规范状态上做 BFS，得到每个状态的最优步数。
// 生成打乱时随机取状态，按距离逐层下降得到最短解，再取逆。
// 距离表使用 Int8Array，未访问为 -1；BFS 队列使用 Int32Array。

import { rankPerm, unrankPerm } from "../lib/perm.js";
import {
    CANONICAL_STATE_COUNT,
    CANONICAL_TRANSFORMS,
    applyCanonicalMove,
} from "./cubie.js";

const PERM_COUNT = 5040;
const ORI_COUNT = 729;
const MOVE_COUNT = CANONICAL_TRANSFORMS.length;
const PACKED_BYTE_LENGTH = Math.ceil(CANONICAL_STATE_COUNT / 2);
const PRECOMPUTED_MAX_DEPTH = 11;
const PRECOMPUTED_URL = new URL("../../../../../data/222-distance-table/distance.bin.gz", import.meta.url);

const PERM_POS = new Array(PERM_COUNT);
for (let index = 0; index < PERM_COUNT; index++) {
    PERM_POS[index] = unrankPerm(index, 7).map((value) => value + 1);
}

const ORI_DIGITS = new Array(ORI_COUNT);
for (let index = 0; index < ORI_COUNT; index++) {
    const digits = new Array(7);
    let rest = index;
    let sum = 0;
    for (let i = 5; i >= 0; i--) {
        const digit = rest % 3;
        digits[i] = digit;
        sum += digit;
        rest = Math.floor(rest / 3);
    }
    digits[6] = (3 - (sum % 3)) % 3;
    ORI_DIGITS[index] = digits;
}

const PERM_MOVE = new Uint16Array(PERM_COUNT * MOVE_COUNT);
for (let permIndex = 0; permIndex < PERM_COUNT; permIndex++) {
    const positions = PERM_POS[permIndex];
    for (let moveIndex = 0; moveIndex < MOVE_COUNT; moveIndex++) {
        const slotMap = CANONICAL_TRANSFORMS[moveIndex].slotMap;
        const next = new Array(7);
        for (let i = 0; i < 7; i++) next[i] = slotMap[positions[i]] - 1;
        PERM_MOVE[permIndex * MOVE_COUNT + moveIndex] = rankPerm(next);
    }
}

function nextState(state, moveIndex) {
    const permIndex = Math.floor(state / ORI_COUNT);
    const oriIndex = state - permIndex * ORI_COUNT;
    const positions = PERM_POS[permIndex];
    const orientations = ORI_DIGITS[oriIndex];
    const move = CANONICAL_TRANSFORMS[moveIndex];

    const o0 = (orientations[0] + move.oriDelta[positions[0]]) % 3;
    const o1 = (orientations[1] + move.oriDelta[positions[1]]) % 3;
    const o2 = (orientations[2] + move.oriDelta[positions[2]]) % 3;
    const o3 = (orientations[3] + move.oriDelta[positions[3]]) % 3;
    const o4 = (orientations[4] + move.oriDelta[positions[4]]) % 3;
    const o5 = (orientations[5] + move.oriDelta[positions[5]]) % 3;

    const nextOriIndex = (((((o0 * 3 + o1) * 3 + o2) * 3 + o3) * 3 + o4) * 3 + o5);
    return PERM_MOVE[permIndex * MOVE_COUNT + moveIndex] * ORI_COUNT + nextOriIndex;
}

function buildDistanceTable() {
    const distance = new Int8Array(CANONICAL_STATE_COUNT);
    distance.fill(-1);
    const queue = new Int32Array(CANONICAL_STATE_COUNT);

    distance[0] = 0;
    queue[0] = 0;
    let head = 0;
    let tail = 1;
    let visited = 1;
    let maxDepth = 0;

    while (head < tail) {
        const state = queue[head++];
        const depth = distance[state];
        if (depth > maxDepth) maxDepth = depth;

        for (let moveIndex = 0; moveIndex < MOVE_COUNT; moveIndex++) {
            const next = nextState(state, moveIndex);
            if (distance[next] === -1) {
                distance[next] = depth + 1;
                queue[tail++] = next;
                visited++;
            }
        }
    }

    return { distance, visited, maxDepth };
}

export function packDistanceTable(distance) {
    if (!distance || distance.length !== CANONICAL_STATE_COUNT) {
        throw new RangeError(`2x2 距离表长度异常: ${distance ? distance.length : 0}`);
    }
    const packed = new Uint8Array(PACKED_BYTE_LENGTH);
    for (let i = 0; i < CANONICAL_STATE_COUNT; i += 2) {
        const lo = distance[i];
        const hi = i + 1 < CANONICAL_STATE_COUNT ? distance[i + 1] : 0;
        if (lo < 0 || lo > PRECOMPUTED_MAX_DEPTH || hi < 0 || hi > PRECOMPUTED_MAX_DEPTH) {
            throw new RangeError(`2x2 距离值越界: (${lo}, ${hi}) at ${i}`);
        }
        packed[i >> 1] = lo | (hi << 4);
    }
    return packed;
}

export function unpackDistanceTable(packed) {
    if (!packed || packed.byteLength !== PACKED_BYTE_LENGTH) {
        throw new RangeError(`2x2 压缩距离表字节数异常: ${packed ? packed.byteLength : 0}`);
    }
    const distance = new Int8Array(CANONICAL_STATE_COUNT);
    let maxDepth = 0;
    for (let i = 0, out = 0; i < PACKED_BYTE_LENGTH; i++) {
        const byte = packed[i];
        const lo = byte & 0x0f;
        const hi = byte >>> 4;
        if (lo > PRECOMPUTED_MAX_DEPTH || hi > PRECOMPUTED_MAX_DEPTH) {
            throw new RangeError(`2x2 压缩距离表包含非法值: (${lo}, ${hi}) at ${i}`);
        }
        distance[out++] = lo;
        if (lo > maxDepth) maxDepth = lo;
        if (out < CANONICAL_STATE_COUNT) {
            distance[out++] = hi;
            if (hi > maxDepth) maxDepth = hi;
        }
    }
    if (distance[0] !== 0 || maxDepth !== PRECOMPUTED_MAX_DEPTH) {
        throw new Error(`2x2 压缩距离表头校验失败: d[0]=${distance[0]}, max=${maxDepth}`);
    }
    return distance;
}

async function gunzipBytesBrowser(buffer) {
    if (typeof DecompressionStream !== "function") {
        throw new Error("当前环境不支持 DecompressionStream");
    }
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    const decompressed = await new Response(stream).arrayBuffer();
    return new Uint8Array(decompressed);
}

async function loadPrecomputedDistanceTable(url = PRECOMPUTED_URL) {
    const nodeProcess = globalThis.process;
    if (nodeProcess && nodeProcess.versions && nodeProcess.versions.node && url.protocol === "file:") {
        const [{ readFile }, { gunzipSync }, { fileURLToPath }] = await Promise.all([
            import("node:fs/promises"),
            import("node:zlib"),
            import("node:url"),
        ]);
        const compressed = await readFile(fileURLToPath(url));
        const raw = compressed.byteLength === PACKED_BYTE_LENGTH ? compressed : gunzipSync(compressed);
        const packed = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
        return { distance: unpackDistanceTable(packed), maxDepth: PRECOMPUTED_MAX_DEPTH };
    }

    if (typeof fetch !== "function") {
        throw new Error("当前环境不支持 fetch");
    }
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`加载二阶预计算表失败: HTTP ${response.status}`);
    }
    const rawBuffer = await response.arrayBuffer();
    let packed;
    if (rawBuffer.byteLength === PACKED_BYTE_LENGTH) {
        packed = new Uint8Array(rawBuffer);
    } else {
        packed = await gunzipBytesBrowser(rawBuffer);
    }
    return { distance: unpackDistanceTable(packed), maxDepth: PRECOMPUTED_MAX_DEPTH };
}

function createTablesApi(distance, maxDepth, buildMs, source) {
    return {
        size: CANONICAL_STATE_COUNT,
        distance,
        maxDepth,
        buildMs,
        source,
        moveCount: MOVE_COUNT,
        nextState,
        solve(index, randomInt) {
            if (!Number.isInteger(index) || index < 0 || index >= CANONICAL_STATE_COUNT) {
                throw new RangeError(`2x2 状态索引越界: ${index}`);
            }
            if (distance[index] < 0) {
                throw new Error(`2x2 状态不可达: ${index}`);
            }

            const path = [];
            let state = index;
            let guard = 0;
            while (state !== 0) {
                const depth = distance[state];
                const candidates = [];
                for (let moveIndex = 0; moveIndex < MOVE_COUNT; moveIndex++) {
                    const next = nextState(state, moveIndex);
                    if (distance[next] === depth - 1) candidates.push(moveIndex);
                }
                if (!candidates.length) {
                    throw new Error(`2x2 状态 ${state} 找不到最短下降路径`);
                }
                const pick = candidates[randomInt(candidates.length)];
                const transform = CANONICAL_TRANSFORMS[pick];
                path.push(transform.variants[randomInt(transform.variants.length)]);
                state = nextState(state, pick);
                if (++guard > 64) throw new Error("2x2 求解循环过长");
            }
            return path;
        },
    };
}

let cachedTables = null;
let buildingPromise = null;

export function getTables(onProgress, options = {}) {
    const forceBuild = Boolean(options && options.forceBuild);
    const customUrl = options && options.precomputedUrl ? options.precomputedUrl : PRECOMPUTED_URL;
    const useCache = !forceBuild && customUrl === PRECOMPUTED_URL;

    if (useCache && cachedTables) {
        if (typeof onProgress === "function") onProgress({ phase: "init", percent: 100, cached: true });
        return Promise.resolve(cachedTables);
    }
    if (useCache && buildingPromise) return buildingPromise;

    const job = Promise.resolve().then(async () => {
        const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (typeof onProgress === "function") onProgress({ phase: "init", percent: 5 });

        let distance = null;
        let maxDepth = 0;
        let source = "precomputed";

        if (!forceBuild) {
            try {
                const loaded = await loadPrecomputedDistanceTable(customUrl);
                distance = loaded.distance;
                maxDepth = loaded.maxDepth;
            } catch {
                // 预计算表缺失、离线 file:// 或环境不支持时无感降级到运行时 BFS
                distance = null;
            }
        }

        if (!distance) {
            source = "bfs";
            const built = buildDistanceTable();
            if (built.visited !== CANONICAL_STATE_COUNT) {
                throw new Error(`2x2 BFS 覆盖不完整: ${built.visited}/${CANONICAL_STATE_COUNT}`);
            }
            distance = built.distance;
            maxDepth = built.maxDepth;
        }

        const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (typeof onProgress === "function") onProgress({ phase: "init", percent: 100 });

        const api = createTablesApi(distance, maxDepth, finishedAt - startedAt, source);
        if (useCache) cachedTables = api;
        return api;
    });

    if (useCache) {
        buildingPromise = job.finally(() => {
            buildingPromise = null;
        });
        return buildingPromise;
    }
    return job;
}

// 供测试和外部校验使用：把一组动作作用到规范状态上。
export function applyCanonicalMoves(index, moves) {
    let state = index;
    for (const move of moves) state = applyCanonicalMove(state, move);
    return state;
}
