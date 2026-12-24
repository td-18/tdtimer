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

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadCubeRoot() {
    const sandbox = { window: {} };
    vm.runInNewContext(readFileSync(path.join(repoRoot, "data/cuberoot.js"), "utf8"), sandbox);
    return sandbox.window.CubeRootDB["3x3"];
}

test("桥式基础 / 进阶分类覆盖 CMLL、LSE 等六个套且数据都存在", () => {
    assert.deepEqual(
        [...ROUX_CATEGORY_GROUPS.basic],
        ["2-Look CMLL", "EO4A"]
    );
    assert.deepEqual(
        [...ROUX_CATEGORY_GROUPS.advanced],
        ["CMLL", "OH CMLL", "SBLS", "LSE-EOLR"]
    );
    assert.equal(ROUX_CATS.length, 6);
    const db = loadCubeRoot();
    for (const key of ROUX_CATS) {
        assert.ok(Array.isArray(db[key]) && db[key].length > 0, `缺少桥式分类数据：${key}`);
    }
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
