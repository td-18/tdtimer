// @guard-registry
// 守卫：div/span 等静态元素挂 click 充当按钮时，必须补齐键盘语义。
// 合格条件：role="button"（或等价角色）+ tabIndex + keydown。
// 真 <button>、纯事件委托的容器不在检查范围。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CREATE_RE = /(?:const|let|var)\s+(\w+)\s*=\s*document\.createElement\(\s*["'](div|span|li|tr|td)["']\s*\)/g;
const INLINE_RE = /<(div|span)\b[^>]*\bonclick\s*=/i;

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

function findFakeButtons(source) {
    const hits = [];
    for (const match of source.matchAll(CREATE_RE)) {
        const variable = match[1];
        const tag = match[2];
        const block = source.slice(match.index, match.index + 3500);
        if (!new RegExp(`\\b${variable}\\.onclick\\s*=`).test(block)) continue;
        const hasRole = new RegExp(`\\b${variable}\\.(setAttribute\\(\\s*["']role["']|role\\s*=)`).test(block);
        const hasTabIndex = new RegExp(`\\b${variable}\\.(tabIndex|setAttribute\\(\\s*["']tabindex["'])`).test(block);
        const hasKeydown = new RegExp(`\\b${variable}\\.(onkeydown|addEventListener\\(\\s*["']keydown["'])`).test(block);
        if (hasRole && hasTabIndex && hasKeydown) continue;
        hits.push({
            line: lineOf(source, match.index),
            text: `<${tag}> ${variable}  role=${hasRole} tabIndex=${hasTabIndex} keydown=${hasKeydown}`,
        });
    }
    return hits;
}

const sourceFiles = walk(path.join(repoRoot, "src")).filter((full) => full.endsWith(".js"));
const pageFiles = [
    ...readdirSync(repoRoot).filter((name) => name.endsWith(".html")).map((name) => path.join(repoRoot, name)),
    ...readdirSync(path.join(repoRoot, "tools")).filter((name) => name.endsWith(".html"))
        .map((name) => path.join(repoRoot, "tools", name)),
];

const problems = [];
for (const full of sourceFiles) {
    for (const hit of findFakeButtons(readFileSync(full, "utf8"))) {
        problems.push(`${rel(full)}:${hit.line}  ${hit.text}`);
    }
}
for (const full of pageFiles) {
    readFileSync(full, "utf8").split(/\r?\n/).forEach((line, index) => {
        if (INLINE_RE.test(line)) problems.push(`${rel(full)}:${index + 1}  ${line.trim()}`);
    });
}

test("检测器能区分假按钮与合格写法", () => {
    const fake = `const row = document.createElement("div");\nrow.onclick = open;`;
    const ok = `const row = document.createElement("div");\nrow.tabIndex = 0;\nrow.setAttribute("role", "button");\nrow.onclick = open;\nrow.onkeydown = onKey;`;
    assert.equal(findFakeButtons(fake).length, 1);
    assert.equal(findFakeButtons(ok).length, 0);
});

test("源码与页面没有缺键盘语义的假按钮", () => {
    assert.deepEqual(problems, [], `发现假按钮：\n${problems.join("\n")}`);
});
