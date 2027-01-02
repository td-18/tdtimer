import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CubieCube,
    MOVE_NAMES,
    applyMoves,
    cubesEqual,
    isSolved,
    moveInto,
    randomCube,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { invertCube } from "../src/solver/complete.js";
import {
    NATIVE_H48_VARIANTS,
    applyNativeMove,
    createNativeH48Pdb,
    cubieToNativeBytes,
    getNativeMoveTables,
    invertNativeBytes,
    isNativeSolved,
} from "../src/solver/optimal/nativeH48Pdb.js";
import { createNativeH48ParallelEngine } from "../src/solver/optimal/nativeH48Parallel.js";
import {
    createNativeH48WasmEngine,
    searchNativeH48Optimal,
} from "../src/solver/optimal/nativeH48Search.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data", "333-native-opt");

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

async function loadVariant(variant) {
    const meta = NATIVE_H48_VARIANTS[variant];
    const [tableBytes, smallBytes] = await Promise.all([
        readFile(path.join(DATA, meta.directory, meta.tableFile)),
        readFile(path.join(DATA, meta.directory, meta.smallFile)),
    ]);
    return createNativeH48Pdb({
        tableBytes: new Uint8Array(tableBytes),
        smallBytes: new Uint8Array(smallBytes),
        variant,
    });
}

const OPT1_SKIP = (await tableReady(1)) ? false : "Opt1 表未就绪";
const OPT5_SKIP = (await tableReady(5)) ? false : "Opt5 表未就绪";

test("原生 20 字节动作乘法与 CubieCube.moveInto 逐动作一致", () => {
    const rng = createSeededRng(20270102);
    const moveTables = getNativeMoveTables();
    const srcC = new Uint8Array(8);
    const srcE = new Uint8Array(12);
    const dstC = new Uint8Array(8);
    const dstE = new Uint8Array(12);
    const expC = new Uint8Array(8);
    const expE = new Uint8Array(12);
    const nextCube = new CubieCube();

    for (let sample = 0; sample < 20; sample++) {
        const cube = sample === 0 ? new CubieCube() : randomCube((n) => rng.nextInt(n));
        cubieToNativeBytes(cube, srcC, srcE);
        assert.equal(isNativeSolved(srcC, srcE), isSolved(cube));

        for (let move = 0; move < MOVE_NAMES.length; move++) {
            moveInto(cube, move, nextCube);
            cubieToNativeBytes(nextCube, expC, expE);
            applyNativeMove(srcC, srcE, move, dstC, dstE, moveTables);
            assert.deepEqual([...dstC], [...expC], `sample=${sample} move=${MOVE_NAMES[move]} corners`);
            assert.deepEqual([...dstE], [...expE], `sample=${sample} move=${MOVE_NAMES[move]} edges`);
        }
    }
});

test("原生 20 字节求逆与 invertCube 逐块一致", () => {
    const rng = createSeededRng(20270103);
    const srcC = new Uint8Array(8);
    const srcE = new Uint8Array(12);
    const invC = new Uint8Array(8);
    const invE = new Uint8Array(12);
    const expC = new Uint8Array(8);
    const expE = new Uint8Array(12);

    for (let sample = 0; sample < 30; sample++) {
        const cube = sample === 0 ? new CubieCube() : randomCube((n) => rng.nextInt(n));
        const invCube = invertCube(cube);
        cubieToNativeBytes(cube, srcC, srcE);
        cubieToNativeBytes(invCube, expC, expE);
        invertNativeBytes(srcC, srcE, invC, invE);
        assert.deepEqual([...invC], [...expC], `sample=${sample} inv corners`);
        assert.deepEqual([...invE], [...expE], `sample=${sample} inv edges`);
    }
});

test("Opt1 原生快路径与常规 searchHtmOptimal 解长逐例一致且节点更少", { skip: OPT1_SKIP }, async () => {
    const pdb = await loadVariant(1);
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
    let oldNodes = 0;
    let fastNodes = 0;
    for (const scramble of scrambles) {
        const start = applyMoves(new CubieCube(), stringToMoves(scramble));
        const ref = searchHtmOptimal(start, {
            lowerBound: pdb.query,
            maxDepth: 10,
            nodeLimit: 5_000_000,
            timeLimitMs: 30_000,
        });
        const fast = searchNativeH48Optimal(start, pdb, {
            maxDepth: 10,
            nodeLimit: 5_000_000,
            timeLimitMs: 30_000,
        });
        assert.equal(ref.status, "optimal");
        assert.equal(fast.status, "optimal");
        assert.equal(fast.length, ref.length, `解长不一致: ${scramble}`);
        assert.ok(cubesEqual(applyMoves(start, fast.moves), new CubieCube()));
        oldNodes += ref.nodes;
        fastNodes += fast.nodes;
    }
    assert.ok(fastNodes < oldNodes, `双查表快路径节点 ${fastNodes} 应少于原路径 ${oldNodes}`);
});

test("Opt5 双查表下界在随机态上严格不低于单向且对短路径可采纳", { skip: OPT5_SKIP }, async () => {
    const pdb = await loadVariant(5);
    const rng = createSeededRng(20270104);
    let raised = 0;
    for (let i = 0; i < 200; i++) {
        const cube = randomCube((n) => rng.nextInt(n));
        const single = pdb.query(cube);
        const dual = pdb.queryDual(cube);
        assert.ok(dual >= single);
        if (dual > single) raised++;
    }
    assert.ok(raised > 0, "Opt5 双查表应在部分随机态上抬高下界");

    // 10 步短路径：双查表不得超过打乱步数
    for (let i = 0; i < 30; i++) {
        const moves = [];
        let lastFace = -1;
        while (moves.length < 10) {
            const m = rng.nextInt(18);
            const face = Math.floor(m / 3);
            if (face === lastFace) continue;
            moves.push(m);
            lastFace = face;
        }
        const cube = applyMoves(new CubieCube(), moves);
        assert.ok(pdb.queryDual(cube) <= 10);
    }
});

test("WASM SIMD128 引擎在 Opt1 上与 JS 快路径逐例一致（下界、解长与节点数）", { skip: OPT1_SKIP }, async () => {
    const pdb = await loadVariant(1);
    const wasm = await createNativeH48WasmEngine(pdb);
    assert.ok(wasm, "当前 Node 环境应支持 WASM SIMD128");

    const rng = createSeededRng(20270105);
    for (let i = 0; i < 100; i++) {
        const cube = randomCube((n) => rng.nextInt(n));
        assert.equal(wasm.query(cube, { useInverse: false }), pdb.query(cube));
        assert.equal(wasm.query(cube, { useInverse: true }), pdb.queryDual(cube));
    }

    const scrambles = [
        "F' U2 F' L F2 R2 B R D R",
        "U2 L B2 D' L' B2 L U L2 F",
        "U2 F2 U2 B2 U' B' R2 B2 D R",
        "U' L' F' R' D F D2 R2 D2 F",
    ];
    for (const scramble of scrambles) {
        const start = applyMoves(new CubieCube(), stringToMoves(scramble));
        const jsRes = searchNativeH48Optimal(start, pdb, {
            maxDepth: 10,
            nodeLimit: 5_000_000,
            timeLimitMs: 30_000,
        });
        const wasmRes = wasm.search(start, {
            maxDepth: 10,
            nodeLimit: 5_000_000,
            timeLimitMs: 30_000,
        });
        assert.equal(wasmRes.status, "optimal");
        assert.equal(wasmRes.length, jsRes.length);
        assert.equal(wasmRes.nodes, jsRes.nodes, `节点数应与 JS 逐例一致: ${scramble}`);
        assert.ok(cubesEqual(applyMoves(start, wasmRes.moves), new CubieCube()));
    }
});

test("WASM SIMD128 引擎在 Opt5 上下界与 JS 逐例一致", { skip: OPT5_SKIP }, async () => {
    const pdb = await loadVariant(5);
    const wasm = await createNativeH48WasmEngine(pdb);
    assert.ok(wasm, "Opt5 应能装入 WASM 线性内存");

    const rng = createSeededRng(20270106);
    for (let i = 0; i < 100; i++) {
        const cube = randomCube((n) => rng.nextInt(n));
        assert.equal(wasm.query(cube, { useInverse: false }), pdb.query(cube));
        assert.equal(wasm.query(cube, { useInverse: true }), pdb.queryDual(cube));
    }
});

test("多线程共享内存 WASM 引擎在 Opt1 上与单线程最优解长逐例一致", { skip: OPT1_SKIP }, async () => {
    const pdb = await loadVariant(1);
    const engine = await createNativeH48ParallelEngine(pdb, { threads: 4 });
    assert.ok(engine, "Node 环境应支持 SharedArrayBuffer 多线程 WASM");
    assert.equal(engine.threads, 4);

    try {
        const scrambles = [
            "F' U2 F' L F2 R2 B R D R",
            "U2 L B2 D' L' B2 L U L2 F",
            "U2 F2 U2 B2 U' B' R2 B2 D R",
            "U' L' F' R' D F D2 R2 D2 F",
        ];
        for (const scramble of scrambles) {
            const start = applyMoves(new CubieCube(), stringToMoves(scramble));
            const single = searchNativeH48Optimal(start, pdb, {
                maxDepth: 10,
                nodeLimit: 5_000_000,
                timeLimitMs: 30_000,
            });
            const parallel = await engine.search(start, {
                maxDepth: 10,
                nodeLimit: 5_000_000,
                timeLimitMs: 30_000,
            });
            assert.equal(parallel.status, "optimal");
            assert.equal(parallel.length, single.length, `并行解长应与单线程一致: ${scramble}`);
            assert.ok(cubesEqual(applyMoves(start, parallel.moves), new CubieCube()));
        }
    } finally {
        await engine.dispose();
    }
});
