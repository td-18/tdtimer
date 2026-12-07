// @guard-registry
// 守卫：除 localStorage 封装外，源码不得直接写 localStorage。
// 配额满时裸写会抛异常，必须统一走 safeLS。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WRITE_RE = /\blocalStorage\.setItem\s*\(/;

// 唯一允许直接写 localStorage 的封装文件。
const ALLOWED = new Set(["src/storage.js"]);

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

const hits = [];
for (const full of walk(path.join(repoRoot, "src")).filter((file) => file.endsWith(".js"))) {
    const file = rel(full);
    if (ALLOWED.has(file)) continue;
    readFileSync(full, "utf8").split(/\r?\n/).forEach((line, index) => {
        if (WRITE_RE.test(line)) hits.push(`${file}:${index + 1}  ${line.trim()}`);
    });
}

test("源码里没有绕过 safeLS 的 localStorage 写入", () => {
    assert.deepEqual(hits, [], `发现直接写 localStorage：\n${hits.join("\n")}`);
});

test("safeLS 封装仍然存在", () => {
    const storage = readFileSync(path.join(repoRoot, "src/storage.js"), "utf8");
    assert.match(storage, /export\s+const\s+safeLS\s*=/, "src/storage.js 不再导出 safeLS");
    assert.match(storage, /setItem\(/, "safeLS 缺少 setItem 实现");
});
