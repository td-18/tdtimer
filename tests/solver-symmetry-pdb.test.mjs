import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    N_MOVE,
    applyMoves,
    moveInto,
    randomCube,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import { cornerPermutationOrientationIndex } from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import {
    SYMMETRY_CORNER_GROUP_SIZE,
    SYMMETRY_CORNER_STATE_COUNT,
    buildSymmetryCornerTransforms,
    loadSymmetryCornerPdb,
} from "../src/solver/optimal/symmetryCornerPdb.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(repoRoot, "data/333-symmetry-pdb");

async function readDataFile(fileName) {
    return new Uint8Array(await readFile(path.join(DATA_DIR, fileName)));
}

function randomCubes(count, seed) {
    const rng = createSeededRng(seed);
    return Array.from({ length: count }, () => randomCube((max) => rng.nextInt(max)));
}

test("对称角表常量与完整角表一致", () => {
    assert.equal(SYMMETRY_CORNER_STATE_COUNT, 88_179_840);
    assert.equal(SYMMETRY_CORNER_GROUP_SIZE, 16);
});

test("对称变换表的恒等项逐项还原原坐标", () => {
    const { permutationTable, twistTable } = buildSymmetryCornerTransforms();
    for (let perm = 0; perm < 40320; perm += 97) {
        assert.equal(permutationTable[perm], perm);
    }
    for (let twist = 0; twist < 2187; twist += 13) {
        assert.equal(twistTable[twist], twist);
    }
});

test("落盘对称角表加载后与完整角表逐例一致", async () => {
    const symmetry = await loadSymmetryCornerPdb(readDataFile);
    assert.equal(symmetry.manifest.orbitCount, 5_522_520);
    assert.equal(symmetry.manifest.maxDistance, 11);
    assert.equal(symmetry.bytes.total, 13_783_740);

    const full = new Uint8Array(
        await readFile(path.join(repoRoot, "data/333-reference-pdb/corner-permutation-orientation.bin")),
    );
    let mismatches = 0;
    for (const cube of randomCubes(400, 20261230)) {
        const expected = full[cornerPermutationOrientationIndex(cube)];
        if (symmetry.query(cube) !== expected) mismatches++;
    }
    assert.equal(mismatches, 0, "压缩角表距离必须与完整角表逐例一致");
});

test("压缩角表满足邻接不变量", async () => {
    const symmetry = await loadSymmetryCornerPdb(readDataFile);
    const rng = createSeededRng(20261231);
    const current = new CubieCube();
    const next = new CubieCube();
    let violations = 0;
    for (let sample = 0; sample < 80; sample++) {
        current.copyFrom(new CubieCube());
        const length = rng.nextInt(21);
        for (let step = 0; step < length; step++) {
            moveInto(current, rng.nextInt(N_MOVE), next);
            current.copyFrom(next);
        }
        const distance = symmetry.query(current);
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(current, move, next);
            if (Math.abs(distance - symmetry.query(next)) > 1) violations++;
        }
    }
    assert.equal(violations, 0, "单步动作后距离变化不能超过 1");
});

test("加载器拒绝被篡改的数据", async () => {
    const bitset = await readDataFile("corner.bitset.bin");
    const distances = await readDataFile("corner.distances.bin");
    const manifest = await readDataFile("manifest.json");
    const tampered = new Uint8Array(bitset);
    tampered[0] ^= 0x01;

    const makeReader = (files) => (fileName) => {
        const bytes = files[fileName];
        if (!bytes) return Promise.reject(new Error(`没有文件 ${fileName}`));
        return Promise.resolve(bytes);
    };

    await assert.rejects(
        () => loadSymmetryCornerPdb(makeReader({
            "manifest.json": manifest,
            "corner.bitset.bin": tampered,
            "corner.distances.bin": distances,
        })),
        /SHA-256 不符/,
        "位图被改动必须被 SHA-256 拦下",
    );

    await assert.rejects(
        () => loadSymmetryCornerPdb(makeReader({
            "manifest.json": manifest,
            "corner.bitset.bin": bitset.subarray(0, bitset.length - 1),
            "corner.distances.bin": distances,
        })),
        /长度/,
        "长度不符必须被拒绝",
    );
});

test("搜索可直接使用压缩角表增强下界", async () => {
    const symmetry = await loadSymmetryCornerPdb(readDataFile);
    const tables = await getTables();
    const cube = applyMoves(new CubieCube(), stringToMoves("D' U' R2 F U L2 D B"));
    const base = searchHtmOptimal(cube, {
        tables,
        maxDepth: 12,
        nodeLimit: 2_000_000,
        timeLimitMs: 0,
    });
    const enhanced = searchHtmOptimal(cube, {
        tables,
        lowerBound: (state) => Math.max(htmLowerBound(state, tables), symmetry.query(state)),
        maxDepth: 12,
        nodeLimit: 2_000_000,
        timeLimitMs: 0,
    });

    assert.equal(enhanced.status, "optimal");
    assert.equal(enhanced.length, base.length, "增强下界不能改变最优解长");
    assert.ok(enhanced.nodes <= base.nodes, "增强下界不应增加节点");
});
