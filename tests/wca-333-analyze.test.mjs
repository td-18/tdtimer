import assert from "node:assert/strict";
import test from "node:test";
import { analyzeThreeByThree, compareAnalyzeReports } from "../src/scramble/wca/puzzles/333/analyze.js";

const EXPECTED = {
    twistSlice: { states: 1082565, max: 9 },
    flipSlice: { states: 1013760, max: 9 },
    cpermSperm: { states: 967680, max: 14 },
    epermSperm: { states: 967680, max: 12 },
};

test("坐标级统计覆盖全部状态且深度与引擎一致", async () => {
    const report = await analyzeThreeByThree();
    assert.equal(report.schema, "tdtimer.333.analyze.v1");
    assert.equal(report.tables.length, 4);
    let total = 0;
    for (const row of report.tables) {
        const expected = EXPECTED[row.key];
        assert.ok(expected, "未知表: " + row.key);
        assert.equal(row.states, expected.states);
        assert.equal(row.max, expected.max);
        assert.equal(row.covered, expected.states);
        assert.equal(row.coverage, 100);
        const sum = row.histogram.reduce((acc, [, count]) => acc + count, 0);
        assert.equal(sum, row.states, row.key + " 直方图计数和应等于状态数");
        assert.equal(row.histogram[0][0], 0);
        assert.equal(row.histogram[0][1], 1, "深度 0 只应有复原态");
        total += row.states;
    }
    assert.equal(total, 4031685);
    assert.equal(report.summary.totalStates, 4031685);
    assert.equal(report.summary.coverage, 100);
    assert.equal(report.summary.maxDepth, 14);
    assert.ok(report.buildMs > 0);
});

test("统计结果可复现", async () => {
    const a = await analyzeThreeByThree();
    const b = await analyzeThreeByThree();
    assert.deepEqual(a.tables.map((row) => row.histogram), b.tables.map((row) => row.histogram));
});

test("与原生报告对照能识别一致与差异", async () => {
    const report = await analyzeThreeByThree();
    const same = compareAnalyzeReports(report, { tables: report.tables });
    assert.equal(same.match, true);
    const tampered = report.tables.map((row) => (row.key === "flipSlice"
        ? { ...row, max: row.max + 1, histogram: row.histogram.map(([d, c]) => [d, c]) }
        : row));
    const diff = compareAnalyzeReports(report, { tables: tampered });
    assert.equal(diff.match, false);
    const row = diff.rows.find((item) => item.name === "flip x slice (phase1)");
    assert.equal(row.status, "diff");
});
