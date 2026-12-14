import test from "node:test";
import assert from "node:assert/strict";

import {
    COMPETITION_ATTEMPTS,
    calcCompetitionAverage,
    competitionHighlights,
    competitionPenalty,
    effectiveAttemptMs,
    formatCompetitionAttempt,
    formatCompetitionTime,
    normalizeCompetitionHistory,
    parseCompetitionTime,
} from "../src/competitionModel.js";

test("模拟比赛：时间解析支持秒和分秒格式", () => {
    assert.equal(parseCompetitionTime("12.34"), 12340);
    assert.equal(parseCompetitionTime("1:23.45"), 83450);
    assert.equal(parseCompetitionTime("83.45"), 83450);
    assert.equal(parseCompetitionTime("1:00"), 60000);
    assert.equal(parseCompetitionTime("12.345"), 12345);
});

test("模拟比赛：时间解析拒绝非法输入", () => {
    assert.equal(parseCompetitionTime(""), null);
    assert.equal(parseCompetitionTime("0"), null);
    assert.equal(parseCompetitionTime("1:60.00"), null);
    assert.equal(parseCompetitionTime("abc"), null);
    assert.equal(parseCompetitionTime("-1"), null);
    assert.equal(parseCompetitionTime("1:2:3"), null);
});

test("模拟比赛：时间显示到厘秒，超过一分钟带分钟位", () => {
    assert.equal(formatCompetitionTime(12340), "12.34");
    assert.equal(formatCompetitionTime(83450), "1:23.45");
    assert.equal(formatCompetitionTime(60000), "1:00.00");
    assert.equal(formatCompetitionTime(Infinity), "DNF");
});

test("模拟比赛：ao5 去掉最快和最慢", () => {
    const attempts = [10000, 11000, 12000, 13000, 14000].map((time) => ({ time, penalty: "" }));
    assert.equal(calcCompetitionAverage(attempts), 12000);
    assert.equal(calcCompetitionAverage(attempts.slice(0, 4)), null);
});

test("模拟比赛：ao5 允许一个 DNF 并把它当最慢剔除", () => {
    const attempts = [
        { time: 10000, penalty: "" },
        { time: 11000, penalty: "" },
        { time: 12000, penalty: "" },
        { time: 13000, penalty: "" },
        { time: 0, penalty: "DNF" },
    ];
    assert.equal(calcCompetitionAverage(attempts), 12000);
});

test("模拟比赛：两个 DNF 时平均无效", () => {
    const attempts = [
        { time: 10000, penalty: "" },
        { time: 0, penalty: "DNF" },
        { time: 12000, penalty: "" },
        { time: 0, penalty: "DNF" },
        { time: 14000, penalty: "" },
    ];
    assert.equal(calcCompetitionAverage(attempts), null);
});

test("模拟比赛：最快与最慢下标用于括号显示", () => {
    const attempts = [12000, 10000, 14000, 11000, 13000].map((time) => ({ time, penalty: "" }));
    assert.deepEqual(competitionHighlights(attempts), { bestIndex: 1, worstIndex: 2 });
    const equal = Array.from({ length: 5 }, () => ({ time: 10000, penalty: "" }));
    assert.deepEqual(competitionHighlights(equal), { bestIndex: 0, worstIndex: 4 });
});

test("模拟比赛：+2 参与格式化和平均计算", () => {
    const attempt = { time: 10000, penalty: "+2" };
    assert.equal(formatCompetitionAttempt(attempt), "10.00 + 2 = 12.00");
    assert.equal(effectiveAttemptMs(attempt), 12000);
});

test("WCA A7b4：独立罚时累计，DNF 优先，重载后按最终时间排名和计算", () => {
    const penalty = competitionPenalty("+2", "+2");
    assert.equal(penalty, "+4");
    assert.equal(competitionPenalty("+2", "+4"), "+6");
    assert.equal(competitionPenalty("+2", "DNF"), "DNF");
    assert.equal(competitionPenalty("DNF", "+2"), "DNF");
    assert.equal(competitionPenalty("+2", ""), "+2");
    const attempts = [17650, 18000, 20000, 22000, 24000].map(time => ({ time, penalty: "" }));
    attempts[0].penalty = penalty;
    const [round] = normalizeCompetitionHistory([{ mode: "offline", attempts }]);
    assert.deepEqual(round.attempts, attempts);
    assert.equal(formatCompetitionAttempt(round.attempts[0]), "17.65 + 4 = 21.65");
    assert.deepEqual(competitionHighlights(round.attempts), { bestIndex: 1, worstIndex: 4 });
    assert.equal(round.average, (20000 + 21650 + 22000) / 3);
});

test("模拟比赛：历史只保留结构完整的 5 次轮次并重算平均", () => {
    const history = normalizeCompetitionHistory([
        {
            date: "2026-12-11",
            mode: "online",
            attempts: [
                { time: 10000, penalty: "" },
                { time: 11000, penalty: "" },
                { time: 12000, penalty: "" },
                { time: 13000, penalty: "" },
                { time: 0, penalty: "DNF" },
            ],
            average: 1,
        },
        { mode: "offline", attempts: [{ time: 1000, penalty: "" }] },
        { mode: "unknown", attempts: [] },
    ]);

    assert.equal(history.length, 1);
    assert.equal(history[0].mode, "online");
    assert.equal(history[0].average, 12000);
    assert.equal(history[0].attempts.length, COMPETITION_ATTEMPTS);
});
