#!/usr/bin/env node

// 单投影下界扫描：同一批 25 步样本上，比较「基础下界」与各投影表合并后的效果。
//
// 口径与其它基准一致（tools/lib/benchmark-samples.mjs）：随机 HTM 动作串，
// 禁止相邻同面；输出自带样本分布与「最优 ≤ 打乱长度」说明。
//
// 覆盖的投影：EO 朝向、砖块组（3 组各 4 棱）、指定 4/5/6 棱位置、
// 角排列 + UF 位置、3 个指定角位置 + 完整 EO。
// 注意：4/5 棱位置这里固定取 0..k-1 一组，旧表是在若干分组里挑最好，
// 所以这两行是「固定分组」而不是「最佳分组」，数值可能略低于旧表。
import { CubieCube, applyMoves, getCPerm, getFlip, moveInto } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { buildCornerPermutationPdb } from "../src/solver/optimal/cornerPermutationPdb.js";
import {
    buildCornerThreePositionEoPdb,
    cornerThreePositionEoLowerBound,
} from "../src/solver/optimal/cornerThreePositionEoPdb.js";
import {
    buildSixEdgePermutationPdb,
    sixEdgePermutationLowerBound,
} from "../src/solver/optimal/sixEdgePermutationPdb.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { buildBenchmarkSamples, describeSamples } from "./lib/benchmark-samples.mjs";

const SEED = 20261209;
const SAMPLE_COUNT = 1000;
const DEPTH = 25;
const MOVE_COUNT = 18;
const UNVISITED = 255;

// dest[m][from] = 动作后「原本在 from 的块」所在的位置。
function buildPositionMove() {
    const identity = new CubieCube();
    const moved = new CubieCube();
    const dest = [];
    for (let move = 0; move < MOVE_COUNT; move++) {
        moveInto(identity, move, moved);
        const map = new Uint8Array(12);
        for (let position = 0; position < 12; position++) map[moved.ep[position]] = position;
        dest.push(map);
    }
    return dest;
}

function bitCount(value) {
    let count = 0;
    let bits = value;
    while (bits) {
        bits &= bits - 1;
        count++;
    }
    return count;
}

// ---------- EO 朝向（2048） ----------
function buildEoPdb(tables) {
    const distance = new Uint8Array(2048).fill(UNVISITED);
    const queue = new Uint16Array(2048);
    distance[0] = 0;
    queue[0] = 0;
    let head = 0;
    let tail = 1;
    while (head < tail) {
        const state = queue[head++];
        for (let move = 0; move < MOVE_COUNT; move++) {
            const next = tables.flipMove[state * MOVE_COUNT + move];
            if (distance[next] !== UNVISITED) continue;
            distance[next] = distance[state] + 1;
            queue[tail++] = next;
        }
    }
    if (tail !== 2048) throw new Error(`EO 表未覆盖全部状态：${tail}/2048`);
    return { distance, query: (cube) => distance[getFlip(cube)] };
}

// ---------- 指定 k 棱位置（12Pk） ----------
function buildEdgePositionPdb(k, dest) {
    const radices = Array.from({ length: k }, (_, index) => 12 - index);
    const stateCount = radices.reduce((product, value) => product * value, 1);

    // 复用同一组缓冲区，避免在 BFS 热路径里反复分配。
    const digits = new Uint8Array(k);
    const positions = new Uint8Array(k);
    const next = new Uint8Array(k);

    const rank = (values) => {
        let result = 0;
        let available = 4095;
        for (let index = 0; index < k; index++) {
            const position = values[index];
            result = result * radices[index] + bitCount(available & ((1 << position) - 1));
            available &= ~(1 << position);
        }
        return result;
    };

    const unrank = (value) => {
        let rest = value;
        for (let index = k - 1; index >= 0; index--) {
            digits[index] = rest % radices[index];
            rest = Math.floor(rest / radices[index]);
        }
        let available = 4095;
        for (let index = 0; index < k; index++) {
            let digit = digits[index];
            for (let position = 0; position < 12; position++) {
                if ((available & (1 << position)) === 0) continue;
                if (digit === 0) {
                    positions[index] = position;
                    available &= ~(1 << position);
                    break;
                }
                digit--;
            }
        }
    };

    const distance = new Uint8Array(stateCount).fill(UNVISITED);
    const queue = new Uint32Array(stateCount);
    for (let index = 0; index < k; index++) positions[index] = index; // 复原态：块 i 在位置 i
    const solved = rank(positions);
    distance[solved] = 0;
    queue[0] = solved;
    let head = 0;
    let tail = 1;
    while (head < tail) {
        const state = queue[head++];
        unrank(state);
        for (let move = 0; move < MOVE_COUNT; move++) {
            const map = dest[move];
            for (let index = 0; index < k; index++) next[index] = map[positions[index]];
            const index = rank(next);
            if (distance[index] !== UNVISITED) continue;
            distance[index] = distance[state] + 1;
            queue[tail++] = index;
        }
    }
    if (tail !== stateCount) throw new Error(`${k} 棱位置表未覆盖全部状态：${tail}/${stateCount}`);

    return {
        stateCount,
        distance,
        query: (cube) => {
            for (let position = 0; position < 12; position++) {
                const edge = cube.ep[position];
                if (edge < k) positions[edge] = position;
            }
            return distance[rank(positions)];
        },
    };
}

// ---------- 砖块组：3 组各 4 棱（34650） ----------
function buildBrickPdb(dest) {
    const factorial = [1];
    for (let index = 1; index <= 12; index++) factorial[index] = factorial[index - 1] * index;
    const arrangements = (remaining) =>
        factorial[remaining[0] + remaining[1] + remaining[2]]
        / (factorial[remaining[0]] * factorial[remaining[1]] * factorial[remaining[2]]);

    const remaining = [4, 4, 4];
    const groups = new Uint8Array(12);
    const nextGroups = new Uint8Array(12);

    const rank = (values) => {
        remaining[0] = 4;
        remaining[1] = 4;
        remaining[2] = 4;
        let result = 0;
        for (let position = 0; position < 12; position++) {
            const group = values[position];
            for (let smaller = 0; smaller < group; smaller++) {
                if (remaining[smaller] === 0) continue;
                remaining[smaller]--;
                result += arrangements(remaining);
                remaining[smaller]++;
            }
            remaining[group]--;
        }
        return result;
    };

    const unrank = (value) => {
        remaining[0] = 4;
        remaining[1] = 4;
        remaining[2] = 4;
        let rest = value;
        for (let position = 0; position < 12; position++) {
            for (let group = 0; group < 3; group++) {
                if (remaining[group] === 0) continue;
                remaining[group]--;
                const block = arrangements(remaining);
                if (rest < block) {
                    groups[position] = group;
                    break;
                }
                rest -= block;
                remaining[group]++;
            }
        }
    };

    const stateCount = factorial[12] / (factorial[4] ** 3);
    const source = dest.map((map) => {
        const inverse = new Uint8Array(12);
        for (let from = 0; from < 12; from++) inverse[map[from]] = from;
        return inverse;
    });

    groups.set([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]);
    const solved = rank(groups);
    if (solved !== 0) throw new Error(`砖块组复原态排名不是 0：${solved}`);

    const distance = new Uint8Array(stateCount).fill(UNVISITED);
    const queue = new Uint32Array(stateCount);
    distance[0] = 0;
    queue[0] = 0;
    let head = 0;
    let tail = 1;
    while (head < tail) {
        const state = queue[head++];
        unrank(state);
        for (let move = 0; move < MOVE_COUNT; move++) {
            const map = source[move];
            for (let position = 0; position < 12; position++) nextGroups[position] = groups[map[position]];
            const index = rank(nextGroups);
            if (distance[index] !== UNVISITED) continue;
            distance[index] = distance[state] + 1;
            queue[tail++] = index;
        }
    }
    if (tail !== stateCount) throw new Error(`砖块组表未覆盖全部状态：${tail}/${stateCount}`);

    return {
        stateCount,
        distance,
        query: (cube) => {
            for (let position = 0; position < 12; position++) {
                groups[position] = Math.floor(cube.ep[position] / 4);
            }
            return distance[rank(groups)];
        },
    };
}

// ---------- 角排列 + UF 位置（8! × 12 = 483840） ----------
function buildCornerUfPdb(cornerPdb, dest) {
    const stateCount = cornerPdb.distance.length * 12;
    const distance = new Uint8Array(stateCount).fill(UNVISITED);
    const queue = new Uint32Array(stateCount);
    const solved = 1; // 角排列 0（复原）+ UF 在位置 1
    distance[solved] = 0;
    queue[0] = solved;
    let head = 0;
    let tail = 1;
    while (head < tail) {
        const state = queue[head++];
        const permutation = Math.floor(state / 12);
        const uf = state % 12;
        for (let move = 0; move < MOVE_COUNT; move++) {
            const next = cornerPdb.moveTable[permutation * MOVE_COUNT + move] * 12 + dest[move][uf];
            if (distance[next] !== UNVISITED) continue;
            distance[next] = distance[state] + 1;
            queue[tail++] = next;
        }
    }
    if (tail !== stateCount) throw new Error(`角排列 + UF 表未覆盖全部状态：${tail}/${stateCount}`);
    return {
        distance,
        query: (cube) => distance[getCPerm(cube) * 12 + cube.ep.indexOf(1)],
    };
}

function maxDistanceOf(distance) {
    let max = 0;
    for (const value of distance) {
        if (value !== UNVISITED && value > max) max = value;
    }
    return max;
}

const tables = await getTables();
const dest = buildPositionMove();

const samples = buildBenchmarkSamples(createSeededRng(SEED), SAMPLE_COUNT, [DEPTH]);
const cubes = samples.map((sample) => applyMoves(new CubieCube(), sample.moves));

process.stderr.write("构建投影表…\n");
const cornerPdb = buildCornerPermutationPdb();
const sixEdgePdb = buildSixEdgePermutationPdb();
const cornerEoPdb = buildCornerThreePositionEoPdb();
const eoPdb = buildEoPdb(tables);
const edge4Pdb = buildEdgePositionPdb(4, dest);
const edge5Pdb = buildEdgePositionPdb(5, dest);
const brickPdb = buildBrickPdb(dest);
const cornerUfPdb = buildCornerUfPdb(cornerPdb, dest);

const projections = [
    { name: "EO 朝向", states: 2048, maxDistance: maxDistanceOf(eoPdb.distance), query: eoPdb.query },
    { name: "砖块组（3 组各 4 棱）", states: brickPdb.stateCount, maxDistance: maxDistanceOf(brickPdb.distance), query: brickPdb.query },
    { name: "指定 4 棱位置（0-3）", states: edge4Pdb.stateCount, maxDistance: maxDistanceOf(edge4Pdb.distance), query: edge4Pdb.query },
    { name: "指定 5 棱位置（0-4）", states: edge5Pdb.stateCount, maxDistance: maxDistanceOf(edge5Pdb.distance), query: edge5Pdb.query },
    { name: "指定 6 棱位置（0-5）", states: 665280, maxDistance: sixEdgePdb.maxDistance, query: (cube) => sixEdgePermutationLowerBound(cube, sixEdgePdb) },
    { name: "角排列 + UF 位置", states: 483840, maxDistance: maxDistanceOf(cornerUfPdb.distance), query: cornerUfPdb.query },
    { name: "3 角位置 + 完整 EO", states: 688128, maxDistance: cornerEoPdb.maxDistance, query: (cube) => cornerThreePositionEoLowerBound(cube, cornerEoPdb) },
];

const baseValues = cubes.map((cube) => htmLowerBound(cube, tables));
const baseMean = baseValues.reduce((sum, value) => sum + value, 0) / baseValues.length;

const rows = projections.map((projection) => {
    let sum = 0;
    let improved = 0;
    let maxGain = 0;
    for (let index = 0; index < cubes.length; index++) {
        const value = Math.max(baseValues[index], projection.query(cubes[index]));
        sum += value;
        if (value > baseValues[index]) improved++;
        if (value - baseValues[index] > maxGain) maxGain = value - baseValues[index];
    }
    return {
        name: projection.name,
        states: projection.states,
        maxDistance: projection.maxDistance,
        mergedMean: Number((sum / cubes.length).toFixed(4)),
        improved,
        improvedPercent: Number(((100 * improved) / cubes.length).toFixed(3)),
        maxGain,
    };
});

console.log(JSON.stringify({
    seed: SEED,
    sampleCount: SAMPLE_COUNT,
    depth: DEPTH,
    samples: describeSamples(samples),
    baseMean: Number(baseMean.toFixed(4)),
    baseMin: Math.min(...baseValues),
    baseMax: Math.max(...baseValues),
    note: "4/5 棱位置固定取 0..k-1 一组；旧表是在若干分组里挑最好，因此这两行可能略低。",
    rows,
}, null, 2));
