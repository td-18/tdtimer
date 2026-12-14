// @guard-registry
// 守卫：数据资产按「领域」登记后必须与 data/ 磁盘内容双向一致。
// 1) 覆盖：data/ 下每个文件必须被某个领域 variants 的路径命中（或进 unmanaged 白名单并写原因），
//    且不能被两条 variant 同时命中。
// 2) 真实：domains[].entry、variants[].generator 必须存在；单文件产物的 size / sha256 与磁盘一致。
// 3) 重复：两条 variant 的文件指纹（文件名 + 大小）相同即失败——这就是「换个目录又生成一遍」。
// 4) 成本：超过 256 KB 的产物必须写生成器；大文件用同目录 manifest 记录哈希，不在这里重算。
// 目的不是替代 tests/data-ledger-drift.test.mjs 的内容级校验，而是让「再加一份一样的数据」在测试期就失败。

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = "docs/ai/data-assets.json";
const DATA_DIR = "data";
const SHA256_MAX_BYTES = 4 * 1024 * 1024;
const GENERATOR_REQUIRED_BYTES = 256 * 1024;
const SOURCES = new Set(["generated", "vendored", "handwritten", "snapshot"]);

function readRepoFile(relPath) {
    return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function repoPath(relPath) {
    return path.join(repoRoot, relPath);
}

function toPosix(value) {
    return value.split(path.sep).join("/");
}

function listDataFiles() {
    const files = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const absolute = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(absolute);
            else files.push(toPosix(path.relative(repoRoot, absolute)));
        }
    };
    walk(repoPath(DATA_DIR));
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

function patterns(value, label) {
    const list = Array.isArray(value) ? value : [value];
    assert.ok(list.length > 0, `${label} 的 path 不能为空`);
    for (const pattern of list) {
        assert.equal(typeof pattern, "string", `${label} 的 path 必须是字符串`);
        assert.ok(pattern.trim().length > 0, `${label} 的 path 不能是空字符串`);
    }
    return list;
}

function matchesAny(patternsList, file) {
    return patternsList.some((pattern) => globToRegExp(pattern).test(file));
}

function isSingleFile(pattern) {
    return !/[*?]/.test(pattern);
}

function sha256OfFile(relPath) {
    return createHash("sha256").update(readFileSync(repoPath(relPath))).digest("hex");
}

function fileFingerprint(files) {
    const lines = files
        .map((file) => `${path.posix.basename(file)}:${statSync(repoPath(file)).size}`)
        .sort();
    return createHash("sha256").update(lines.join("\n")).digest("hex");
}

function collectManifestHashes(dir) {
    const manifestPath = path.join(dir, "manifest.json");
    if (!existsSync(repoPath(manifestPath))) return [];
    const found = [];
    const walk = (value) => {
        if (Array.isArray(value)) {
            value.forEach(walk);
            return;
        }
        if (!value || typeof value !== "object") return;
        if (typeof value.file === "string" && typeof value.sha256 === "string") {
            found.push({ file: value.file, sha256: value.sha256 });
        }
        Object.values(value).forEach(walk);
    };
    walk(JSON.parse(readFileSync(repoPath(manifestPath), "utf8")));
    return found;
}

const ledger = JSON.parse(readRepoFile(LEDGER));
const domains = Array.isArray(ledger.domains) ? ledger.domains : [];
const unmanaged = Array.isArray(ledger.unmanaged) ? ledger.unmanaged : [];
const dataFiles = listDataFiles();

function eachVariant(visit) {
    for (const domain of domains) {
        for (const variant of domain.variants || []) visit(domain, variant);
    }
}

test("台账结构完整且领域 id 唯一", () => {
    assert.equal(typeof ledger.description, "string", `${LEDGER} 缺少 description`);
    assert.ok(ledger.description.trim().length > 0, `${LEDGER} 的 description 不能为空`);
    assert.ok(Array.isArray(ledger.howToUse) && ledger.howToUse.length > 0, `${LEDGER} 缺少 howToUse`);
    assert.ok(domains.length > 0, `${LEDGER} 的 domains 为空`);

    const ids = new Set();
    for (const domain of domains) {
        assert.match(String(domain.id), /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `领域 id 不合法：${domain.id}`);
        assert.ok(!ids.has(domain.id), `领域 id 重复：${domain.id}`);
        ids.add(domain.id);

        for (const field of ["title", "summary", "reuseWhen", "doNotRebuild"]) {
            assert.equal(typeof domain[field], "string", `${domain.id} 缺少 ${field}`);
            assert.ok(domain[field].trim().length > 0, `${domain.id} 的 ${field} 不能为空`);
        }
        assert.ok(
            Array.isArray(domain.keywords) && domain.keywords.every((item) => typeof item === "string"),
            `${domain.id} 的 keywords 必须是字符串数组`
        );

        const entries = patterns(domain.entry, `${domain.id}.entry`);
        for (const entry of entries) {
            assert.ok(existsSync(repoPath(entry)), `${domain.id}.entry 指向不存在的路径：${entry}`);
        }

        assert.ok(Array.isArray(domain.variants) && domain.variants.length > 0, `${domain.id} 没有 variants`);
        for (const variant of domain.variants) {
            const label = `${domain.id}/${patterns(variant.path, `${domain.id}.variants.path`).join(",")}`;
            assert.equal(typeof variant.purpose, "string", `${label} 缺少 purpose`);
            assert.ok(variant.purpose.trim().length > 0, `${label} 的 purpose 不能为空`);
            assert.ok(SOURCES.has(variant.source), `${label} 的 source 不合法：${variant.source}`);
        }
    }

    for (const item of unmanaged) {
        assert.equal(typeof item.path, "string", "unmanaged 缺少 path");
        assert.equal(typeof item.reason, "string", `unmanaged 路径 ${item.path} 缺少 reason`);
        assert.ok(item.reason.trim().length > 0, `unmanaged 路径 ${item.path} 的 reason 不能为空`);
    }
});

test("data/ 下每个文件都被唯一领域覆盖，未覆盖必须进 unmanaged", () => {
    const exempt = unmanaged.map((item) => item.path);
    const owned = new Map();
    eachVariant((domain, variant) => {
        const list = patterns(variant.path, `${domain.id}.variants.path`);
        for (const file of dataFiles) {
            if (matchesAny(exempt, file)) continue;
            if (!matchesAny(list, file)) continue;
            const label = `${domain.id} → ${list.join(", ")}`;
            const previous = owned.get(file);
            assert.equal(previous, undefined, `${file} 同时被两个 variant 命中：${previous} / ${label}`);
            owned.set(file, label);
        }
    });

    const missing = dataFiles.filter((file) => !matchesAny(exempt, file) && !owned.has(file));
    assert.deepEqual(
        missing,
        [],
        `data/ 存在未登记的文件，先在 docs/ai/data-assets.json 对应领域补 variant，或加进 unmanaged 并写原因：\n` +
            missing.slice(0, 10).join("\n")
    );

});

test("每条 variant 至少命中一个文件，过期路径会失败", () => {
    const exempt = unmanaged.map((item) => item.path);
    eachVariant((domain, variant) => {
        const list = patterns(variant.path, `${domain.id}.variants.path`);
        const hits = dataFiles.filter((file) => !matchesAny(exempt, file) && matchesAny(list, file));
        assert.ok(hits.length > 0, `${domain.id} 的 variant 没有命中任何文件（路径过期或写错）：${list.join(", ")}`);
    });
});

test("单文件产物的大小与 SHA-256 与台账一致", () => {
    eachVariant((domain, variant) => {
        const list = patterns(variant.path, `${domain.id}.variants.path`);
        assert.equal(list.length, 1, `${domain.id} 的单文件 variant 只能写一个路径`);
        const pattern = list[0];
        if (!isSingleFile(pattern)) return;

        const bytes = statSync(repoPath(pattern)).size;
        if (variant.size === undefined) {
            assert.equal(
                variant.source,
                "snapshot",
                `${domain.id}/${pattern} 单文件必须登记 size（快照类可省略）`
            );
        } else {
            assert.equal(variant.size, bytes, `${domain.id}/${pattern} 实际 ${bytes} bytes，台账记录 ${variant.size}`);
        }

        const needsHash = variant.source !== "snapshot" && bytes <= SHA256_MAX_BYTES;
        if (variant.sha256 === undefined) {
            assert.ok(!needsHash, `${domain.id}/${pattern} 必须登记 sha256（先跑对应 generator 再填）`);
            return;
        }
        assert.match(String(variant.sha256), /^[0-9a-f]{64}$/, `${domain.id}/${pattern} 的 sha256 格式不合法`);
        assert.ok(
            bytes <= SHA256_MAX_BYTES,
            `${domain.id}/${pattern} 超过 4 MiB，不要把 sha256 写进台账（每次测试都会重算），改用同目录 manifest 记录`
        );
        assert.equal(variant.sha256, sha256OfFile(pattern), `${domain.id}/${pattern} 的 SHA-256 与台账不一致`);
    });
});

test("超过 256 KB 的产物必须写明生成器，大文件必须有 manifest 哈希", () => {
    eachVariant((domain, variant) => {
        const list = patterns(variant.path, `${domain.id}.variants.path`);
        const files = dataFiles.filter((file) => matchesAny(list, file));
        if (files.length === 0) return;

        const totalBytes = files.reduce((sum, file) => sum + statSync(repoPath(file)).size, 0);
        const label = `${domain.id} → ${list.join(", ")}`;

        if (totalBytes > GENERATOR_REQUIRED_BYTES) {
            assert.equal(typeof variant.generator, "string", `${label} 超过 256 KB，必须登记 generator`);
            assert.ok(existsSync(repoPath(variant.generator)), `${label} 的 generator 不存在：${variant.generator}`);
        } else if (variant.generator !== undefined) {
            assert.ok(existsSync(repoPath(variant.generator)), `${label} 的 generator 不存在：${variant.generator}`);
        }

        for (const file of files) {
            const bytes = statSync(repoPath(file)).size;
            if (bytes <= SHA256_MAX_BYTES) continue;
            const dir = path.dirname(file);
            const declared = collectManifestHashes(dir);
            const basename = path.posix.basename(file);
            assert.ok(
                declared.some((item) => item.file === basename && /^[0-9a-f]{64}$/.test(item.sha256)),
                `${file} 超过 4 MiB，同目录 manifest.json 必须记录它的 sha256`
            );
        }
    });
});

test("没有两份产物内容相同（防止换个目录再生成一遍）", () => {
    const seen = new Map();
    const hashes = new Map();

    eachVariant((domain, variant) => {
        const list = patterns(variant.path, `${domain.id}.variants.path`);
        const files = dataFiles.filter((file) => matchesAny(list, file));
        if (files.length === 0) return;

        const label = `${domain.id} → ${list.join(", ")}`;
        const fingerprint = fileFingerprint(files);
        const previous = seen.get(fingerprint);
        assert.equal(
            previous,
            undefined,
            `${label} 与 ${previous} 的文件名 + 大小完全一致，疑似重复生成；复用已有的那份，或在台账里说明差异`
        );
        seen.set(fingerprint, label);

        if (variant.sha256 !== undefined) {
            const duplicated = hashes.get(variant.sha256);
            assert.equal(duplicated, undefined, `${label} 与 ${duplicated} 的 sha256 相同，内容重复`);
            hashes.set(variant.sha256, label);
        }
    });
});
