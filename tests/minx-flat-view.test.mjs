import test from "node:test";
import assert from "node:assert/strict";

import { megaminxScrambleSVG } from "../src/minxFlatView.js";
import { invertAlg } from "../src/scramble/wca/notation.js";

const SCRAMBLE = [
    "R++ D-- R++ D-- R++ D-- R++ D-- R++ D-- U",
    "R++ D++ R++ D++ R++ D++ R++ D++ R++ D++ U'",
    "R-- D-- R-- D-- R-- D-- R-- D-- R-- D-- U",
].join("\n");

// 测试专用 12 色探针（仅本测试使用，与 WCA 网格配色无关）。
const NORMALS_COLOUR_PROBE = Array.from({ length: 12 }, (_, i) =>
    `#${(i + 1).toString(16).padStart(6, "0")}`);


// 往返动作的浮点误差 ~1e-15 会个别坐标压在 1e-12 吸附格的舍入边界上，
// 显示层比较统一按 1e-6 规范化。
function canonical(svg) {
    return svg.replace(/-?\d+\.\d+/g, (m) => Number(m).toFixed(6));
}

test("复原态 Megaminx 展开图有十二个面、132 张贴纸", () => {
    const svg = megaminxScrambleSVG("", 220);
    assert.match(svg, /data-layout="megaminx-net"/);
    assert.equal((svg.match(/<polygon /g) || []).length, 132);
    assert.equal((svg.match(/data-face="/g) || []).length, 12);
});

test("颜色总量守恒：每种颜色始终 11 张贴纸", () => {
    const probe = Array.from({ length: 12 }, (_, i) =>
        `#${(i + 1).toString(16).padStart(6, "0")}`);
    const svg = megaminxScrambleSVG(SCRAMBLE, 220, { colours: probe });
    for (const colour of probe) {
        const count = (svg.match(new RegExp(`fill="${colour}"`, "g")) || []).length;
        assert.equal(count, 11, `${colour} 贴纸数量 ${count} ≠ 11`);
    }
});

test("中心贴纸固定：任意打乱后每面中心仍为本面色", () => {
    // 测试专用 12 色覆盖（face index → 唯一颜色），验证中心贴纸不随动作移动。
    const testColours = NORMALS_COLOUR_PROBE;
    const svg = megaminxScrambleSVG(SCRAMBLE, 220, { colours: testColours });
    const groups = svg.split(/<g data-face=/).slice(1);
    assert.equal(groups.length, 12);
    for (const group of groups) {
        const face = Number(group.match(/^"(\d+)"/)[1]);
        // 每面唯一的一张 5 顶点多边形 = 中心贴纸。
        const pentagons = group.match(/<polygon[^>]*\/>/g)
            .filter((p) => (p.match(/points="([^"]+)"/)[1].split(" ").length === 5));
        assert.equal(pentagons.length, 1, `面 ${face} 的中心贴纸数量异常`);
        const centreColour = pentagons[0].match(/fill="([^"]+)"/)[1];
        assert.equal(centreColour, testColours[face], `面 ${face} 的中心贴纸被移走`);
    }
});

test("R++ 转五次回到复原态", () => {
    const solved = canonical(megaminxScrambleSVG("", 220));
    assert.equal(canonical(megaminxScrambleSVG("R++ R++ R++ R++ R++", 220)), solved);
});

test("动作与逆动作抵消", () => {
    const solved = canonical(megaminxScrambleSVG("", 220));
    for (const alg of ["R++ R--", "D-- D++", "U U'", SCRAMBLE + " " + invertAlg(SCRAMBLE, "minx")]) {
        assert.equal(canonical(megaminxScrambleSVG(alg, 220)), solved, `${alg} 未抵消`);
    }
});

test("R++ 使相邻面的棱条变色", () => {
    // R 的帽层包含相邻面的棱条：R++ 后非 R 面上应出现外来的中心色。
    const solvedGroups = canonical(megaminxScrambleSVG("", 220)).split(/<g data-face=/).slice(1);
    const scrambledGroups = canonical(megaminxScrambleSVG("R++", 220)).split(/<g data-face=/).slice(1);
    let changed = 0;
    for (let i = 0; i < 12; i++) {
        if (solvedGroups[i] !== scrambledGroups[i]) changed += 1;
    }
    // R 本面 + 5 个相邻面共 6 个面发生变化。
    assert.equal(changed, 6);
});

test("尺寸参数控制 SVG 宽高，比例 5:4", () => {
    const svg = megaminxScrambleSVG("", 300);
    assert.match(svg, /width="300"/);
    assert.match(svg, /height="240"/);
});

test("所有贴纸坐标都落在 viewBox 内，五列四面不被裁切", () => {
    for (const alg of ["", SCRAMBLE]) {
        const svg = megaminxScrambleSVG(alg, 220);
        const viewBox = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
        assert.ok(viewBox, "缺少 viewBox");
        const [, width, height] = viewBox.map(Number);
        const points = [...svg.matchAll(/points="([^"]+)"/g)]
            .flatMap((match) => match[1].trim().split(/\s+/).map((pair) => pair.split(",").map(Number)));
        assert.ok(points.length > 132 * 4, "贴纸顶点数量异常");
        for (const [x, y] of points) {
            assert.ok(x >= 0 && x <= width, `x=${x} 超出 viewBox 宽 ${width}`);
            assert.ok(y >= 0 && y <= height, `y=${y} 超出 viewBox 高 ${height}`);
        }
    }
});

test("无法解析的记法抛错", () => {
    assert.throws(() => megaminxScrambleSVG("R+ X", 220));
});
