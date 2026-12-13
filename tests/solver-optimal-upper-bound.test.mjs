import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube, applyMoves, isSolved, stringToMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import { createBudgetProjection } from "../src/solver/optimal/searchBudget.js";
import {
    findShortestVerifiedUpperBound,
    greedyDescentUpperBound,
    pickShortestVerifiedUpperBound,
} from "../src/solver/optimal/upperBound.js";
import {
    assembleExperimentHtmBound,
    optimalSearchWindow,
    runOptimalSearch,
    settleWithUpperBound,
} from "../src/solver/optimal/worker.js";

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

function syntheticResult(status, overrides = {}) {
    const moves = overrides.moves ?? null;
    return {
        status,
        moves,
        length: moves ? moves.length : null,
        provenOptimal: status === "optimal",
        completedDepth: overrides.completedDepth ?? -1,
        nodes: overrides.nodes ?? 0,
        elapsedMs: overrides.elapsedMs ?? 0,
        reason: overrides.reason ?? null,
    };
}

test("搜索窗口：有上界时最多搜到上界减一", () => {
    assert.deepEqual(optimalSearchWindow(null, 12), { maxDepth: 12, capped: false });
    assert.deepEqual(optimalSearchWindow(8, 12), { maxDepth: 7, capped: false });
    assert.deepEqual(optimalSearchWindow(20, 12), { maxDepth: 12, capped: true });
    assert.deepEqual(optimalSearchWindow(1, 12), { maxDepth: 0, capped: false });
    assert.deepEqual(optimalSearchWindow(8, 3), { maxDepth: 3, capped: true });
});

test("合并结论：搜索直接找到的最短解优先", () => {
    const settled = settleWithUpperBound(
        syntheticResult("optimal", { moves: [0, 1], completedDepth: 2 }),
        [0, 3, 6, 9],
        false,
    );

    assert.equal(settled.status, "optimal");
    assert.equal(settled.proof, "search");
    assert.equal(settled.provenLowerBound, 2);
    assert.equal(settled.upperBound, null);
});

test("合并结论：穷尽上界减一后由上界证明最优", () => {
    const upper = [0, 3, 6, 9, 12];
    const settled = settleWithUpperBound(
        syntheticResult("no-solution-within-limit", { completedDepth: 4, reason: "max-depth" }),
        upper,
        false,
    );

    assert.equal(settled.status, "optimal");
    assert.equal(settled.proof, "upper-bound");
    assert.equal(settled.provenLowerBound, 5);
    assert.deepEqual(settled.moves, upper);
    assert.equal(settled.reason, null);
});

test("合并结论：用户深度上限更浅时只报区间", () => {
    const upper = Array.from({ length: 20 }, (_, index) => index % 18);
    const settled = settleWithUpperBound(
        syntheticResult("no-solution-within-limit", { completedDepth: 12, reason: "max-depth" }),
        upper,
        true,
    );

    assert.equal(settled.status, "no-solution-within-limit");
    assert.equal(settled.proof, null);
    assert.equal(settled.provenLowerBound, 13);
    assert.equal(settled.upperBound.length, 20);
});

test("合并结论：预算中断时保留上界解和已证明下界", () => {
    const upper = Array.from({ length: 8 }, (_, index) => index % 18);
    const settled = settleWithUpperBound(
        syntheticResult("incomplete", { completedDepth: 5, reason: "node-limit" }),
        upper,
        false,
    );

    assert.equal(settled.status, "incomplete");
    assert.equal(settled.proof, null);
    assert.equal(settled.provenLowerBound, 6);
    assert.equal(settled.upperBound.length, 8);
});

test("合并结论：没有上界时退回原来的区间语义", () => {
    const settled = settleWithUpperBound(
        syntheticResult("no-solution-within-limit", { completedDepth: 3, reason: "max-depth" }),
        null,
        false,
    );

    assert.equal(settled.status, "no-solution-within-limit");
    assert.equal(settled.provenLowerBound, 4);
    assert.equal(settled.upperBound, null);
});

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
    assert.ok(result.upperBound.length > 3, "上界长于用户深度上限时不能冒充最优");
});

test("一步状态由上界解直接证明最优", async () => {
    const startCube = startFrom("R");
    const result = await runOptimalSearch(
        { start: stateData(startCube), maxDepth: 4, nodeLimit: 1_000_000, timeLimitMs: 0 },
        undefined,
        () => {},
    );

    assert.equal(result.status, "optimal");
    assert.equal(result.proof, "upper-bound");
    assert.equal(result.length, 1);
    assert.equal(result.provenLowerBound, 1);
    assert.equal(result.upperBound, null);
});

test("浅状态先取上界再证明最优", async () => {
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
    assert.equal(isSolved(applyMoves(startCube, stringToMoves(result.text))), true);
});

test("实验组装：无增强层时不注入 lowerBound；对称 / 原生 query 可叠加", async () => {
    const tables = await getTables();
    const assembled = assembleExperimentHtmBound(tables);
    assert.equal(assembled.lowerBound, undefined);
    assert.deepEqual(assembled.layers, ["twist-flip-slice"]);

    const withSymmetry = assembleExperimentHtmBound(tables, {
        symmetryQuery: () => 3,
    });
    assert.deepEqual(withSymmetry.layers, ["twist-flip-slice", "symmetry-corner"]);
    assert.equal(withSymmetry.lowerBound(startFrom("R")), 3);

    const withNative = assembleExperimentHtmBound(tables, {
        nativeH48Query: () => 4,
        nativeH48Variant: 1,
    });
    assert.deepEqual(withNative.layers, ["twist-flip-slice", "native-h48-opt1"]);
    assert.equal(withNative.lowerBound(startFrom("R")), 4);
});

test("贪心下降给出可复核的上界候选", async () => {
    const tables = await getTables();
    const startCube = startFrom("R U F2 L");
    const result = greedyDescentUpperBound(
        startCube,
        (cube) => htmLowerBound(cube, tables),
        { maxLength: 12, timeLimitMs: 2000 },
    );

    assert.equal(result.aborted, false);
    assert.ok(result.moves, "浅状态应能找到解");
    assert.ok(result.moves.length <= 12, "不能超过限长");
    assert.equal(isSolved(applyMoves(startCube, result.moves)), true, "候选必须真的还原");
});

test("上界候选只保留复核通过的最短解", () => {
    const startCube = startFrom("R U");
    const valid = stringToMoves("U' R'");
    const shorterButInvalid = stringToMoves("R");

    assert.deepEqual(pickShortestVerifiedUpperBound(startCube, [shorterButInvalid, valid]), valid);
    assert.equal(pickShortestVerifiedUpperBound(startCube, [shorterButInvalid]), null);
});

test("最短上界同时试二阶段与贪心下降", async () => {
    const tables = await getTables();
    const startCube = startFrom("R U F2");
    const upper = findShortestVerifiedUpperBound(
        startCube,
        tables,
        (cube) => htmLowerBound(cube, tables),
    );

    assert.ok(upper.moves);
    assert.equal(isSolved(applyMoves(startCube, upper.moves)), true);
    assert.ok(upper.moves.length <= 3, "逆序即解，上界不会超过打乱长度");
    assert.ok(Number.isFinite(upper.twoPhaseMs));
    assert.ok(Number.isFinite(upper.greedyMs));
});

test("预算预测：下一层预计大幅超出节点预算时叫停", () => {
    const projection = createBudgetProjection({ nodeLimit: 1000, timeLimitMs: 0 });
    assert.equal(projection.observe({ completedDepth: 5, nodes: 100, elapsedMs: 1 }), null);
    assert.equal(projection.observe({ completedDepth: 6, nodes: 300, elapsedMs: 2 }), null);

    const decision = projection.observe({ completedDepth: 7, nodes: 800, elapsedMs: 3 });
    assert.equal(decision.reason, "budget-projection");
    assert.equal(decision.dimension, "nodes");
    assert.equal(decision.completedDepth, 7);
    assert.ok(decision.predictedNodes > decision.remainingNodes);
});

test("预算预测：下一层预计大幅超出时间预算时叫停", () => {
    const projection = createBudgetProjection({ nodeLimit: 0, timeLimitMs: 1000 });
    assert.equal(projection.observe({ completedDepth: 5, nodes: 100, elapsedMs: 100 }), null);
    assert.equal(projection.observe({ completedDepth: 6, nodes: 300, elapsedMs: 300 }), null);

    const decision = projection.observe({ completedDepth: 7, nodes: 900, elapsedMs: 900 });
    assert.equal(decision.reason, "budget-projection");
    assert.equal(decision.dimension, "time");
});

test("预算预测：预算充足时不叫停", () => {
    const projection = createBudgetProjection({ nodeLimit: 1_000_000, timeLimitMs: 10_000 });
    assert.equal(projection.observe({ completedDepth: 5, nodes: 100, elapsedMs: 10 }), null);
    assert.equal(projection.observe({ completedDepth: 6, nodes: 200, elapsedMs: 20 }), null);
    assert.equal(projection.observe({ completedDepth: 7, nodes: 400, elapsedMs: 40 }), null);
});

test("关闭预算预测不改变最优性判定", async () => {
    const startCube = startFrom("R U");
    const result = await runOptimalSearch(
        {
            start: stateData(startCube),
            maxDepth: 4,
            nodeLimit: 1_000_000,
            timeLimitMs: 0,
            budgetProjection: false,
        },
        undefined,
        () => {},
    );

    assert.equal(result.status, "optimal");
    assert.equal(result.length, 2);
    assert.equal(result.budgetProjection, null);
});
