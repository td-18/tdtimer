// @guard-registry
// 守卫：每个根目录与 tools/ 的 HTML 页面都必须有唯一标题，并与
// docs/ai/pages.md 登记一致。漏登记、登记了不存在的页面、标题被改却忘记同步，
// 都会失败。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES_DOC = "docs/ai/pages.md";

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function listToolHtml() {
    return readdirSync(path.join(repoRoot, "tools"))
        .filter((name) => name.endsWith(".html"))
        .map((name) => `tools/${name}`)
        .sort();
}

function listHtmlPages() {
    return [
        ...readdirSync(repoRoot).filter((name) => name.endsWith(".html")).sort(),
        ...listToolHtml(),
    ];
}

function parseRegistry() {
    const rows = [];
    for (const line of readRepoFile(PAGES_DOC).split(/\r?\n/)) {
        const match = line.match(/^\|\s*`([^`]+\.html)`\s*\|\s*`([^`]+)`\s*\|\s*([^|]+?)\s*\|/);
        if (!match) continue;
        rows.push({ file: match[1], title: match[2], type: match[3].trim() });
    }
    return rows;
}

function titleOf(file) {
    const match = readRepoFile(file).match(/<title>([\s\S]*?)<\/title>/i);
    return match ? match[1].trim() : null;
}

const rows = parseRegistry();
const htmlFiles = listHtmlPages();

test("页面登记表与根目录及 tools/ HTML 双向一致", () => {
    assert.ok(rows.length > 0, `${PAGES_DOC} 的页面登记表为空`);
    const registered = new Set(rows.map((row) => row.file));
    const actual = new Set(htmlFiles);

    for (const file of actual) {
        assert.ok(registered.has(file), `${file} 未登记到 ${PAGES_DOC}`);
    }
    for (const file of registered) {
        assert.ok(actual.has(file), `${PAGES_DOC} 登记了不存在的页面：${file}`);
    }
});

test("每个页面的 title 与登记表逐字一致", () => {
    for (const row of rows) {
        const title = titleOf(row.file);
        assert.ok(title, `${row.file} 缺少 <title>`);
        assert.equal(title, row.title, `${row.file} 的标题与 ${PAGES_DOC} 不一致`);
    }
});

test("页面标题不得重复或为空", () => {
    const seen = new Map();
    for (const file of htmlFiles) {
        const title = titleOf(file);
        assert.ok(title && title.length > 0, `${file} 的标题为空`);
        assert.ok(!seen.has(title), `${file} 与 ${seen.get(title)} 标题重复：${title}`);
        seen.set(title, file);
    }
});

test("登记表没有重复页面", () => {
    const files = rows.map((row) => row.file);
    assert.equal(new Set(files).size, files.length, "页面登记表存在重复页面");
});
