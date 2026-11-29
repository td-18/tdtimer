import test from "node:test";
import assert from "node:assert/strict";

import {
    buildSixStickerQuestion,
    pllObservationCells,
    pllObservationSVG,
} from "../src/sixStickerTraining.js";

const CASES = [
    ["Aa", "x R2 D2 R U R' D2 R U' R x'"],
    ["Ab", "x R' U R' D2 R U' R' D2 R2 x'"],
    ["T", "R U R' U' R' F R2 U' R' U' R U R' F'"],
    ["Y", "f' U f R' U' R' U R2 U R' U' R' F R F' U'"],
    ["H", "M2 U M2 U2 M2 U M2"],
];

test("二面六格题只显示两个相邻侧面的顶行", () => {
    const question = buildSixStickerQuestion(CASES, {
        visibleFaces: 2,
        random: () => 0.25,
    });
    const faces = pllObservationCells(question.facelets, question.faceOrder);
    assert.equal(faces.length, 2);
    assert.equal(faces.flatMap((face) => face.cells).length, 6);
    assert.equal(question.correctName.length > 0, true);
});

test("选择题包含四个唯一 PLL 名称且包含正确答案", () => {
    const question = buildSixStickerQuestion(CASES, {
        visibleFaces: 4,
        random: () => 0.1,
    });
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.equal(question.options.includes(question.correctName), true);
});

test("题目会随机选择 U、U' 或 U2 调整观察方向", () => {
    const rotations = new Set();
    for (let i = 0; i < 12; i++) {
        let calls = 0;
        const question = buildSixStickerQuestion(CASES, {
            visibleFaces: 3,
            random: () => {
                calls += 1;
                return ((i + calls) % 11) / 11;
            },
        });
        rotations.add(question.rotation);
    }
    assert.deepEqual([...rotations].sort(), ["U", "U'", "U2"].sort());
});

test("平面 SVG 的面数和贴纸格数与难度一致", () => {
    for (const visibleFaces of [4, 3, 2]) {
        const question = buildSixStickerQuestion(CASES, {
            visibleFaces,
            random: () => 0.3,
        });
        const svg = pllObservationSVG(question, 320);
        assert.equal((svg.match(/data-observation-face=/g) || []).length, visibleFaces);
        assert.equal((svg.match(/class="pllSticker"/g) || []).length, visibleFaces * 3);
    }
});
