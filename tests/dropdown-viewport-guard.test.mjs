// @guard-registry
// 守卫：项目下拉的视口钳制。
// calcPanelShift 负责把面板推回视口内；CSS 负责绝对定位与最大宽度兜底。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { calcPanelShift } from "../src/ui.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

test("面板完全在视口内时不偏移", () => {
    assert.equal(calcPanelShift({ left: 160, right: 300 }, 320), 0);
    assert.equal(calcPanelShift({ left: 199, right: 339 }, 360), 0);
});

test("右缘越界时推回，保留 8px 边距", () => {
    assert.equal(calcPanelShift({ left: 130, right: 327 }, 320), -15);
    assert.equal(calcPanelShift({ left: 156, right: 353 }, 360), -1);
    assert.equal(calcPanelShift({ left: 253, right: 393 }, 414), 0);
});

test("左缘越界时向右推回", () => {
    assert.equal(calcPanelShift({ left: 2, right: 200 }, 320), 6);
    assert.equal(calcPanelShift({ left: -30, right: 120 }, 320), 38);
});

test("自定义边距生效", () => {
    assert.equal(calcPanelShift({ left: 100, right: 315 }, 320, 12), -7);
});

test("下拉由绝对定位 + 最大宽度兜底，并接到钳制函数", () => {
    const css = readRepoFile("styles.css");
    const rule = css.match(/#puzzleDropdownList\{[^}]*\}/);
    assert.ok(rule, "styles.css 缺少 #puzzleDropdownList 规则");
    assert.match(rule[0], /position:\s*absolute/);
    assert.match(rule[0], /max-width:\s*calc\(100vw\s*-\s*24px\)/);

    const ui = readRepoFile("src/ui.js");
    assert.match(ui, /calcPanelShift\(/, "ui.js 没有调用 calcPanelShift");
    assert.match(ui, /addEventListener\(\s*["']resize["']/, "ui.js 没有监听 resize 重新钳制");
});
