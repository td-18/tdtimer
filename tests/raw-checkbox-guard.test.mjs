// @guard-registry
// 守卫：布尔开关不得用裸 <input type="checkbox">。
// 多选网格（面/筛选）按文件豁免，新增豁免必须写清用途。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECKBOX_RE = /<input\b[^>]*\btype\s*=\s*["']checkbox["'][^>]*>/i;

const ALLOWLIST = new Map([["solver.html", "面/筛选多选网格，逐个勾选属于多选语义"]]);

function walk(dir, acc = []) {
    for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".git") continue;
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full, acc);
        else acc.push(full);
    }
    return acc;
}

function rel(full) {
    return path.relative(repoRoot, full).replaceAll("\\", "/");
}

function collectHits() {
    const files = [
        ...readdirSync(repoRoot)
            .filter((name) => name.endsWith(".html"))
            .map((name) => path.join(repoRoot, name)),
        ...walk(path.join(repoRoot, "src")).filter((full) => full.endsWith(".js")),
    ];
    const hits = [];
    for (const full of files) {
        readFileSync(full, "utf8").split(/\r?\n/).forEach((line, index) => {
            if (CHECKBOX_RE.test(line)) hits.push({ file: rel(full), line: index + 1, text: line.trim() });
        });
    }
    return hits;
}

const hits = collectHits();

test("裸 checkbox 只出现在已豁免的多选网格", () => {
    for (const hit of hits) {
        assert.ok(
            ALLOWLIST.has(hit.file),
            `${hit.file}:${hit.line} 使用了裸 checkbox：${hit.text}`
        );
    }
});

test("豁免文件仍在用 checkbox，避免豁免过期", () => {
    for (const file of ALLOWLIST.keys()) {
        assert.ok(hits.some((hit) => hit.file === file), `${file} 已不再使用 checkbox，请删除豁免`);
    }
});
