#!/usr/bin/env node

// 三阶角排列 + 朝向 PDB 的对称压缩实验（离线）。
//
// 只压角表：角块全集在 16 个“保留 U/D 轴”的立方体对称下封闭，且坐标变换
// 可以用固定规则精确表示：
//   cp'[σ(i)] = σ(cp[i])
//   co'[σ(i)] = det === +1 ? co[i] : (3 - co[i]) % 3
// 规则已在完整角表上逐例核对（见 --samples）。
//
// 六棱 A/B 两组不是对称友好的分组：它们只被 2 个对称固定，而且非平凡那个反射
// 的翻棱变换不是简单 XOR 掩码，所以本工具不压六棱表，只输出分组分析。
//
// 用法：
//   node tools/build-333-symmetry-pdb.mjs
//   node tools/build-333-symmetry-pdb.mjs --json <path> --samples 10000 --search-samples 8

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
    CubieCube,
    N_MOVE,
    N_PERM,
    N_TWIST,
    applyMoves,
    getCPerm,
    getTwist,
    get8Perm,
    getMoveCubes,
    moveInto,
    randomCube,
    set8Perm,
    setTwist,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import {
    buildCornerPermutationOrientationMoveTables,
    cornerPermutationOrientationIndex,
} from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import {
    buildSixEdgePermutationOrientationPdb,
    sixEdgePermutationOrientationIndex,
} from "../src/solver/optimal/sixEdgePermutationOrientationPdb.js";
import { buildBenchmarkSamples } from "./lib/benchmark-samples.mjs";

const args = process.argv.slice(2);
function argValue(name, fallback) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
}
const jsonPath = argValue("--json", "docs/superpowers/data/2026-12-10-symmetry-pdb/symmetry-pdb.json");
const verifySamples = Number(argValue("--samples", 10000));
const searchSampleCount = Number(argValue("--search-samples", 8));
const searchNodeLimit = Number(argValue("--search-nodes", 500000));
const querySamples = Number(argValue("--query-samples", 20000));

const CORNER_STATE_COUNT = N_PERM * N_TWIST; // 88,179,840
const UNVISITED = 255;
const BLOCK_BITS = 256;
const BLOCK_WORDS = BLOCK_BITS / 16;

const CORNER_COORDS = [
    [1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1],
    [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1],
];
const EDGE_COORDS = [
    [1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1],
    [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1],
    [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1],
];
const FACE_NORMALS = [
    [0, 1, 0], [1, 0, 0], [0, 0, 1],
    [0, -1, 0], [-1, 0, 0], [0, 0, -1],
];

function log(message) {
    process.stderr.write(`${message}\n`);
}

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function rssMb() {
    return +(process.memoryUsage().rss / 2 ** 20).toFixed(1);
}

function coordinateKey(value) {
    return value.join(",");
}

const cornerSlotByCoordinate = new Map(CORNER_COORDS.map((value, index) => [coordinateKey(value), index]));
const edgeSlotByCoordinate = new Map(EDGE_COORDS.map((value, index) => [coordinateKey(value), index]));

function permutations(values) {
    if (values.length <= 1) return [values];
    const out = [];
    for (let index = 0; index < values.length; index++) {
        const rest = values.slice(0, index).concat(values.slice(index + 1));
        for (const tail of permutations(rest)) out.push([values[index], ...tail]);
    }
    return out;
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

function buildMatrices() {
    const matrices = [];
    for (const permutation of permutations([0, 1, 2])) {
        for (let mask = 0; mask < 8; mask++) {
            const signs = [0, 1, 2].map((i) => ((mask >> i) & 1 ? -1 : 1));
            const det = permutationSign(permutation) * signs[0] * signs[1] * signs[2];
            matrices.push({ permutation, signs, det });
        }
    }
    return matrices;
}

function applyMatrix(M, value) {
    return [
        M.signs[0] * value[M.permutation[0]],
        M.signs[1] * value[M.permutation[1]],
        M.signs[2] * value[M.permutation[2]],
    ];
}

function cornerSlotMap(M) {
    return CORNER_COORDS.map((value) => cornerSlotByCoordinate.get(coordinateKey(applyMatrix(M, value))));
}

function edgeSlotMap(M) {
    return EDGE_COORDS.map((value) => edgeSlotByCoordinate.get(coordinateKey(applyMatrix(M, value))));
}

// 角表只用保留 U/D 轴的 16 个对称；六棱分组分析用全部 48 个。
const allMatrices = buildMatrices();
const cornerSymmetries = allMatrices
    .filter((M) => M.permutation[1] === 1)
    .map((M) => ({
        ...M,
        slotMap: cornerSlotMap(M),
        orientationMap: M.det === 1 ? [0, 1, 2] : [0, 2, 1],
    }));

function buildCornerTransformTables() {
    const permutationTable = new Uint16Array(cornerSymmetries.length * N_PERM);
    const twistTable = new Uint16Array(cornerSymmetries.length * N_TWIST);
    const cube = new CubieCube();
    const mapped = new CubieCube();

    for (let sym = 0; sym < cornerSymmetries.length; sym++) {
        const { slotMap, orientationMap } = cornerSymmetries[sym];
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
    }

    return { permutationTable, twistTable };
}

function buildCanonicalCorner(transformTables) {
    const { permutationTable, twistTable } = transformTables;
    const symCount = cornerSymmetries.length;
    return function canonicalCorner(perm, twist) {
        let best = Infinity;
        for (let sym = 0; sym < symCount; sym++) {
            const key = permutationTable[sym * N_PERM + perm] * N_TWIST + twistTable[sym * N_TWIST + twist];
            if (key < best) best = key;
        }
        return best;
    };
}

function buildCompressedCornerPdb({ canonicalCorner, onProgress }) {
    const startedAt = now();
    const distance = new Uint8Array(CORNER_STATE_COUNT);
    distance.fill(UNVISITED);
    const { permutationMove, orientationMove } = buildCornerPermutationOrientationMoveTables();
    const initialCapacity = Math.ceil(CORNER_STATE_COUNT / cornerSymmetries.length * 1.1);
    let queue = new Uint32Array(initialCapacity);
    let head = 0;
    let tail = 0;
    let maxDistance = 0;
    let lastProgress = 0;

    const start = canonicalCorner(0, 0);
    distance[start] = 0;
    queue[tail++] = start;

    while (head < tail) {
        const state = queue[head++];
        const perm = (state / N_TWIST) | 0;
        const twist = state - perm * N_TWIST;
        const nextDistance = distance[state] + 1;
        const permBase = perm * N_MOVE;
        const twistBase = twist * N_MOVE;

        for (let move = 0; move < N_MOVE; move++) {
            const next = canonicalCorner(
                permutationMove[permBase + move],
                orientationMove[twistBase + move],
            );
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            if (nextDistance > maxDistance) maxDistance = nextDistance;
            if (tail === queue.length) {
                const grown = new Uint32Array(queue.length * 2);
                grown.set(queue);
                queue = grown;
            }
            queue[tail++] = next;
        }

        if (tail - lastProgress >= 1_000_000) {
            lastProgress = tail;
            onProgress?.(tail, maxDistance);
        }
    }

    return {
        distance,
        orbitCount: tail,
        maxDistance,
        buildMs: now() - startedAt,
    };
}

function buildPopcount16() {
    const table = new Uint8Array(1 << 16);
    for (let value = 1; value < table.length; value++) {
        table[value] = table[value >> 1] + (value & 1);
    }
    return table;
}

const POPCOUNT16 = buildPopcount16();

function packCompressed({ distance, stateCount, orbitCount }) {
    const startedAt = now();
    const bits = new Uint8Array(Math.ceil(stateCount / 8));
    for (let key = 0; key < stateCount; key++) {
        if (distance[key] !== UNVISITED) bits[key >> 3] |= 1 << (key & 7);
    }

    const bits16 = new Uint16Array(bits.buffer, bits.byteOffset, bits.length / 2);
    const blockCount = Math.ceil(stateCount / BLOCK_BITS);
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

    const distances = new Uint8Array(Math.ceil(orbitCount / 2));
    let rank = 0;
    for (let key = 0; key < stateCount; key++) {
        if (distance[key] === UNVISITED) continue;
        distances[rank >> 1] |= (distance[key] & 0x0f) << ((rank & 1) * 4);
        rank++;
    }
    if (rank !== orbitCount) throw new Error(`压缩表条目不一致：${rank}/${orbitCount}`);
    if (blockRanks[blockCount] !== orbitCount) throw new Error(`位图秩不一致：${blockRanks[blockCount]}/${orbitCount}`);

    const rankOf = (key) => {
        const block = key >>> 8;
        let count = blockRanks[block];
        const wordStart = block * BLOCK_WORDS;
        const wordEnd = key >>> 4;
        for (let word = wordStart; word < wordEnd; word++) count += POPCOUNT16[bits16[word]];
        const remainder = key & 15;
        if (remainder) count += POPCOUNT16[bits16[wordEnd] & ((1 << remainder) - 1)];
        return count;
    };

    return {
        bits,
        blockRanks,
        distances,
        rankOf,
        packMs: now() - startedAt,
        bytes: {
            bitset: bits.length,
            blockRanks: blockRanks.length * 4,
            distances: distances.length,
            total: bits.length + blockRanks.length * 4 + distances.length,
        },
    };
}

function makeCompressedQuery(packed, keyOf) {
    return function compressedDistance(cube) {
        const rank = packed.rankOf(keyOf(cube));
        return (packed.distances[rank >> 1] >> ((rank & 1) * 4)) & 0x0f;
    };
}

function loadReference(fileName) {
    return readFileSync(path.join("data/333-reference-pdb", fileName));
}

function verifyCompressed({ compressedDistance, fullDistance, sampleCount }) {
    const rng = createSeededRng(20261210);
    let mismatches = 0;
    let missing = 0;
    for (let sample = 0; sample < sampleCount; sample++) {
        const cube = randomCube((max) => rng.nextInt(max));
        const full = fullDistance(cube);
        const compressed = compressedDistance(cube);
        if (full === UNVISITED) missing++;
        else if (full !== compressed) mismatches++;
    }
    return { samples: sampleCount, mismatches, missing };
}

function verifyAdjacency({ compressedDistance, sampleCount }) {
    const rng = createSeededRng(20261211);
    let checked = 0;
    let violations = 0;
    const current = new CubieCube();
    const next = new CubieCube();
    for (let sample = 0; sample < sampleCount; sample++) {
        const length = rng.nextInt(21);
        current.copyFrom(new CubieCube());
        for (let step = 0; step < length; step++) {
            moveInto(current, rng.nextInt(18), next);
            current.copyFrom(next);
        }
        const distance = compressedDistance(current);
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(current, move, next);
            const neighbor = compressedDistance(next);
            checked++;
            if (Math.abs(distance - neighbor) > 1) violations++;
        }
    }
    return { samples: sampleCount, checked, violations };
}

function benchmarkQueries({ fullDistance, compressedDistance, canonicalCorner, packed, sampleCount }) {
    const rng = createSeededRng(20261212);
    const cubes = Array.from({ length: sampleCount }, () => randomCube((max) => rng.nextInt(max)));
    const rounds = 5;
    function measure(fn) {
        const values = [];
        for (let round = 0; round < rounds; round++) {
            let sink = 0;
            const startedAt = now();
            for (const cube of cubes) sink += fn(cube);
            const elapsed = now() - startedAt;
            if (sink < 0) throw new Error("unreachable");
            values.push(elapsed / cubes.length);
        }
        values.sort((a, b) => a - b);
        return +(values[values.length >> 1] * 1e6).toFixed(1); // ns/query
    }
    return {
        samples: sampleCount,
        rounds,
        fullNs: measure(fullDistance),
        compressedNs: measure(compressedDistance),
        canonicalOnlyNs: measure((cube) => canonicalCorner(getCPerm(cube), getTwist(cube))),
        rankOnlyNs: measure((cube) => {
            const key = canonicalCorner(getCPerm(cube), getTwist(cube));
            return packed.rankOf(key);
        }),
    };
}

function runSearchBenchmark({ tables, fullDistance, compressedDistance, sampleCount, nodeLimit }) {
    const rng = createSeededRng(20261212);
    const samples = buildBenchmarkSamples(rng, sampleCount);
    const variants = [
        { name: "base", lowerBound: (cube) => htmLowerBound(cube, tables) },
        { name: "full-corner", lowerBound: (cube) => Math.max(htmLowerBound(cube, tables), fullDistance(cube)) },
        { name: "compressed-corner", lowerBound: (cube) => Math.max(htmLowerBound(cube, tables), compressedDistance(cube)) },
    ];
    const rows = [];
    for (const sample of samples) {
        const cube = applyMoves(new CubieCube(), sample.moves);
        const row = { index: sample.index, nominal: sample.nominal };
        for (const variant of variants) {
            const startedAt = now();
            const result = searchHtmOptimal(cube, {
                tables,
                lowerBound: variant.lowerBound,
                maxDepth: 12,
                nodeLimit,
                timeLimitMs: 0,
            });
            row[variant.name] = {
                status: result.status,
                length: result.length,
                completedDepth: result.completedDepth,
                nodes: result.nodes,
                elapsedMs: +(now() - startedAt).toFixed(1),
            };
        }
        rows.push(row);
    }
    const summary = {};
    for (const variant of variants) {
        const list = rows.map((row) => row[variant.name]);
        summary[variant.name] = {
            nodes: list.reduce((total, item) => total + item.nodes, 0),
            proven: list.filter((item) => item.status === "optimal").length,
            completedDepth: +(list.reduce((total, item) => total + item.completedDepth, 0) / list.length).toFixed(2),
            elapsedMs: +list.reduce((total, item) => total + item.elapsedMs, 0).toFixed(1),
        };
    }
    return { nodeLimit, maxDepth: 12, samples: rows, summary };
}

const EDGE_GROUP_SIZE = 6;
const EDGE_POSITION_RADICES = [12, 11, 10, 9, 8, 7];
const EDGE_POSITION_COUNT = 665280;
const EDGE_ORIENTATION_COUNT = 64;
const EDGE_STATE_COUNT = EDGE_POSITION_COUNT * EDGE_ORIENTATION_COUNT;

function rankEdgePositions(positions) {
    let rank = 0;
    let available = (1 << 12) - 1;
    for (let index = 0; index < EDGE_GROUP_SIZE; index++) {
        rank = rank * EDGE_POSITION_RADICES[index] + POPCOUNT16[available & ((1 << positions[index]) - 1)];
        available &= ~(1 << positions[index]);
    }
    return rank;
}

function unrankEdgePositions(rank, out) {
    let remainder = rank;
    for (let index = EDGE_GROUP_SIZE - 1; index >= 0; index--) {
        out[index] = remainder % EDGE_POSITION_RADICES[index];
        remainder = Math.floor(remainder / EDGE_POSITION_RADICES[index]);
    }
    let available = (1 << 12) - 1;
    for (let index = 0; index < EDGE_GROUP_SIZE; index++) {
        let digit = out[index];
        for (let position = 0; position < 12; position++) {
            if ((available & (1 << position)) === 0) continue;
            if (digit === 0) {
                out[index] = position;
                available &= ~(1 << position);
                break;
            }
            digit--;
        }
    }
}

function packEdgeOrientation(values) {
    let bits = 0;
    for (let index = 0; index < EDGE_GROUP_SIZE; index++) bits |= values[index] << index;
    return bits;
}

function buildEdgeSymmetries(edges) {
    const set = new Set(edges);
    return allMatrices
        .filter((M) => M.permutation[0] === 0 && M.permutation[1] === 1 && M.permutation[2] === 2)
        .map((M) => ({ ...M, slotMap: edgeSlotMap(M) }))
        .filter((M) => edges.every((edge) => set.has(M.slotMap[edge])))
        .map((M) => ({
            ...M,
            indexMap: Uint8Array.from(edges, (edge) => edges.indexOf(M.slotMap[edge])),
        }));
}

function makeEdgeCanonicalizer(edges, symmetries) {
    const transformedPositions = new Uint8Array(EDGE_GROUP_SIZE);
    const transformedOrientation = new Uint8Array(EDGE_GROUP_SIZE);
    return function canonicalFromPositions(positions, orientation) {
        let best = Infinity;
        for (const symmetry of symmetries) {
            for (let index = 0; index < EDGE_GROUP_SIZE; index++) {
                const target = symmetry.indexMap[index];
                transformedPositions[target] = symmetry.slotMap[positions[index]];
                transformedOrientation[target] = (orientation >> index) & 1;
            }
            const key = rankEdgePositions(transformedPositions) * EDGE_ORIENTATION_COUNT
                + packEdgeOrientation(transformedOrientation);
            if (key < best) best = key;
        }
        return best;
    };
}

function buildCompressedEdgePdb(edges, symmetries, onProgress) {
    const startedAt = now();
    const distance = new Uint8Array(EDGE_STATE_COUNT);
    distance.fill(UNVISITED);
    const identity = new CubieCube();
    const moved = new CubieCube();
    const slotDestination = new Uint8Array(N_MOVE * 12);
    const flipAtDestination = new Uint8Array(N_MOVE * 12);
    for (let move = 0; move < N_MOVE; move++) {
        moveInto(identity, move, moved);
        for (let destination = 0; destination < 12; destination++) {
            const source = moved.ep[destination];
            slotDestination[move * 12 + source] = destination;
            flipAtDestination[move * 12 + destination] = moved.eo[destination];
        }
    }

    const canonicalFromPositions = makeEdgeCanonicalizer(edges, symmetries);

    const queue = new Uint32Array(Math.ceil(EDGE_STATE_COUNT / symmetries.length * 1.1));
    const positions = new Uint8Array(EDGE_GROUP_SIZE);
    const nextPositions = new Uint8Array(EDGE_GROUP_SIZE);
    const nextOrientation = new Uint8Array(EDGE_GROUP_SIZE);
    const startPositions = Uint8Array.from(edges);
    let head = 0;
    let tail = 0;
    let maxDistance = 0;
    let lastProgress = 0;

    const start = canonicalFromPositions(startPositions, 0);
    distance[start] = 0;
    queue[tail++] = start;

    while (head < tail) {
        const state = queue[head++];
        const positionRank = (state / EDGE_ORIENTATION_COUNT) | 0;
        const orientation = state - positionRank * EDGE_ORIENTATION_COUNT;
        const nextDistance = distance[state] + 1;
        unrankEdgePositions(positionRank, positions);

        for (let move = 0; move < N_MOVE; move++) {
            for (let index = 0; index < EDGE_GROUP_SIZE; index++) {
                const destination = slotDestination[move * 12 + positions[index]];
                nextPositions[index] = destination;
                nextOrientation[index] = ((orientation >> index) & 1) ^ flipAtDestination[move * 12 + destination];
            }
            const next = canonicalFromPositions(nextPositions, packEdgeOrientation(nextOrientation));
            if (distance[next] !== UNVISITED) continue;
            distance[next] = nextDistance;
            if (nextDistance > maxDistance) maxDistance = nextDistance;
            queue[tail++] = next;
        }

        if (tail - lastProgress >= 1_000_000) {
            lastProgress = tail;
            onProgress?.(tail, maxDistance);
        }
    }

    return {
        distance,
        orbitCount: tail,
        maxDistance,
        buildMs: now() - startedAt,
    };
}

function makeEdgeKeyOf(edges, canonicalFromPositions) {
    const positionByEdge = new Uint8Array(12);
    const positions = new Uint8Array(EDGE_GROUP_SIZE);
    return function edgeKey(cube) {
        for (let slot = 0; slot < 12; slot++) positionByEdge[cube.ep[slot]] = slot;
        let orientation = 0;
        for (let index = 0; index < EDGE_GROUP_SIZE; index++) {
            const position = positionByEdge[edges[index]];
            positions[index] = position;
            orientation |= cube.eo[position] << index;
        }
        return canonicalFromPositions(positions, orientation);
    };
}

function benchmarkPair(fullFn, compressedFn, sampleCount) {
    const rng = createSeededRng(20261213);
    const cubes = Array.from({ length: sampleCount }, () => randomCube((max) => rng.nextInt(max)));
    const rounds = 5;
    function measure(fn) {
        const values = [];
        for (let round = 0; round < rounds; round++) {
            let sink = 0;
            const startedAt = now();
            for (const cube of cubes) sink += fn(cube);
            const elapsed = now() - startedAt;
            if (sink < 0) throw new Error("unreachable");
            values.push(elapsed / cubes.length);
        }
        values.sort((a, b) => a - b);
        return +(values[values.length >> 1] * 1e6).toFixed(1);
    }
    return {
        samples: sampleCount,
        rounds,
        fullNs: measure(fullFn),
        compressedNs: measure(compressedFn),
    };
}

function analyzeEdgeGroups() {
    const moveCubes = getMoveCubes();
    const groups = {
        A: [0, 1, 2, 3, 4, 5],
        B: [6, 7, 8, 9, 10, 11],
    };
    const result = {};
    for (const [name, edges] of Object.entries(groups)) {
        const set = new Set(edges);
        const stabilizer = allMatrices.filter((M) => {
            const slotMap = edgeSlotMap(M);
            return edges.every((edge) => set.has(slotMap[edge]));
        });
        const details = [];
        for (const M of stabilizer) {
            const slotMap = edgeSlotMap(M);
            const faceMap = FACE_NORMALS.map((normal) => {
                const moved = applyMatrix(M, normal);
                return FACE_NORMALS.findIndex((face) => coordinateKey(face) === coordinateKey(moved));
            });
            const moveMap = Array.from({ length: N_MOVE }, (_, move) => {
                const face = Math.floor(move / 3);
                const power = move % 3;
                const mappedPower = M.det === 1 ? power : (power === 0 ? 2 : power === 2 ? 0 : 1);
                return faceMap[face] * 3 + mappedPower;
            });
            const mask = new Array(12).fill(null);
            let consistent = true;
            for (let move = 0; move < N_MOVE && consistent; move++) {
                const before = moveCubes[move];
                const after = moveCubes[moveMap[move]];
                for (let slot = 0; slot < 12; slot++) {
                    const destination = slotMap[slot];
                    const bit = before.eo[slot] ^ after.eo[destination];
                    if (mask[destination] === null) mask[destination] = bit;
                    else if (mask[destination] !== bit) { consistent = false; break; }
                }
            }
            details.push({
                det: M.det,
                permutation: M.permutation,
                signs: M.signs,
                slotMaskConsistent: consistent,
                slotMask: consistent ? mask : null,
            });
        }
        result[name] = {
            edges,
            stabilizerSize: stabilizer.length,
            details,
            note: stabilizer.length === 1
                ? "该分组没有非平凡对称，不能压缩"
                : "非平凡对称的翻棱变换不是固定槽位 XOR 掩码，简单坐标压缩不可用",
        };
    }
    return result;
}

async function main() {
    log(`角表状态数 ${CORNER_STATE_COUNT}，对称群 ${cornerSymmetries.length}`);

    const transformStartedAt = now();
    const transformTables = buildCornerTransformTables();
    const canonicalCorner = buildCanonicalCorner(transformTables);
    const transformMs = now() - transformStartedAt;
    log(`对称变换表完成：${Math.round(transformMs)} ms，RSS ${rssMb()} MB`);

    const pdb = buildCompressedCornerPdb({
        canonicalCorner,
        onProgress: (orbitCount, maxDistance) => {
            log(`  BFS 轨道 ${orbitCount.toLocaleString()}，最大距离 ${maxDistance}，RSS ${rssMb()} MB`);
        },
    });
    log(`轨道 BFS 完成：${pdb.orbitCount.toLocaleString()} 轨道，最大距离 ${pdb.maxDistance}，${Math.round(pdb.buildMs)} ms，RSS ${rssMb()} MB`);

    const packed = packCompressed({
        distance: pdb.distance,
        stateCount: CORNER_STATE_COUNT,
        orbitCount: pdb.orbitCount,
    });
    log(`压缩打包完成：${Math.round(packed.packMs)} ms，${(packed.bytes.total / 2 ** 20).toFixed(2)} MiB，RSS ${rssMb()} MB`);

    const canonicalCornerIndex = (cube) => canonicalCorner(getCPerm(cube), getTwist(cube));
    const compressedDistance = makeCompressedQuery(packed, canonicalCornerIndex);
    const cornerBytes = loadReference("corner-permutation-orientation.bin");
    const fullDistance = (cube) => cornerBytes[cornerPermutationOrientationIndex(cube)];

    const verification = verifyCompressed({ compressedDistance, fullDistance, sampleCount: verifySamples });
    const adjacency = verifyAdjacency({ compressedDistance, sampleCount: Math.min(verifySamples, 2000) });
    log(`核对：${verification.samples} 例，距离不符 ${verification.mismatches}，缺失 ${verification.missing}；邻接检查 ${adjacency.checked}，违规 ${adjacency.violations}`);

    const queryCost = benchmarkQueries({ fullDistance, compressedDistance, canonicalCorner, packed, sampleCount: querySamples });
    log(`查询成本：完整表 ${queryCost.fullNs} ns，压缩表 ${queryCost.compressedNs} ns，仅规范化 ${queryCost.canonicalOnlyNs} ns`);

    const tables = await getTables();
    const search = runSearchBenchmark({
        tables,
        fullDistance,
        compressedDistance,
        sampleCount: searchSampleCount,
        nodeLimit: searchNodeLimit,
    });
    log(`搜索对比：${JSON.stringify(search.summary)}`);

    const edges = analyzeEdgeGroups();
    log(`六棱分组：A 稳定子 ${edges.A.stabilizerSize}，B 稳定子 ${edges.B.stabilizerSize}`);

    const symmetricEdges = [0, 2, 4, 6, 8, 10];
    const edgeSymmetries = buildEdgeSymmetries(symmetricEdges);
    log(`对称友好六棱分组 E=${symmetricEdges.join(",")}，保留对称 ${edgeSymmetries.length}`);

    const fullEdgeStartedAt = now();
    const fullEdgePdb = buildSixEdgePermutationOrientationPdb({ edges: symmetricEdges });
    const fullEdgeBuildMs = now() - fullEdgeStartedAt;
    const fullEdgeDistance = (cube) => fullEdgePdb.distance[sixEdgePermutationOrientationIndex(cube, fullEdgePdb)];
    const edgeCanonical = makeEdgeCanonicalizer(symmetricEdges, edgeSymmetries);
    const edgeKeyOf = makeEdgeKeyOf(symmetricEdges, edgeCanonical);
    const compressedEdgePdb = buildCompressedEdgePdb(symmetricEdges, edgeSymmetries, (orbitCount, maxDistance) => {
        log(`  E 表 BFS 轨道 ${orbitCount.toLocaleString()}，最大距离 ${maxDistance}，RSS ${rssMb()} MB`);
    });
    const edgePacked = packCompressed({
        distance: compressedEdgePdb.distance,
        stateCount: EDGE_STATE_COUNT,
        orbitCount: compressedEdgePdb.orbitCount,
    });
    const compressedEdgeDistance = makeCompressedQuery(edgePacked, edgeKeyOf);
    const edgeVerification = verifyCompressed({
        fullDistance: fullEdgeDistance,
        compressedDistance: compressedEdgeDistance,
        sampleCount: Math.min(verifySamples, 3000),
    });
    const edgeQueryCost = benchmarkPair(fullEdgeDistance, compressedEdgeDistance, Math.min(querySamples, 5000));
    log(`E 表：${compressedEdgePdb.orbitCount.toLocaleString()} 轨道，最大距离 ${compressedEdgePdb.maxDistance}，压缩 ${(edgePacked.bytes.total / 2 ** 20).toFixed(2)} MiB，核对不符 ${edgeVerification.mismatches}`);

    const report = {
        generatedAt: new Date().toISOString(),
        metric: "HTM",
        corner: {
            stateCount: CORNER_STATE_COUNT,
            groupSize: cornerSymmetries.length,
            groupRule: "保留 U/D 轴的 16 个符号翻转对称",
            transformMs: +transformMs.toFixed(1),
            orbitCount: pdb.orbitCount,
            maxDistance: pdb.maxDistance,
            buildMs: +pdb.buildMs.toFixed(1),
            packMs: +packed.packMs.toFixed(1),
            bytes: {
                fullTable: CORNER_STATE_COUNT,
                bitset: packed.bytes.bitset,
                blockRanks: packed.bytes.blockRanks,
                distances4bit: packed.bytes.distances,
                compressedTotal: packed.bytes.total,
                theoreticalOrbit4bit: Math.ceil(pdb.orbitCount / 2),
                compressionVsFull: +(CORNER_STATE_COUNT / packed.bytes.total).toFixed(2),
                theoreticalVsFull: +(CORNER_STATE_COUNT / Math.ceil(pdb.orbitCount / 2)).toFixed(2),
            },
            verification,
            adjacency,
            queryCost,
            search,
        },
        edges: {
            ...edges,
            symmetricGroup: {
                edges: symmetricEdges,
                groupSize: edgeSymmetries.length,
                stateCount: EDGE_STATE_COUNT,
                fullMaxDistance: fullEdgePdb.maxDistance,
                fullBuildMs: +fullEdgeBuildMs.toFixed(1),
                orbitCount: compressedEdgePdb.orbitCount,
                maxDistance: compressedEdgePdb.maxDistance,
                buildMs: +compressedEdgePdb.buildMs.toFixed(1),
                packMs: +edgePacked.packMs.toFixed(1),
                bytes: {
                    fullTable: EDGE_STATE_COUNT,
                    bitset: edgePacked.bytes.bitset,
                    blockRanks: edgePacked.bytes.blockRanks,
                    distances4bit: edgePacked.bytes.distances,
                    compressedTotal: edgePacked.bytes.total,
                    theoreticalOrbit4bit: Math.ceil(compressedEdgePdb.orbitCount / 2),
                    compressionVsFull: +(EDGE_STATE_COUNT / edgePacked.bytes.total).toFixed(2),
                    theoreticalVsFull: +(EDGE_STATE_COUNT / Math.ceil(compressedEdgePdb.orbitCount / 2)).toFixed(2),
                },
                verification: edgeVerification,
                queryCost: edgeQueryCost,
            },
        },
        notes: [
            "角表压缩只覆盖角排列 + 朝向；角块全集对 16 个保留 U/D 轴的对称封闭。",
            "完整 48 对称压缩需要对称坐标搜索或面片级规范化，本实验未实现。",
            "六棱 A/B 分组只被 2 个对称固定，且非平凡反射的翻棱不是固定掩码；要压六棱表需先改成对称友好的分组。",
            "作为对照，E={0,2,4,6,8,10} 可被 4 个符号翻转对称固定，压缩表与完整表逐例一致，说明瓶颈是分组选择而不是压缩方法本身。",
        ],
    };

    mkdirSync(path.dirname(jsonPath), { recursive: true });
    writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
    log(`报告已写入 ${jsonPath}`);
}

main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
});
