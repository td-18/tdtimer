import test from "node:test";
import assert from "node:assert/strict";

import {
    ROUX_SLOTS,
    solveRouxBlocks,
    solveRouxSlot,
} from "../src/roux/slots.js";
import { parseRouxAlg, applyRouxMoves, ROUX_MOVE_NAMES } from "../src/roux/moves.js";
import { measureRouxSolution, rouxCubeFromAlg } from "../src/roux/stages.js";
import { CubieCube } from "../src/scramble/wca/puzzles/333/cubie.js";

const FACE_NAMES = ["U", "R", "F", "D", "L", "B"];
const SB_ALLOWED = new Set(["U", "U2", "U'", "R", "R2", "R'", "M", "M2", "M'"]);

function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function randomScramble(random, length = 20) {
    const tokens = [];
    let lastFace = -1;
    for (let index = 0; index < length; index += 1) {
        let face = Math.floor(random() * 6);
        while (face === lastFace) face = Math.floor(random() * 6);
        lastFace = face;
        const power = Math.floor(random() * 3);
        tokens.push(FACE_NAMES[face] + (power === 0 ? "" : power === 1 ? "2" : "'"));
    }
    return tokens.join(" ");
}

test("空打乱时双桥已就位，四个槽都返回 0 步", () => {
    const result = solveRouxBlocks("");
    assert.equal(result.complete, true);
    assert.equal(result.totalStm, 0);
    assert.equal(result.stages.length, 4);
    assert.deepEqual(result.stages.map((stage) => stage.source), ["solved", "solved", "solved", "solved"]);
    assert.deepEqual(result.stages.map((stage) => stage.formula), ["", "", "", ""]);
    assert.equal(result.final.blocks, true);
});

test("逐槽生成的双桥解法可复核并在量化中到达 FB / SB", () => {
    const random = seededRandom(20261224);
    for (let sample = 0; sample < 5; sample += 1) {
        const scramble = randomScramble(random);
        const result = solveRouxBlocks(scramble);
        assert.equal(result.complete, true, `样本 ${sample} 应能搭完双桥`);
        assert.equal(result.failedSlot, null);
        assert.equal(result.final.fb, true);
        assert.equal(result.final.sb, true);
        assert.equal(result.final.blocks, true);
        assert.deepEqual(
            result.stages.map((stage) => stage.id),
            ROUX_SLOTS.map((slot) => slot.id)
        );
        assert.equal(result.totalStm, result.stages.reduce((sum, stage) => sum + stage.stm, 0));

        const measured = measureRouxSolution({ scramble, solution: result.text });
        assert.equal(measured.final.blocks, true);
        assert.equal(measured.stages[0].reached, true);
        assert.equal(measured.stages[1].reached, true);
        assert.equal(measured.total.stm, result.totalStm);
        assert.equal(measured.final.full, result.final.full);

        for (const [slotIndex, stage] of result.stages.entries()) {
            const parsed = parseRouxAlg(stage.formula);
            const slot = ROUX_SLOTS[slotIndex];
            for (const move of parsed.moves) {
                assert.ok(slot.moveSet.includes(move), `${slot.id} 使用了允许范围外的动作 ${ROUX_MOVE_NAMES[move]}`);
            }
            if (stage.stage === "sb") {
                for (const token of parsed.tokens) {
                    assert.ok(SB_ALLOWED.has(token.raw), `第二桥应只使用 <R, U, M>：${token.raw}`);
                }
            }
        }
    }
});

test("公式表优先于槽内搜索，坏公式会自动回退", () => {
    const cube = rouxCubeFromAlg("L");
    const slot = ROUX_SLOTS[0];
    const searched = solveRouxSlot(cube, slot);
    assert.equal(searched.solved, true);
    assert.equal(searched.source, "search");

    const fromFormula = solveRouxSlot(cube, slot, {
        formulas: { [searched.caseKey]: searched.formula },
    });
    assert.equal(fromFormula.solved, true);
    assert.equal(fromFormula.source, "formula");
    assert.equal(fromFormula.formula, searched.formula);
    assert.equal(fromFormula.stm, searched.stm);

    const fallback = solveRouxSlot(cube, slot, {
        formulas: { [searched.caseKey]: "R" },
    });
    assert.equal(fallback.solved, true);
    assert.equal(fallback.source, "search");

    const wideFormula = solveRouxSlot(cube, slot, {
        formulas: { [searched.caseKey]: `x x' ${searched.formula}` },
    });
    assert.equal(wideFormula.solved, true);
    assert.equal(wideFormula.source, "formula");
});

test("求解不会改动传入的起始状态", () => {
    const start = new CubieCube();
    const snapshot = JSON.stringify(start);
    const result = solveRouxBlocks(start);
    assert.equal(result.complete, true);
    assert.equal(JSON.stringify(start), snapshot);
    const after = applyRouxMoves(start, result.moves);
    assert.equal(after.cp.join(","), start.cp.join(","));
    assert.equal(after.ep.join(","), start.ep.join(","));
});
