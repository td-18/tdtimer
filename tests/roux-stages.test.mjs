import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube } from "../src/scramble/wca/puzzles/333/cubie.js";
import {
    analyzeRouxCube,
    measureRouxSolution,
    rouxCubeFromAlg,
} from "../src/roux/stages.js";

test("复原态四个阶段全部完成", () => {
    const state = analyzeRouxCube(new CubieCube());
    assert.deepEqual(state, {
        fb: true,
        sb: true,
        blocks: true,
        topCorners: true,
        cmll: true,
        lseEdges: true,
        full: true,
        stage: "lse",
    });
});

test("阶段判定按累积关系区分 FB / SB / CMLL / LSE", () => {
    const fbOnly = analyzeRouxCube(rouxCubeFromAlg("R U"));
    assert.equal(fbOnly.fb, true);
    assert.equal(fbOnly.blocks, false);
    assert.equal(fbOnly.stage, "fb");

    const blocksOnly = analyzeRouxCube(rouxCubeFromAlg("U"));
    assert.equal(blocksOnly.blocks, true);
    assert.equal(blocksOnly.topCorners, false);
    assert.equal(blocksOnly.cmll, false);
    assert.equal(blocksOnly.stage, "sb");

    const cmllOnly = analyzeRouxCube(rouxCubeFromAlg("M2"));
    assert.equal(cmllOnly.blocks, true);
    assert.equal(cmllOnly.topCorners, true);
    assert.equal(cmllOnly.cmll, true);
    assert.equal(cmllOnly.lseEdges, false);
    assert.equal(cmllOnly.full, false);
    assert.equal(cmllOnly.stage, "cmll");
});

test("完整桥式解法按 FB / SB / CMLL / LSE 分段并统计 STM", () => {
    const result = measureRouxSolution({
        scramble: "M2 U",
        solution: "U' M2",
        timeMs: 2000,
    });
    assert.equal(result.complete, true);
    assert.equal(result.solved, true);
    assert.equal(result.total.stm, 2);
    assert.equal(result.total.tps, 1);
    assert.deepEqual(result.stages.map((stage) => [stage.short, stage.reached, stage.stm, stage.moves]), [
        ["FB", true, 0, ""],
        ["SB", true, 0, ""],
        ["CMLL", true, 1, "U'"],
        ["LSE", true, 1, "M2"],
    ]);
    assert.equal(result.stages.reduce((sum, stage) => sum + stage.stm, 0), result.total.stm);
});

test("只到双桥的解法把 CMLL / LSE 标为未到达", () => {
    const result = measureRouxSolution({ scramble: "R U", solution: "U' R'" });
    assert.equal(result.solved, true);
    assert.equal(result.complete, true);
    // 从 R U 出发，R 破坏右桥；U' R' 先还原顶角再还原右桥，最后一步才双桥完成。
    assert.equal(result.stages[0].reached, true);
    assert.equal(result.stages[1].reached, true);
    assert.equal(result.final.blocks, true);

    const partial = measureRouxSolution({ scramble: "R U", solution: "U' R" });
    assert.equal(partial.solved, false);
    assert.equal(partial.complete, false);
    assert.equal(partial.stages[0].reached, true);
    assert.equal(partial.stages[1].reached, false);
    assert.equal(partial.stages.reduce((sum, stage) => sum + stage.stm, 0), partial.total.stm);
});

test("宽层按 STM 计步、转体不计步，展开步数单独统计", () => {
    const result = measureRouxSolution({ scramble: "r U", solution: "U' r'" });
    assert.equal(result.complete, true);
    assert.equal(result.total.stm, 2);
    assert.equal(result.total.expandedMoves, 3);
    assert.equal(result.total.rotations, 0);

    const rotated = measureRouxSolution({ scramble: "x", solution: "x'" });
    assert.equal(rotated.complete, true);
    assert.equal(rotated.total.stm, 0);
    assert.equal(rotated.total.expandedMoves, 3);
    assert.equal(rotated.total.rotations, 1);
    assert.equal(rotated.stages.every((stage) => stage.reached), true);
});
