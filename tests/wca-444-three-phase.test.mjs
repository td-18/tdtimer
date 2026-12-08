// 三子阶段 4x4 求解器（vendor/cstimer-scramble）的 Node 适配层测试。
// 只验证“能建表、能出打乱、独立校验通过”，不校验随机分布。

import test from "node:test";
import assert from "node:assert/strict";

import {
    initFourByFourSolver,
    generateFourByFourScramble,
    getThreePhaseScramblerKeys,
} from "../src/scramble/wca/puzzles/444/three-phase-solver.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";

test("三子阶段求解器能生成一条合法的 4x4 打乱", () => {
    initFourByFourSolver();
    const scramble = generateFourByFourScramble();

    assert.equal(typeof scramble, "string", "打乱必须是字符串");
    const tokens = scramble.trim().split(/\s+/).filter(Boolean);
    assert.ok(tokens.length >= 40, `打乱步数过少：${tokens.length}`);

    const result = verifyScramble(scramble);
    assert.equal(result.ok, true, `独立校验失败：${(result.errors || []).join("; ")}`);
});

test("三子阶段求解器注册了 444wca", () => {
    const keys = getThreePhaseScramblerKeys();
    assert.ok(keys.includes("444wca"), `未注册 444wca，实际：${keys.join(", ")}`);
});
