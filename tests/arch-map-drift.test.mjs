// @guard-registry
// 守卫：「架构与依赖」板块的数据必须和当前源码同步。
// 1) data/arch-map.js 必须等于重新生成的结果；过期就失败，提醒重跑脚本。
// 2) src/ 下每个模块都必须能在导图树里找到位置；新增模块没分组也会失败。
// 3) 导图树引用的真实文件必须存在，避免改了名只改文档。

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { buildArchMapData } from "../tools/build-arch-map.mjs";
import { ARCH_MAP_DATA } from "../data/arch-map.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function withoutGenerated(data) {
    const copy = JSON.parse(JSON.stringify(data));
    delete copy.meta.generated;
    return copy;
}

function collectTreeFiles(node, out = []) {
    if (node.meta && node.meta.file) out.push(node.meta.file);
    if (node.children) for (const child of node.children) collectTreeFiles(child, out);
    return out;
}

test("data/arch-map.js 与当前源码重新生成的结果一致", () => {
    const fresh = buildArchMapData();
    assert.deepEqual(
        withoutGenerated(ARCH_MAP_DATA),
        withoutGenerated(fresh),
        "架构与依赖快照已过期，请运行 node tools/build-arch-map.mjs"
    );
});

test("每个 src 模块都在架构导图树里有位置", () => {
    const fresh = buildArchMapData();
    const inTree = new Set(collectTreeFiles(fresh.tree));
    for (const mod of fresh.modules) {
        assert.ok(inTree.has(mod.file), `${mod.file} 未出现在架构导图树，请在 tools/build-arch-map.mjs 补充分组后重跑`);
    }
});

test("架构导图树引用的文件都存在", () => {
    for (const file of collectTreeFiles(ARCH_MAP_DATA.tree)) {
        assert.ok(existsSync(path.join(repoRoot, file)), `架构导图树引用了不存在的文件：${file}`);
    }
});
