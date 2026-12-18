import test from "node:test";
import assert from "node:assert/strict";
import {
    dailySummary,
    dispersionStats,
    formatRate,
    formatSeconds,
    recentMean,
    seriesPoints,
    summarizeRecords,
    timeHistogram,
    validEffectiveTimes,
} from "../src/stats.js";
import { formatRecordDate } from "../src/records.js";

test("次数与罚时占比", () => {
    const summary = summarizeRecords([
        { time: 10000 },
        { time: 11000, penalty: "+2" },
        { time: 12000, penalty: "DNF" },
        { time: null },
    ]);
    assert.equal(summary.total, 4);
    assert.equal(summary.valid, 2);
    assert.equal(summary.dnf, 1);
    assert.equal(summary.plus2, 1);
    assert.equal(summary.invalid, 1);
    assert.equal(summary.dnfRate, 1 / 3);
    assert.equal(summary.plus2Rate, 1 / 3);
    assert.equal(formatRate(summary.dnfRate), "33%");
    assert.equal(formatSeconds(12345), "12.35");
});

test("近窗均值跳过 DNF", () => {
    const rows = [
        { time: 10000 },
        { time: 0, penalty: "DNF" },
        { time: 12000 },
        { time: 14000 },
    ];
    assert.equal(recentMean(rows, 3), (10000 + 12000) / 2);
    assert.equal(recentMean(rows, 2), 10000);
    assert.equal(recentMean([], 12), null);
    assert.equal(recentMean(rows, 0), null);
});

test("折线点从旧到新，DNF 为断点", () => {
    const points = seriesPoints([
        { time: 9000 },
        { time: 0, penalty: "DNF" },
        { time: 11000 },
    ]);
    assert.deepEqual(points, [
        { index: 1, ms: 11000 },
        { index: 2, ms: null },
        { index: 3, ms: 9000 },
    ]);
});

test("按日汇总取最近若干天", () => {
    const rows = [
        { time: 10000, date: "2026-12-18T10:00:00" },
        { time: 9000, date: "2026/12/18 12:00:00" },
        { time: 0, penalty: "DNF", date: "2026-12-17T09:00:00" },
        { time: 8000, date: "not-a-date" },
    ];
    const days = dailySummary(rows, { limit: 7 });
    assert.equal(days[0].day, "2026-12-18");
    assert.equal(days[0].count, 2);
    assert.equal(days[0].bestMs, 9000);
    assert.equal(days[1].day, "2026-12-17");
    assert.equal(days[1].dnf, 1);
    assert.equal(days.at(-1).day, "unknown");
    assert.equal(days.at(-1).count, 1);
});

test("近窗标准差与最佳最差跳过 DNF", () => {
    const rows = [
        { time: 10000 },
        { time: 0, penalty: "DNF" },
        { time: 12000 },
        { time: 14000 },
    ];
    assert.deepEqual(validEffectiveTimes(rows, 3), [10000, 12000]);
    const stats = dispersionStats(rows, 3);
    assert.equal(stats.count, 2);
    assert.equal(stats.mean, 11000);
    assert.equal(stats.bestMs, 10000);
    assert.equal(stats.worstMs, 12000);
    assert.equal(stats.stdDev, 1000);
    assert.equal(dispersionStats([{ time: 9000 }], 12).stdDev, null);
});

test("近 100 把有效成绩直方图", () => {
    const rows = [
        { time: 10000 },
        { time: 0, penalty: "DNF" },
        { time: 20000 },
        { time: 15000 },
        { time: 12000 },
    ];
    const hist = timeHistogram(rows, { limit: 100, bins: 4 });
    assert.equal(hist.count, 4);
    assert.equal(hist.minMs, 10000);
    assert.equal(hist.maxMs, 20000);
    assert.equal(hist.bins.length, 4);
    assert.equal(hist.bins.reduce((sum, bin) => sum + bin.count, 0), 4);
    assert.equal(timeHistogram([], { limit: 100 }).count, 0);
});

test("formatRecordDate：ISO 转本地，旧文案原样", () => {
    assert.equal(formatRecordDate("2026/12/18 14:00:00"), "2026/12/18 14:00:00");
    assert.equal(formatRecordDate(""), "");
    const iso = "2026-12-18T06:00:00.000Z";
    const formatted = formatRecordDate(iso);
    assert.notEqual(formatted, iso);
    assert.match(formatted, /2026/);
});
