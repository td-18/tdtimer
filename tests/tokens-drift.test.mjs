// @guard-registry
// 守卫：设计令牌只允许有一个事实来源。
// styles.css 的 :root 与 docs/ai/tokens.md 必须双向一致；
// 令牌值不能在 :root 之外以字面量出现，令牌也不能只登记不使用。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOKENS_DOC = "docs/ai/tokens.md";
const STYLES = "styles.css";

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function splitRootBlock(css) {
    const match = css.match(/:root\s*\{([\s\S]*?)\}/);
    assert.ok(match, `${STYLES} 缺少 :root 设计令牌块`);
    return {
        rootBody: match[1],
        outsideRoot: css.slice(0, match.index) + css.slice(match.index + match[0].length),
    };
}

function parseRootTokens(rootBody) {
    const tokens = new Map();
    for (const match of rootBody.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
        const [, name, value] = match;
        assert.ok(!tokens.has(name), `:root 中令牌重复：${name}`);
        tokens.set(name, value.toLowerCase());
    }
    return tokens;
}

function parseDocTokens() {
    const tokens = new Map();
    const text = readRepoFile(TOKENS_DOC);
    for (const line of text.split(/\r?\n/)) {
        const match = line.match(/^\|\s*`(--[\w-]+)`\s*\|\s*`(#[0-9a-fA-F]{3,8})`\s*\|/);
        if (!match) continue;
        const [, name, value] = match;
        assert.ok(!tokens.has(name), `${TOKENS_DOC} 中令牌重复：${name}`);
        tokens.set(name, value.toLowerCase());
    }
    return tokens;
}

const css = readRepoFile(STYLES);
const { rootBody, outsideRoot } = splitRootBlock(css);
const rootTokens = parseRootTokens(rootBody);
const docTokens = parseDocTokens();

test("文档登记的令牌与 :root 完全一致", () => {
    assert.ok(rootTokens.size > 0, `${STYLES} 的 :root 没有令牌`);
    for (const [name, value] of docTokens) {
        assert.ok(rootTokens.has(name), `${TOKENS_DOC} 登记了 :root 中不存在的令牌：${name}`);
        assert.equal(
            rootTokens.get(name),
            value,
            `${name} 的值不一致：:root 为 ${rootTokens.get(name)}，文档为 ${value}`
        );
    }
});

test(":root 里的每个令牌都已登记", () => {
    for (const name of rootTokens.keys()) {
        assert.ok(docTokens.has(name), `${name} 在 :root 中存在但未登记到 ${TOKENS_DOC}`);
    }
});

test("每个令牌都至少被 var() 引用一次", () => {
    for (const name of rootTokens.keys()) {
        assert.match(
            outsideRoot,
            new RegExp(`var\\(\\s*${name}\\s*[,)]`),
            `${name} 是死令牌：${STYLES} 里没有任何 var() 引用`
        );
    }
});

test("令牌值不得在 :root 之外以字面量出现", () => {
    for (const [name, value] of rootTokens) {
        assert.ok(
            !outsideRoot.toLowerCase().includes(value),
            `${value}（${name}）在 :root 之外仍以硬编码出现，请改用 var(${name})`
        );
    }
});
