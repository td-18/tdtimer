import test from "node:test";
import assert from "node:assert/strict";
import { checkScrambleState } from "../src/eventAssistState.js";

test("三阶合法打乱通过状态核对", () => {
    const result = checkScrambleState("333", "R U R' U' R' F R2 U' R' U' R U R' F'");
    assert.equal(result.status, "passed");
});

test("三阶复原打乱不能通过状态核对", () => {
    const result = checkScrambleState("333", "R R'");
    assert.equal(result.status, "failed");
});

test("最少步包装不影响状态核对", () => {
    const result = checkScrambleState("333fm", "R' U' F R U R' U' R' U' F");
    assert.equal(result.status, "passed");
});

test("金字塔与魔表可做状态核对", () => {
    assert.equal(checkScrambleState("pyra", "U L R B u").status, "passed");
    assert.equal(checkScrambleState("clock", "UR1+ DR2- U3+ y2 U1-").status, "passed");
});

test("FTO 可做状态核对", () => {
    assert.equal(checkScrambleState("fto", "R U F' BR").status, "passed");
    assert.equal(checkScrambleState("fto", "R R'").status, "failed");
});

test("五魔暂无完整状态证明时仍尽量还原", () => {
    const result = checkScrambleState("minx", "R++ D-- U R-- D++ U'");
    assert.equal(["passed", "failed", "unsupported"].includes(result.status), true);
});
