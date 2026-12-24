import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube, invertMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import { ROUX_SLOT_ALG_SETS } from "../data/roux-slot-alg-sets.js";
import { ROUX_SLOT_FORMULA_DATA } from "../data/roux-slot-formulas.js";
import {
    getRouxSlotAlgSet,
    solveRouxSlotWithSet,
} from "../src/roux/algSets.js";
import {
    applyRouxMoves,
    decodeRouxCompactMoves,
    parseRouxAlg,
} from "../src/roux/moves.js";
import { ROUX_SLOTS } from "../src/roux/slotDefs.js";

const PAIR_SLOTS = ROUX_SLOTS.filter((slot) => slot.stage !== "base");

function solvedAfter(cube, slot, result) {
    const after = applyRouxMoves(cube, result.moves);
    for (const target of slot.pieces) {
        if (target.type === "corner") {
            if (after.cp[target.id] !== target.id || after.co[target.id] !== 0) return false;
        } else if (after.ep[target.id] !== target.id || after.eo[target.id] !== 0) {
            return false;
        }
    }
    return true;
}

test("成套公式数据覆盖四个槽位，每个槽位 41 条公式与抽块触发", () => {
    assert.equal(ROUX_SLOT_ALG_SETS.baseCount, 41);
    for (const slot of PAIR_SLOTS) {
        const set = getRouxSlotAlgSet(slot.id);
        assert.ok(set, `${slot.id} 缺少成套公式`);
        assert.equal(set.formulas.length, 41);
        assert.equal(new Set(set.formulas.map((item) => item.name)).size, 41);
        for (const formula of set.formulas) {
            assert.ok(parseRouxAlg(formula.alg).moves.length > 0);
        }
        assert.ok(Array.isArray(set.triggers));
        for (const trigger of set.triggers) {
            assert.ok(parseRouxAlg(trigger.alg).moves.length > 0);
        }
    }
});

test("成套公式覆盖四个槽位的全部合法状态并逐条复核", () => {
    let checked = 0;
    for (const slot of PAIR_SLOTS) {
        const set = getRouxSlotAlgSet(slot.id);
        const formulaNames = new Set(set.formulas.map((item) => item.name));
        const triggerAlgs = new Set(set.triggers.map((item) => item.alg));
        const fields = ROUX_SLOT_FORMULA_DATA[slot.id].split("|");
        for (let index = 0; index < fields.length; index += 1) {
            const compact = fields[index];
            if (!compact) continue;
            const moves = decodeRouxCompactMoves(compact);
            const state = applyRouxMoves(new CubieCube(), invertMoves(moves));
            const result = solveRouxSlotWithSet(state, slot);
            assert.ok(result && result.solved, `${slot.id} 状态 ${index} 未成套解出：${result?.reason}`);
            assert.equal(result.caseKey, `${slot.id}:${index.toString(36)}`);
            assert.ok(solvedAfter(state, slot, result), `${slot.id} 状态 ${index} 复核失败`);
            for (const step of result.steps) {
                if (step.kind === "extract") assert.ok(triggerAlgs.has(step.text), `未登记的抽块公式 ${step.text}`);
                if (step.kind === "alg") assert.ok(formulaNames.has(step.name), `未登记的标准公式 ${step.name}`);
                if (step.kind === "auf") assert.ok(["U", "U2", "U'"].includes(step.label));
            }
            checked += 1;
        }
    }
    // 四个槽位的非已就位可达状态：479 + 377 + 287 + 209。
    assert.equal(checked, 1352);
});

test("已就位槽位返回 0 步", () => {
    for (const slot of PAIR_SLOTS) {
        const result = solveRouxSlotWithSet(new CubieCube(), slot);
        assert.equal(result.solved, true);
        assert.equal(result.source, "solved");
        assert.equal(result.stm, 0);
        assert.deepEqual(result.steps, []);
    }
});
