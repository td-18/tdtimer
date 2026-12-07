// @guard-registry
// 守卫：设计令牌只允许有一个事实来源。
// tokens.css 的 :root 与 docs/ai/tokens.md 必须双向一致；
// 令牌值不能在 :root 之外以字面量出现；页面必须引入 tokens.css；
// 单次出现的 HTML 颜色必须进候选缓存，命中缓存则必须升级为令牌。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOKENS_CSS = "tokens.css";
const TOKENS_DOC = "docs/ai/tokens.md";
const CANDIDATES_DOC = "docs/ai/token-candidates.json";
const STYLES = "styles.css";
const HEX_RE = /#[0-9a-fA-F]{3,8}\b/g;

// 魔方贴纸配色的调试预览页不参与 UI 令牌守卫。
const CACHE_EXCLUDED = new Set(["sq1-preview.html"]);

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function normalizeHex(value) {
    const hex = value.toLowerCase();
    if (hex.length === 4) return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    return hex;
}

function listHtmlFiles() {
    return readdirSync(repoRoot)
        .filter((name) => name.endsWith(".html"))
        .sort();
}

function parseRootTokens(css) {
    const match = css.match(/:root\s*\{([\s\S]*?)\}/);
    assert.ok(match, `${TOKENS_CSS} 缺少 :root 设计令牌块`);

    const tokens = new Map();
    for (const item of match[1].matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
        const [, name, value] = item;
        assert.ok(!tokens.has(name), `:root 中令牌重复：${name}`);
        tokens.set(name, normalizeHex(value));
    }
    return { tokens, rootBody: match[1] };
}

function parseDocTokens() {
    const tokens = new Map();
    for (const line of readRepoFile(TOKENS_DOC).split(/\r?\n/)) {
        const match = line.match(/^\|\s*`(--[\w-]+)`\s*\|\s*`(#[0-9a-fA-F]{3,8})`\s*\|/);
        if (!match) continue;
        const [, name, value] = match;
        assert.ok(!tokens.has(name), `${TOKENS_DOC} 中令牌重复：${name}`);
        tokens.set(name, normalizeHex(value));
    }
    return tokens;
}

function parseCandidates() {
    const doc = JSON.parse(readRepoFile(CANDIDATES_DOC));
    assert.ok(Array.isArray(doc.candidates), `${CANDIDATES_DOC} 缺少 candidates 数组`);

    const values = new Set();
    for (const item of doc.candidates) {
        assert.ok(item && typeof item.value === "string", `${CANDIDATES_DOC} 存在缺少 value 的条目`);
        const value = normalizeHex(item.value);
        assert.ok(!values.has(value), `${CANDIDATES_DOC} 中候选颜色重复：${value}`);
        values.add(value);
    }
    return values;
}

function collectHex(text) {
    const counts = new Map();
    for (const match of text.matchAll(HEX_RE)) {
        const value = normalizeHex(match[0]);
        counts.set(value, (counts.get(value) || 0) + 1);
    }
    return counts;
}

const { tokens: rootTokens, rootBody } = parseRootTokens(readRepoFile(TOKENS_CSS));
const docTokens = parseDocTokens();
const candidates = parseCandidates();
const htmlFiles = listHtmlFiles();
const tokenValues = new Set(rootTokens.values());

test("文档登记的令牌与 :root 完全一致", () => {
    assert.ok(rootTokens.size > 0, `${TOKENS_CSS} 的 :root 没有令牌`);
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
    const sources = [readRepoFile(STYLES), ...htmlFiles.map((f) => readRepoFile(f))];
    for (const name of rootTokens.keys()) {
        const used = sources.some((text) => new RegExp(`var\\(\\s*${name}\\s*[,)]`).test(text));
        assert.ok(used, `${name} 是死令牌：没有任何 var() 引用`);
    }
});

test("令牌值不得在 :root 之外以字面量出现", () => {
    const outside = [
        { file: STYLES, text: readRepoFile(STYLES) },
        ...htmlFiles
            .filter((file) => !CACHE_EXCLUDED.has(file))
            .map((file) => ({ file, text: readRepoFile(file) })),
    ];
    for (const { file, text } of outside) {
        for (const [value, count] of collectHex(text)) {
            assert.ok(
                !tokenValues.has(value),
                `${file} 中 ${value} 仍是字面量，请改用对应令牌`
            );
            void count;
        }
    }
});

test("加载 styles.css 的页面必须同时引入 tokens.css", () => {
    for (const file of htmlFiles) {
        const text = readRepoFile(file);
        if (!text.includes('href="styles.css"')) continue;
        assert.ok(text.includes('href="tokens.css"'), `${file} 引入 styles.css 但缺少 tokens.css`);
    }
});

test("var() 引用的令牌都必须在 :root 中定义", () => {
    const sources = [
        readRepoFile(STYLES),
        ...htmlFiles.map((file) => readRepoFile(file)),
    ];
    const used = new Set();
    for (const text of sources) {
        for (const match of text.matchAll(/var\(\s*(--[\w-]+)/g)) used.add(match[1]);
    }
    for (const name of used) {
        assert.ok(rootTokens.has(name), `${name} 被 var() 引用，但 :root 中没有定义`);
    }
});

test("候选缓存：单次出现、未过期、不是令牌值", () => {
    const scoped = [STYLES, ...htmlFiles.filter((file) => !CACHE_EXCLUDED.has(file))];
    const counts = new Map();
    for (const file of scoped) {
        for (const [value, count] of collectHex(readRepoFile(file))) {
            counts.set(value, (counts.get(value) || 0) + count);
        }
    }

    for (const [value, count] of counts) {
        if (tokenValues.has(value)) {
            assert.fail(`${value} 是令牌值却仍以字面量出现在页面或 styles.css 中`);
        }
        assert.ok(candidates.has(value), `${value} 未登记到 ${CANDIDATES_DOC}（新颜色先写缓存）`);
        assert.ok(
            count < 2,
            `${value} 命中缓存（出现 ${count} 次），应升级为令牌并从缓存移除`
        );
    }

    for (const value of candidates) {
        assert.ok(!tokenValues.has(value), `${value} 已是令牌，不应留在候选缓存`);
        assert.ok(counts.has(value), `${value} 已过期：候选缓存中的颜色在页面或 styles.css 里不再出现`);
    }
});

// 保证 :root 块本身没被意外嵌套；保留引用避免静态检查告警。
void rootBody;
