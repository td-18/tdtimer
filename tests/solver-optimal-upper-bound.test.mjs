import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube, applyMoves, isSolved, stringToMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import { runOptimalSearch } from "../src/solver/optimal/worker.js";

function stateData(cube) {
    return { cp: [...cube.cp], co: [...cube.co], ep: [...cube.ep], eo: [...cube.eo] };
}

function startFrom(text) {
    return applyMoves(new CubieCube(), stringToMoves(text));
}

function assertUpperBoundSolves(startCube, upperBound) {
    assert.ok(upperBound, "应返回上界解");
    assert.ok(Number.isInteger(upperBound.length) && upperBound.length > 0);
    const moves = stringToMoves(upperBound.text);
    assert.equal(moves.length, upperBound.length, "上界解长度要与动作串一致");
    assert.equal(isSolved(applyMoves(startCube, moves)), true, "上界解必须真的还原");
}

test("预算中断时返回已证明下界与上界解", async () => {
    const startCube = startFrom("R U F2 L D2 B' R2 U'");
    const result = await runOptimalSearch(
        { start: stateData(startCube), maxDepth: 12, nodeLimit: 1, timeLimitMs: 0 },
        undefined,
        () => {},
    );

    assert.equal(result.status, "incomplete");
    assert.equal(result.provenLowerBound, 0, "第一个深度就中断，只能证明 ≥0");
    assert.equal(result.text, "");
    assertUpperBoundSolves(startCube, result.upperBound);
    assert.ok(Number.isFinite(result.upperBoundMs));
});

test("下界超过最大深度时仍返回上界解", async () => {
    const startCube = startFrom("R U F2 L D2 B' R2 U' L2 F2");
    const result = await runOptimalSearch(
        { start: stateData(startCube), maxDepth: 3, nodeLimit: 1_000_000, timeLimitMs: 0 },
        undefined,
        () => {},
    );

    assert.equal(result.status, "no-solution-within-limit");
    assert.equal(result.reason, "lower-bound-exceeds-max-depth");
    assert.equal(result.provenLowerBound, 4, "下界超过 3 即证明至少 4 步");
    assertUpperBoundSolves(startCube, result.upperBound);
});

test("已证明最优时不再计算上界", async () => {
    const startCube = startFrom("R U");
    const result = await runOptimalSearch(
        { start: stateData(startCube), maxDepth: 4, nodeLimit: 1_000_000, timeLimitMs: 0 },
        undefined,
        () => {},
    );

    assert.equal(result.status, "optimal");
    assert.equal(result.length, 2);
    assert.equal(result.provenLowerBound, 2);
    assert.equal(result.upperBound, null);
    assert.equal(result.upperBoundMs, null);
});
