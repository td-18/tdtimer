import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    applyMoves,
    isSolved,
    randomCube,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import {
    NATIVE_H48_VARIANTS,
    NATIVE_EDGE_FLIP_DELTA,
    CORNER_NATIVE_TO_TD,
    CORNER_TD_TO_NATIVE,
    EDGE_NATIVE_TO_TD,
    EDGE_TD_TO_NATIVE,
    createNativeH48Pdb,
    createNativeH48CoordTables,
    cubieToNativeBytes,
    loadNativeH48Pdb,
    nativeH48BoundLayer,
    nativeH48Decode,
    nativeH48Index,
    nativeH48MemoryGate,
    verifyNativeH48Table,
} from "../src/solver/optimal/nativeH48Pdb.js";
import { assembleExperimentHtmBound } from "../src/solver/optimal/worker.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data", "333-native-opt");

async function readData(rel) {
    return new Uint8Array(await readFile(path.join(DATA, rel)));
}

async function loadVariant(variant) {
    const meta = NATIVE_H48_VARIANTS[variant];
    const tableBytes = await readData(`${meta.directory}/${meta.tableFile}`);
    const smallBytes = await readData(`${meta.directory}/${meta.smallFile}`);
    return createNativeH48Pdb({ tableBytes, smallBytes, variant });
}

// Opt1–Opt5 的 `.dat` 体积大，不入库也不走 Git LFS；缺表时跳过依赖真实表体的用例，
// 解码 / 坐标 / 门禁等纯逻辑用例照常运行。
async function tableReady(variant) {
    const meta = NATIVE_H48_VARIANTS[variant];
    try {
        const [table, small] = await Promise.all([
            stat(path.join(DATA, meta.directory, meta.tableFile)),
            stat(path.join(DATA, meta.directory, meta.smallFile)),
        ]);
        return table.size === meta.tableBytes && small.size === meta.smallBytes;
    } catch {
        return false;
    }
}

async function skipUnlessTable(variant) {
    return (await tableReady(variant))
        ? false
        : `Opt${variant} 剪枝表未就绪；按 data/333-native-opt/README.md 本地生成后重跑`;
}

const OPT1_SKIP = await skipUnlessTable(1);
const OPT2_SKIP = await skipUnlessTable(2);
const OPT3_SKIP = await skipUnlessTable(3);
const OPT4_SKIP = await skipUnlessTable(4);
const OPT5_SKIP = await skipUnlessTable(5);

test("原生 Opt 变体元数据与体积一致", () => {
    assert.equal(NATIVE_H48_VARIANTS[1].tableBytes, 30_401_280);
    assert.equal(NATIVE_H48_VARIANTS[2].tableBytes, 121_605_120);
    assert.equal(NATIVE_H48_VARIANTS[3].tableBytes, 243_210_240);
    assert.equal(NATIVE_H48_VARIANTS[4].tableBytes, 486_420_480);
    assert.equal(NATIVE_H48_VARIANTS[5].tableBytes, 972_840_960);
    assert.equal(NATIVE_H48_VARIANTS[1].xorChecksum, 0x780e1cba);
    assert.equal(NATIVE_H48_VARIANTS[2].xorChecksum, 0xb3cd3a38);
    assert.equal(NATIVE_H48_VARIANTS[3].xorChecksum, 0x8185c3b4);
    assert.equal(NATIVE_H48_VARIANTS[4].xorChecksum, 0xe03723c6);
    assert.equal(NATIVE_H48_VARIANTS[5].xorChecksum, 0x456aa3c7);
    assert.equal(NATIVE_H48_VARIANTS[3].orientationBits, 3);
    assert.equal(NATIVE_H48_VARIANTS[5].orientationBits, 5);
    assert.equal(NATIVE_H48_VARIANTS[3].maxBound, 11);
    assert.equal(NATIVE_H48_VARIANTS[5].maxBound, 12);
});

test("内存门禁：不足时拒绝，未知时放行", () => {
    assert.equal(nativeH48MemoryGate(1, { deviceMemoryGiB: 0.5 }).ok, false);
    assert.equal(nativeH48MemoryGate(1, { deviceMemoryGiB: 2 }).ok, true);
    assert.equal(nativeH48MemoryGate(2, { deviceMemoryGiB: 1 }).ok, false);
    assert.equal(nativeH48MemoryGate(2, { deviceMemoryGiB: null }).ok, true);
    assert.equal(nativeH48MemoryGate(5, { deviceMemoryGiB: 4 }).ok, false);
    assert.equal(nativeH48MemoryGate(5, { deviceMemoryGiB: 8 }).ok, true);
});

test("Opt1 表 XOR / 复原态 / 短打乱可采纳", { skip: OPT1_SKIP }, async () => {
    const pdb = await loadVariant(1);
    assert.equal(pdb.checksum, 0x780e1cba);
    assert.equal(pdb.query(new CubieCube()), 0);

    for (const scramble of ["R", "U", "F", "R U", "R U R'", "F R U R' U' F'"]) {
        const cube = applyMoves(new CubieCube(), stringToMoves(scramble));
        const length = scramble.trim() ? scramble.split(/\s+/).length : 0;
        const bound = pdb.query(cube);
        assert.ok(Number.isInteger(bound) && bound >= 0);
        assert.ok(bound <= length, `${scramble}: bound ${bound} > ${length}`);
    }
});

test("原生 Opt1 浅层搜索节点远低于基础下界", { skip: OPT1_SKIP }, async () => {
    const tables = await getTables();
    const pdb = await loadVariant(1);
    // 固定 10 步语料（seed 20261209 生成），避免随机与大表驻留干扰 CI。
    // 规格 13 步浅样本约 9.23M→0.50M；本测用 10 步保证可完成且仍有数量级收益。
    const scrambles = [
        "F' U2 F' L F2 R2 B R D R",
        "U2 L B2 D' L' B2 L U L2 F",
        "U2 F2 U2 B2 U' B' R2 B2 D R",
        "U' L' F' R' D F D2 R2 D2 F",
        "F2 L2 F2 U R2 F' R2 F' L' U'",
        "F2 U' B2 D' B2 R2 B L B2 D'",
        "L' D R D' B' L' D B D2 B",
        "D' R F' L' F2 L U' F2 D2 B",
    ];
    let baseNodes = 0;
    let optNodes = 0;
    for (const scramble of scrambles) {
        const start = applyMoves(new CubieCube(), stringToMoves(scramble));
        assert.equal(isSolved(start), false);
        const base = searchHtmOptimal(start, {
            tables,
            maxDepth: 10,
            nodeLimit: 8_000_000,
            timeLimitMs: 60_000,
        });
        const opt = searchHtmOptimal(start, {
            tables,
            lowerBound: pdb.query,
            maxDepth: 10,
            nodeLimit: 8_000_000,
            timeLimitMs: 60_000,
        });
        assert.equal(base.status, "optimal", `base ${scramble} → ${base.status}/${base.reason}`);
        assert.equal(opt.status, "optimal", `opt ${scramble} → ${opt.status}/${opt.reason}`);
        assert.equal(base.length, opt.length);
        baseNodes += base.nodes;
        optNodes += opt.nodes;
    }

    assert.ok(baseNodes > 100_000, `基础节点过少：${baseNodes}`);
    assert.ok(optNodes < baseNodes * 0.25, `Opt1 节点 ${optNodes} 未显著低于基础 ${baseNodes}`);
    console.log(`native-opt1-gain baseNodes=${baseNodes} opt1Nodes=${optNodes} ratio=${(optNodes / baseNodes).toFixed(4)}`);
});

test("Opt2 表 XOR / 复原态 / 短打乱可采纳", { skip: OPT2_SKIP }, async () => {
    const pdb = await loadVariant(2);
    assert.equal(pdb.checksum, 0xb3cd3a38);
    assert.equal(pdb.query(new CubieCube()), 0);
    for (const scramble of ["R", "R U", "F R U R' U' F'"]) {
        const cube = applyMoves(new CubieCube(), stringToMoves(scramble));
        const length = scramble.split(/\s+/).length;
        assert.ok(pdb.query(cube) <= length);
    }
});

test("Opt1–Opt5 拒绝截断表，内存不足时在读取前拒绝加载", async () => {
    for (const variant of [1, 2, 3, 4, 5]) {
        assert.throws(() => verifyNativeH48Table(new Uint8Array(4), variant), /表长/);
        await assert.rejects(
            () => loadNativeH48Pdb(() => assert.fail("不应读取表"), variant, { deviceMemoryGiB: 0.25 }),
            /deviceMemory|GiB/,
        );
    }
});

test("Opt3 表 XOR / 复原态 / 短打乱可采纳", { skip: OPT3_SKIP }, async () => {
    const pdb = await loadVariant(3);
    assert.equal(pdb.checksum, 0x8185c3b4);
    assert.equal(pdb.query(new CubieCube()), 0);
    for (const scramble of ["R", "R U", "F R U R' U' F'"]) {
        const cube = applyMoves(new CubieCube(), stringToMoves(scramble));
        const length = scramble.split(/\s+/).length;
        assert.ok(pdb.query(cube) <= length);
    }
});

test("Opt4 表 XOR / 复原态 / 短打乱可采纳", { skip: OPT4_SKIP }, async () => {
    const pdb = await loadVariant(4);
    assert.equal(pdb.checksum, 0xe03723c6);
    assert.equal(pdb.query(new CubieCube()), 0);
    for (const scramble of ["R", "R U", "F R U R' U' F'"]) {
        const cube = applyMoves(new CubieCube(), stringToMoves(scramble));
        const length = scramble.split(/\s+/).length;
        assert.ok(pdb.query(cube) <= length);
    }
});

test("Opt5 表 XOR / 复原态 / 短打乱可采纳", { skip: OPT5_SKIP }, async () => {
    const pdb = await loadVariant(5);
    assert.equal(pdb.checksum, 0x456aa3c7);
    assert.equal(pdb.query(new CubieCube()), 0);
    for (const scramble of ["R", "R U", "F R U R' U' F'"]) {
        const cube = applyMoves(new CubieCube(), stringToMoves(scramble));
        const length = scramble.split(/\s+/).length;
        assert.ok(pdb.query(cube) <= length);
    }
});

test("Opt1 加载后复原态下界为零，篡改 XOR 被拒", { skip: OPT1_SKIP }, async () => {
    const ok = await loadNativeH48Pdb(readData, 1, { deviceMemoryGiB: 4 });
    assert.equal(ok.query(new CubieCube()), 0);

    const meta = NATIVE_H48_VARIANTS[1];
    const table = await readData(`${meta.directory}/${meta.tableFile}`);
    table[0] ^= 0xff;
    assert.throws(() => verifyNativeH48Table(table, 1), /XOR/);
});

test("实验组装：原生 Opt1 层可叠加到基础下界", { skip: OPT1_SKIP }, async () => {
    const tables = await getTables();
    const pdb = await loadVariant(1);
    const assembled = assembleExperimentHtmBound(tables, {
        nativeH48Query: pdb.query,
        nativeH48Variant: 1,
    });
    assert.deepEqual(assembled.layers, ["twist-flip-slice", "native-h48-opt1"]);
    const cube = applyMoves(new CubieCube(), stringToMoves("R U R'"));
    assert.ok(assembled.lowerBound(cube) >= pdb.query(cube));
});

test("解码边界：码 0 回落组首；非 0 用 base+code", () => {
    const words = new Uint32Array(8);
    words[0] = 5;
    words[1] = 1 | (2 << 2) | (3 << 30);
    words[4] = 7;
    assert.equal(nativeH48Decode(words, 16, 10), 8);
    assert.equal(nativeH48Decode(words, 17, 10), 9);
    assert.equal(nativeH48Decode(words, 31, 10), 10);
    assert.equal(nativeH48Decode(words, 32, 10), 5);
    assert.equal(nativeH48Decode(words, 80, 10), 7);
});

test("cubie 映射：复原态原生字节为恒等排列", () => {
    const { corners, edges } = cubieToNativeBytes(new CubieCube());
    assert.deepEqual([...corners], [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual([...edges], [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
});

test("Opt2：短路径批量可采纳（掩码 + 翻转规范差）", { skip: OPT2_SKIP }, async () => {
    const pdb = await loadVariant(2);
    const faces = ["R", "L", "U", "D", "F", "B"];
    const axis = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 };
    const suffix = ["", "2", "'"];
    const rng = createSeededRng(12345);
    let bad = 0;
    let checked = 0;
    for (let len = 1; len <= 8; len++) {
        for (let sample = 0; sample < 40; sample++) {
            const moves = [];
            let lastAxis = -1;
            while (moves.length < len) {
                const face = faces[rng.nextInt(6)];
                if (axis[face] === lastAxis) continue;
                moves.push(face + suffix[rng.nextInt(3)]);
                lastAxis = axis[face];
            }
            const cube = applyMoves(new CubieCube(), stringToMoves(moves.join(" ")));
            checked += 1;
            if (pdb.query(cube) > len) bad += 1;
        }
    }
    assert.equal(bad, 0, `Opt2 短路径不可采纳 ${bad}/${checked}`);
});

test("Opt2：缺少翻转规范差会抬高不可采纳率", { skip: OPT2_SKIP }, async () => {
    const meta = NATIVE_H48_VARIANTS[2];
    const tableBytes = await readData(`${meta.directory}/${meta.tableFile}`);
    const smallBytes = await readData(`${meta.directory}/${meta.smallFile}`);
    const coords = createNativeH48CoordTables(smallBytes, 2);
    const { words } = verifyNativeH48Table(tableBytes, 2);
    const corners = new Uint8Array(8);
    const edges = new Uint8Array(12);

    function queryWithoutFlipDelta(cube) {
        for (let nativeSlot = 0; nativeSlot < 8; nativeSlot++) {
            const tdSlot = CORNER_NATIVE_TO_TD[nativeSlot];
            corners[nativeSlot] = (cube.co[tdSlot] << 3) | CORNER_TD_TO_NATIVE[cube.cp[tdSlot]];
        }
        for (let nativeSlot = 0; nativeSlot < 12; nativeSlot++) {
            const tdSlot = EDGE_NATIVE_TO_TD[nativeSlot];
            edges[nativeSlot] = (EDGE_TD_TO_NATIVE[cube.ep[tdSlot]] << 1) | cube.eo[tdSlot];
        }
        return nativeH48Decode(words, nativeH48Index(coords, corners, edges), meta.maxBound);
    }

    const faces = ["R", "L", "U", "D", "F", "B"];
    const axis = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 };
    const suffix = ["", "2", "'"];
    const rng = createSeededRng(12345);
    let bad = 0;
    for (let len = 1; len <= 8; len++) {
        for (let sample = 0; sample < 40; sample++) {
            const moves = [];
            let lastAxis = -1;
            while (moves.length < len) {
                const face = faces[rng.nextInt(6)];
                if (axis[face] === lastAxis) continue;
                moves.push(face + suffix[rng.nextInt(3)]);
                lastAxis = axis[face];
            }
            const cube = applyMoves(new CubieCube(), stringToMoves(moves.join(" ")));
            if (queryWithoutFlipDelta(cube) > len) bad += 1;
        }
    }
    assert.ok(bad > 50, `缺规范差时应大量不可采纳，实际 ${bad}`);
    assert.equal(NATIVE_EDGE_FLIP_DELTA[4], 1);
    assert.equal(NATIVE_EDGE_FLIP_DELTA[0], 0);
});

test("layeredBound 包装名称", () => {
    const layer = nativeH48BoundLayer(() => 4, "native-h48-opt1");
    assert.equal(layer.name, "native-h48-opt1");
    assert.equal(layer.admissible, true);
    assert.equal(layer.query(new CubieCube()), 4);
});

test("随机样本 Opt1 平均下界接近规格 ~9.6", { skip: OPT1_SKIP }, async () => {
    const pdb = await loadVariant(1);
    const rng = createSeededRng(20261213);
    let sum = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
        sum += pdb.query(randomCube((max) => rng.nextInt(max)));
    }
    const mean = sum / n;
    assert.ok(mean > 9.0 && mean < 10.2, `mean=${mean}`);
});
