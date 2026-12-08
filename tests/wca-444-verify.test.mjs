import test from "node:test";
import assert from "node:assert/strict";

import {
    FACES,
    applyAlg,
    createSolvedState,
    invertMoves,
    isSolved,
    parseAlg,
    selfCheckModel,
    statesEqual,
    validateState,
    verifyScramble,
    verifyScrambleAgainstState,
    verifyScrambles,
} from "../src/scramble/wca/puzzles/444/verify.js";
import {
    generateFourByFourScramble,
    initFourByFourSolver,
} from "../src/scramble/wca/puzzles/444/three-phase-solver.js";

function sticker(state, face, row, column) {
    const faceIndex = FACES.indexOf(face);
    return state[faceIndex * 16 + row * 4 + column];
}

test("4x4 验证模型：几何映射和单层动作自检", () => {
    const check = selfCheckModel();
    assert.equal(check.ok, true, JSON.stringify(check.errors));
});

test("4x4 验证模型：U 的方向和逆动作", () => {
    const solved = createSolvedState();
    const afterU = applyAlg(solved, "U");

    // U 顺时针：F 顶行到 L 顶行，R 顶行到 F 顶行。
    assert.equal(sticker(afterU, "L", 0, 0), FACES.indexOf("F"));
    assert.equal(sticker(afterU, "F", 0, 0), FACES.indexOf("R"));
    assert.equal(isSolved(afterU), false);

    assert.equal(isSolved(applyAlg(afterU, "U'")), true);
    assert.equal(isSolved(applyAlg(afterU, "U U U")), true);
});

test("4x4 验证模型：宽层动作包含内层，转四次回到复原态", () => {
    const solved = createSolvedState();

    for (const face of FACES) {
        let state = solved;
        for (let turn = 0; turn < 4; turn++) {
            state = applyAlg(state, `${face}w`);
        }
        assert.equal(isSolved(state), true, `${face}w 未回到复原态`);
    }

    const wide = applyAlg(solved, "Rw");
    const outer = applyAlg(solved, "R");
    assert.notDeepEqual(Array.from(wide), Array.from(outer));
    assert.equal(isSolved(applyAlg(wide, "Rw'")), true);
});

test("4x4 验证模型：记法解析和求逆", () => {
    const parsed = parseAlg("Rw U2 F' D");
    assert.equal(parsed.errors.length, 0);
    assert.deepEqual(
        parsed.moves.map((move) => [move.face, move.wide, move.turns]),
        [
            ["R", true, 1],
            ["U", false, 2],
            ["F", false, 3],
            ["D", false, 1],
        ]
    );

    const inverse = invertMoves(parsed.moves);
    assert.deepEqual(
        inverse.map((move) => `${move.face}${move.wide ? "w" : ""}${move.turns === 2 ? "2" : move.turns === 3 ? "'" : ""}`),
        ["D'", "F", "U2", "Rw'"]
    );

    assert.equal(parseAlg("R3").errors[0].code, "BAD_TOKEN");
    assert.equal(parseAlg("3Rw").errors[0].code, "BAD_TOKEN");
});

test("4x4 验证模型：合法状态通过，颜色数量错误被发现", () => {
    const legal = applyAlg(createSolvedState(), "Rw U F' Rw2");
    const validation = validateState(legal);
    assert.equal(validation.ok, true, JSON.stringify(validation.errors));
    assert.deepEqual(validation.summary.colorCounts, [16, 16, 16, 16, 16, 16]);
    assert.deepEqual(validation.summary.centerCounts, [4, 4, 4, 4, 4, 4]);

    const broken = legal.slice();
    broken[0] = 1;
    const brokenValidation = validateState(broken);
    assert.equal(brokenValidation.ok, false);
    assert.ok(brokenValidation.errors.some((error) => error.code === "COLOR_COUNT"));
});

test("4x4 验证模型：空打乱、过短打乱和非法 token 不通过", () => {
    assert.ok(verifyScramble("").errors.some((error) => error.code === "EMPTY"));
    assert.ok(verifyScramble("R").errors.some((error) => error.code === "TOO_SHORT"));
    assert.ok(verifyScramble("R3").errors.some((error) => error.code === "BAD_TOKEN"));
});

test("4x4 验证模型：可以把打乱和目标随机状态对照", () => {
    const alg = "Rw U F' Rw2";
    const baseline = verifyScramble(alg);
    const matched = verifyScrambleAgainstState(alg, baseline.state);
    assert.equal(matched.ok, true, JSON.stringify(matched.errors));
    assert.equal(matched.checks.targetState, true);

    const wrong = baseline.state.slice();
    wrong[0] = (wrong[0] + 1) % FACES.length;
    assert.equal(statesEqual(baseline.state, wrong), false);

    const mismatched = verifyScrambleAgainstState(alg, wrong);
    assert.equal(mismatched.ok, false);
    assert.ok(mismatched.errors.some((error) => error.code === "STATE_MISMATCH"));
});

test("4x4 验证模型：当前求解器的输出可以独立复核", async () => {
    initFourByFourSolver();
    const scrambles = Array.from({ length: 3 }, () => generateFourByFourScramble());
    const results = verifyScrambles(scrambles);

    assert.equal(results.length, 3);
    for (const result of results) {
        assert.equal(result.ok, true, `${result.scramble} :: ${JSON.stringify(result.errors)}`);
        assert.ok(result.moveCount >= 20, `${result.scramble} 步数过短`);
        assert.ok(result.moveCount <= 80, `${result.scramble} 步数过长`);
        assert.equal(result.summary.solved, false);
        assert.deepEqual(result.summary.colorCounts, [16, 16, 16, 16, 16, 16]);
        assert.deepEqual(result.summary.centerCounts, [4, 4, 4, 4, 4, 4]);
    }

    assert.equal(new Set(scrambles).size, scrambles.length);
});
