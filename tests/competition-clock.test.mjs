import test from "node:test";
import assert from "node:assert/strict";

import {
    competitionClockClassName,
    isCompetitionRoundActive,
} from "../src/competition.js";

test("模拟比赛：计时器 class 始终保留 competition-clock 基类", () => {
    assert.equal(competitionClockClassName(), "competition-clock");
    assert.equal(competitionClockClassName(""), "competition-clock");
    assert.equal(competitionClockClassName("observe"), "competition-clock observe");
    assert.equal(competitionClockClassName("ready"), "competition-clock ready");
    assert.equal(competitionClockClassName("go"), "competition-clock go");
});

test("模拟比赛：进行中阶段退出需二次确认，设置页与完成后不需", () => {
    assert.equal(isCompetitionRoundActive("setup"), false);
    assert.equal(isCompetitionRoundActive("finished"), false);
    for (const phase of ["loading", "scramble", "inspect", "running", "manual", "result", "error"]) {
        assert.equal(isCompetitionRoundActive(phase), true, phase);
    }
});
