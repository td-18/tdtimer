// @guard-registry
// 守卫：入口引用完整性。
// 1) HTML 里引用的本地脚本 / 样式 / 预加载 / 图标必须真实存在。
// 2) src 下每个模块都必须能从 HTML 入口或 tools/*.mjs 到达，
//    不可达的必须写进 docs/ai/module-allowlist.json 并说明原因。

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWLIST_DOC = "docs/ai/module-allowlist.json";
const IMPORT_RE = /(?:from\s*|import\s*\(\s*|import\s+)(["'])([^"']+)\1/g;
const NEW_URL_RE = /new\s+URL\(\s*(["'])([^"']+)\1\s*,\s*import\.meta\.url\s*\)/g;

function toRel(absPath) {
    return path.relative(repoRoot, absPath).replaceAll("\\", "/");
}

function isLocalSpec(spec) {
    return !/^(https?:|data:|#|\/\/)/.test(spec);
}

function resolveLocal(fromFile, spec) {
    if (!isLocalSpec(spec)) return null;
    const cleaned = spec.replace(/[?#].*$/, "");
    const base = cleaned.startsWith("/")
        ? path.join(repoRoot, cleaned)
        : path.resolve(repoRoot, path.dirname(fromFile), cleaned);
    if (base !== repoRoot && !base.startsWith(repoRoot + path.sep)) return null;
    const candidates = [base];
    if (!path.extname(base)) candidates.push(`${base}.js`);
    for (const candidate of candidates) {
        if (existsSync(candidate) && statSync(candidate).isFile()) return toRel(candidate);
    }
    return null;
}

function listRootHtml() {
    return readdirSync(repoRoot)
        .filter((name) => name.endsWith(".html"))
        .sort();
}

function listToolHtml() {
    return readdirSync(path.join(repoRoot, "tools"))
        .filter((name) => name.endsWith(".html"))
        .map((name) => `tools/${name}`)
        .sort();
}

function listToolModules() {
    return readdirSync(path.join(repoRoot, "tools"))
        .filter((name) => name.endsWith(".mjs"))
        .map((name) => `tools/${name}`)
        .sort();
}

function listSrcModules() {
    const modules = [];
    const walk = (dir) => {
        for (const entry of readdirSync(path.join(repoRoot, dir), { withFileTypes: true })) {
            const rel = `${dir}/${entry.name}`;
            if (entry.isDirectory()) walk(rel);
            else if (entry.name.endsWith(".js")) modules.push(rel);
        }
    };
    walk("src");
    return modules.sort();
}

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function htmlLocalRefs(file) {
    const html = readRepoFile(file);
    const refs = [];
    for (const match of html.matchAll(/<script[^>]*src=["']([^"']+)["']/g)) refs.push(match[1]);
    for (const match of html.matchAll(/<link[^>]*href=["']([^"']+)["'][^>]*>/gi)) {
        if (/rel=["'](stylesheet|modulepreload|icon)["']/i.test(match[0])) refs.push(match[1]);
    }
    return refs.filter((ref) => isLocalSpec(ref));
}

test("HTML 引用的本地资源都存在", () => {
    for (const file of [...listRootHtml(), ...listToolHtml()]) {
        for (const ref of htmlLocalRefs(file)) {
            assert.ok(
                resolveLocal(file, ref),
                `${file} 引用了不存在的本地资源：${ref}`
            );
        }
    }
});

test("src 模块都能从入口或工具到达，或有白名单说明", () => {
    const allowDoc = JSON.parse(readRepoFile(ALLOWLIST_DOC));
    assert.ok(Array.isArray(allowDoc.modules), `${ALLOWLIST_DOC} 缺少 modules 数组`);
    const allowed = new Map();
    for (const item of allowDoc.modules) {
        assert.ok(item && typeof item.path === "string", `${ALLOWLIST_DOC} 存在缺少 path 的条目`);
        assert.ok(item.reason && item.reason.trim(), `${item.path} 的白名单缺少原因`);
        allowed.set(item.path, item.reason);
    }

    const queue = [];
    for (const file of [...listRootHtml(), ...listToolHtml()]) {
        for (const ref of htmlLocalRefs(file)) {
            const resolved = resolveLocal(file, ref);
            if (resolved) queue.push(resolved);
        }
        for (const match of readRepoFile(file).matchAll(IMPORT_RE)) {
            const resolved = resolveLocal(file, match[2]);
            if (resolved) queue.push(resolved);
        }
    }
    for (const file of listToolModules()) {
        for (const match of readRepoFile(file).matchAll(IMPORT_RE)) {
            const resolved = resolveLocal(file, match[2]);
            if (resolved) queue.push(resolved);
        }
    }

    const reached = new Set();
    while (queue.length > 0) {
        const file = queue.shift();
        if (reached.has(file) || !file.endsWith(".js")) continue;
        reached.add(file);
        const text = readRepoFile(file);
        for (const match of text.matchAll(IMPORT_RE)) {
            const resolved = resolveLocal(file, match[2]);
            if (resolved) queue.push(resolved);
        }
        for (const match of text.matchAll(NEW_URL_RE)) {
            const resolved = resolveLocal(file, match[2]);
            if (resolved) queue.push(resolved);
        }
    }

    const modules = new Set(listSrcModules());
    for (const file of modules) {
        if (reached.has(file)) continue;
        assert.ok(allowed.has(file), `${file} 从入口不可达，且未登记到 ${ALLOWLIST_DOC}`);
    }
    for (const file of allowed.keys()) {
        assert.ok(modules.has(file), `${ALLOWLIST_DOC} 登记了不存在的模块：${file}`);
        assert.ok(!reached.has(file), `${file} 已能从入口到达，请移出白名单`);
    }
});
