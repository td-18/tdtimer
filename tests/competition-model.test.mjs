import test from "node:test";
import assert from "node:assert/strict";

import {
    COMPETITION_ATTEMPTS,
    COMPETITION_PUZZLES,
    FORMAT_AO5,
    FORMAT_BO1,
    FORMAT_BO3,
    FORMAT_MO3,
    UNIT_MBF,
    UNIT_MOVES,
    UNIT_TIME,
    calcCompetitionAverage,
    clampCompetitionMbfCubes,
    competitionAttemptCount,
    competitionFormatFor,
    competitionHasInspection,
    competitionHighlights,
    competitionHistoryKey,
    competitionMbfIsDnf,
    competitionMbfPoints,
    competitionMbfTimeLimitMs,
    competitionPenalty,
    competitionUnitFor,
    compareCompetitionAttempts,
    effectiveAttemptMs,
    formatCompetitionAttempt,
    formatCompetitionResult,
    formatCompetitionTime,
    normalizeCompetitionHistory,
    parseCompetitionMoves,
    parseCompetitionSolved,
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
    assert.equal(calcCompetitionAverage(attempts, FORMAT_AO5), 12000);
    assert.equal(calcCompetitionAverage(attempts.slice(0, 4), FORMAT_AO5), null);
});

test("模拟比赛：ao5 允许一个 DNF 并把它当最慢剔除", () => {
    const attempts = [
        { time: 10000, penalty: "" },
        { time: 11000, penalty: "" },
        { time: 12000, penalty: "" },
        { time: 13000, penalty: "" },
        { time: 0, penalty: "DNF" },
    ];
    assert.equal(calcCompetitionAverage(attempts, FORMAT_AO5), 12000);
});

test("模拟比赛：两个 DNF 时平均无效", () => {
    const attempts = [
        { time: 10000, penalty: "" },
        { time: 0, penalty: "DNF" },
        { time: 12000, penalty: "" },
        { time: 0, penalty: "DNF" },
        { time: 14000, penalty: "" },
    ];
    assert.equal(calcCompetitionAverage(attempts, FORMAT_AO5), null);
});

test("模拟比赛：最快与最慢下标用于括号显示", () => {
    const attempts = [12000, 10000, 14000, 11000, 13000].map((time) => ({ time, penalty: "" }));
    assert.deepEqual(competitionHighlights(attempts, FORMAT_AO5), { bestIndex: 1, worstIndex: 2 });
    const equal = Array.from({ length: 5 }, () => ({ time: 10000, penalty: "" }));
    assert.deepEqual(competitionHighlights(equal, FORMAT_AO5), { bestIndex: 0, worstIndex: 4 });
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
    assert.deepEqual(competitionHighlights(round.attempts, FORMAT_AO5), { bestIndex: 1, worstIndex: 4 });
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

test("模拟比赛：可选项目覆盖全 WCA 含多盲与 FTO", () => {
    const eventIds = COMPETITION_PUZZLES.map((puzzle) => puzzle.eventId);
    assert.ok(eventIds.includes("333"));
    assert.ok(eventIds.includes("333fm"));
    assert.ok(eventIds.includes("333mbf"));
    assert.ok(eventIds.includes("777"));
    assert.ok(eventIds.includes("fto"));
    assert.equal(COMPETITION_PUZZLES.length, 18);
    assert.equal(competitionFormatFor("fto"), FORMAT_AO5);
});

test("模拟比赛：按项目返回赛制、次数、单位与观察规则", () => {
    assert.equal(competitionFormatFor("333"), FORMAT_AO5);
    assert.equal(competitionFormatFor("666"), FORMAT_MO3);
    assert.equal(competitionFormatFor("333bf"), FORMAT_BO3);
    assert.equal(competitionFormatFor("333fm"), FORMAT_MO3);
    assert.equal(competitionFormatFor("333mbf"), FORMAT_BO1);
    assert.equal(competitionAttemptCount(FORMAT_AO5), 5);
    assert.equal(competitionAttemptCount(FORMAT_MO3), 3);
    assert.equal(competitionAttemptCount(FORMAT_BO1), 1);
    assert.equal(competitionUnitFor("333fm"), UNIT_MOVES);
    assert.equal(competitionUnitFor("333mbf"), UNIT_MBF);
    assert.equal(competitionUnitFor("333"), UNIT_TIME);
    assert.equal(competitionHasInspection("333"), true);
    assert.equal(competitionHasInspection("333bf"), false);
    assert.equal(competitionHasInspection("333mbf"), false);
    assert.equal(competitionHasInspection("333fm"), false);
    assert.equal(competitionHistoryKey("3x3x3"), "td_competition_3x3x3");
    assert.equal(competitionHistoryKey("333fm"), "td_competition_333fm");
    assert.equal(competitionHistoryKey("333mbf"), "td_competition_333mbf");
});

test("模拟比赛：mo3 与 bo3 结果计算", () => {
    const mo3 = [10000, 12000, 14000].map((time) => ({ time, penalty: "" }));
    assert.equal(calcCompetitionAverage(mo3, FORMAT_MO3), 12000);
    assert.equal(calcCompetitionAverage([
        { time: 10000, penalty: "" },
        { time: 0, penalty: "DNF" },
        { time: 14000, penalty: "" },
    ], FORMAT_MO3), null);

    const bo3 = [
        { time: 45000, penalty: "" },
        { time: 40000, penalty: "" },
        { time: 0, penalty: "DNF" },
    ];
    assert.equal(calcCompetitionAverage(bo3, FORMAT_BO3), 40000);
    assert.equal(calcCompetitionAverage([
        { time: 0, penalty: "DNF" },
        { time: 0, penalty: "DNF" },
        { time: 0, penalty: "DNF" },
    ], FORMAT_BO3), null);
    assert.deepEqual(competitionHighlights(mo3, FORMAT_MO3), { bestIndex: -1, worstIndex: -1 });
});

test("模拟比赛：FMC 步数解析与 mo3", () => {
    assert.equal(parseCompetitionMoves("28"), 28);
    assert.equal(parseCompetitionMoves("0"), null);
    assert.equal(parseCompetitionMoves("81"), null);
    assert.equal(parseCompetitionMoves("12.5"), null);

    const attempts = [
        { moves: 28, penalty: "" },
        { moves: 30, penalty: "" },
        { moves: 32, penalty: "" },
    ];
    assert.equal(calcCompetitionAverage(attempts, FORMAT_MO3), 30);
    assert.equal(formatCompetitionAttempt(attempts[0], UNIT_MOVES), "28");
    assert.equal(formatCompetitionResult(30, UNIT_MOVES), "30");
    assert.equal(formatCompetitionResult(29.666666, UNIT_MOVES), "29.67");

    const [round] = normalizeCompetitionHistory([{
        mode: "offline",
        eventId: "333fm",
        format: FORMAT_MO3,
        unit: UNIT_MOVES,
        attempts,
    }]);
    assert.equal(round.average, 30);
    assert.equal(round.unit, UNIT_MOVES);
    assert.equal(round.attempts.length, 3);
});

test("模拟比赛：多盲颗数、时限、计分与显示", () => {
    assert.equal(clampCompetitionMbfCubes(1), 2);
    assert.equal(clampCompetitionMbfCubes(100), 66);
    assert.equal(clampCompetitionMbfCubes(3), 3);
    assert.equal(competitionMbfTimeLimitMs(2), 20 * 60 * 1000);
    assert.equal(competitionMbfTimeLimitMs(8), 60 * 60 * 1000);
    assert.equal(competitionMbfPoints(2, 3), 1);
    assert.equal(competitionMbfPoints(3, 3), 3);
    assert.equal(competitionMbfPoints(1, 3), -1);

    assert.equal(parseCompetitionSolved("2", 3), 2);
    assert.equal(parseCompetitionSolved("4", 3), null);
    assert.equal(parseCompetitionSolved("-1", 3), null);

    const ok = { time: 123450, solved: 2, attempted: 3, penalty: "" };
    const low = { time: 90000, solved: 1, attempted: 3, penalty: "" };
    const slow = { time: 200000, solved: 2, attempted: 3, penalty: "" };
    assert.equal(competitionMbfIsDnf(ok), false);
    assert.equal(competitionMbfIsDnf(low), true);
    assert.equal(formatCompetitionAttempt(ok, UNIT_MBF), "2/3 2:03.45");
    assert.equal(formatCompetitionAttempt(low, UNIT_MBF), "DNF");
    assert.ok(compareCompetitionAttempts(ok, slow) < 0);
    assert.ok(compareCompetitionAttempts(ok, low) < 0);

    const overtime = {
        time: competitionMbfTimeLimitMs(2) + 1,
        solved: 2,
        attempted: 2,
        penalty: "",
    };
    assert.equal(competitionMbfIsDnf(overtime), true);

    assert.deepEqual(calcCompetitionAverage([ok], FORMAT_BO1), ok);
    assert.equal(calcCompetitionAverage([low], FORMAT_BO1), null);
    assert.equal(formatCompetitionResult(ok, UNIT_MBF), "2/3 2:03.45");

    const [round] = normalizeCompetitionHistory([{
        mode: "offline",
        eventId: "333mbf",
        format: FORMAT_BO1,
        unit: UNIT_MBF,
        attempts: [ok],
    }]);
    assert.equal(round.unit, UNIT_MBF);
    assert.equal(round.format, FORMAT_BO1);
    assert.deepEqual(round.average, ok);
    assert.equal(formatCompetitionAttempt(round.attempts[0], UNIT_MBF), "2/3 2:03.45");
});
