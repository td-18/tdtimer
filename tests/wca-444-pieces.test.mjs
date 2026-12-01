import test from "node:test";
import assert from "node:assert/strict";

import {
    MOVE_COUNT,
    MOVE_NAMES,
    applyMove,
    applyMoves,
    createSolvedPieces,
    faceletsToPieces,
    invertMove,
    isSolvedPieces,
    piecesToFacelets,
    validatePieces,
} from "../src/scramble/wca/puzzles/444/pieces.js";
import {
    applyMoves as applyFaceletMoves,
    createSolvedState,
} from "../src/scramble/wca/puzzles/444/model.js";
import { randomPieces } from "../src/scramble/wca/puzzles/444/random.js";
import { validateState } from "../src/scramble/wca/puzzles/444/verify.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";

function sameArray(a, b) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

test("4x4 块模型：复原态与贴纸模型一致", () => {
    const pieces = createSolvedPieces();
    assert.equal(isSolvedPieces(pieces), true);
    assert.deepEqual(validatePieces(pieces), { ok: true, errors: [] });
    assert.deepEqual(Array.from(piecesToFacelets(pieces)), Array.from(createSolvedState()));

    const parsed = faceletsToPieces(createSolvedState());
    assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
    assert.equal(isSolvedPieces(parsed.state), true);
});

test("4x4 块模型：36 个动作周期正确，块级与贴纸级一致", () => {
    const solved = createSolvedPieces();

    for (let move = 0; move < MOVE_COUNT; move++) {
        let state = solved;
        for (let turn = 0; turn < 4; turn++) state = applyMove(state, move);
        assert.equal(isSolvedPieces(state), true, `${MOVE_NAMES[move]} 未回到复原态`);
    }

    const sequence = [0, 18, 5, 23, 8, 14, 30, 11, 34, 2];
    const pieceFacelets = piecesToFacelets(applyMoves(solved, sequence));
    const faceletFacelets = applyFaceletMoves(createSolvedState(), sequence);
    assert.deepEqual(Array.from(pieceFacelets), Array.from(faceletFacelets));
});

test("4x4 块模型：动作求逆", () => {
    const solved = createSolvedPieces();
    for (let move = 0; move < MOVE_COUNT; move++) {
        const state = applyMove(solved, move);
        assert.equal(isSolvedPieces(applyMove(state, invertMove(move))), true, MOVE_NAMES[move]);
    }
});

test("4x4 随机状态：合法、可转贴纸、可继续动作", () => {
    const rng = createSeededRng(20261130);
    const states = [];

    for (let index = 0; index < 200; index++) {
        const state = randomPieces(rng.nextInt);
        const validation = validatePieces(state);
        assert.equal(validation.ok, true, `${index}: ${JSON.stringify(validation.errors)}`);

        const facelets = piecesToFacelets(state);
        const faceletValidation = validateState(facelets);
        assert.equal(
            faceletValidation.ok,
            true,
            `${index}: ${JSON.stringify(faceletValidation.errors)}`
        );
        assert.deepEqual(faceletValidation.summary.colorCounts, [16, 16, 16, 16, 16, 16]);
        assert.deepEqual(faceletValidation.summary.centerCounts, [4, 4, 4, 4, 4, 4]);

        const back = faceletsToPieces(facelets);
        assert.equal(back.ok, true, `${index}: ${JSON.stringify(back.errors)}`);
        assert.deepEqual(
            Array.from(piecesToFacelets(back.state)),
            Array.from(facelets),
            `${index}: 贴纸往返不一致`
        );

        states.push(state);
    }

    // 固定种子下不应所有状态都一样。
    assert.ok(new Set(states.map((state) => state.cp.join(""))).size > 1);
});

test("4x4 随机状态：动作后与贴纸模型一致", () => {
    const rng = createSeededRng(7788);
    for (let index = 0; index < 20; index++) {
        const state = randomPieces(rng.nextInt);
        const sequence = Array.from({ length: 30 }, () => rng.nextInt(MOVE_COUNT));

        const pieceFacelets = piecesToFacelets(applyMoves(state, sequence));
        const faceletFacelets = applyFaceletMoves(piecesToFacelets(state), sequence);
        assert.deepEqual(Array.from(pieceFacelets), Array.from(faceletFacelets), `样本 ${index}`);
    }
});

test("4x4 块模型：拒绝非法朝向和非法排列", () => {
    const solved = createSolvedPieces();

    const badCorner = {
        ...solved,
        co: solved.co.slice(),
    };
    badCorner.co[0] = 1;
    assert.equal(validatePieces(badCorner).ok, false);

    const badWing = {
        ...solved,
        wo: solved.wo.slice(),
    };
    badWing.wo[0] = 1;
    assert.equal(validatePieces(badWing).ok, false);

    const badPerm = {
        ...solved,
        cp: solved.cp.slice(),
    };
    badPerm.cp[1] = badPerm.cp[0];
    assert.equal(validatePieces(badPerm).ok, false);
});

test("4x4 块模型：贴纸往返只要求可见状态一致", () => {
    const rng = createSeededRng(12345);
    const state = randomPieces(rng.nextInt);
    const facelets = piecesToFacelets(state);
    const back = faceletsToPieces(facelets);

    assert.equal(back.ok, true);
    assert.deepEqual(Array.from(piecesToFacelets(back.state)), Array.from(facelets));
    assert.equal(sameArray(state.cp, back.state.cp), true);
    assert.equal(sameArray(state.ct, back.state.ct), true);
});
