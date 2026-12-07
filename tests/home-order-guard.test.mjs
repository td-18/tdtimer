// @guard-registry
// 守卫：首页「架构与依赖」板块必须永远排在最后。
// 新增功能板块时只能插在它前面；序号必须与顺序连续一致，避免手写编号漂移。
// 同时固定板块名称，改名后要同步本守卫。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOME = "index.html";
const ARCH_HREF = "arch.html";
const ARCH_LABEL = "架构与依赖";

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function parseCards() {
    const html = readRepoFile(HOME);
    const cards = [];
    for (const match of html.matchAll(/<a\b[^>]*class="module-card"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const body = match[2];
        const index = body.match(/class="module-card-index"[^>]*>\s*(\d+)\s*</);
        const label = body.match(/<strong[^>]*>([\s\S]*?)<\/strong>/);
        cards.push({
            href: match[1],
            index: index ? index[1] : null,
            label: label ? label[1].trim() : null,
        });
    }
    return cards;
}

test("首页板块能解析出序号与名称", () => {
    const cards = parseCards();
    assert.ok(cards.length >= 6, `首页板块数量异常：${cards.length}`);
    for (const card of cards) {
        assert.ok(card.index, `${card.href} 缺少板块序号`);
        assert.ok(card.label, `${card.href} 缺少板块名称`);
    }
});

test("「架构与依赖」始终是首页最后一个板块", () => {
    const cards = parseCards();
    const last = cards[cards.length - 1];
    assert.equal(last.href, ARCH_HREF, `首页最后一个板块必须是 ${ARCH_HREF}，当前是 ${last.href}`);
    assert.equal(last.label, ARCH_LABEL, `最后一个板块名称必须是「${ARCH_LABEL}」`);
    assert.equal(
        cards.filter((card) => card.href === ARCH_HREF).length,
        1,
        "「架构与依赖」板块只允许出现一次"
    );
});

test("首页板块序号与实际顺序连续一致", () => {
    const cards = parseCards();
    cards.forEach((card, position) => {
        const expected = String(position + 1).padStart(2, "0");
        assert.equal(card.index, expected, `${card.href} 的序号应为 ${expected}，当前是 ${card.index}`);
    });
});
