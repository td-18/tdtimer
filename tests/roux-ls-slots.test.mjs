import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube, invertMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import {
    ROUX_LS_KINDS,
    classifyRouxLsSlot,
    listRouxLsFastCases,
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

test("LS 逐槽状态计数：棱定位 / 角定位各 24 条，完全定位是子集", () => {
    assert.deepEqual([...ROUX_LS_KINDS], ["edge", "corner"]);
    const totals = { edge: 0, corner: 0 };
    const fully = { edge: 0, corner: 0 };
    for (const slotId of SLOT_IDS) {
        const slot = ROUX_SLOTS.find((item) => item.id === slotId);
        const counts = { edge: 0, corner: 0 };
        const fullyByKind = { edge: 0, corner: 0 };
        for (const item of listRouxSlotFastCases(slotId)) {
            const info = classifyRouxLsSlot(slot, item.stateIndex);
            if (!info) continue;
            counts[info.kind] += 1;
            if (info.fullyPositioned) fullyByKind[info.kind] += 1;
        }
        assert.deepEqual(counts, { edge: 24, corner: 24 }, `${slotId} LS 状态数`);
        assert.deepEqual(fullyByKind, { edge: 12, corner: 8 }, `${slotId} 完全定位子集数`);
        totals.edge += counts.edge;
        totals.corner += counts.corner;
        fully.edge += fullyByKind.edge;
        fully.corner += fullyByKind.corner;
    }
    assert.deepEqual(totals, { edge: 96, corner: 96 });
    assert.deepEqual(fully, { edge: 48, corner: 32 });
});

test("LS 可按前后方向合并为两槽一组的 48 条，单槽各 24 条", () => {
    for (const kind of ROUX_LS_KINDS) {
        const front = listRouxLsFastCases(kind, ["fb-fl", "sb-fr"]);
        const back = listRouxLsFastCases(kind, ["fb-lb", "sb-rb"]);
        assert.equal(front.length, 48);
        assert.equal(back.length, 48);
        assert.deepEqual([...new Set(front.map((item) => item.slotId))], ["fb-fl", "sb-fr"]);
        assert.deepEqual([...new Set(back.map((item) => item.slotId))], ["fb-lb", "sb-rb"]);
        for (const slotId of SLOT_IDS) {
            assert.equal(listRouxLsFastCases(kind, [slotId]).length, 24);
        }
    }
});

test("LS 两类互斥，且全部来自高 TPS 表的非空状态", () => {
    for (const slotId of SLOT_IDS) {
        const slot = ROUX_SLOTS.find((item) => item.id === slotId);
        const fastByIndex = new Map(listRouxSlotFastCases(slotId).map((item) => [item.stateIndex, item]));
        for (const kind of ROUX_LS_KINDS) {
            for (const item of listRouxLsFastCases(kind).filter((entry) => entry.slotId === slotId)) {
                const info = classifyRouxLsSlot(slot, item.stateIndex);
                assert.equal(info.kind, kind);
                assert.equal(fastByIndex.has(item.stateIndex), true, `${slotId}:${item.stateIndex} 不在高 TPS 表`);
                assert.equal(info.fullyPositioned, item.fullyPositioned);
                assert.equal(info.location, kind === "edge" ? "TH" : "HT");
                assert.equal(item.location, info.location);
                assert.equal(item.orientation, "abcdef"[info.cornerOrientation * 2 + info.edgeOrientation]);
            }
        }
    }
});

test("LS 状态的主解公式可还原对应槽位", () => {
    for (const kind of ROUX_LS_KINDS) {
        const cases = listRouxLsFastCases(kind);
        assert.equal(cases.length, 96);
        for (const item of cases) {
            const slot = ROUX_SLOTS.find((entry) => entry.id === item.slotId);
            assert.ok(item.algs.length >= 1 && item.algs.length <= 5);
            assert.ok(item.primaryStm >= 1 && item.primaryStm <= 9, `${item.caseKey} 主解步数异常`);
            const preview = parseRouxAlg(item.algs[0].formula);
            const state = applyRouxMoves(new CubieCube(), invertMoves(preview.moves));
            assert.equal(trackedIndex(state, slot), item.stateIndex, `${item.caseKey} 状态索引不一致`);
            for (const alg of item.algs) {
                const after = applyRouxMoves(state, parseRouxAlg(alg.formula).moves);
                assert.ok(slotSatisfied(after, slot), `${item.caseKey} 公式还原失败`);
            }
        }
    }
});
