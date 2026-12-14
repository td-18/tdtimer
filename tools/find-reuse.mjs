#!/usr/bin/env node
// 复用检索：新增数据 / 大表 / 公式库或看起来像「再实现一个」的模块之前先跑这里。
//
// 用法：
//   node tools/find-reuse.mjs 打乱
//   node tools/find-reuse.mjs 下界 PDB
//   node tools/find-reuse.mjs --list
//   node tools/find-reuse.mjs 公式表 --json
//
// 检索来源：
//   1. docs/ai/data-assets.json 的领域（title / keywords / summary / entry / variants）
//   2. data/arch-map.js 的模块清单与分组，并直接在 src/ 文件内容里找关键词
//
// 只读，不写任何文件；命中结果是「先看这些」，不替代人工判断。
// 确认确实不能复用时，再按 docs/ai/decisions.md 的数据资产复用闸门登记。

import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = "docs/ai/data-assets.json";
const ARCH_MAP = "data/arch-map.js";
const CONTENT_MAX_BYTES = 256 * 1024;

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function usage(exitCode) {
    const text = [
        "用法：node tools/find-reuse.mjs <关键词...> [--limit N] [--json] [--list]",
        "",
        "  --limit N  每个区块最多显示 N 条（默认 6）",
        "  --json     输出机器可读 JSON",
        "  --list     只列出全部领域，便于先看大类",
        "",
        "示例：",
        "  node tools/find-reuse.mjs 打乱",
        "  node tools/find-reuse.mjs 下界 PDB --limit 3",
    ].join("\n");
    (exitCode === 0 ? console.log : console.error)(text);
    process.exit(exitCode);
}

function parseArgs(argv) {
    const terms = [];
    const options = { limit: 6, json: false, list: false };
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        if (arg === "--help" || arg === "-h") usage(0);
        if (arg === "--json") {
            options.json = true;
            continue;
        }
        if (arg === "--list") {
            options.list = true;
            continue;
        }
        if (arg === "--limit") {
            const value = Number(argv[index + 1]);
            if (!Number.isInteger(value) || value <= 0) usage(2);
            options.limit = value;
            index += 1;
            continue;
        }
        if (arg.startsWith("--")) {
            console.error(`未知参数：${arg}`);
            usage(2);
        }
        for (const piece of arg.split(/[,，、\s]+/)) {
            const term = piece.trim().toLowerCase();
            if (term) terms.push(term);
        }
    }
    return { terms: [...new Set(terms)], options };
}

function loadLedger() {
    const ledger = JSON.parse(readRepoFile(LEDGER));
    if (!Array.isArray(ledger.domains)) throw new Error(`${LEDGER} 缺少 domains`);
    return ledger;
}

async function loadArchMap() {
    const module = await import(new URL(`../${ARCH_MAP}`, import.meta.url));
    return module.ARCH_MAP_DATA;
}

function groupIndex(tree) {
    const groups = new Map();
    const walk = (node, trail) => {
        const file = node.meta && node.meta.file;
        const nextTrail = node.kind === "root" || node.kind === "pages" ? trail : [...trail, node.label];
        if (file) {
            groups.set(file, {
                group: trail.length > 0 ? trail.join(" / ") : "",
                note: node.note || "",
            });
        }
        for (const child of node.children || []) walk(child, nextTrail);
    };
    if (tree) walk(tree, []);
    return groups;
}

function termHits(text, terms) {
    if (typeof text !== "string" || text.length === 0) return [];
    const lower = text.toLowerCase();
    return terms.filter((term) => lower.includes(term));
}

function scoreDomain(domain, terms) {
    const hits = [];
    let score = 0;
    const apply = (text, weight, label) => {
        const matched = termHits(text, terms);
        if (matched.length === 0) return;
        score += weight * matched.length;
        for (const term of matched) hits.push(`${label}「${term}」`);
    };

    apply(domain.title, 12, "领域");
    apply(domain.id, 8, "id");
    apply((domain.keywords || []).join(" "), 10, "关键词");
    apply(domain.summary, 4, "说明");
    apply(domain.reuseWhen, 3, "复用场景");
    apply(domain.doNotRebuild, 2, "不要重造");
    for (const entry of domain.entry || []) apply(entry, 3, "入口");
    for (const variant of domain.variants || []) {
        apply(variant.path, 5, "产物");
        apply(variant.purpose, 3, "用途");
        apply(variant.note, 1, "备注");
    }

    return { domain, score, hits: [...new Set(hits)] };
}

function scoreModules(modules, groups, terms) {
    const results = [];
    for (const item of modules || []) {
        const file = item.file;
        if (!file) continue;
        const meta = groups.get(file) || { group: "", note: "" };
        let score = 0;
        const hits = [];
        const pathHits = termHits(file, terms);
        if (pathHits.length > 0) {
            score += 6 * pathHits.length;
            for (const term of pathHits) hits.push(`路径「${term}」`);
        }
        const groupHits = termHits(meta.group, terms);
        if (groupHits.length > 0) {
            score += 4 * groupHits.length;
            for (const term of groupHits) hits.push(`分组「${term}」`);
        }
        const noteHits = termHits(meta.note, terms);
        if (noteHits.length > 0) {
            score += 3 * noteHits.length;
            for (const term of noteHits) hits.push(`职责「${term}」`);
        }

        let size = 0;
        try {
            size = statSync(path.join(repoRoot, file)).size;
        } catch {
            // 文件缺失时跳过内容检索，只用路径 / 分组命中
        }
        if (size > 0 && size <= CONTENT_MAX_BYTES) {
            const contentHits = termHits(readRepoFile(file), terms);
            if (contentHits.length > 0) {
                score += 2 * contentHits.length;
                for (const term of contentHits) hits.push(`内容「${term}」`);
            }
        }

        if (score > 0) {
            results.push({ file, group: meta.group, note: meta.note, score, hits: [...new Set(hits)] });
        }
    }
    return results.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
}

function printList(ledger) {
    console.log(`全部领域（${ledger.domains.length}）：`);
    for (const domain of ledger.domains) {
        console.log(`\n${domain.title}（${domain.id}）`);
        console.log(`  ${domain.summary}`);
        console.log(`  入口：${(domain.entry || []).join("、")}`);
        console.log(`  产物：${(domain.variants || []).map((variant) => variant.path).join("、")}`);
    }
    console.log("\n确认要新建时，按 docs/ai/decisions.md 登记到 docs/ai/data-assets.json。");
}

function printReport(terms, domains, modules) {
    console.log(`复用检索：${terms.join(" + ")}`);
    console.log("先看能不能改现有产物；确认不能复用再新建，并登记 docs/ai/data-assets.json。");

    if (domains.length === 0) {
        console.log("\n## 领域：没有命中");
    } else {
        console.log("\n## 领域（docs/ai/data-assets.json）");
        domains.forEach(({ domain, hits }, index) => {
            console.log(`\n[${index + 1}] ${domain.title}（${domain.id}）`);
            console.log(`    说明：${domain.summary}`);
            console.log(`    命中：${hits.join("、")}`);
            console.log(`    复用入口：${(domain.entry || []).join("、")}`);
            console.log(`    什么时候复用：${domain.reuseWhen}`);
            console.log(`    不要重造：${domain.doNotRebuild}`);
            const variants = domain.variants || [];
            if (variants.length > 0) {
                console.log(`    具体产物（${variants.length}）：`);
                for (const variant of variants) {
                    console.log(`      - ${variant.path} —— ${variant.purpose}`);
                }
            }
        });
    }

    if (modules.length === 0) {
        console.log("\n## 模块：没有命中");
    } else {
        console.log("\n## 现有模块（data/arch-map.js + src 内容）");
        for (const item of modules) {
            const where = item.group ? `${item.group} · ${item.note}` : item.note;
            console.log(`  ${item.file}${where ? `  —— ${where}` : ""}`);
            console.log(`      命中：${item.hits.join("、")}`);
        }
    }

    if (domains.length === 0 && modules.length === 0) {
        console.log("\n没有命中。先看全部领域：node tools/find-reuse.mjs --list");
        console.log("如果确实要新建数据，在 docs/ai/data-assets.json 新增领域或 variant，并写清 purpose 与 generator。");
    } else {
        console.log("\n提交信息里写明本次检索的关键词与结论（复用了什么 / 为什么必须新建）。");
    }
}

const { terms, options } = parseArgs(process.argv.slice(2));
const ledger = loadLedger();

if (options.list) {
    printList(ledger);
    process.exit(0);
}

if (terms.length === 0) {
    console.error("缺少关键词。");
    usage(2);
}

const archMap = await loadArchMap();
const groups = groupIndex(archMap.tree);

const domainResults = ledger.domains
    .map((domain) => scoreDomain(domain, terms))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.domain.id.localeCompare(b.domain.id))
    .slice(0, options.limit);

const moduleResults = scoreModules(archMap.modules, groups, terms).slice(0, options.limit);

if (options.json) {
    console.log(
        JSON.stringify(
            {
                query: terms,
                domains: domainResults.map(({ domain, score, hits }) => ({
                    id: domain.id,
                    title: domain.title,
                    score,
                    hits,
                    entry: domain.entry,
                    reuseWhen: domain.reuseWhen,
                    doNotRebuild: domain.doNotRebuild,
                    variants: (domain.variants || []).map((variant) => ({
                        path: variant.path,
                        purpose: variant.purpose,
                    })),
                })),
                modules: moduleResults,
            },
            null,
            2
        )
    );
    process.exit(0);
}

printReport(terms, domainResults, moduleResults);
