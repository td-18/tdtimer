import test from "node:test";
import assert from "node:assert/strict";

import {
    CubieCube,
    applyMoves,
    cubesEqual,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { solveBetween } from "../src/solver/index.js";

const stateOf = (text) => applyMoves(new CubieCube(), stringToMoves(text));

test("完整解复核：二阶段解偏长时用最优搜索缩短并证明最优", async () => {
    const tables = await getTables();
    const target = stateOf("D' U' R2 F U L2 D B L2");
    const result = await solveBetween(new CubieCube(), target, {
        tables,
        timeLimitMs: 5000,
        refine: true,
    });

    assert.equal(result.verified, true, result.reason || "");
    assert.equal(result.refine.provenOptimal, true);
    assert.equal(result.total, 9, "这组打乱的真最优是 9 步");
    assert.equal(result.total, result.refine.provenLowerBound);
    assert.ok(result.baselineTotal >= result.total);
    assert.equal(cubesEqual(applyMoves(result.fromCube, result.moves), result.toCube), true);
});

test("完整解复核：二阶段恰好最优时直接确认", async () => {
    const tables = await getTables();
    const target = stateOf("F' B R D2 F");
    const result = await solveBetween(new CubieCube(), target, {
        tables,
        timeLimitMs: 5000,
        refine: true,
    });

    assert.equal(result.verified, true, result.reason || "");
    assert.equal(result.refine.provenOptimal, true);
    assert.equal(result.total, 5);
    assert.equal(result.refine.provenLowerBound, 5);
});

test("完整解复核：预算不够时保留原解并给出已证明下界", async () => {
    const tables = await getTables();
    const target = stateOf("D' U' R2 F U L2 D B L2");
    const result = await solveBetween(new CubieCube(), target, {
        tables,
        timeLimitMs: 5000,
        refine: true,
        refineNodeLimit: 1,
    });

    assert.equal(result.verified, true, result.reason || "");
    assert.equal(result.refine.status, "incomplete");
    assert.equal(result.refine.provenOptimal, false);
    assert.equal(result.refine.improved, false);
    assert.equal(result.total, result.baselineTotal, "没找到更短解时应保留二阶段解");
    assert.ok(result.refine.provenLowerBound <= result.total);
});

test("完整解复核：深层状态不谎称最优", async () => {
    const tables = await getTables();
    const target = stateOf("L D' R2 F L' U R' U' L' B U2 D B' F' D2 B2 D' R' D B");
    const result = await solveBetween(new CubieCube(), target, {
        tables,
        timeLimitMs: 5000,
        refine: true,
        refineTimeLimitMs: 300,
    });

    assert.equal(result.verified, true, result.reason || "");
    assert.equal(result.refine.provenOptimal, false, "封顶搜索不能证明 21 步解最优");
    assert.ok(result.refine.provenLowerBound <= result.total);
    assert.ok(result.refine.provenLowerBound <= result.refine.limit + 1);
});

test("完整解默认不做最优复核", async () => {
    const result = await solveBetween("R U", "F", { timeLimitMs: 5000 });
    assert.equal(result.verified, true, result.reason || "");
    assert.equal(result.refine, null);
    assert.equal(cubesEqual(applyMoves(stateOf("R U"), result.moves), stateOf("F")), true);
});
