import test from "node:test";
import assert from "node:assert/strict";
import { chartSeries, chartPath } from "../src/recordChart.js";

test("曲线按时间顺序取最近成绩，DNF 断开且 +2 计入有效时间", () => {
    const records = [
        { time: 15000, penalty: "" },
        { time: 0, penalty: "DNF" },
        { time: 10000, penalty: "+2" },
        { time: 9000, penalty: "" },
    ];
    assert.deepEqual(chartSeries(records, 3), [12000, null, 15000]);
    const { points, min, max } = chartPath([12000, null, 15000]);
    assert.equal(min, 12000);
    assert.equal(max, 15000);
    assert.equal(points[1], null);
    assert.equal(points.filter(Boolean).length, 2);
});

test("不足两个有效点时不生成折线范围", () => {
    assert.deepEqual(chartPath([null, 10000]), { points: [], min: null, max: null });
    assert.deepEqual(chartSeries([]), []);
});
