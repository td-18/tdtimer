import test from "node:test";
import assert from "node:assert/strict";

import {
    FACES,
    MOVE_COUNT,
    MOVE_NAMES,
    applyMove,
    applyMoves,
    createSolvedState,
    isSolved,
    selfCheck,
    to333Facelets,
} from "../src/scramble/wca/puzzles/444/model.js";

function move(name) {
    const index = MOVE_NAMES.indexOf(name);
    assert.notEqual(index, -1, `缺少动作 ${name}`);
    return index;
}

test("4x4 模型：36 个动作、周期和 3x3 降级检查", () => {
    assert.equal(MOVE_NAMES.length, MOVE_COUNT);
    assert.equal(new Set(MOVE_NAMES).size, MOVE_COUNT);
    assert.equal(MOVE_NAMES[0], "U");
    assert.equal(MOVE_NAMES[18], "Uw");

    const check = selfCheck();
    assert.equal(check.ok, true, JSON.stringify(check.errors));
});

test("4x4 模型：U 的方向和逆动作", () => {
    const solved = createSolvedState();
    const afterU = applyMove(solved, move("U"));

    // 与验证层使用同一套坐标：F 顶行到 L 顶行，R 顶行到 F 顶行。
    assert.equal(afterU[4 * 16 + 0], FACES.indexOf("F"));
    assert.equal(afterU[2 * 16 + 0], FACES.indexOf("R"));
    assert.equal(isSolved(afterU), false);
    assert.equal(isSolved(applyMoves(afterU, [move("U'")])), true);
});

test("4x4 模型：外层动作保持降级，宽层动作拆开棱对", () => {
    const solved = createSolvedState();
    // U 只动外层，中心块和棱对仍完整。
    assert.notEqual(to333Facelets(applyMove(solved, move("U"))), null);
    // Rw 会动内层，不能直接降级成 3x3。
    assert.equal(to333Facelets(applyMove(solved, move("Rw"))), null);
});

test("4x4 模型：复原态可以抽出标准 3x3 面片", () => {
    const facelets = to333Facelets(createSolvedState());
    assert.ok(facelets);
    assert.equal(facelets.length, 54);

    for (let face = 0; face < FACES.length; face++) {
        for (let index = 0; index < 9; index++) {
            assert.equal(facelets[face * 9 + index], face);
        }
    }
});
