import test from "node:test";
import assert from "node:assert/strict";

import {
    buildSixStickerQuestion,
    createPllRound,
    pllObservationCells,
    pllObservationSVG,
    roundAccuracy,
} from "../src/sixStickerTraining.js";

const CASES = [
    ["Aa", "x R2 D2 R U R' D2 R U' R x'"],
    ["Ab", "x R' U R' D2 R U' R' D2 R2 x'"],
    ["T", "R U R' U' R' F R2 U' R' U' R U R' F'"],
    ["Y", "f' U f R' U' R' U R2 U R' U' R' F R F' U'"],
    ["H", "M2 U M2 U2 M2 U M2"],
    ["Ua", "R2 U' S' U2 S U' R2"],
    ["Ub", "R2 U S' U2 S U R2"],
    ["Z", "M2 U2 M U M2 U M2 U M U"],
];
const MANY_CASES = CASES.concat(CASES, CASES);
const ROUND_CASES = Array.from({ length: 21 }, (_, index) => [
    `PLL ${index + 1}`,
    "R U R' U'",
]);

test("二面六格题只显示两个相邻侧面的顶行", () => {
    const question = buildSixStickerQuestion(MANY_CASES, {
        visibleFaces: 2,
        random: () => 0.25,
    });
    const faces = pllObservationCells(question.facelets, question.faceOrder);
    assert.equal(faces.length, 2);
    assert.equal(faces.flatMap((face) => face.cells).length, 6);
    assert.equal(question.correctName.length > 0, true);
});

test("选择题包含八个唯一 PLL 名称且包含正确答案", () => {
    const question = buildSixStickerQuestion(MANY_CASES, {
        visibleFaces: 4,
        random: () => 0.1,
    });
    assert.equal(question.options.length, 8);
    assert.equal(new Set(question.options).size, 8);
    assert.equal(question.options.includes(question.correctName), true);
});

test("题目会对 PLL 状态随机顺时针旋转 0 到 3 次", () => {
    const rotations = new Set();
    for (let i = 0; i < 12; i++) {
        let calls = 0;
        const question = buildSixStickerQuestion(MANY_CASES, {
            visibleFaces: 3,
            random: () => {
                calls += 1;
                return ((i + calls) % 11) / 11;
            },
        });
        assert.equal(question.rotation, Array(question.rotationCount).fill("U").join(" "));
        rotations.add(question.rotationCount);
    }
    assert.deepEqual([...rotations].sort(), [0, 1, 2, 3]);
});

test("三面随机隐藏一面，二面只保留相邻两面", () => {
    const three = buildSixStickerQuestion(MANY_CASES, {
        visibleFaces: 3,
        random: () => 0.42,
    });
    assert.equal(new Set(three.faceOrder).size, 3);

    const two = buildSixStickerQuestion(MANY_CASES, {
        visibleFaces: 2,
        random: () => 0.67,
    });
    const order = [2, 1, 5, 4];
    const first = order.indexOf(two.faceOrder[0]);
    const second = order.indexOf(two.faceOrder[1]);
    assert.equal(Math.abs(first - second) === 1 || Math.abs(first - second) === 3, true);
});

test("平面图使用中心 3×3 顶面并只绘制可见侧面外圈", () => {
    for (const visibleFaces of [4, 3, 2]) {
        const question = buildSixStickerQuestion(MANY_CASES, {
            visibleFaces,
            random: () => 0.3,
        });
        const svg = pllObservationSVG(question, 220);
        assert.equal((svg.match(/data-observation-face=/g) || []).length, visibleFaces);
        assert.equal((svg.match(/class="pllSticker"/g) || []).length, visibleFaces * 3);
        assert.equal((svg.match(/class="pllCoreSticker"/g) || []).length, 9);
        assert.equal((svg.match(/<polygon class="pllSticker"/g) || []).length, visibleFaces * 3);
        assert.match(svg, /width="220" height="220"/);
    }
});

test("四面题中心九格黄色，外圈红橙蓝绿各三格", () => {
    const question = buildSixStickerQuestion(MANY_CASES, {
        visibleFaces: 4,
        random: () => 0.3,
    });
    const cells = pllObservationCells(question.facelets, question.faceOrder)
        .flatMap((face) => face.cells);
    const counts = Object.fromEntries(
        ["r", "f", "b", "l"].map((color) => [color, cells.filter((cell) => cell === color).length])
    );
    assert.deepEqual(counts, { r: 3, f: 3, b: 3, l: 3 });
    assert.equal(question.facelets.slice(0, 9), "uuuuuuuuu");
});

test("每轮包含全部 21 个 PLL 且不重复", () => {
    const round = createPllRound(ROUND_CASES, { random: () => 0.37 });
    assert.equal(round.length, 21);
    assert.equal(new Set(round.map(([name]) => name)).size, 21);
    assert.deepEqual(
        new Set(round.map(([name]) => name)),
        new Set(ROUND_CASES.map(([name]) => name))
    );
});

test("一轮正确率按答对数四舍五入", () => {
    assert.equal(roundAccuracy(21, 21), 100);
    assert.equal(roundAccuracy(17, 21), 81);
    assert.equal(roundAccuracy(0, 21), 0);
    assert.equal(roundAccuracy(0, 0), 0);
});
