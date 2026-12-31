// @guard-registry
// 守卫：静态降级图不能假装完整魔方。
// 2–7 阶可按公式生成平面图；其它项目或公式解析失败时返回空串，等 3D 引擎。

import test from "node:test";
import assert from "node:assert/strict";

import { fallbackSVGFor } from "../src/twistyView.js";

test("2–7 阶有公式时仍按公式生成平面图", () => {
    const solved = fallbackSVGFor("3x3x3", "");
    const moved = fallbackSVGFor("3x3x3", "R U");
    assert.match(solved, /^<svg/);
    assert.match(moved, /^<svg/);
    assert.notEqual(moved, solved, "3x3 降级图没有反映公式");
});

test("非 2–7 阶有公式时不退回完整魔方", () => {
    for (const puzzle of ["skewb", "pyraminx", "square1", "megaminx", "clock"]) {
        assert.equal(fallbackSVGFor(puzzle, "R U"), "", `${puzzle} 带公式时不应生成静态图`);
    }
});

test("FTO 降级平面图按切片和宽层绘制", () => {
    const solved = fallbackSVGFor("fto", "");
    const moved = fallbackSVGFor("fto", "u 2U'");
    assert.match(solved, /data-layout="fto-net"/);
    assert.match(moved, /data-layout="fto-net"/);
    assert.notEqual(moved, solved, "FTO 降级图没有反映宽层和切片");
    assert.equal(fallbackSVGFor("fto", "Uw"), "", "社区 Uw 写法不应画出假状态");
});

test("无公式时完整网图仍可作为复原态", () => {
    const svg = fallbackSVGFor("skewb", "");
    assert.match(svg, /^<svg/);
    assert.match(svg, /#35b86b/, "复原态网图应保留六面配色");
});
