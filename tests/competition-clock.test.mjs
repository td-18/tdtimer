import test from "node:test";
import assert from "node:assert/strict";

import { competitionClockClassName } from "../src/competition.js";

test("模拟比赛：计时器 class 始终保留 competition-clock 基类", () => {
    assert.equal(competitionClockClassName(), "competition-clock");
    assert.equal(competitionClockClassName(""), "competition-clock");
    assert.equal(competitionClockClassName("observe"), "competition-clock observe");
    assert.equal(competitionClockClassName("ready"), "competition-clock ready");
    assert.equal(competitionClockClassName("go"), "competition-clock go");
});
