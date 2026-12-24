import test from "node:test";
import assert from "node:assert/strict";

import {
    ROUX_SLOTS,
    solveRouxBlocks,
    solveRouxSlot,
} from "../src/roux/slots.js";
import { ROUX_SLOT_FORMULA_DATA } from "../data/roux-slot-formulas.js";
import {
    ROUX_MOVE_NAMES,
    applyRouxMoves,
    decodeRouxCompactMoves,
    parseRouxAlg,
} from "../src/roux/moves.js";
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

test("空打乱时双桥已就位，五个槽都返回 0 步", () => {
    const result = solveRouxBlocks("");
    assert.equal(result.complete, true);
    assert.equal(result.totalStm, 0);
    assert.equal(result.stages.length, ROUX_SLOTS.length);
    assert.deepEqual(
        result.stages.map((stage) => stage.source),
        ROUX_SLOTS.map(() => "solved")
    );
    assert.deepEqual(
        result.stages.map((stage) => stage.formula),
        ROUX_SLOTS.map(() => "")
    );
    assert.equal(result.final.blocks, true);
});

test("预计算公式表覆盖五个槽位且字段数与状态空间一致", () => {
    // 可达状态数各含一个“已就位”空公式状态，所以非空公式条目比可达状态少 1。
    const expectedFilled = {
        "base-edges": 527,
        "fb-fl": 479,
        "fb-lb": 377,
        "sb-fr": 287,
        "sb-rb": 209,
    };
    for (const slot of ROUX_SLOTS) {
        const raw = ROUX_SLOT_FORMULA_DATA[slot.id];
        assert.equal(typeof raw, "string", `${slot.id} 缺少公式表`);
        const fields = raw.split("|");
        assert.equal(fields.length, 24 ** slot.ownPieces.length, `${slot.id} 字段数应与 ownPieces 状态空间一致`);
        let filled = 0;
        for (const field of fields) {
            if (!field) continue;
            filled += 1;
            const moves = decodeRouxCompactMoves(field);
            assert.ok(moves.length > 0);
            for (const move of moves) {
                assert.ok(slot.moveSet.includes(move), `${slot.id} 公式表出现动作范围外的 ${ROUX_MOVE_NAMES[move]}`);
            }
        }
        assert.equal(filled, expectedFilled[slot.id], `${slot.id} 可达状态数应与生成器一致`);
    }
});

test("逐槽生成的双桥解法可复核并在量化中到达 FB / SB", () => {
    const random = seededRandom(20261224);
    for (let sample = 0; sample < 5; sample += 1) {
        const scramble = randomScramble(random);
        for (const strategy of ["set", "table"]) {
            const result = solveRouxBlocks(scramble, { strategy });
            assert.equal(result.complete, true, `样本 ${sample}/${strategy} 应能搭完双桥`);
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
                if (strategy === "set") {
                    assert.ok(stage.source === "suite" || stage.source === "table" || stage.source === "solved");
                    assert.ok(Array.isArray(stage.steps));
                    for (const step of stage.steps) {
                        assert.ok(["auf", "extract", "alg"].includes(step.kind));
                    }
                } else {
                    assert.ok(stage.source === "table" || stage.source === "solved");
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
            const expectedSource = strategy === "set" ? "suite" : "table";
            assert.ok(result.stages.some((stage) => stage.source === expectedSource));
        }
    }
});

test("默认查公式表，补充公式优先且坏公式回退默认表", () => {
    const cube = rouxCubeFromAlg("L");
    const slot = ROUX_SLOTS[0];
    const fromTable = solveRouxSlot(cube, slot);
    assert.equal(fromTable.solved, true);
    assert.equal(fromTable.source, "table");
    assert.ok(fromTable.formula.length > 0);

    const fromFormula = solveRouxSlot(cube, slot, {
        formulas: { [fromTable.caseKey]: fromTable.formula },
    });
    assert.equal(fromFormula.solved, true);
    assert.equal(fromFormula.source, "formula");
    assert.equal(fromFormula.formula, fromTable.formula);
    assert.equal(fromFormula.stm, fromTable.stm);

    const fallback = solveRouxSlot(cube, slot, {
        formulas: { [fromTable.caseKey]: "R" },
    });
    assert.equal(fallback.solved, true);
    assert.equal(fallback.source, "table");

    const wideFormula = solveRouxSlot(cube, slot, {
        formulas: { [fromTable.caseKey]: `x x' ${fromTable.formula}` },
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
