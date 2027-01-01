// 生成 data/cuberoot/cuberoot-bld.js：三盲角块 / 棱块三循环公式库。
//
// 数据来源：CubeRoot 公开接口
//   https://api.cuberoot.me/v1/alg/sets/3x3/comm-corner （378 组，对应站内 3BLD 公式库“角块”）
//   https://api.cuberoot.me/v1/alg/sets/3x3/comm-edge   （440 组，对应“棱块”）
// 用法：在仓库根目录执行 node tools/build-cuberoot-bld.mjs（加 --offline 只用缓存）。
//
// 每条公式都会在面片模型上实际执行验证：
//   1. 净效果必须只动缓冲 + 两个目标块（角块允许这三块扭转，棱块必须零翻棱）；
//   2. 由贴纸映射推导出本项目彳亍编码（letterScheme，黄顶红前），推导方向用
//      src/bld/formulas.js 已人工核对过的条目校准；
//   3. 记法逐 token 校验，避免前端静默跳过不认识的记号。
//
// 输出格式：window.CubeRootBLD={"corner":[["JAD","公式","twist"],…],"edge":[["ACE","公式",""],…]}
// 第三个元素：twist = 角块带扭角，flip = 棱块带翻棱，空串 = 纯块三循环。

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyAlgToFacelets, SOLVED_FACELETS } from "../src/cubeThumb.js";
import {
    CORNER_FACELET_MAP,
    EDGE_FACELET_MAP,
    CORNER_LETTER_BY_FACELET,
    EDGE_LETTER_BY_FACELET,
} from "../src/bld/letterScheme.js";

const ROOT = new URL("..", import.meta.url);
const OUT_PATH = new URL("data/cuberoot/cuberoot-bld.js", ROOT);
const CACHE_DIR = join(process.env.TEMP || "/tmp", "tdtimer-cuberoot-bld-cache");
const OFFLINE = process.argv.includes("--offline");

const SETS = [
    {
        key: "corner",
        slug: "comm-corner",
        kind: "comm-corner",
        tag: "角",
        label: "角",
        // CubeRoot 角块缓冲为 J（URF 的 U 面贴纸），与本项目彳亍字母表一致
        bufferFacelet: CORNER_FACELET_MAP[0][0],
        bufferLetter: "J",
        faceletMap: CORNER_FACELET_MAP,
        letterByFacelet: CORNER_LETTER_BY_FACELET,
    },
    {
        key: "edge",
        slug: "comm-edge",
        kind: "comm-edge",
        tag: "棱",
        label: "棱",
        // 棱块缓冲为 A（UF 的 U 面贴纸）
        bufferFacelet: EDGE_FACELET_MAP[1][0],
        bufferLetter: "A",
        faceletMap: EDGE_FACELET_MAP,
        letterByFacelet: EDGE_LETTER_BY_FACELET,
    },
];

// ── 方向校准 ──────────────────────────────────────────────────────────────
// 棱块两条来自 src/bld/formulas.js 人工核对过的条目（缓冲 A(UF)），
// 用于锁定“求解方向 = 贴纸正向映射的逆向”这一读法。
// 角块 JAD 对应 CubeRoot 案例 AD（缓冲 J(URF)，目标 A(UFL)、D(ULB)）。
const CALIBRATION = [
    { alg: "U2 M U2 M'", letters: "AEM", set: "edge" },
    { alg: "M U2 M' U2", letters: "AME", set: "edge" },
];

const TOKEN_RE = /^(\d*)([UDLRFBudlrfbMESmesxyz])(w?)(\d*)('?|2')?$/;

function assertNotation(alg) {
    const tokens = alg.trim().split(/\s+/);
    for (const t of tokens) {
        if (!t) continue;
        if (!TOKEN_RE.test(t)) throw new Error(`不支持的记号: ${t}（公式 ${alg}）`);
    }
}

// 返回贴纸正向映射 σ(x)：位置 x 上的贴纸执行 alg 后落在哪个面片。
// 用单点替换标记贴纸，再从输出里找标记。
function stickerImage(alg, x) {
    const base = SOLVED_FACELETS.split("");
    base[x] = "#";
    const out = applyAlgToFacelets(alg, base.join(""));
    const target = out.indexOf("#");
    if (target === -1) throw new Error(`贴纸标记丢失（公式 ${alg}，起点 ${x}）`);
    return target;
}

// 与 tests/bld-formulas.test.mjs 相同的状态还原，用于验证净效果。
function effect(alg, faceletMap, isCornerSet) {
    const fd = applyAlgToFacelets(alg, SOLVED_FACELETS).toUpperCase();
    const solved = SOLVED_FACELETS.toUpperCase();
    if (isCornerSet) {
        const cp = [];
        const co = [];
        for (let i = 0; i < 8; i++) {
            const idxs = faceletMap[i];
            const colors = idxs.map((k) => fd[k]);
            let found = -1;
            for (let p = 0; p < 8; p++) {
                const ci = faceletMap[p];
                for (let t = 0; t < 3; t++) {
                    if (colors.every((c, k) => c === solved[ci[(k + t) % 3]])) {
                        found = p;
                        cp.push(p);
                        co.push(t);
                        break;
                    }
                }
                if (found !== -1) break;
            }
            if (found === -1) throw new Error(`角块状态还原失败（公式 ${alg}）`);
        }
        return { cp, co };
    }
    const ep = [];
    const eo = [];
    for (let i = 0; i < 12; i++) {
        const idxs = faceletMap[i];
        const colors = idxs.map((k) => fd[k]);
        let found = -1;
        for (let p = 0; p < 12; p++) {
            const ci = faceletMap[p];
            for (let t = 0; t < 2; t++) {
                if (colors.every((c, k) => c === solved[ci[(k + t) % 2]])) {
                    found = p;
                    ep.push(p);
                    eo.push(t);
                    break;
                }
            }
            if (found !== -1) break;
        }
        if (found === -1) throw new Error(`棱块状态还原失败（公式 ${alg}）`);
    }
    return { ep, eo };
}

// 核心推导：给一条公式，返回本项目彳亍编码 letters（贴纸级，求解方向）。
// σ 为公式在已复原魔方上的贴纸正向映射；三循环求解方向为正向的逆向，
// 即 letters = 缓冲 → σ²(缓冲) → σ(缓冲)，读作“缓冲 → 目标 → 目标”。
function deriveLetters(alg, set) {
    assertNotation(alg);
    const b = set.bufferFacelet;
    const p1 = stickerImage(alg, b);
    if (p1 === b) throw new Error(`公式不动缓冲块（公式 ${alg}）`);
    const p2 = stickerImage(alg, p1);
    if (stickerImage(alg, p2) !== b) {
        throw new Error(`净效果不是含缓冲的贴纸三循环（公式 ${alg}）`);
    }
    const letters = [b, p2, p1].map((f) => set.letterByFacelet[f]).join("");
    if (!/^[A-Z]{3}$/.test(letters)) {
        throw new Error(`推导出的字母不完整：${letters}（公式 ${alg}）`);
    }
    return { letters, stickerFaces: [b, p2, p1] };
}

function pieceOfFacelet(set, facelet) {
    for (let i = 0; i < set.faceletMap.length; i++) {
        if (set.faceletMap[i].includes(facelet)) return i;
    }
    return -1;
}

// 验证净效果：只动缓冲与两个目标所在的块，其余块原位原向原翻。
// 角块允许这三块扭转、棱块允许翻棱（贴纸三循环自带），缓冲贴纸循环已由推导保证。
// 返回附加标记："twist"（角块带扭角）/"flip"（棱块带翻棱）/""（纯三循环）。
function verifyEffect(alg, set, letters, stickerFaces) {
    const wantPieces = [...new Set(stickerFaces.map((f) => pieceOfFacelet(set, f)))].sort((a, b) => a - b);
    if (set.key === "edge") {
        const { ep, eo } = effect(alg, set.faceletMap, false);
        const moved = [];
        for (let i = 0; i < 12; i++) {
            if (ep[i] !== i || eo[i] !== 0) moved.push(i);
        }
        const got = [...moved].sort((a, b) => a - b).join(",");
        if (wantPieces.join(",") !== got) {
            throw new Error(`棱公式动的块与字母不符：want ${wantPieces} got ${got}（${letters} / ${alg}）`);
        }
        return eo.some((v) => v !== 0) ? "flip" : "";
    }
    const { cp, co } = effect(alg, set.faceletMap, true);
    const moved = [];
    for (let i = 0; i < 8; i++) {
        if (cp[i] !== i || co[i] !== 0) moved.push(i);
    }
    const got = [...moved].sort((a, b) => a - b).join(",");
    if (wantPieces.join(",") !== got) {
        throw new Error(`角公式动的块与字母不符：want ${wantPieces} got ${got}（${letters} / ${alg}）`);
    }
    return co.some((v) => v !== 0) ? "twist" : "";
}

async function fetchSet(set) {
    const cachePath = join(CACHE_DIR, `${set.slug}.json`);
    if (existsSync(cachePath)) {
        return JSON.parse(readFileSync(cachePath, "utf8"));
    }
    if (OFFLINE) throw new Error(`缺少缓存 ${cachePath}，先联网运行一次`);
    const url = `https://api.cuberoot.me/v1/alg/sets/3x3/${set.slug}`;
    let lastError = null;
    for (let attempt = 1; attempt <= 5; attempt++) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const text = await res.text();
            mkdirSync(CACHE_DIR, { recursive: true });
            writeFileSync(cachePath, text);
            return JSON.parse(text);
        } catch (error) {
            lastError = error;
            await new Promise((r) => setTimeout(r, 3000 * attempt));
        }
    }
    throw lastError;
}

function cleanAlg(raw) {
    return String(raw || "")
        .replace(/[·]/g, " ")
        .replace(/[‘’]/g, "'")
        .replace(/[()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

async function main() {
    // 先校准推导方向
    for (const cal of CALIBRATION) {
        const set = SETS.find((s) => s.key === cal.set);
        const { letters } = deriveLetters(cal.alg, set);
        if (letters !== cal.letters) {
            throw new Error(
                `推导方向校准失败：${cal.alg} 期望 ${cal.letters} 实际 ${letters}`
            );
        }
    }
    console.log("推导方向校准通过");

    const out = {};
    for (const set of SETS) {
        const json = await fetchSet(set);
        const cases = Array.isArray(json.cases) ? json.cases : [];
        const rows = [];
        const seen = new Map();
        let skipped = 0;
        for (const c of cases) {
            const raw = c && c.algs && c.algs[0] && c.algs[0][0] && c.algs[0][0].alg;
            const alg = cleanAlg(raw);
            if (!alg) {
                skipped += 1;
                continue;
            }
            let letters;
            let extra;
            try {
                const derived = deriveLetters(alg, set);
                letters = derived.letters;
                extra = verifyEffect(alg, set, letters, derived.stickerFaces);
                // 交叉验证：CubeRoot 案例名 = 两个目标字母；其读法与本项目相反，
                // 因此推导字母应等于 缓冲字母 + 案例名（顺序可逆）
                const want = String(c.name).toUpperCase().split("").sort().join("");
                const got = letters.slice(1).split("").sort().join("");
                if (want !== got) {
                    throw new Error(`与案例名不一致：推导 ${letters}，案例 ${c.name}`);
                }
            } catch (error) {
                skipped += 1;
                console.warn(`跳过 ${c.name}: ${error.message}`);
                continue;
            }
            if (seen.has(letters)) {
                // 同一贴纸三循环只保留最短公式
                const prev = seen.get(letters);
                if (alg.length < prev.alg.length) {
                    rows[prev.index] = [letters, alg, extra];
                    seen.set(letters, { alg, index: prev.index });
                }
                skipped += 1;
                continue;
            }
            seen.set(letters, { alg, index: rows.length });
            rows.push([letters, alg, extra]);
        }
        rows.sort((a, b) => a[0].slice(1).localeCompare(b[0].slice(1)));
        out[set.key] = rows;
        console.log(`${set.key}: 输入 ${cases.length} 组，输出 ${rows.length} 条，跳过 ${skipped}`);
    }

    mkdirSync(join(fileURLToPath(new URL("data/", ROOT))), { recursive: true });
    const content = "window.CubeRootBLD=" + JSON.stringify(out) + ";";
    writeFileSync(OUT_PATH, content);
    console.log(`已写入 ${OUT_PATH}（${Math.round(content.length / 1024)} KB）`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
