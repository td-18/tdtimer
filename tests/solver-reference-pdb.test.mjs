import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    N_MOVE,
    N_TWIST,
    applyMoves,
    getCPerm,
    getTwist,
    moveInto,
    randomCube,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import {
    CORNER_PERMUTATION_ORIENTATION_STATE_COUNT,
    buildCornerPermutationOrientationMoveTables,
    cornerPermutationOrientationBoundLayer,
    cornerPermutationOrientationIndex,
    cornerPermutationOrientationLowerBound,
} from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import {
    SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT,
    buildSixEdgePermutationOrientationMoveTables,
    sixEdgePermutationOrientationBoundLayer,
    sixEdgePermutationOrientationIndex,
    sixEdgePermutationOrientationLowerBound,
} from "../src/solver/optimal/sixEdgePermutationOrientationPdb.js";
import {
    createReferenceHtmLowerBound,
    existingTablesBoundLayer,
} from "../src/solver/optimal/lowerBound.js";
import {
    REFERENCE_PDB_TOTAL_BYTES,
    createReferencePdb,
    loadReferencePdbTables,
} from "../src/solver/optimal/referencePdbData.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { assembleExperimentHtmBound } from "../src/solver/optimal/worker.js";

// 大表的完整 BFS 由 tools/build-333-reference-pdbs.mjs 构建并核对；
// 这里测坐标、转移、max 组合，以及 data/333-reference-pdb/ 下落盘数据的加载与安全性。

function samples(count = 120, seed = 20261222) {
    const rng = createSeededRng(seed);
    return Array.from({ length: count }, () => randomCube((max) => rng.nextInt(max)));
}

test("参考口径表的状态数与公式一致", () => {
    assert.equal(CORNER_PERMUTATION_ORIENTATION_STATE_COUNT, 8 * 7 * 6 * 5 * 4 * 3 * 2 * 3 ** 7);
    assert.equal(CORNER_PERMUTATION_ORIENTATION_STATE_COUNT, 88_179_840);
    assert.equal(SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT, (12 * 11 * 10 * 9 * 8 * 7) * 2 ** 6);
    assert.equal(SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT, 42_577_920);
});

test("角排列 + 朝向索引与独立参考一致", () => {
    for (const cube of samples()) {
        let permutation = 0;
        let available = (1 << 8) - 1;
        for (let index = 0; index < 8; index++) {
            let lower = 0;
            for (let bit = 0; bit < cube.cp[index]; bit++) if (available & (1 << bit)) lower++;
            permutation = permutation * (8 - index) + lower;
            available &= ~(1 << cube.cp[index]);
        }
        let orientation = 0;
        for (let index = 0; index < 7; index++) orientation = orientation * 3 + cube.co[index];
        assert.equal(permutation, getCPerm(cube));
        assert.equal(orientation, getTwist(cube));
        assert.equal(cornerPermutationOrientationIndex(cube), getCPerm(cube) * N_TWIST + getTwist(cube));
    }
});

test("角排列 + 朝向直积转移与块模型一致", () => {
    const { permutationMove, orientationMove } = buildCornerPermutationOrientationMoveTables();
    const moved = new CubieCube();
    for (const cube of samples(60, 20261223)) {
        const permutation = getCPerm(cube);
        const orientation = getTwist(cube);
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, moved);
            const expected = permutationMove[permutation * N_MOVE + move] * N_TWIST
                + orientationMove[orientation * N_MOVE + move];
            assert.equal(cornerPermutationOrientationIndex(moved), expected);
        }
    }
});

function referenceEdgeIndex(cube, edges) {
    let rank = 0;
    let available = (1 << 12) - 1;
    let orientation = 0;
    const radices = [12, 11, 10, 9, 8, 7];
    for (let index = 0; index < edges.length; index++) {
        const position = cube.ep.indexOf(edges[index]);
        let lower = 0;
        for (let bit = 0; bit < position; bit++) if (available & (1 << bit)) lower++;
        rank = rank * radices[index] + lower;
        available &= ~(1 << position);
        orientation |= cube.eo[position] << index;
    }
    return rank * 64 + orientation;
}

test("六棱位置 + 朝向索引与独立参考一致", () => {
    const groups = [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]];
    for (const edges of groups) {
        const pdb = { edges };
        for (const cube of samples(80, 20261224)) {
            assert.equal(sixEdgePermutationOrientationIndex(cube, pdb), referenceEdgeIndex(cube, edges));
        }
    }
});

test("六棱位置 + 朝向转移（位置转移 × 朝向异或）与块模型一致", () => {
    const moved = new CubieCube();
    for (const edges of [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]]) {
        const { positionMove, orientationXor } = buildSixEdgePermutationOrientationMoveTables(edges);
        const pdb = { edges };
        for (const cube of samples(40, 20261225)) {
            for (let move = 0; move < N_MOVE; move++) {
                const state = sixEdgePermutationOrientationIndex(cube, pdb);
                const positionRank = (state / 64) | 0;
                const orientation = state & 63;
                const expected = positionMove[positionRank * N_MOVE + move] * 64
                    + (orientation ^ orientationXor[positionRank * N_MOVE + move]);
                moveInto(cube, move, moved);
                assert.equal(sixEdgePermutationOrientationIndex(moved, pdb), expected);
            }
        }
    }
});

test("六棱分组校验拒绝重复或越界", () => {
    assert.throws(() => buildSixEdgePermutationOrientationMoveTables([0, 0, 1, 2, 3, 4]), /重复/);
    assert.throws(() => buildSixEdgePermutationOrientationMoveTables([0, 1, 2, 3, 4, 12]), /非法/);
    assert.throws(() => buildSixEdgePermutationOrientationMoveTables([0, 1, 2]), /6 个/);
});

// 用代理距离表验证组合语义：只取 max，绝不求和。
function proxyDistance(offset) {
    return new Proxy({}, {
        get: (_, key) => (typeof key === "string" ? (Number(key) + offset) % 5 : undefined),
    });
}

test("参考口径组合只取 max 不相加", () => {
    const tables = {
        twistSlice: new Uint8Array(2187 * 495),
        flipSlice: new Uint8Array(2048 * 495),
    };
    const cornerPdb = { distance: proxyDistance(0) };
    const edgePdbA = { edges: [0, 1, 2, 3, 4, 5], distance: proxyDistance(1) };
    const edgePdbB = { edges: [6, 7, 8, 9, 10, 11], distance: proxyDistance(2) };
    const bound = createReferenceHtmLowerBound(tables, { cornerPdb, edgePdbs: [edgePdbA, edgePdbB] });
    let sumGreater = 0;
    for (const cube of samples(20, 20261226)) {
        const value = bound(cube);
        assert.ok(Number.isInteger(value) && value >= 0);
        // 组合值必须等于个体层的最大值，而不是它们的和。
        const layers = [
            // 基础表在试探表下为 0
            0,
            cornerPdb.distance[cornerPermutationOrientationIndex(cube)],
            edgePdbA.distance[sixEdgePermutationOrientationIndex(cube, edgePdbA)],
            edgePdbB.distance[sixEdgePermutationOrientationIndex(cube, edgePdbB)],
        ];
        const max = Math.max(...layers);
        const sum = layers.reduce((total, layer) => total + layer, 0);
        assert.equal(value, max);
        assert.ok(value <= sum);
        if (sum > max) sumGreater++;
    }
    assert.ok(sumGreater > 0, "样本中应出现求和大于取 max 的情况");
    assert.deepEqual(cornerPermutationOrientationBoundLayer({}).name, "corner-permutation-orientation");
    assert.deepEqual(sixEdgePermutationOrientationBoundLayer({}, "edge-a").name, "edge-a");
});

const REFERENCE_PDB_DIR = fileURLToPath(new URL("../data/333-reference-pdb/", import.meta.url));

test("落盘参考表可直接加载，并给出不高于路径长度的下界", async () => {
    const tables = await loadReferencePdbTables((file) => readFile(path.join(REFERENCE_PDB_DIR, file)));
    assert.equal(tables.corner.stateCount, CORNER_PERMUTATION_ORIENTATION_STATE_COUNT);
    assert.equal(tables.edgeA.stateCount, SIX_EDGE_PERMUTATION_ORIENTATION_STATE_COUNT);
    assert.deepEqual(tables.edgeA.edges, [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(tables.edgeB.edges, [6, 7, 8, 9, 10, 11]);

    const solved = new CubieCube();
    assert.equal(cornerPermutationOrientationLowerBound(solved, tables.corner), 0);
    assert.equal(sixEdgePermutationOrientationLowerBound(solved, tables.edgeA), 0);
    assert.equal(sixEdgePermutationOrientationLowerBound(solved, tables.edgeB), 0);

    const rng = createSeededRng(20261227);
    for (let length = 0; length <= 20; length++) {
        for (let sample = 0; sample < 5; sample++) {
            const cube = applyMoves(new CubieCube(), Array.from({ length }, () => rng.nextInt(18)));
            const bound = Math.max(
                cornerPermutationOrientationLowerBound(cube, tables.corner),
                sixEdgePermutationOrientationLowerBound(cube, tables.edgeA),
                sixEdgePermutationOrientationLowerBound(cube, tables.edgeB),
            );
            assert.ok(bound <= length, `第 ${length} 步路径下界 ${bound} 超过路径长度`);
        }
    }
});

test("落盘参考表拒绝未知名称与错误长度", () => {
    assert.throws(() => createReferencePdb("missing", new Uint8Array(0)), /未知参考表/);
    assert.throws(() => createReferencePdb("corner", new Uint8Array(10)), /不符/);
    assert.throws(() => createReferencePdb("corner", "not-bytes"), /Uint8Array/);
});

test("manifest 校验拦截长度与 SHA 篡改", async () => {
    const files = new Map();
    for (const name of [
        "manifest.json",
        "corner-permutation-orientation.bin",
        "six-edge-permutation-orientation-a.bin",
        "six-edge-permutation-orientation-b.bin",
    ]) {
        files.set(name, await readFile(path.join(REFERENCE_PDB_DIR, name)));
    }

    const ok = await loadReferencePdbTables((file) => files.get(file), { verifyManifest: true });
    assert.equal(ok.manifest.totalBytes, REFERENCE_PDB_TOTAL_BYTES);
    assert.equal(ok.corner.stateCount, CORNER_PERMUTATION_ORIENTATION_STATE_COUNT);

    const tamperedCorner = Uint8Array.from(files.get("corner-permutation-orientation.bin"));
    tamperedCorner[0] ^= 0xff;
    await assert.rejects(
        () => loadReferencePdbTables((file) => (
            file === "corner-permutation-orientation.bin" ? tamperedCorner : files.get(file)
        ), { verifyManifest: true }),
        /SHA-256 不符/,
    );

    await assert.rejects(
        () => loadReferencePdbTables((file) => (
            file === "six-edge-permutation-orientation-a.bin"
                ? files.get(file).subarray(0, 10)
                : files.get(file)
        ), { verifyManifest: true }),
        /长度/,
    );
});

test("实验组装：参考三表与对称角可叠加取 max", async () => {
    const tables = await getTables();
    const reference = await loadReferencePdbTables((file) => readFile(path.join(REFERENCE_PDB_DIR, file)));
    const baseOnly = assembleExperimentHtmBound(tables);
    assert.equal(baseOnly.lowerBound, undefined);
    assert.deepEqual(baseOnly.layers, ["twist-flip-slice"]);

    const withReference = assembleExperimentHtmBound(tables, { referenceTables: reference });
    assert.ok(typeof withReference.lowerBound === "function");
    assert.deepEqual(withReference.layers, [
        "twist-flip-slice",
        "corner-permutation-orientation",
        "six-edge-permutation-orientation-a",
        "six-edge-permutation-orientation-b",
    ]);

    const symmetryQuery = (cube) => cornerPermutationOrientationLowerBound(cube, reference.corner);
    const stacked = assembleExperimentHtmBound(tables, {
        symmetryQuery,
        referenceTables: reference,
    });
    assert.ok(stacked.layers.includes("symmetry-corner"));

    const cube = applyMoves(new CubieCube(), Array.from({ length: 12 }, (_, index) => index % 18));
    const layered = createLayeredHtmBound({
        layers: [
            existingTablesBoundLayer(tables),
            cornerPermutationOrientationBoundLayer(reference.corner),
            sixEdgePermutationOrientationBoundLayer(reference.edgeA, "six-edge-permutation-orientation-a"),
            sixEdgePermutationOrientationBoundLayer(reference.edgeB, "six-edge-permutation-orientation-b"),
        ],
    });
    assert.equal(withReference.lowerBound(cube), layered.lowerBound(cube));
    assert.equal(
        stacked.lowerBound(cube),
        Math.max(withReference.lowerBound(cube), symmetryQuery(cube)),
    );
});
