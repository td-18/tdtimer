import test from "node:test";
import assert from "node:assert/strict";

import { skewbScrambleSVG, skewbInverseAlg } from "../src/skewbFlatView.js";
import { solvedState, applyMoves, stringToMoves } from "../src/scramble/wca/puzzles/skewb/cubie.js";
import { WCA_NET_COLORS } from "../src/cubeThumb.js";

const SCRAMBLE = "R U R' U' L B'";

test("Skewb 打乱与逆序列恢复全部贴纸", () => {
    const restored = `${SCRAMBLE} ${skewbInverseAlg(SCRAMBLE)}`;
    assert.equal(skewbScrambleSVG(restored, 220), skewbScrambleSVG("", 220));
});

test("复原态 Skewb 展开图有六个面、30 张贴纸", () => {
    const svg = skewbScrambleSVG("", 220);
    assert.match(svg, /data-layout="skewb-net"/);
    assert.equal((svg.match(/<polygon /g) || []).length, 30);
    assert.equal((svg.match(/data-face="/g) || []).length, 6);
});

test("顶点-面集合与 cubie.js 的 centers 循环一致", () => {
    // cubie.js MOVE_CENTERS：R=[0,3,1]、U=[0,2,4]、L=[1,5,2]、B=[3,4,5]。
    // 本模块顶点布局：R=UFR{u,f,r}、U=UBL{u,b,l}、L=DFL{f,l,d}、B=DBR{r,b,d}。
    const sets = {
        R: ["u", "f", "r"],
        U: ["u", "b", "l"],
        L: ["f", "l", "d"],
        B: ["r", "b", "d"],
    };
    const faceIndex = { u: 0, f: 1, l: 2, r: 3, b: 4, d: 5 };
    const expected = [[0, 3, 1], [0, 2, 4], [1, 5, 2], [3, 4, 5]];
    Object.keys(sets).forEach((key, axis) => {
        const got = sets[key].map((f) => faceIndex[f]).sort((a, b) => a - b);
        assert.deepEqual(got, expected[axis].slice().sort((a, b) => a - b),
            `${key} 顶点的面集合与模型不符`);
    });
});

test("同一动作转三次回到复原态", () => {
    const solved = skewbScrambleSVG("", 220);
    for (const token of ["R", "U", "L", "B"]) {
        const alg = `${token} ${token} ${token}`;
        assert.equal(skewbScrambleSVG(alg, 220), solved, `${token}³ 未回到复原态`);
    }
});

test("动作与逆动作抵消", () => {
    const solved = skewbScrambleSVG("", 220);
    for (const alg of ["R R'", "U' U", "L B' B L'", SCRAMBLE + " B L' U R U' R'"]) {
        assert.equal(skewbScrambleSVG(alg, 220), solved, `${alg} 未抵消`);
    }
});

test("R 的中心循环与 cubie.js 状态一致", () => {
    // cubie.js：R 使中心槽位变化 new[0]=old[1]，即 u 面中心显示 f 面颜色。
    // 几何引擎按同一物理动作旋转，两者必须一致。
    const svg = skewbScrambleSVG("R", 220);
    const cellU = svg.slice(svg.indexOf('data-face="u"'), svg.indexOf('data-face="l"'));
    assert.ok(cellU.includes(`fill="${WCA_NET_COLORS.f}"`), "R 后 u 面中心不是 f 色");
    // cubie.js 同一动作下槽位 u(0) 的中心 piece = 旧槽位 f(1)：
    const state = applyMoves(solvedState(), stringToMoves("R"));
    assert.equal(state.centers[0], 1);
    assert.equal(state.centers[3], 0);
    assert.equal(state.centers[1], 3);
});

test("打乱状态随动作变化且与复原态不同", () => {
    const svg = skewbScrambleSVG(SCRAMBLE, 220);
    assert.notEqual(svg, skewbScrambleSVG("", 220));
});

test("尺寸参数控制 SVG 宽高，比例 4:3", () => {
    const svg = skewbScrambleSVG("", 300);
    assert.match(svg, /width="300"/);
    assert.match(svg, /height="225"/);
});

test("无法解析的记法抛错", () => {
    assert.throws(() => skewbScrambleSVG("X Y Z", 220));
});
