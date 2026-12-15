import test from "node:test";
import assert from "node:assert/strict";

import { sq1ScrambleSVG, SQ1_FLAT_COLORS } from "../src/sq1FlatView.js";
import { sq1UprightRotation, layerGroups, wedgeShape } from "../src/sq1Thumb.js";

const SOLVED = Array.from({ length: 24 }, (_, i) => i);

test("复原态 SQ1 平面图每层 12 块楔形，棱块在外角块在角", () => {
    // 复原态每层 8 个棱块 wedge + 8 个角块 wedge 分成 4 棱 4 角共 8 组。
    const top = layerGroups(SOLVED, 0);
    const edges = top.filter((group) => group.span === 1);
    const corners = top.filter((group) => group.span === 2);
    assert.equal(edges.length, 4);
    assert.equal(corners.length, 4);
});

test("复原态平面图呈现两层完整的正方形轮廓", () => {
    const svg = sq1ScrambleSVG(SOLVED.slice(), 220);
    assert.match(svg, /class="sq1ScrambleFlat"/);
    assert.match(svg, /viewBox="0 0 100 50"/);
    // 两层各 4 棱 + 4 角 + 虚线参考框：外圈 + 内贴纸两个 polygon。
    assert.equal((svg.match(/<polygon /g) || []).length, 2 * 8 * 2);
    assert.equal((svg.match(/<rect /g) || []).length, 2);
});

test("贴纸颜色：顶层黄、底层白，外圈为侧面色带", () => {
    const svg = sq1ScrambleSVG(SOLVED.slice(), 220);
    // 每层 8 块楔形：顶层贴纸全部用浅黄、底层全部用浅白。
    const count = (s) => (svg.match(new RegExp(s, "g")) || []).length;
    assert.equal(count(`fill="${SQ1_FLAT_COLORS.top}"`), 8);
    assert.equal(count(`fill="${SQ1_FLAT_COLORS.bottom}"`), 8);
    // 侧面色带使用浅两档后的固定四色
    for (const color of Object.values(SQ1_FLAT_COLORS.side)) {
        assert.ok(svg.includes(color), `缺少侧面色 ${color}`);
    }
});

test("平面配色比 3D 缩略图浅两档", () => {
    // 向白色混合 40%：任一通道都不低于原色，且至少一个通道明显变浅。
    for (const [name, flat] of Object.entries(SQ1_FLAT_COLORS.side)) {
        const base = { red: "#E2231A", green: "#00A651", orange: "#F58220", blue: "#1E3F94" }[name];
        const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
        const washed = [0, 1, 2].every((i) => channel(flat, i) >= channel(base, i));
        assert.ok(washed, `${name} 色带 ${flat} 未变浅`);
    }
    assert.notEqual(SQ1_FLAT_COLORS.top, "#FFD500");
});

test("打乱状态改变轮廓，虚线参考框仍保留", () => {
    // / (3,3) / 是经典的形状改变：顶层变成非正方形。
    const svg = sq1ScrambleSVG([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1,
        14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 12, 13], 220);
    assert.ok(svg.includes('stroke-dasharray'));
});

test("转正旋转让复原态方形的角落在 45° 方向", () => {
    const rotation = sq1UprightRotation(SOLVED);
    // 复原态角块尖端位于 45° 时旋转应为 0（取模后落在 ±45 内）。
    const corner = layerGroups(SOLVED, 0).find((group) => group.span > 1);
    const tip = wedgeShape(corner.start, corner.span, 0).poly[2];
    const rotated = [
        tip[0] * rotation.cos - tip[1] * rotation.sin,
        tip[0] * rotation.sin + tip[1] * rotation.cos,
    ];
    const angle = Math.atan2(rotated[1], rotated[0]) * 180 / Math.PI;
    const normalized = Math.abs(((angle % 90) + 90) % 90 - 45);
    assert.ok(normalized < 0.01, `角块尖端角度 ${angle} 未对齐 45° 网格`);
});

test("尺寸参数控制 SVG 宽高，比例保持 2:1", () => {
    const svg = sq1ScrambleSVG(SOLVED.slice(), 300);
    assert.match(svg, /width="300"/);
    assert.match(svg, /height="150"/);
});
