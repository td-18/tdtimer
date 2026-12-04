import test from "node:test";
import assert from "node:assert/strict";

import {
    __test,
    getCenterStats,
    isCentersSolved,
    solveCenters,
} from "../src/scramble/wca/puzzles/444/centers.js";
import {
    MOVE_COUNT,
    applyMove,
    createSolvedPieces,
} from "../src/scramble/wca/puzzles/444/pieces.js";
import { randomPieces } from "../src/scramble/wca/puzzles/444/random.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";

function applyCenterMoves(state, moves) {
    let current = state;
    for (const move of moves) current = applyMove(current, move);
    return current;
}

test("4x4 中心块：组合距离表覆盖所有状态", () => {
    const stats = getCenterStats();
    assert.equal(stats.combCount, 10626);
    assert.equal(stats.moveCount, 36);
    for (const depth of stats.depths) {
        assert.equal(depth.reachable, stats.combCount);
        assert.ok(depth.max > 0 && depth.max <= 8, `最大距离异常: ${depth.max}`);
    }
});

test("4x4 中心块：复原态返回空解", () => {
    const solved = createSolvedPieces();
    const result = solveCenters(solved.ct);
    assert.deepEqual(result.moves, []);
    assert.equal(result.nodes, 0);
    assert.equal(isCentersSolved(solved.ct), true);
});

test("4x4 中心块：随机状态可以求解并复核", () => {
    const rng = createSeededRng(20261130);
    let totalMoves = 0;

    for (let index = 0; index < 12; index++) {
        const state = randomPieces(rng.nextInt);
        const result = solveCenters(state.ct);

        assert.ok(result.moves.length > 0, `${index}: 空解`);
        assert.ok(result.moves.length <= 80, `${index}: 解过长 ${result.moves.length}`);
        for (const move of result.moves) {
            assert.ok(Number.isInteger(move) && move >= 0 && move < MOVE_COUNT);
        }

        const solvedState = applyCenterMoves(state, result.moves);
        assert.equal(isCentersSolved(solvedState.ct), true, `${index}: 中心块未归位`);

        // 不允许连续同面动作。
        for (let i = 1; i < result.moves.length; i++) {
            assert.notEqual(
                Math.floor(result.moves[i] / 3),
                Math.floor(result.moves[i - 1] / 3),
                `${index}: 连续同面`
            );
        }

        totalMoves += result.moves.length;
    }

    assert.ok(totalMoves / 12 <= 60, `平均长度过长: ${totalMoves / 12}`);
});

test("4x4 中心块：非法输入直接报错", () => {
    assert.throws(() => solveCenters(new Uint8Array(23)), /24 个中心块/);
});

test("4x4 中心块：紧凑编码往返与动作一致", () => {
    const rng = createSeededRng(424242);

    for (let sample = 0; sample < 20; sample++) {
        const state = randomPieces(rng.nextInt);
        const packed = __test.packCenterState(state.ct);
        assert.deepEqual(Array.from(__test.unpackCenterState(packed)), Array.from(state.ct));

        for (let move = 0; move < MOVE_COUNT; move++) {
            const moved = applyMove(state, move).ct;
            const movedPacked = __test.applyPackedStateMove(packed, move);
            assert.deepEqual(
                Array.from(__test.unpackCenterState(movedPacked)),
                Array.from(moved),
                `sample ${sample}, ${MOVE_COUNT}: ${move}`
            );
        }
    }
});

test("4x4 中心块：高分支搜索不会因节点容量溢出", () => {
    const rng = createSeededRng(1);
    const state = randomPieces(rng.nextInt);
    const result = solveCenters(state.ct);
    let solved = state;
    for (const move of result.moves) solved = applyMove(solved, move);
    assert.equal(isCentersSolved(solved.ct), true);
});
