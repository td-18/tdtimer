import test from "node:test";
import assert from "node:assert/strict";

import {
    chooseLsllOneStepFamily,
    pickLsllOneStepCase,
} from "../src/lsllLoader.js";

const FAMILIES = Object.freeze([
    { key: "A+", slug: "ap", file: "a.js", count: 9 },
    { key: "C+", slug: "cp", file: "c.js", count: 3 },
    { key: "F", slug: "f", file: "f.js", count: 1 },
]);

test("LSLL 一步默认按族均匀选择大类", () => {
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 0).key, "A+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 0.333).key, "A+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 1 / 3).key, "C+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 0.666).key, "C+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 2 / 3).key, "F");
});

test("LSLL 一步 case 模式按条目数加权选择大类", () => {
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 0, "case").key, "A+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 6 / 13, "case").key, "A+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 9 / 13, "case").key, "C+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 11.999 / 13, "case").key, "C+");
    assert.equal(chooseLsllOneStepFamily(FAMILIES, () => 12.999 / 13, "case").key, "F");
});

test("LSLL 一步 case 模式仍使每条 case 等概率", () => {
    let state = 0x6d2b79f5;
    const random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 2 ** 32;
    };
    const rowCounts = { "A+": 9, "C+": 3, F: 1 };
    const perCase = Object.fromEntries(
        FAMILIES.flatMap((family) =>
            Array.from({ length: rowCounts[family.key] }, (_, index) =>
                [`${family.key}:${index}`, 0]
            )
        )
    );
    const samples = 130000;

    for (let index = 0; index < samples; index++) {
        const family = chooseLsllOneStepFamily(FAMILIES, random, "case");
        const caseIndex = Math.floor(random() * rowCounts[family.key]);
        perCase[`${family.key}:${caseIndex}`]++;
    }

    const expected = samples / 13;
    for (const [key, count] of Object.entries(perCase)) {
        assert.ok(
            Math.abs(count - expected) < expected * 0.05,
            `${key} 抽样次数 ${count} 偏离期望 ${expected.toFixed(0)} 超过 5%`
        );
    }
});

test("LSLL 一步只加载抽中的大类，再在该族内均匀抽 case", async () => {
    const loaded = [];
    const randomValues = [1 / 3, 0.5];
    const result = await pickLsllOneStepCase({
        families: FAMILIES,
        random: () => randomValues.shift(),
        loadFamily: async (family) => {
            loaded.push(family.key);
            return [["C+ #1", "R"], ["C+ #2", "U"], ["C+ #3", "F"]];
        },
    });

    assert.deepEqual(loaded, ["C+"]);
    assert.equal(result.family.key, "C+");
    assert.deepEqual(result.caseRow, ["C+ #2", "U"]);
    assert.deepEqual(randomValues, []);
});

test("LSLL 一步从全部族元数据选族，未加载的族也参与", async () => {
    const originalWindow = globalThis.window;
    const loaded = [];
    globalThis.window = {
        LSLLDB: { families: FAMILIES },
        LSLLOneStep: {
            f: [["F #1", "U"]],
        },
    };

    try {
        const result = await pickLsllOneStepCase({
            random: () => 0,
            loadFamily: async (family) => {
                loaded.push(family.key);
                return [["A+ #1", "R"]];
            },
        });
        assert.deepEqual(loaded, ["A+"]);
        assert.equal(result.family.key, "A+");
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});

test("LSLL 一步避免连续同题只重新抽 case，不跨族重抽", async () => {
    const loaded = [];
    let randomCalls = 0;
    const result = await pickLsllOneStepCase({
        families: FAMILIES,
        random: () => {
            randomCalls++;
            return 1 / 3;
        },
        loadFamily: async (family) => {
            loaded.push(family.key);
            return [
                ["C+ #1", "R"],
                ["C+ #2", "U"],
                ["C+ #3", "F"],
            ];
        },
        avoid: () => true,
    });

    assert.deepEqual(loaded, ["C+"]);
    assert.equal(result.family.key, "C+");
    assert.equal(result.caseRow[0], "C+ #2");
    assert.equal(randomCalls, 9);
});
