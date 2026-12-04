import test from "node:test";
import assert from "node:assert/strict";

import { getPuzzleNotice } from "../src/ui.js";

test("项目提示：四阶显示个人计时用途限制", () => {
    assert.equal(
        getPuzzleNotice({ key: "4x4x4", eventId: "444", local: "444" }),
        "四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。"
    );
});

test("项目提示：其他项目不显示四阶限制", () => {
    assert.equal(getPuzzleNotice({ key: "3x3x3", eventId: "333" }), "");
});
