// @guard-registry
// 守卫：能力索引与 src 模块双向一致。
// 1) 每个 src/**/*.js 必须被恰好一个能力认领，或进 capability-allowlist.json 的 unclaimedModules 并写原因。
// 2) 能力的模块模式必须命中文件、dataDomains 必须存在、模块多的能力必须写 singleSource。
// 3) 同名导出只允许存量：本地定义的导出名重复时必须命中 allowedDuplicateExports 规则，
//    且规则必须仍然命中，删了重复实现要同步删条目。
// 4) data-assets.json 的每个领域至少要有一个能力引用，避免数据台账与代码归属脱节。

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAPABILITIES = "docs/ai/capabilities.json";
const ALLOWLIST = "docs/ai/capability-allowlist.json";
const DATA_ASSETS = "docs/ai/data-assets.json";
const SRC_DIR = "src";
const SINGLE_SOURCE_MIN_MODULES = 3;

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function toPosix(value) {
    return value.split(path.sep).join("/");
}

function listSrcFiles() {
    const files = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const absolute = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(absolute);
            else if (entry.name.endsWith(".js")) files.push(toPosix(path.relative(repoRoot, absolute)));
        }
    };
    walk(path.join(repoRoot, SRC_DIR));
    return files.sort();
}

function globToRegExp(glob) {
    let out = "^";
    for (let index = 0; index < glob.length; index += 1) {
        const char = glob[index];
        if (char === "*") {
            if (glob[index + 1] === "*") {
                index += 1;
                if (glob[index + 1] === "/") {
                    index += 1;
                    out += "(?:[^/]+/)*";
                } else {
                    out += ".*";
                }
            } else {
                out += "[^/]*";
            }
        } else if (char === "?") {
            out += "[^/]";
        } else {
            out += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
        }
    }
    return new RegExp(`${out}$`);
}

function matchesAny(patternsList, file) {
    return patternsList.some((pattern) => globToRegExp(pattern).test(file));
}

function patternsOf(value, label) {
    const list = Array.isArray(value) ? value : [value];
    assert.ok(list.length > 0, `${label} 不能为空`);
    for (const pattern of list) {
        assert.equal(typeof pattern, "string", `${label} 必须是字符串`);
        assert.ok(pattern.trim().length > 0, `${label} 不能是空字符串`);
    }
    return list;
}

function resolveModules(modulePatterns) {
    return listSrcFiles().filter((file) => matchesAny(modulePatterns, file));
}

// 收集“本地定义”的导出名：`export function|class|const`，以及不带 from 的
// `export { name }`；被 import 进来再转发的名字不算本地定义，避免误报。
function localExportNames(source) {
    const imported = new Set();
    const importRe = /import\s+(?:[A-Za-z0-9_$]+\s*,\s*)?\{([^}]*)\}\s*from/g;
    for (const match of source.matchAll(importRe)) {
        for (const part of match[1].split(",")) {
            const segment = part.trim();
            if (!segment) continue;
            imported.add(segment.split(/\s+as\s+/).pop().trim());
        }
    }

    const names = new Set();
    const declarationRe = /^export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z0-9_$]+)/gm;
    for (const match of source.matchAll(declarationRe)) names.add(match[1]);

    const listRe = /^export\s*\{([^}]*)\}(?!\s*from)/gm;
    for (const match of source.matchAll(listRe)) {
        for (const part of match[1].split(",")) {
            const segment = part.trim();
            if (!segment) continue;
            const name = segment.split(/\s+as\s+/).pop().trim();
            if (name && !imported.has(name)) names.add(name);
        }
    }
    return names;
}

function duplicateExports() {
    const groups = new Map();
    for (const file of listSrcFiles()) {
        for (const name of localExportNames(readRepoFile(file))) {
            if (!groups.has(name)) groups.set(name, []);
            groups.get(name).push(file);
        }
    }
    const duplicates = new Map();
    for (const [name, files] of groups) {
        if (files.length > 1) duplicates.set(name, [...new Set(files)].sort());
    }
    return duplicates;
}

const capabilitiesFile = JSON.parse(readRepoFile(CAPABILITIES));
const allowlist = JSON.parse(readRepoFile(ALLOWLIST));
const dataAssets = JSON.parse(readRepoFile(DATA_ASSETS));
const capabilities = Array.isArray(capabilitiesFile.capabilities) ? capabilitiesFile.capabilities : [];
const allowedExports = Array.isArray(allowlist.allowedDuplicateExports) ? allowlist.allowedDuplicateExports : [];
const unclaimed = Array.isArray(allowlist.unclaimedModules) ? allowlist.unclaimedModules : [];
const dataDomainIds = new Set((dataAssets.domains || []).map((domain) => domain.id));

test("能力索引结构完整且 id 唯一", () => {
    assert.ok(Array.isArray(capabilities) && capabilities.length > 0, `${CAPABILITIES} 的 capabilities 为空`);
    assert.ok(Array.isArray(capabilitiesFile.howToUse), `${CAPABILITIES} 缺少 howToUse`);

    const ids = new Set();
    for (const capability of capabilities) {
        assert.match(String(capability.id), /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `能力 id 不合法：${capability.id}`);
        assert.ok(!ids.has(capability.id), `能力 id 重复：${capability.id}`);
        ids.add(capability.id);

        for (const field of ["title", "summary", "reuseWhen", "doNotRebuild"]) {
            assert.equal(typeof capability[field], "string", `${capability.id} 缺少 ${field}`);
            assert.ok(capability[field].trim().length > 0, `${capability.id} 的 ${field} 不能为空`);
        }

        const modulePatterns = patternsOf(capability.modules, `${capability.id}.modules`);
        for (const pattern of modulePatterns) {
            assert.ok(pattern.startsWith("src/"), `${capability.id}.modules 只能登记 src/ 下的模块：${pattern}`);
        }
        const modules = resolveModules(modulePatterns);
        assert.ok(modules.length > 0, `${capability.id} 的 modules 没有命中任何文件`);

        if (modules.length > SINGLE_SOURCE_MIN_MODULES) {
            assert.equal(typeof capability.singleSource, "string", `${capability.id} 有 ${modules.length} 个模块，必须写 singleSource`);
            assert.ok(capability.singleSource.trim().length > 0, `${capability.id} 的 singleSource 不能为空`);
        }

        const domains = Array.isArray(capability.dataDomains) ? capability.dataDomains : [];
        for (const domainId of domains) {
            assert.ok(dataDomainIds.has(domainId), `${capability.id} 引用了 data-assets.json 里不存在的领域：${domainId}`);
        }
    }

    for (const item of unclaimed) {
        assert.equal(typeof item.path, "string", "unclaimedModules 缺少 path");
        assert.equal(typeof item.reason, "string", `unclaimedModules ${item.path} 缺少 reason`);
        assert.ok(item.reason.trim().length > 0, `unclaimedModules ${item.path} 的 reason 不能为空`);
        assert.ok(resolveModules([item.path]).length > 0, `unclaimedModules 指向不存在的模块：${item.path}`);
    }
});

test("每个 src 模块被恰好一个能力认领", () => {
    const files = listSrcFiles();
    const unclaimedPatterns = unclaimed.map((item) => item.path);
    const owner = new Map();

    for (const capability of capabilities) {
        const modulePatterns = patternsOf(capability.modules, `${capability.id}.modules`);
        for (const file of files) {
            if (!matchesAny(modulePatterns, file)) continue;
            const previous = owner.get(file);
            assert.equal(previous, undefined, `${file} 同时归属两个能力：${previous} / ${capability.id}`);
            owner.set(file, capability.id);
        }
    }

    const missing = files.filter((file) => !owner.has(file) && !matchesAny(unclaimedPatterns, file));
    assert.deepEqual(
        missing,
        [],
        `存在未归属能力的 src 模块，先并进现有能力，或在 capability-allowlist.json 的 unclaimedModules 写原因：\n` +
            missing.slice(0, 10).join("\n")
    );

    for (const item of unclaimed) {
        if (matchesAny(unclaimedPatterns.filter((pattern) => pattern !== item.path), item.path)) {
            assert.fail(`unclaimedModules ${item.path} 与另一条豁免重叠`);
        }
    }
});

test("每个数据领域至少被一个能力引用", () => {
    const referenced = new Set();
    for (const capability of capabilities) {
        for (const domainId of capability.dataDomains || []) referenced.add(domainId);
    }
    const missing = [...dataDomainIds].filter((domainId) => !referenced.has(domainId));
    assert.deepEqual(missing, [], `data-assets.json 的领域没有代码归属，补到某个能力的 dataDomains：${missing.join("、")}`);
});

test("同名导出只允许存量且已在豁免表登记", () => {
    const duplicates = duplicateExports();
    const failures = [];

    for (const [name, files] of duplicates) {
        const allowed = allowedExports.some((rule) => {
            const names = Array.isArray(rule.names) ? rule.names : [];
            if (!names.includes(name)) return false;
            const scope = Array.isArray(rule.files) ? rule.files : rule.files ? [rule.files] : [];
            return scope.length === 0 || files.every((file) => matchesAny(scope, file));
        });
        if (!allowed) failures.push(`${name} ← ${files.join(", ")}`);
    }

    assert.deepEqual(
        failures,
        [],
        `存在未登记的同名导出，先确认能否复用已有实现；确实要保留就在 ${ALLOWLIST} 补规则并写原因：\n` +
            failures.slice(0, 10).join("\n")
    );
});

test("豁免规则必须仍然命中，不能过期", () => {
    const duplicates = duplicateExports();
    for (const rule of allowedExports) {
        const names = Array.isArray(rule.names) ? rule.names : [];
        const scope = Array.isArray(rule.files) ? rule.files : rule.files ? [rule.files] : [];
        assert.ok(names.length > 0, "allowedDuplicateExports 的 names 不能为空");
        assert.equal(typeof rule.reason, "string", `豁免规则 ${names.join("/")} 缺少 reason`);
        assert.ok(rule.reason.trim().length > 0, `豁免规则 ${names.join("/")} 的 reason 不能为空`);

        const stillHit = names.some((name) => {
            const files = duplicates.get(name);
            if (!files) return false;
            return scope.length === 0 || files.every((file) => matchesAny(scope, file));
        });
        assert.ok(stillHit, `豁免规则已失效，代码里不再有同名导出：${names.join("、")}（files: ${scope.join("、") || "全部"}）`);
    }
});
