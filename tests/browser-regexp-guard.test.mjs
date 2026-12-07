// @guard-registry
// 守卫：浏览器会执行的源码禁用正则后行断言。
// iOS 16.4 之前的 WebKit 在解析含 lookbehind 的 chunk 时会整页启动失败；
// 改为捕获边界或显式判断前一个字符。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOOKBEHIND = /\(\?<[=!]/;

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

function lineOf(text, index) {
    return text.slice(0, index).split(/\r?\n/).length;
}

function collectHits() {
    const hits = [];

    const scriptFiles = [
        ...walk(path.join(repoRoot, "src")).filter((full) => full.endsWith(".js")),
        ...readdirSync(path.join(repoRoot, "data"))
            .filter((name) => name.endsWith(".js"))
            .map((name) => path.join(repoRoot, "data", name)),
    ];
    for (const full of scriptFiles) {
        readFileSync(full, "utf8").split(/\r?\n/).forEach((line, index) => {
            if (LOOKBEHIND.test(line)) hits.push(`${rel(full)}:${index + 1}  ${line.trim()}`);
        });
    }

    const htmlFiles = [
        ...readdirSync(repoRoot).filter((name) => name.endsWith(".html")).map((name) => path.join(repoRoot, name)),
        ...(readdirSync(path.join(repoRoot, "tools")).filter((name) => name.endsWith(".html"))
            .map((name) => path.join(repoRoot, "tools", name))),
    ];
    for (const full of htmlFiles) {
        const text = readFileSync(full, "utf8");
        for (const script of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
            if (!LOOKBEHIND.test(script[1])) continue;
            hits.push(`${rel(full)}:${lineOf(text, script.index)} 内联脚本含后行断言`);
        }
    }

    return hits;
}

const hits = collectHits();

test("扫描器能识别后行断言样本", () => {
    assert.ok(LOOKBEHIND.test("const m = s.match(/(?<=:)\\d+/);"));
    assert.ok(LOOKBEHIND.test("const m = s.match(/(?<!:)\\d+/);"));
    assert.ok(!LOOKBEHIND.test("const m = s.match(/(?:a|b)+/);"));
});

test("浏览器源码没有正则后行断言", () => {
    assert.deepEqual(hits, [], `发现后行断言：\n${hits.join("\n")}`);
});
