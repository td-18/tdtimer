// @guard-registry
// 守卫：带遮罩的弹窗必须支持点击遮罩关闭。
// 只检查 .modal-card-overlay 形态；无遮罩浮卡（如 #detailModal）不在范围内。
// Escape 属于增强交互，不在这里强制。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function listOverlays() {
    const out = [];
    for (const name of readdirSync(repoRoot)) {
        if (!name.endsWith(".html")) continue;
        const text = readRepoFile(name);
        for (const tag of text.matchAll(/<div\b[^>]*>/g)) {
            if (!/class="[^"]*modal-card-overlay[^"]*"/.test(tag[0])) continue;
            const id = tag[0].match(/\bid="([^"]+)"/);
            if (id) out.push({ id: id[1], file: name });
        }
    }
    return out;
}

const sources = walk(path.join(repoRoot, "src"))
    .filter((full) => full.endsWith(".js"))
    .map((full) => ({ file: rel(full), text: readFileSync(full, "utf8") }));

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasBackdropClose(id) {
    const idPattern = escapeRegExp(id);
    for (const { text } of sources) {
        const varRe = new RegExp(
            `(?:const|let|var)\\s+(\\w+)\\s*=\\s*document\\.getElementById\\(\\s*["']${idPattern}["']\\s*\\)`,
            "g"
        );
        for (const assignment of text.matchAll(varRe)) {
            const variable = assignment[1];
            const clickRe = new RegExp(
                `${variable}\\.(?:addEventListener\\(\\s*["']click["']|onclick\\s*=)`,
                "g"
            );
            for (const click of text.matchAll(clickRe)) {
                const chunk = text.slice(click.index, click.index + 500);
                if (new RegExp(`target\\s*===\\s*${variable}\\b`).test(chunk)) return true;
            }
        }
    }

    // 蓝牙 / 设置共用 bindCardModal 通用实现。
    const ui = sources.find((source) => source.file === "src/ui.js");
    if (!ui) return false;
    const boundByHelper = new RegExp(`bindCardModal\\(\\s*["']${idPattern}["']`).test(ui.text);
    const helperCloses = /modal\.addEventListener\(\s*["']click["']/.test(ui.text)
        && /target\s*===\s*modal/.test(ui.text);
    return boundByHelper && helperCloses;
}

const overlays = listOverlays();

test("页面里存在遮罩弹窗，避免守卫空跑", () => {
    assert.ok(overlays.length > 0, "没有找到任何 .modal-card-overlay");
});

test("每个遮罩弹窗都绑定了外部点击关闭", () => {
    for (const overlay of overlays) {
        assert.ok(
            hasBackdropClose(overlay.id),
            `${overlay.file} 的 #${overlay.id} 缺少遮罩点击关闭（e.target === modal）`
        );
    }
});
