import test from "node:test";
import assert from "node:assert/strict";

import {
    CORNER_BUFFER_FACELET,
    CORNER_LETTER_BY_FACELET,
    EDGE_BUFFER_FACELET,
    EDGE_LETTER_BY_FACELET,
    computeMemo,
    createSolvedState,
    cubieToFacelets,
    normalizeSequence,
    permutationParity,
    randomPermutationState,
} from "../src/bld/letterScheme.js";
import { BLD_FORMULAS } from "../src/bld/formulas.js";
import { CubieCube, applyMoves, stringToMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import { SOLVED_FACELETS, applyAlgToFacelets } from "../src/cubeThumb.js";

const SOLVED = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";

function lettersOf(faceletLetters) {
    return faceletLetters.filter(Boolean).sort();
}

test("彳亍缓冲贴纸：角块 J、棱块 A（与 CubeRoot 同步）", () => {
    assert.equal(CORNER_LETTER_BY_FACELET[CORNER_BUFFER_FACELET], "J");
    assert.equal(EDGE_LETTER_BY_FACELET[EDGE_BUFFER_FACELET], "A");
});

test("角块与棱块各使用 24 个不同字母，且都排除 U、V", () => {
    const expected = "ABCDEFGHIJKLMNOPQRSTWXYZ".split("");
    assert.deepEqual(lettersOf(CORNER_LETTER_BY_FACELET), expected);
    assert.deepEqual(lettersOf(EDGE_LETTER_BY_FACELET), expected);
});

test("复原状态的面片与标准 Kociemba 串一致", () => {
    assert.equal(cubieToFacelets(createSolvedState()), SOLVED);
});

test("复原状态的编码为空且无奇偶", () => {
    const memo = computeMemo(createSolvedState());
    assert.equal(memo.corner.letters, "");
    assert.equal(memo.edge.letters, "");
    assert.equal(memo.parity, false);
});

test("三循环编码：角块 DA、棱块 GC", () => {
    const state = createSolvedState();
    state.cp = [2, 0, 1, 3, 4, 5, 6, 7];
    state.ep = [2, 0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const memo = computeMemo(state);
    assert.equal(memo.corner.letters, "DA");
    assert.deepEqual(memo.corner.cycles, [["D", "A"]]);
    assert.equal(memo.edge.letters, "GC");
    assert.deepEqual(memo.edge.cycles, [["G", "C"]]);
    assert.equal(memo.parity, false);
});

test("随机练习状态合法：角棱奇偶一致且不是复原态", () => {
    for (let i = 0; i < 200; i++) {
        const state = randomPermutationState();
        assert.equal(permutationParity(state.cp), permutationParity(state.ep));
        assert.equal(state.co.every((value) => value === 0), true);
        assert.equal(state.eo.every((value) => value === 0), true);
        assert.notEqual(cubieToFacelets(state), SOLVED);
    }
});

test("只练角 / 只练棱：另一块型复原且偶排列", () => {
    for (let i = 0; i < 50; i++) {
        const corners = randomPermutationState(Math.random, { corners: true, edges: false });
        assert.equal(permutationParity(corners.cp), 0);
        assert.equal(corners.ep.every((value, index) => value === index), true);
        assert.equal(corners.cp.every((value, index) => value === index), false);

        const edges = randomPermutationState(Math.random, { corners: false, edges: true });
        assert.equal(permutationParity(edges.ep), 0);
        assert.equal(edges.cp.every((value, index) => value === index), true);
        assert.equal(edges.ep.every((value, index) => value === index), false);
    }
});

test("缓冲区已复原时，破循环从新循环首字母开始", () => {
    const state = createSolvedState();
    // 角块 0 → 3 → 1 → 0，缓冲位 0（URF）保持复原。
    state.cp = [3, 0, 2, 1, 4, 5, 6, 7];
    // 棱块做同样奇偶的 3 循环 0 → 3 → 1 → 0，缓冲位 1 改到 2 保持合法。
    state.ep = [3, 2, 1, 0, 4, 5, 6, 7, 8, 9, 10, 11];
    const memo = computeMemo(state);
    assert.equal(memo.corner.letters, "GA");
    assert.deepEqual(memo.corner.cycles, [["G", "A"]]);
});

test("随机状态的编码只包含字母，且循环可复原", () => {
    for (let i = 0; i < 200; i++) {
        const state = randomPermutationState();
        const memo = computeMemo(state);
        assert.match(memo.corner.letters, /^[A-Z]*$/);
        assert.match(memo.edge.letters, /^[A-Z]*$/);
        assert.equal(memo.corner.cycles.every((cycle) => cycle.length > 0), true);
        assert.equal(memo.edge.cycles.every((cycle) => cycle.length > 0), true);
        assert.equal(memo.parity, permutationParity(state.cp) === 1);
    }
});

test("输入归一化：忽略大小写、空格和标点", () => {
    assert.equal(normalizeSequence(" a j, c-d "), "AJCD");
    assert.equal(normalizeSequence(""), "");
});

test("T-perm 交换 URF / UBR 与 UR / UL", () => {
    const formula = BLD_FORMULAS.find((item) => item.id === "tperm");
    const cube = applyMoves(new CubieCube(), stringToMoves(formula.alg));
    assert.deepEqual(cube.cp.slice(0, 4), [3, 1, 2, 0]);
    assert.deepEqual(cube.cp.slice(4), [4, 5, 6, 7]);
    assert.deepEqual(cube.ep.slice(0, 3), [2, 1, 0]);
    assert.deepEqual(cube.ep.slice(3), [3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.equal(cube.co.every((value) => value === 0), true);
    assert.equal(cube.eo.every((value) => value === 0), true);
});

test("Y-perm 交换 URF / ULB 与 UL / UB", () => {
    const formula = BLD_FORMULAS.find((item) => item.id === "yperm");
    const cube = applyMoves(new CubieCube(), stringToMoves(formula.alg));
    assert.deepEqual(cube.cp.slice(0, 3), [2, 1, 0]);
    assert.deepEqual(cube.cp.slice(3), [3, 4, 5, 6, 7]);
    assert.deepEqual(cube.ep.slice(0, 4), [0, 1, 3, 2]);
    assert.deepEqual(cube.ep.slice(4), [4, 5, 6, 7, 8, 9, 10, 11]);
    assert.equal(cube.co.every((value) => value === 0), true);
    assert.equal(cube.eo.every((value) => value === 0), true);
});

test("两角翻只扭转 UFL 与 ULB", () => {
    const formula = BLD_FORMULAS.find((item) => item.id === "corner-twist");
    const cube = applyMoves(new CubieCube(), stringToMoves(formula.alg));
    assert.equal(cube.cp.every((value, index) => value === index), true);
    assert.equal(cube.ep.every((value, index) => value === index), true);
    assert.equal(cube.eo.every((value) => value === 0), true);
    assert.deepEqual(cube.co, [0, 2, 1, 0, 0, 0, 0, 0]);
});

test("A-perm 只做角块三循环", () => {
    const formula = BLD_FORMULAS.find((item) => item.id === "aperm");
    const cube = applyMoves(new CubieCube(), stringToMoves(formula.alg));
    assert.deepEqual(cube.cp.slice(0, 4), [3, 1, 0, 2]);
    assert.deepEqual(cube.cp.slice(4), [4, 5, 6, 7]);
    assert.equal(cube.ep.every((value, index) => value === index), true);
    assert.equal(cube.co.every((value) => value === 0), true);
});

test("U-perm 只做棱块三循环", () => {
    const formula = BLD_FORMULAS.find((item) => item.id === "uperm");
    const cube = applyMoves(new CubieCube(), stringToMoves(formula.alg));
    assert.equal(cube.cp.every((value, index) => value === index), true);
    assert.deepEqual(cube.ep.slice(0, 3), [1, 2, 0]);
    assert.deepEqual(cube.ep.slice(3), [3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.equal(cube.eo.every((value) => value === 0), true);
});

test("两棱翻只翻转 UF 与 UB 的贴纸", () => {
    const formula = BLD_FORMULAS.find((item) => item.id === "edge-flip");
    const facelets = applyAlgToFacelets(formula.alg);
    const changed = [];
    for (let i = 0; i < 54; i++) {
        if (facelets[i] !== SOLVED_FACELETS[i]) changed.push(i);
    }
    assert.deepEqual(changed, [1, 7, 19, 46]);
});
