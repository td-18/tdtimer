import test from "node:test";
import assert from "node:assert/strict";

import { pyraminxScrambleSVG } from "../src/pyraFlatView.js";
import {
    solvedState,
    applyMoves,
    stringToMoves,
    movesToString,
    invertMoves,
} from "../src/scramble/wca/puzzles/pyra/cubie.js";
import { WCA_NET_COLORS } from "../src/cubeThumb.js";

const SCRAMBLE = "L U R' u' l B";
const GREEN = WCA_NET_COLORS.f; // 面 0（顶点 U 对面）的绿色
const BLUE = WCA_NET_COLORS.b;  // 面 3（顶点 B 对面）的蓝色
const YELLOW = WCA_NET_COLORS.d;

function faceGroup(svg, face) {
    const start = svg.indexOf(`<g data-face="${face}"`);
    const end = svg.indexOf("</g>", start);
    return svg.slice(start, end);
}

test("复原态 Pyraminx 展开图有四个面、36 格", () => {
    const svg = pyraminxScrambleSVG("", 220);
    assert.match(svg, /data-layout="pyraminx-net"/);
    assert.equal((svg.match(/<polygon /g) || []).length, 4 * 9 + 4);
    assert.equal((svg.match(/data-face="/g) || []).length, 4);
});

test("复原态每面同色", () => {
    const svg = pyraminxScrambleSVG("", 220);
    for (const face of [0, 1, 2, 3]) {
        const group = faceGroup(svg, face);
        const colour = [GREEN, YELLOW, WCA_NET_COLORS.r, BLUE][face];
        assert.ok(group.includes(`fill="${colour}"`), `面 ${face} 缺少本色`);
        // 除描边外不出现其他颜色
        const other = [GREEN, YELLOW, WCA_NET_COLORS.r, BLUE]
            .filter((c) => c !== colour)
            .some((c) => group.includes(`fill="${c}"`));
        assert.ok(!other, `面 ${face} 混入其他颜色`);
    }
});

test("同一面转三次回到复原态", () => {
    const solved = pyraminxScrambleSVG("", 220);
    for (const token of ["U", "L", "R", "B"]) {
        assert.equal(pyraminxScrambleSVG(`${token} ${token} ${token}`, 220), solved,
            `${token}³ 未回到复原态`);
    }
});

test("打乱加逆打乱回到复原态", () => {
    const solved = pyraminxScrambleSVG("", 220);
    const inverse = movesToString(invertMoves(stringToMoves(SCRAMBLE)));
    assert.equal(pyraminxScrambleSVG(`${SCRAMBLE} ${inverse}`, 220), solved);
});

test("角尖转动只改变角尖颜色分布", () => {
    // u 之后：面 1（顶点 L 对面，含顶点 U 的角尖格）上顶点 U 的两格由黄变蓝；
    // 面 0（顶点 U 对面）不含顶点 U 的角尖，保持不变。
    const before = faceGroup(pyraminxScrambleSVG("", 220), 1);
    const after = faceGroup(pyraminxScrambleSVG("u", 220), 1);
    assert.ok(before.includes(`fill="${YELLOW}"`));
    assert.ok(after.includes(`fill="${BLUE}"`));
    assert.equal(
        faceGroup(pyraminxScrambleSVG("u", 220), 0),
        faceGroup(pyraminxScrambleSVG("", 220), 0),
    );
});

test("棱块翻转反映在面颜色上", () => {
    // L 循环棱槽 [1,2,5] 并翻转 [2,5]，同时拧转顶点 L 的角尖（在转轴上）：
    // 面 0（顶点 U 对面）上：角尖 L 两格 + 棱 LR + 棱 BL = 4 格蓝色。
    const group = faceGroup(pyraminxScrambleSVG("L", 220), 0);
    const blueCount = (group.match(new RegExp(`fill="${BLUE}"`, "g")) || []).length;
    assert.equal(blueCount, 4, `面 0 应有 4 格蓝色，实际 ${blueCount}`);
});

test("打乱状态与复原态不同", () => {
    assert.notEqual(pyraminxScrambleSVG(SCRAMBLE, 220), pyraminxScrambleSVG("", 220));
});

test("无法解析的记法抛错", () => {
    assert.throws(() => pyraminxScrambleSVG("X Y", 220));
});
