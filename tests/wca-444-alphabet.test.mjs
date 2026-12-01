import test from "node:test";
import assert from "node:assert/strict";

import {
    MOVE_NAMES,
    moveNamesFingerprint,
} from "../src/scramble/wca/puzzles/444/alphabet.js";

test("4x4 字母表：动作顺序固定且 FNV-1a 指纹支持完整性校验", () => {
    assert.equal(MOVE_NAMES.length, 36);
    assert.equal(MOVE_NAMES[0], "U");
    assert.equal(MOVE_NAMES[18], "Uw");
    assert.equal(moveNamesFingerprint(), "e31003fd");
    assert.notEqual(moveNamesFingerprint(["U"]), moveNamesFingerprint());
});
