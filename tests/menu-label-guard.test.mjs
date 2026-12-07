// @guard-registry
// 守卫：项目菜单短名。
// 菜单名不得含「魔方」，三维尺寸不得写乘号；WCA 标准名「五魔方」单独豁免。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATE = "src/state.js";

// 豁免表只放 WCA 官方中文项目名；新增豁免必须能说明来源。
const NAME_ALLOWLIST = new Map([["minx", "五魔方"]]);

function read(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function parsePuzzles() {
    const entries = [];
    for (const line of read(STATE).split(/\r?\n/)) {
        if (!line.includes("key:") || !line.includes("name:")) continue;
        const key = line.match(/key:\s*"([^"]+)"/);
        const name = line.match(/name:\s*"([^"]*)"/);
        const group = line.match(/group:\s*"([^"]*)"/);
        if (!key || !name || !group) continue;
        entries.push({ key: key[1], name: name[1], group: group[1] });
    }
    return entries;
}

const puzzles = parsePuzzles();

test("pList 能解析出全部项目", () => {
    assert.equal(puzzles.length, 17, "pList 解析数量异常，先检查守卫解析逻辑");
});

test("菜单名不含「魔方」，白名单除外", () => {
    for (const puzzle of puzzles) {
        if (!puzzle.name.includes("魔方")) continue;
        assert.equal(
            NAME_ALLOWLIST.get(puzzle.key),
            puzzle.name,
            `${puzzle.key} 的名称「${puzzle.name}」含「魔方」，且不在豁免表`
        );
    }
});

test("豁免表没有过期条目", () => {
    for (const [key, name] of NAME_ALLOWLIST) {
        const entry = puzzles.find((puzzle) => puzzle.key === key);
        assert.ok(entry, `豁免表里的 ${key} 已不在 pList`);
        assert.equal(entry.name, name, `豁免表里的 ${key} 应仍叫「${name}」`);
    }
});

test("菜单名和分组不写乘号", () => {
    for (const puzzle of puzzles) {
        assert.ok(!/[×✕]/.test(puzzle.name), `${puzzle.key} 的名称「${puzzle.name}」含乘号`);
        assert.ok(!/[×✕]/.test(puzzle.group), `${puzzle.key} 的分组「${puzzle.group}」含乘号`);
    }
});
