// @guard-registry
// 守卫：页面里不得出现链接嵌套链接。
// <a> 套 <a> 是非法结构，浏览器会自行拆分，行为不可预期；站内跳转一律平铺。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function listPages() {
    const pages = readdirSync(repoRoot)
        .filter((name) => name.endsWith(".html"))
        .map((name) => path.join(repoRoot, name));
    for (const name of readdirSync(path.join(repoRoot, "tools"))) {
        if (name.endsWith(".html")) pages.push(path.join(repoRoot, "tools", name));
    }
    return pages;
}

function rel(full) {
    return path.relative(repoRoot, full).replaceAll("\\", "/");
}

// 注释、脚本和样式里的 "<a>" 不是文档结构，替换成空白但保留换行以便定位。
function stripNonMarkup(html) {
    return html
        .replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\r\n]/g, " "))
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (match) => match.replace(/[^\r\n]/g, " "))
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (match) => match.replace(/[^\r\n]/g, " "));
}

function findNestedAnchors(html) {
    const text = stripNonMarkup(html);
    const hits = [];
    let depth = 0;
    for (const match of text.matchAll(/<\/?a\b[^>]*>/gi)) {
        if (match[0][1] === "/") {
            depth = Math.max(0, depth - 1);
            continue;
        }
        if (depth > 0) {
            const line = text.slice(0, match.index).split(/\r?\n/).length;
            hits.push({ line, tag: match[0] });
        }
        depth += 1;
    }
    return hits;
}

test("检测器能识别嵌套链接样本", () => {
    assert.equal(findNestedAnchors(`<a href="/x"><a href="/y">y</a></a>`).length, 1);
    assert.equal(findNestedAnchors(`<a href="/x"><span>x</span></a><a href="/y">y</a>`).length, 0);
    // 注释和脚本里的 <a> 不参与结构判断
    assert.equal(findNestedAnchors(`<a href="/x"><!-- <a href="/y"> --></a>`).length, 0);
});

test("页面没有嵌套链接", () => {
    const problems = [];
    for (const full of listPages()) {
        for (const hit of findNestedAnchors(readFileSync(full, "utf8"))) {
            problems.push(`${rel(full)}:${hit.line}  ${hit.tag}`);
        }
    }
    assert.deepEqual(problems, [], `发现嵌套链接：\n${problems.join("\n")}`);
});
