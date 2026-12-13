import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    N_MOVE,
    getCPerm,
    getSlice,
    moveInto,
    randomCube,
    setCPerm,
    setSlice,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import {
    CPERM_SLICE_FILE,
    CPERM_SLICE_MANIFEST_FILE,
    CPERM_SLICE_STATE_COUNT,
    JOINT_PDB_COORDINATE_VERSION,
    createCpermSlicePdb,
    cpermSliceBoundLayer,
    cpermSliceIndex,
    cpermSliceLowerBound,
    jointPdbActionFingerprint,
} from "../src/solver/optimal/jointPdb.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(repoRoot, "data/333-joint-pdb");
const BFS_MAX_DEPTH = 4;

let loaded = null;
async function loadJoint() {
    if (loaded) return loaded;
    const manifest = JSON.parse(await readFile(path.join(DATA_DIR, CPERM_SLICE_MANIFEST_FILE), "utf8"));
    const bytes = new Uint8Array(await readFile(path.join(DATA_DIR, CPERM_SLICE_FILE)));
    loaded = { manifest, bytes, pdb: createCpermSlicePdb(bytes) };
    return loaded;
}

function randomCubes(count, seed) {
    const rng = createSeededRng(seed);
    return Array.from({ length: count }, () => randomCube((max) => rng.nextInt(max)));
}

test("manifest 与落盘二进制自洽", async () => {
    const { manifest, bytes } = await loadJoint();

    assert.equal(manifest.version, 1);
    assert.equal(manifest.kind, "joint-pdb");
    assert.equal(manifest.metric, "HTM");
    assert.equal(manifest.encoding, "distance-bytes");
    assert.equal(manifest.moveCount, 18);
    assert.equal(manifest.coordinateVersion, JOINT_PDB_COORDINATE_VERSION);
    assert.equal(manifest.totalBytes, CPERM_SLICE_STATE_COUNT);
    assert.equal(manifest.actionFingerprint, await jointPdbActionFingerprint(), "动作指纹必须与当前动作定义一致");

    assert.equal(manifest.tables.length, 1);
    const entry = manifest.tables[0];
    assert.equal(entry.name, "cperm-slice");
    assert.equal(entry.file, CPERM_SLICE_FILE);
    assert.equal(entry.stateCount, CPERM_SLICE_STATE_COUNT);
    assert.equal(entry.bytes, bytes.length);
    assert.equal(entry.maxDistance, 9);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256);
});

test("联合索引与 cperm × slice 坐标一致，复原态为 0", async () => {
    const { pdb } = await loadJoint();
    assert.equal(cpermSliceIndex(new CubieCube()), 0);
    assert.equal(pdb.distance[0], 0);

    for (const cube of randomCubes(500, 20261213)) {
        assert.equal(cpermSliceIndex(cube), getCPerm(cube) * 495 + getSlice(cube));
        const value = cpermSliceLowerBound(cube, pdb);
        assert.ok(Number.isInteger(value) && value >= 0 && value <= 9, `距离越界：${value}`);
    }
});

test("距复原 ≤4 步的联合状态与独立 BFS 逐状态一致", async () => {
    const { pdb } = await loadJoint();
    const cube = new CubieCube();
    const next = new CubieCube();

    // 只用 cubie.js 的坐标和块模型重算转移，不复用构建脚本的转移表。
    const transition = (cperm, slice, move) => {
        setCPerm(cube, cperm);
        setSlice(cube, slice);
        moveInto(cube, move, next);
        return getCPerm(next) * 495 + getSlice(next);
    };

    const distance = new Uint8Array(CPERM_SLICE_STATE_COUNT);
    distance.fill(255);
    distance[0] = 0;
    let frontier = [0];
    let checked = 1;

    for (let depth = 1; depth <= BFS_MAX_DEPTH; depth++) {
        const layer = [];
        for (const state of frontier) {
            const cperm = (state / 495) | 0;
            const slice = state - cperm * 495;
            for (let move = 0; move < N_MOVE; move++) {
                const target = transition(cperm, slice, move);
                if (distance[target] !== 255) continue;
                distance[target] = depth;
                layer.push(target);
                checked++;
            }
        }
        frontier = layer;
    }

    assert.ok(checked > 10_000, `独立 BFS 覆盖状态过少：${checked}`);
    for (let state = 0; state < CPERM_SLICE_STATE_COUNT; state++) {
        if (distance[state] === 255) continue;
        assert.equal(pdb.distance[state], distance[state], `状态 ${state} 的距离与独立 BFS 不一致`);
    }
});

test("联合表满足单步邻接不变量", async () => {
    const { pdb } = await loadJoint();
    const rng = createSeededRng(20261214);
    const current = new CubieCube();
    const next = new CubieCube();
    let violations = 0;
    let checked = 0;

    for (let sample = 0; sample < 60; sample++) {
        current.copyFrom(new CubieCube());
        const length = rng.nextInt(21);
        for (let step = 0; step < length; step++) {
            moveInto(current, rng.nextInt(N_MOVE), next);
            current.copyFrom(next);
        }
        const distance = cpermSliceLowerBound(current, pdb);
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(current, move, next);
            checked++;
            if (Math.abs(distance - cpermSliceLowerBound(next, pdb)) > 1) violations++;
        }
    }

    assert.equal(violations, 0, `邻接检查 ${checked} 次，违规 ${violations}`);
});

test("联合表层声明可采纳并保持查询结果", async () => {
    const { pdb } = await loadJoint();
    const layer = cpermSliceBoundLayer(pdb);
    assert.equal(layer.name, "cperm-slice");
    assert.equal(layer.admissible, true);
    for (const cube of randomCubes(200, 20261215)) {
        assert.equal(layer.query(cube), cpermSliceLowerBound(cube, pdb));
    }
});
