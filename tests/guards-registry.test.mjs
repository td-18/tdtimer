// @guard-registry
// 元守卫：docs/ai/guards.md 的守卫登记表必须与 tests/ 下的标记双向一致。
// 新增守卫忘了登记、登记了不存在的文件、删了文件忘了删条目，这里都会失败。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testsDir, "..");
const MARKER = "@guard-registry";
const REGISTRY_DOC = "docs/ai/guards.md";

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function listTestFiles() {
    return readdirSync(testsDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".test.mjs"))
        .map((entry) => `tests/${entry.name}`)
        .sort();
}

function hasMarker(relPath) {
    try {
        return readRepoFile(relPath).includes(MARKER);
    } catch {
        return false;
    }
}

function parseRegistry() {
    const entries = [];
    for (const line of readRepoFile(REGISTRY_DOC).split(/\r?\n/)) {
        const match = line.match(/^\|\s*`(tests\/[^`]+\.test\.mjs)`\s*\|/);
        if (match) entries.push(match[1]);
    }
    return entries;
}

test("登记表里的守卫测试都存在且带标记", () => {
    const entries = parseRegistry();
    const testFiles = new Set(listTestFiles());

    assert.ok(entries.length > 0, `${REGISTRY_DOC} 的守卫登记表为空`);
    for (const relPath of entries) {
        assert.ok(testFiles.has(relPath), `登记了不存在或不在 tests/ 下的测试：${relPath}`);
        assert.ok(hasMarker(relPath), `${relPath} 已登记但缺少 ${MARKER} 标记`);
    }
});

test("带标记的测试都已登记", () => {
    const registered = new Set(parseRegistry());
    for (const relPath of listTestFiles()) {
        if (!hasMarker(relPath)) continue;
        assert.ok(registered.has(relPath), `${relPath} 带 ${MARKER} 标记但未登记到 ${REGISTRY_DOC}`);
    }
});

test("登记表没有重复条目", () => {
    const entries = parseRegistry();
    assert.equal(new Set(entries).size, entries.length, "守卫登记表存在重复条目");
});
