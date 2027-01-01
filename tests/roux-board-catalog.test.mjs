import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

import {
    ROUX_CATEGORY_GROUPS,
    ROUX_CATS,
    groupCategories,
    normalizeCategories,
} from "../src/formulaSets.js";
import { listRouxSlotFastCases, listRouxSlotTableCases } from "../src/roux/slots.js";
import { getFormulaFamilies } from "../src/formulaFamilies.js";
import { ROUX_LSE_1_ROWS } from "../data/roux-lse-1.js";
import { ROUX_CMLL_EO_CONTROL_ROWS, ROUX_CMLL_EO_PRESERVE_ROWS } from "../data/roux-cmll-eo.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadCubeRoot() {
    const sandbox = { window: {} };
    vm.runInNewContext(readFileSync(path.join(repoRoot, "data/cuberoot/cuberoot.js"), "utf8"), sandbox);
    const db = sandbox.window.CubeRootDB["3x3"];
    db["LSE-1"] = ROUX_LSE_1_ROWS;
    db["CMLL 控 EO"] = ROUX_CMLL_EO_CONTROL_ROWS;
    db["CMLL 保 EO"] = ROUX_CMLL_EO_PRESERVE_ROWS;
    return db;
}

test("桥式基础 / 进阶分类覆盖 CMLL、CMLL+EO、LSE 等九个套且数据都存在", () => {
    assert.deepEqual(
        [...ROUX_CATEGORY_GROUPS.basic],
        ["2-Look CMLL", "EO4A"]
    );
    assert.deepEqual(
        [...ROUX_CATEGORY_GROUPS.advanced],
        ["CMLL", "OH CMLL", "CMLL 控 EO", "CMLL 保 EO", "SBLS", "LSE-EOLR", "LSE-1"]
    );
    assert.equal(ROUX_CATS.length, 9);
    const db = loadCubeRoot();
    for (const key of ROUX_CATS) {
        assert.ok(Array.isArray(db[key]) && db[key].length > 0, `缺少桥式分类数据：${key}`);
    }
});

test("LSE-1 分类包含 181 条 M/U 基准公式，按 EO 家族分组且名称唯一", () => {
    assert.equal(ROUX_LSE_1_ROWS.length, 181);
    const names = new Set();
    for (const [name, alg] of ROUX_LSE_1_ROWS) {
        assert.ok(name && !names.has(name), `LSE-1 名称重复：${name}`);
        names.add(name);
        assert.ok(alg && alg.trim(), `LSE-1 公式为空：${name}`);
        for (const token of alg.split(/\s+/)) {
            assert.match(token, /^[MU](2|')?$/, `LSE-1 含非 M/U 动作：${name} ${token}`);
        }
    }
    const families = getFormulaFamilies("3x3", "LSE-1", ROUX_LSE_1_ROWS);
    assert.deepEqual(
        families.map((family) => family.key),
        ["EO0", "0 / 2", "1 / 1", "2 Adj / 0", "2 Opp / 0", "2 Adj / 2", "2 Opp / 2", "3 / 1", "4 / 0", "All 6"]
    );
    for (const family of families) {
        assert.ok(family.cases.length > 0, `${family.key} 家族为空`);
        for (const [name] of family.cases) assert.ok(name.startsWith(family.key + " · "), `家族名不符：${name}`);
    }
    assert.equal(families.reduce((sum, family) => sum + family.cases.length, 0), 181);
});

test("通用公式库与训练默认隐藏桥式分类，桥式板块可显式包含", () => {
    const db = loadCubeRoot();
    const generic = normalizeCategories("3x3", db);
    const genericKeys = generic.map((cat) => cat.key);
    for (const key of ROUX_CATS) {
        assert.ok(!genericKeys.includes(key), `通用公式库不应再展示 ${key}`);
    }
    const genericGroups = groupCategories("3x3", generic).map((group) => group.name);
    assert.ok(!genericGroups.includes("桥式"));
    assert.ok(!genericGroups.includes("其他"));

    const withRoux = normalizeCategories("3x3", db, { includeRoux: true }).map((cat) => cat.key);
    for (const key of ROUX_CATS) {
        assert.ok(withRoux.includes(key), `includeRoux 应包含 ${key}`);
    }
});

test("底棱 / 多备选逐状态公式：一个状态一张卡，备选公式挂在同一状态里", () => {
    const expected = {
        "base-edges": 527,
        "fb-fl": 479,
        "fb-lb": 377,
        "sb-fr": 287,
        "sb-rb": 209,
    };
    let total = 0;
    for (const [slotId, count] of Object.entries(expected)) {
        const cases = listRouxSlotTableCases(slotId);
        assert.equal(cases.length, count, `${slotId} 最短表逐状态公式数量不符`);
        const keys = new Set();
        for (const c of cases) {
            assert.ok(c.formula && c.stm >= 1, `${slotId} 状态 ${c.stateIndex} 公式为空`);
            assert.ok(!keys.has(c.caseKey), `${slotId} caseKey 重复：${c.caseKey}`);
            keys.add(c.caseKey);
        }
        total += cases.length;
    }
    assert.equal(total, 1879);

    // 多备选：每状态最多 5 条公式，全部属于同一个状态（stateIndex）。
    const allFast = ["fb-fl", "fb-lb", "sb-fr", "sb-rb"].flatMap((slotId) => listRouxSlotFastCases(slotId));
    assert.equal(allFast.length, 1352, "多备选表状态数量不符");
    for (const c of allFast) {
        assert.ok(c.algs.length >= 1 && c.algs.length <= 5, `状态 ${c.caseKey} 备选数量异常`);
        for (const alg of c.algs) {
            assert.ok(alg.formula && alg.stm >= 1 && alg.stm <= 12, `状态 ${c.caseKey} 备选步数异常`);
        }
        assert.equal(c.primaryStm, c.algs[0].stm, "主解应为第一条备选");
    }

    // 底棱分类：每个状态名称唯一，公式只有一条。
    const baseRows = listRouxSlotTableCases("base-edges")
        .map((c) => [`底棱 #${String(c.stateIndex).padStart(3, "0")} · ${c.stm}步`, c.formula]);
    assert.equal(new Set(baseRows.map(([name]) => name)).size, baseRows.length, "底棱状态名称重复");
    assert.ok(baseRows.every(([, alg]) => alg && !alg.includes(" / ")));
});
