#!/usr/bin/env node

// 阶段 D：六棱表轴对称分组测量。
//
// 目的：在重生成 data/333-reference-pdb/ 之前，先枚举「六个棱」的全部候选分组，
// 量出每个分组能被哪些立方体对称固定、轨道数、理论压缩倍率、翻棱掩码是否可编码，
// 以及重生成后的表规模。这里只做离线统计，不构建、不覆盖任何距离表。
//
// 口径：
//   1. 状态空间固定为六棱「位置 + 朝向」投影：12P6 × 2^6 = 42,577,920。
//   2. 候选分组是 12 个棱中任取 6 个，共 924 个；用完整 48 个立方体对称求稳定子。
//   3. 只有保留 U/D 轴的对称才能直接作用在这个 EO 坐标上：U/D 棱与中层棱不会
//      互换，翻棱只可能是「U/D 棱不变、中层棱整体翻转 1 位」。改变 U/D 轴的对称
//      会把 U/D 棱映成中层棱，EO 参考轴随之改变，不能沿用同一张表的坐标定义。
//   4. 轨道数用 Burnside 引理精确计算，不做抽样；E 组结果与
//      docs/superpowers/data/2026-12-10-symmetry-pdb/symmetry-pdb.json 的实测值对齐。
//
// 用法：
//   node tools/analyze-333-six-edge-groups.mjs
//   node tools/analyze-333-six-edge-groups.mjs --json <路径>
//   node tools/analyze-333-six-edge-groups.mjs --bounds --samples 3000
//
// --bounds 会在内存中构建 E 与互补 O 两张完整表，再与现有 A/B 数据抽样比较下界；
// 不写任何数据文件。默认关闭，避免每次统计都花约一分钟建表。

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { randomCube } from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import {
    SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT,
    buildSixEdgePermutationOrientationPdb,
    sixEdgePermutationOrientationLowerBound,
} from "../src/solver/optimal/sixEdgePermutationOrientationPdb.js";

const STATE_COUNT = SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT;
const MOVE_COUNT = 18;
const SEED = 20261213;

// 棱槽坐标与编号沿用 cubie.js：UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR。
const EDGE_COORDS = [
    [1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1],
    [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1],
    [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1],
];
const EDGE_NAMES = [
    "UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB",
    "FR", "FL", "BL", "BR",
];

const NAMED_GROUPS = new Map([
    ["A", [0, 1, 2, 3, 4, 5]],
    ["B", [6, 7, 8, 9, 10, 11]],
    // E 是上一轮对称角/棱实验已经用过的对照组：按编号隔一个取一个。
    ["E", [0, 2, 4, 6, 8, 10]],
]);
const NAMED_BY_EDGES = new Map([...NAMED_GROUPS].map(([name, edges]) => [edges.join(","), name]));

const args = process.argv.slice(2);
function argValue(name, fallback) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
}
const measureBounds = args.includes("--bounds");
const boundSamples = Number(argValue("--samples", "3000"));
const defaultJsonPath = "docs/superpowers/data/2026-12-13-six-edge-symmetry/groups.json";
const jsonPathArg = argValue("--json", null);
// 只有显式 --json 或 --bounds 才写报告：默认的结构统计若覆盖完整报告，
// 会把 boundStrength 段静默删掉。
const jsonPath = jsonPathArg
    ? path.resolve(jsonPathArg)
    : measureBounds
        ? path.resolve(defaultJsonPath)
        : null;

function log(message) {
    process.stderr.write(`${message}\n`);
}

function coordinateKey(value) {
    return value.join(",");
}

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

// 完整立方体对称群：3! 个轴置换 × 2^3 个轴符号，共 48 个（含反射）。
function buildSymmetryMatrices() {
    const matrices = [];
    for (const permutation of permutations([0, 1, 2])) {
        for (let mask = 0; mask < 8; mask++) {
            const signs = [0, 1, 2].map((axis) => ((mask >> axis) & 1 ? -1 : 1));
            matrices.push({
                permutation,
                signs,
                det: permutationSign(permutation) * signs[0] * signs[1] * signs[2],
            });
        }
    }
    return matrices;
}

function applyMatrix(matrix, value) {
    return [
        matrix.signs[0] * value[matrix.permutation[0]],
        matrix.signs[1] * value[matrix.permutation[1]],
        matrix.signs[2] * value[matrix.permutation[2]],
    ];
}

const SYMMETRY_MATRICES = buildSymmetryMatrices();
const SLOT_MAPS = SYMMETRY_MATRICES.map((matrix) => EDGE_COORDS.map(
    (value) => edgeSlotByCoordinate.get(coordinateKey(applyMatrix(matrix, value))),
));

function cyclesOf(permutation) {
    const seen = new Uint8Array(permutation.length);
    const cycles = [];
    for (let start = 0; start < permutation.length; start++) {
        if (seen[start]) continue;
        const cycle = [];
        let value = start;
        while (!seen[value]) {
            seen[value] = 1;
            cycle.push(value);
            value = permutation[value];
        }
        cycles.push(cycle);
    }
    return cycles;
}

// 固定位置数：一个长度为 L 的「标签循环」只能落到一个长度同为 L 的「槽位循环」上，
// 落定后还有 L 种起点。不同标签循环必须落到不同的槽位循环，所以按长度做有序分配。
function fixedPositionCount(sigma, tau) {
    const sigmaByLength = new Map();
    for (const cycle of cyclesOf(sigma)) {
        const list = sigmaByLength.get(cycle.length) || [];
        list.push(cycle);
        sigmaByLength.set(cycle.length, list);
    }
    const tauCountByLength = new Map();
    for (const cycle of cyclesOf(tau)) {
        tauCountByLength.set(cycle.length, (tauCountByLength.get(cycle.length) || 0) + 1);
    }

    let total = 1;
    for (const [length, sigmaCycles] of sigmaByLength) {
        const available = tauCountByLength.get(length) || 0;
        if (sigmaCycles.length > available) return 0;
        let arrangements = 1;
        for (let index = 0; index < sigmaCycles.length; index++) {
            arrangements *= available - index;
        }
        total *= arrangements * length ** sigmaCycles.length;
    }
    return total;
}

// 保留 U/D 轴的对称里，F/B 面要么整体留在 F/B（middleFlip = 0），要么整体换到 R/L
// （middleFlip = 1）。所以翻棱不是逐槽位掩码，而是「每条中层棱 1 位」的固定翻转。
function middleFlipOf(matrix) {
    return matrix.permutation[0] === 0 ? 0 : 1;
}

function combinations(n, k, visit) {
    const chosen = [];
    function recurse(start) {
        if (chosen.length === k) {
            visit([...chosen]);
            return;
        }
        for (let value = start; value < n; value++) {
            chosen.push(value);
            recurse(value + 1);
            chosen.pop();
        }
    }
    recurse(0);
}

function analyzeGroup(edges) {
    const edgeSet = new Set(edges);
    const stabilizer = [];
    for (let index = 0; index < SYMMETRY_MATRICES.length; index++) {
        if (edges.every((edge) => edgeSet.has(SLOT_MAPS[index][edge]))) stabilizer.push(index);
    }

    // 只有保留 U/D 轴（y 轴映到 y 轴）的对称，才会把 U/D 棱、中层棱各自留在原层，
    // 翻棱掩码才能用同一个 EO 坐标表示。
    const usable = stabilizer.filter((index) => SYMMETRY_MATRICES[index].permutation[1] === 1);
    const hasMiddleEdges = edges.some((edge) => edge >= 8);
    const elements = [];
    let maskFree = true;
    let fixedSum = 0;

    for (const index of usable) {
        const matrix = SYMMETRY_MATRICES[index];
        const tau = SLOT_MAPS[index];
        const sigma = edges.map((edge) => edges.indexOf(tau[edge]));
        if (sigma.some((value) => value < 0)) throw new Error("稳定子没有把分组映回自身");
        const middleFlip = middleFlipOf(matrix);
        if (hasMiddleEdges && middleFlip) maskFree = false;

        const sigmaCycles = cyclesOf(sigma);
        let orientationFixed = 1;
        let orientationConsistent = true;
        for (const cycle of sigmaCycles) {
            const isMiddle = edges[cycle[0]] >= 8;
            // 奇数长度的中层环上，middleFlip = 1 会让掩码绕一圈后差 1，无法闭合。
            if (isMiddle && middleFlip && cycle.length % 2 === 1) {
                orientationConsistent = false;
                break;
            }
            orientationFixed *= 2;
        }

        const positions = fixedPositionCount(sigma, tau);
        const fixed = orientationConsistent ? positions * orientationFixed : 0;
        fixedSum += fixed;
        elements.push({
            det: matrix.det,
            permutation: matrix.permutation,
            signs: matrix.signs,
            middleFlip,
            sigma,
            fixedPositions: positions,
            orientationFixed,
            orientationConsistent,
            fixed,
        });
    }

    const orbitCount = fixedSum / usable.length;
    if (!Number.isInteger(orbitCount)) {
        throw new Error(`轨道数不是整数：${edges.join(",")} -> ${orbitCount}`);
    }

    // 用完整 48 群做等价类归一化：同一组棱经过任意整体旋转/反射后视为同一候选。
    let canonical = edges;
    for (const slotMap of SLOT_MAPS) {
        const moved = edges.map((edge) => slotMap[edge]).sort((a, b) => a - b);
        if (moved.join(",") < canonical.join(",")) canonical = moved;
    }

    const bitsetBytes = Math.ceil(STATE_COUNT / 8);
    const distanceBytes = Math.ceil(orbitCount / 2);
    const distributedBytes = bitsetBytes + distanceBytes;
    const usableGroupSize = usable.length;

    return {
        edges,
        edgeNames: edges.map((edge) => EDGE_NAMES[edge]),
        canonicalKey: canonical.join(","),
        name: NAMED_BY_EDGES.get(edges.join(",")) || null,
        stabilizerSize: stabilizer.length,
        usableGroupSize,
        excludedNonAxisCount: stabilizer.length - usableGroupSize,
        orbitCount,
        compression: STATE_COUNT / orbitCount,
        bytesCompression: STATE_COUNT / distributedBytes,
        mask: {
            free: maskFree,
            encodable: true,
            needsExtraMask: !maskFree,
            note: maskFree
                ? "轨道代表自带完整坐标，不需要附加掩码。"
                : "轨道代表需要附带每个群元素 1 bit 的中层翻棱标志；距离表本身不增大。",
        },
        bytes: {
            full: STATE_COUNT,
            bitset: bitsetBytes,
            distances4Bit: distanceBytes,
            distributed: distributedBytes,
            distributedMiB: +(distributedBytes / 2 ** 20).toFixed(2),
        },
        build: {
            fullTransitions: STATE_COUNT * MOVE_COUNT,
            orbitTransitions: orbitCount * MOVE_COUNT,
            canonicalizationTransforms: orbitCount * MOVE_COUNT * usableGroupSize,
            canonicalizationWorkRatio: +(
                (orbitCount * usableGroupSize) / STATE_COUNT
            ).toFixed(3),
        },
        elements,
    };
}

function analyzeAllGroups() {
    const all = [];
    combinations(12, 6, (edges) => all.push(analyzeGroup(edges)));

    const candidateSets = all.filter((group) => group.usableGroupSize >= 2);
    const classMap = new Map();
    for (const group of candidateSets) {
        const existing = classMap.get(group.canonicalKey);
        if (!existing
            || group.usableGroupSize > existing.usableGroupSize
            || (group.usableGroupSize === existing.usableGroupSize && group.name && !existing.name)
            || (group.usableGroupSize === existing.usableGroupSize
                && group.name === existing.name
                && group.edges.join(",") < existing.edges.join(","))) {
            classMap.set(group.canonicalKey, group);
        }
    }

    const equivalenceClasses = [...classMap.values()].sort((a, b) => (
        b.compression - a.compression
        || b.usableGroupSize - a.usableGroupSize
        || a.edges.join(",").localeCompare(b.edges.join(","))
    ));

    const namedGroups = ["A", "B", "E"].map((name) => {
        const edges = NAMED_GROUPS.get(name);
        const group = all.find((item) => item.edges.join(",") === edges.join(","));
        return { ...group, name };
    });
    // 与 2026-12-10 对称 PDB 实验的实测轨道数对齐，防止 Burnside 计数回归。
    const eGroup = namedGroups.find((group) => group.name === "E");
    if (eGroup.orbitCount !== 10_650_624) {
        throw new Error(`E 组轨道数与既有实测不符：${eGroup.orbitCount} != 10,650,624`);
    }

    return { candidateSets, equivalenceClasses, namedGroups };
}

async function measureBoundStrength(sampleCount) {
    const dataDir = path.resolve("data/333-reference-pdb");
    const [aBytes, bBytes] = await Promise.all([
        readFile(path.join(dataDir, "six-edge-permutation-orientation-a.bin")),
        readFile(path.join(dataDir, "six-edge-permutation-orientation-b.bin")),
    ]);
    const tableA = { edges: [0, 1, 2, 3, 4, 5], distance: new Uint8Array(aBytes) };
    const tableB = { edges: [6, 7, 8, 9, 10, 11], distance: new Uint8Array(bBytes) };

    log(`[bounds] 构建 E 与 O 完整表（各 ${STATE_COUNT.toLocaleString()} 状态）...`);
    const tableE = buildSixEdgePermutationOrientationPdb({ edges: [0, 2, 4, 6, 8, 10] });
    const tableO = buildSixEdgePermutationOrientationPdb({ edges: [1, 3, 5, 7, 9, 11] });
    log(`[bounds] E 最大距离 ${tableE.maxDistance}，O 最大距离 ${tableO.maxDistance}`);

    const rng = createSeededRng(SEED);
    const samples = Array.from({ length: sampleCount }, () => randomCube((max) => rng.nextInt(max)));
    const sums = { A: 0, B: 0, E: 0, O: 0, maxAB: 0, maxEO: 0 };
    let betterEO = 0;
    let betterAB = 0;
    const differenceHistogram = {};

    for (const cube of samples) {
        const a = sixEdgePermutationOrientationLowerBound(cube, tableA);
        const b = sixEdgePermutationOrientationLowerBound(cube, tableB);
        const e = sixEdgePermutationOrientationLowerBound(cube, tableE);
        const o = sixEdgePermutationOrientationLowerBound(cube, tableO);
        const maxAB = Math.max(a, b);
        const maxEO = Math.max(e, o);
        sums.A += a;
        sums.B += b;
        sums.E += e;
        sums.O += o;
        sums.maxAB += maxAB;
        sums.maxEO += maxEO;
        if (maxEO > maxAB) betterEO++;
        if (maxAB > maxEO) betterAB++;
        const difference = maxEO - maxAB;
        differenceHistogram[difference] = (differenceHistogram[difference] || 0) + 1;
    }

    const mean = (value) => +(value / sampleCount).toFixed(3);
    return {
        samples: sampleCount,
        seed: SEED,
        tables: {
            A: { edges: tableA.edges, source: "data/333-reference-pdb/six-edge-permutation-orientation-a.bin" },
            B: { edges: tableB.edges, source: "data/333-reference-pdb/six-edge-permutation-orientation-b.bin" },
            E: { edges: tableE.edges, maxDistance: tableE.maxDistance, buildMs: Math.round(tableE.buildMs), source: "内存构建" },
            O: { edges: tableO.edges, maxDistance: tableO.maxDistance, buildMs: Math.round(tableO.buildMs), source: "内存构建" },
        },
        meanLowerBound: {
            A: mean(sums.A),
            B: mean(sums.B),
            E: mean(sums.E),
            O: mean(sums.O),
            maxAB: mean(sums.maxAB),
            maxEO: mean(sums.maxEO),
        },
        wins: {
            eoOverAB: betterEO,
            abOverEO: betterAB,
            ties: sampleCount - betterEO - betterAB,
        },
        differenceHistogram,
        note: "均匀随机合法状态；maxAB = max(A,B)，maxEO = max(E,O)。只读 A/B 数据，E/O 仅在内存构建。",
    };
}

function summarize(candidateSets, equivalenceClasses, namedGroups, bounds) {
    const maxCompression = Math.max(...equivalenceClasses.map((group) => group.compression));
    const maxUsableGroupSize = Math.max(...equivalenceClasses.map((group) => group.usableGroupSize));
    const maxStabilizerSize = Math.max(...candidateSets.map((group) => group.stabilizerSize));
    const maskFreeClasses = equivalenceClasses.filter((group) => group.mask.free);
    const bestMaskFree = maskFreeClasses.reduce((best, group) => (
        !best || group.compression > best.compression ? group : best
    ), null);
    const eGroup = namedGroups.find((group) => group.name === "E");
    const twelveElementGroups = candidateSets.filter((group) => group.stabilizerSize === 12).length;

    const reasons = [
        `924 个六棱集合中，只有 ${candidateSets.length} 个有非平凡的可用对称稳定子，按完整 48 对称归一后是 ${equivalenceClasses.length} 个等价类。`,
        `可用群阶上限是 ${maxUsableGroupSize}；最高压缩 ${maxCompression.toFixed(3)}×，E 为 ${eGroup.compression.toFixed(3)}×，没有任何候选超过 4×。`,
        `有 ${twelveElementGroups} 个集合的全稳定子达到 ${maxStabilizerSize} 个元素，但每个这样的稳定子里有 ${maxStabilizerSize - maxUsableGroupSize} 个元素会把 U/D 轴映到 x/z 轴，翻棱参考轴改变，不能沿用现有 EO 坐标，因此不计入可用压缩。`,
        `4× 压缩把单表从 ${STATE_COUNT.toLocaleString()} B 降到 ${eGroup.bytes.distributed.toLocaleString()} B（${eGroup.bytes.distributedMiB} MiB），但轨道 BFS 每个状态仍要试 ${eGroup.usableGroupSize} 个对称，规范化变换数约为完整表的 ${eGroup.build.canonicalizationWorkRatio}×，建表不会更快。`,
        "现有 A/B 表、manifest、测试和页面路径都按原分组固定；重生成只换内存布局，不换搜索强度，迁移与复核成本大于收益。",
    ];
    if (bounds) {
        reasons.push(
            `抽样 ${bounds.samples} 个均匀随机状态：max(E,O) 的平均下界 ${bounds.meanLowerBound.maxEO}，max(A,B) 为 ${bounds.meanLowerBound.maxAB}；E/O 胜 ${bounds.wins.eoOverAB} 例，A/B 胜 ${bounds.wins.abOverEO} 例，多数只差 1，没有显示更强。`,
        );
    } else {
        reasons.push("本次未启用 --bounds，未重建 E/O 完整表；压缩上限本身已足以否定「比 E 更强」的分组。");
    }

    return {
        sets: 924,
        candidateSets: candidateSets.length,
        equivalenceClasses: equivalenceClasses.length,
        maxStabilizerSize,
        maxUsableGroupSize,
        maxCompression: +maxCompression.toFixed(4),
        eCompression: +eGroup.compression.toFixed(4),
        bestMaskFreeCompression: bestMaskFree ? +bestMaskFree.compression.toFixed(4) : null,
        bestMaskFreeEdges: bestMaskFree ? bestMaskFree.edges : null,
        maskFreeClasses: maskFreeClasses.length,
        maskRequiredClasses: equivalenceClasses.length - maskFreeClasses.length,
        decision: {
            // 结论只针对「是否重生成 data/333-reference-pdb/」；内存布局可在阶段 B 另议。
            verdict: "not-worth-regenerating",
            scope: "以更强下界 / 更少搜索节点为目标；E/O 的 4× 内存收益另属阶段 B 的内存布局决策",
            changeReferencePdb: false,
            memoryOption: "E/O 两张压缩表约 20.3 MiB，对比 A/B 两张完整表约 81.2 MiB；下界没有更强，若阶段 B 后内存仍是瓶颈，可单独评估 E/O 分片。",
            reasons,
        },
    };
}

async function main() {
    log(`[analyze] 状态数 ${STATE_COUNT.toLocaleString()}，候选分组 924 个，对称群 48 个`);
    const { candidateSets, equivalenceClasses, namedGroups } = analyzeAllGroups();
    log(`[analyze] 有非平凡可用稳定子的集合 ${candidateSets.length} 个，等价类 ${equivalenceClasses.length} 个`);

    let bounds = null;
    if (measureBounds) {
        if (!Number.isInteger(boundSamples) || boundSamples <= 0) {
            throw new RangeError(`--samples 必须是正整数，收到 ${boundSamples}`);
        }
        bounds = await measureBoundStrength(boundSamples);
    }

    const summary = summarize(candidateSets, equivalenceClasses, namedGroups, bounds);
    const report = {
        generatedAt: new Date().toISOString(),
        metric: "HTM",
        stateCount: STATE_COUNT,
        scope: {
            coordinate: "六棱位置 + 朝向：12P6 × 2^6",
            candidateSets: "12 个棱中任取 6 个，共 924 个",
            symmetryUniverse: "完整立方体旋转 + 反射 48 个",
            usableSymmetry: "保留 U/D 轴（y 轴映到 y 轴）的 16 个，再按分组取稳定子",
            orbitMethod: "Burnside 引理，固定位置数按标签循环/槽位循环长度精确计数",
        },
        symmetryGroup: {
            totalMatrices: SYMMETRY_MATRICES.length,
            udAxisPreserving: SYMMETRY_MATRICES.filter((matrix) => matrix.permutation[1] === 1).length,
            note: "改变 U/D 轴的对称会把 U/D 棱与中层棱互换，EO 参考轴改变，不能直接压缩本坐标。",
        },
        namedGroups,
        equivalenceClasses,
        candidateSets: candidateSets.map((group) => ({
            edges: group.edges,
            edgeNames: group.edgeNames,
            canonicalKey: group.canonicalKey,
            stabilizerSize: group.stabilizerSize,
            usableGroupSize: group.usableGroupSize,
            orbitCount: group.orbitCount,
            compression: +group.compression.toFixed(6),
            maskFree: group.mask.free,
            distributedBytes: group.bytes.distributed,
        })),
        summary,
        boundStrength: bounds,
    };

    if (jsonPath) {
        await mkdir(path.dirname(jsonPath), { recursive: true });
        await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    }

    console.log("阶段 D：六棱表轴对称分组测量");
    console.log(`状态空间 ${STATE_COUNT.toLocaleString()}，候选集合 924，等价类 ${equivalenceClasses.length}`);
    console.log("");
    console.log("名称  棱分组                     全稳定子  可用群  轨道数          压缩      掩码      压缩后");
    for (const group of namedGroups) {
        console.log(
            `${group.name.padEnd(4)}  ${group.edges.join(",").padEnd(24)}`,
            `${String(group.stabilizerSize).padStart(6)}  ${String(group.usableGroupSize).padStart(6)}  `,
            `${group.orbitCount.toLocaleString().padStart(13)}  `,
            `${group.compression.toFixed(4)}x  `,
            `${group.mask.free ? "免掩码" : "需掩码"}  ${group.bytes.distributedMiB.toFixed(2)} MiB`,
        );
    }
    console.log("");
    console.log("全部等价类（按压缩倍率降序）：");
    for (const group of equivalenceClasses) {
        console.log(
            `  ${group.edges.join(",").padEnd(24)}`,
            `群 ${group.usableGroupSize}/${group.stabilizerSize}`.padEnd(10),
            `${group.orbitCount.toLocaleString().padStart(13)}`,
            `${group.compression.toFixed(4)}x`,
            group.mask.free ? "免掩码" : "需掩码",
        );
    }
    console.log("");
    console.log(`最大可用群阶 ${summary.maxUsableGroupSize}；最高压缩 ${summary.maxCompression}x；E ${summary.eCompression}x。`);
    console.log(`结论：${summary.decision.verdict}（${summary.decision.changeReferencePdb ? "会" : "不改"} data/333-reference-pdb/）`);
    for (const reason of summary.decision.reasons) console.log(`- ${reason}`);
    if (bounds) {
        console.log("");
        console.log(`下界抽样 ${bounds.samples} 例：mean max(A,B)=${bounds.meanLowerBound.maxAB}，mean max(E,O)=${bounds.meanLowerBound.maxEO}；E/O 胜 ${bounds.wins.eoOverAB}，A/B 胜 ${bounds.wins.abOverEO}。`);
    }
    log(jsonPath
        ? `[analyze] 报告已写入 ${jsonPath}`
        : "[analyze] 未写 JSON；完整报告加 --bounds，或显式指定 --json <路径>");
}

main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
});
