// @guard-registry
// 守卫：docs/ai/architecture.md 的目录树必须与磁盘一致。
// 1) 树上列出的路径必须存在（标注“暂缓 / 计划中”的除外）。
// 2) 根目录资源、src 顶层模块与目录、data/*.js 必须出现在树上。

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARCH_DOC = "docs/ai/architecture.md";

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function parseTree() {
    const match = readRepoFile(ARCH_DOC).match(/```text\r?\n([\s\S]*?)```/);
    assert.ok(match, `${ARCH_DOC} 缺少目录树代码块`);

    const stack = [];
    const entries = [];
    for (const line of match[1].split(/\r?\n/)) {
        if (!line.trim()) continue;
        const level = line.match(/^ */)[0].length / 2;
        const rest = line.trim();
        const name = rest.split(/\s+/)[0].replace(/\/$/, "");
        const parent = stack.slice(0, level).filter(Boolean).join("/");
        const full = parent ? `${parent}/${name}` : name;
        stack[level] = name;
        entries.push({ path: full, planned: /暂缓|计划中/.test(rest) });
    }
    return entries;
}

function listDir(relDir) {
    return readdirSync(path.join(repoRoot, relDir), { withFileTypes: true });
}

const entries = parseTree();
const listed = new Set(entries.map((entry) => entry.path));

test("目录树列出的路径都真实存在", () => {
    for (const entry of entries) {
        if (entry.planned) continue;
        assert.ok(
            existsSync(path.join(repoRoot, entry.path)),
            `${ARCH_DOC} 列出的路径不存在：${entry.path}`
        );
    }
});

test("根目录资源都已登记到目录树", () => {
    for (const item of listDir(".")) {
        if (!item.isFile() || !/\.(html|css|js|svg)$/.test(item.name)) continue;
        assert.ok(listed.has(item.name), `${item.name} 未出现在 ${ARCH_DOC} 的目录树`);
    }
});

test("src 顶层模块与目录都已登记", () => {
    for (const item of listDir("src")) {
        const rel = `src/${item.name}`;
        if (item.isFile()) {
            if (!item.name.endsWith(".js")) continue;
            assert.ok(listed.has(rel), `${rel} 未出现在 ${ARCH_DOC} 的目录树`);
        } else {
            const covered = [...listed].some((p) => p === rel || p.startsWith(`${rel}/`));
            assert.ok(covered, `${rel}/ 未出现在 ${ARCH_DOC} 的目录树`);
        }
    }
});

test("data 下的数据文件都已登记", () => {
    for (const item of listDir("data")) {
        if (!item.isFile() || !item.name.endsWith(".js")) continue;
        const rel = `data/${item.name}`;
        assert.ok(listed.has(rel), `${rel} 未出现在 ${ARCH_DOC} 的目录树`);
    }
});

test("目录树没有重复条目", () => {
    assert.equal(listed.size, entries.length, `${ARCH_DOC} 的目录树存在重复条目`);
});
