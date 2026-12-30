import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube, invertMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import {
    classifyRouxLsSlot,
    classifyRouxNonStandardSlot,
    listRouxLsFastCases,
    listRouxNonStandardFastCases,
    listRouxSlotFastCases,
} from "../src/roux/slots.js";
import { ROUX_SLOTS } from "../src/roux/slotDefs.js";
import { applyRouxMoves, parseRouxAlg } from "../src/roux/moves.js";
import { isRouxCornerSolved, isRouxEdgeSolved, isRouxLeftBlockSolved } from "../src/roux/stages.js";

const SLOT_IDS = ["fb-fl", "fb-lb", "sb-fr", "sb-rb"];

function pieceCode(cube, target) {
    if (target.type === "corner") {
        for (let position = 0; position < 8; position += 1) {
            if (cube.cp[position] === target.id) return position * 3 + cube.co[position];
        }
    } else {
        for (let position = 0; position < 12; position += 1) {
            if (cube.ep[position] === target.id) return position * 2 + cube.eo[position];
        }
    }
    throw new Error(`块模型中找不到块: ${target.name}`);
}

function trackedIndex(cube, slot) {
    let code = 0;
    for (const target of slot.ownPieces) code = code * 24 + pieceCode(cube, target);
    return code;
}

function slotSatisfied(cube, slot) {
    for (const target of slot.pieces) {
        const solved = target.type === "corner"
            ? isRouxCornerSolved(cube, target.id)
            : isRouxEdgeSolved(cube, target.id);
        if (!solved) return false;
    }
    if (slot.preserveLeft && !isRouxLeftBlockSolved(cube)) return false;
    return true;
}

test("非标逐槽状态计数：FL 335 / BL 233 / FR 143 / BR 65，前后合并 478 / 298", () => {
    const expected = { "fb-fl": 335, "fb-lb": 233, "sb-fr": 143, "sb-rb": 65 };
    let total = 0;
    for (const slotId of SLOT_IDS) {
        const cases = listRouxNonStandardFastCases([slotId]);
        assert.equal(cases.length, expected[slotId], `${slotId} 非标状态数`);
        assert.deepEqual([...new Set(cases.map((item) => item.slotId))], [slotId]);
        total += cases.length;
    }
    assert.equal(total, 776);
    assert.equal(listRouxNonStandardFastCases(["fb-fl", "sb-fr"]).length, 478);
    assert.equal(listRouxNonStandardFastCases(["fb-lb", "sb-rb"]).length, 298);
    assert.equal(listRouxNonStandardFastCases().length, 776);
});

test("非标与标准态 / E-C-LS 互斥，且全部来自高 TPS 表的非空状态", () => {
    for (const slotId of SLOT_IDS) {
        const slot = ROUX_SLOTS.find((item) => item.id === slotId);
        const fastByIndex = new Map(listRouxSlotFastCases(slotId).map((item) => [item.stateIndex, item]));
        const lsIndices = new Set(listRouxLsFastCases("edge", [slotId]).map((item) => item.stateIndex));
        for (const item of listRouxLsFastCases("corner", [slotId])) lsIndices.add(item.stateIndex);
        const nonStandard = listRouxNonStandardFastCases([slotId]);
        assert.equal(nonStandard.length, fastByIndex.size - 96 - lsIndices.size);
        for (const item of nonStandard) {
            const info = classifyRouxNonStandardSlot(slot, item.stateIndex);
            assert.ok(info, `${slotId}:${item.stateIndex} 应为非标状态`);
            assert.equal(classifyRouxLsSlot(slot, item.stateIndex), null, "非标不应与 LS 重叠");
            assert.equal(fastByIndex.has(item.stateIndex), true, `${slotId}:${item.stateIndex} 不在高 TPS 表`);
            assert.equal(lsIndices.has(item.stateIndex), false);
            assert.match(info.location, /^(TS|ST|SS|HS|SH|HH)$/);
            assert.equal(info.orientation, "abcdef"[info.cornerOrientation * 2 + info.edgeOrientation]);
            assert.equal(item.location, info.location);
            assert.equal(item.orientation, info.orientation);
        }
    }
});

test("非标状态的主解与备选公式可还原对应槽位并保持左桥", () => {
    const cases = listRouxNonStandardFastCases();
    assert.equal(cases.length, 776);
    for (const item of cases) {
        const slot = ROUX_SLOTS.find((entry) => entry.id === item.slotId);
        assert.ok(item.algs.length >= 1 && item.algs.length <= 5);
        assert.ok(item.primaryStm >= 1 && item.primaryStm <= 12, `${item.caseKey} 主解步数异常`);
        const preview = parseRouxAlg(item.algs[0].formula);
        const state = applyRouxMoves(new CubieCube(), invertMoves(preview.moves));
        assert.equal(trackedIndex(state, slot), item.stateIndex, `${item.caseKey} 状态索引不一致`);
        for (const alg of item.algs) {
            const after = applyRouxMoves(state, parseRouxAlg(alg.formula).moves);
            assert.ok(slotSatisfied(after, slot), `${item.caseKey} 公式还原失败`);
        }
    }
});
