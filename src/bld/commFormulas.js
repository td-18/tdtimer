// 三盲三循环公式库（CubeRoot 数据）→ 本项目公式条目与字母对查找。
//
// 数据由 tools/build-cuberoot-bld.mjs 生成：每条都在面片模型上实际执行验证过，
// 字母为本项目彳亍编码（角块缓冲 J(URF)、棱块缓冲 A(UF)，黄顶红前），
// 与 data/cuberoot/cuberoot-bld.js 的头部说明一致。
// 行格式：[letters, alg, extra]，extra：twist = 带扭角，flip = 带翻棱，"" = 纯块三循环。
//
// 字母对查找：合法目标对（异块、非缓冲块其他贴纸）在库中双向齐全（角 378 / 棱 440）。
// findCommByPair 仍保留「反向取逆 → 缓冲不变 setup 共轭」回退，供查询与练习挂接。

import { invertAlg } from "../algInverse.js";
import { applyAlgToFacelets, SOLVED_FACELETS } from "../cubeThumb.js";
import {
    CORNER_DEFS,
    EDGE_DEFS,
    CORNER_LETTER_BY_FACELET,
    EDGE_LETTER_BY_FACELET,
} from "./letterScheme.js";

const CORNER_BUFFER = "J";
const EDGE_BUFFER = "A";

/** 不碰角块缓冲 URF 的短 setup（整层 D / L / B）。 */
const CORNER_SETUPS = Object.freeze([
    "D", "D'", "D2", "L", "L'", "L2", "B", "B'", "B2",
    "L D", "L D'", "L' D", "L' D'", "B D", "B D'", "B' D", "B' D'",
]);

/** 不碰棱块缓冲 UF 的短 setup（整层 D / L / R / B）。 */
const EDGE_SETUPS = Object.freeze([
    "D", "D'", "D2", "L", "L'", "L2", "R", "R'", "R2", "B", "B'", "B2",
    "L D", "L D'", "R D", "R D'", "L' D", "R' D", "B D", "B' D",
]);

function loadDb() {
    return (typeof window !== "undefined" && window.CubeRootBLD) || { corner: [], edge: [] };
}

function noteText(letters, extra, kind) {
    const cycle = `${letters[0]}→${letters[1]}→${letters[2]}`;
    const bufferDesc = kind === "comm-corner" ? "J(URF)" : "A(UF)";
    const extraDesc = extra === "twist"
        ? "，伴随目标角块扭角"
        : extra === "flip"
            ? "，带两处翻棱"
            : "";
    return `贴纸三循环 ${cycle}（缓冲 ${bufferDesc}）${extraDesc}。`;
}

function toEntries(rows, kind, tag, label) {
    return (Array.isArray(rows) ? rows : [])
        .filter((row) => Array.isArray(row) && /^[A-Z]{3}$/.test(row[0]) && row[1])
        .map((row) => {
            const [letters, alg, extra] = row;
            return {
                id: `${kind}-${letters}`,
                name: `${label} ${letters[0]}→${letters[1]}→${letters[2]}`,
                tag,
                kind,
                letters,
                alg,
                note: noteText(letters, extra || "", kind),
            };
        });
}

function buildCommFormulas(db = loadDb()) {
    return Object.freeze([
        ...toEntries(db.corner, "comm-corner", "角", "角"),
        ...toEntries(db.edge, "comm-edge", "棱", "棱"),
    ]);
}

// 与 src/bld/formulas.js 的 BLD_FORMULAS 同构，直接拼进公式查询列表。
// 页面在 script 里先加载 data/cuberoot/cuberoot-bld.js；Node 测试需先挂 window.CubeRootBLD。
export const BLD_COMM_FORMULAS = buildCommFormulas();

const CORNER_BY_LETTERS = new Map();
const EDGE_BY_LETTERS = new Map();

function ensurePairIndexes() {
    if (CORNER_BY_LETTERS.size && EDGE_BY_LETTERS.size) return;
    const db = loadDb();
    const entries = BLD_COMM_FORMULAS.length
        ? BLD_COMM_FORMULAS
        : buildCommFormulas(db);
    if (!CORNER_BY_LETTERS.size) {
        for (const entry of entries) {
            if (entry.kind === "comm-corner") CORNER_BY_LETTERS.set(entry.letters, entry);
        }
    }
    if (!EDGE_BY_LETTERS.size) {
        for (const entry of entries) {
            if (entry.kind === "comm-edge") EDGE_BY_LETTERS.set(entry.letters, entry);
        }
    }
    // 模块在 window 未就绪时被加载时，BLD_COMM_FORMULAS 为空；此处用 DB 再填一次。
    if ((!CORNER_BY_LETTERS.size || !EDGE_BY_LETTERS.size) && (db.corner?.length || db.edge?.length)) {
        const fresh = buildCommFormulas(db);
        for (const entry of fresh) {
            if (entry.kind === "comm-corner") CORNER_BY_LETTERS.set(entry.letters, entry);
            else if (entry.kind === "comm-edge") EDGE_BY_LETTERS.set(entry.letters, entry);
        }
    }
}

function pieceOfLetter(defs, letter) {
    for (const def of defs) {
        if (Object.values(def.letters).includes(letter)) return def.name;
    }
    return null;
}

function letterFaceletIndex(letterByFacelet, letter) {
    for (let i = 0; i < letterByFacelet.length; i++) {
        if (letterByFacelet[i] === letter) return i;
    }
    return -1;
}

function remapLetter(setup, letterByFacelet, letter) {
    const facelet = letterFaceletIndex(letterByFacelet, letter);
    if (facelet < 0) return null;
    const marked = SOLVED_FACELETS.split("");
    marked[facelet] = "*";
    const moved = applyAlgToFacelets(setup, marked.join(""));
    const dest = moved.indexOf("*");
    if (dest < 0) return null;
    return letterByFacelet[dest] || null;
}

function joinAlg(...parts) {
    return parts.map((p) => String(p || "").trim()).filter(Boolean).join(" ");
}

/**
 * 把编码串拆成字母对；奇数长度时最后一字母进 leftover（奇偶常见）。
 * @param {string} sequence
 * @returns {{ pairs: string[], leftover: string }}
 */
export function pairsFromSequence(sequence) {
    const letters = String(sequence || "").toUpperCase().replace(/[^A-Z]/g, "");
    const pairs = [];
    for (let i = 0; i + 1 < letters.length; i += 2) {
        pairs.push(letters[i] + letters[i + 1]);
    }
    return {
        pairs,
        leftover: letters.length % 2 === 1 ? letters[letters.length - 1] : "",
    };
}

/**
 * 校验字母对能否作为缓冲三循环目标。
 * @param {"corner"|"edge"} type
 * @param {string} a
 * @param {string} b
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function validateCommPair(type, a, b) {
    const isCorner = type === "corner";
    const buffer = isCorner ? CORNER_BUFFER : EDGE_BUFFER;
    const defs = isCorner ? CORNER_DEFS : EDGE_DEFS;
    const A = String(a || "").toUpperCase();
    const B = String(b || "").toUpperCase();
    if (!/^[A-Z]$/.test(A) || !/^[A-Z]$/.test(B)) {
        return { ok: false, reason: "字母对须为两个 A–Z 字母" };
    }
    if (A === B) return { ok: false, reason: "两个目标字母不能相同" };
    if (A === buffer || B === buffer) {
        return { ok: false, reason: `不能含缓冲字母 ${buffer}` };
    }
    const pa = pieceOfLetter(defs, A);
    const pb = pieceOfLetter(defs, B);
    if (!pa || !pb) return { ok: false, reason: "字母不在彳亍编码表中" };
    const bufferPiece = pieceOfLetter(defs, buffer);
    if (pa === bufferPiece || pb === bufferPiece) {
        return { ok: false, reason: "目标不能是缓冲块的其他贴纸" };
    }
    if (pa === pb) return { ok: false, reason: "两个目标不能在同一块上" };
    return { ok: true };
}

function lookupDirect(map, buffer, a, b) {
    return map.get(buffer + a + b) || null;
}

function trySetup(type, a, b) {
    ensurePairIndexes();
    const isCorner = type === "corner";
    const buffer = isCorner ? CORNER_BUFFER : EDGE_BUFFER;
    const map = isCorner ? CORNER_BY_LETTERS : EDGE_BY_LETTERS;
    const letterByFacelet = isCorner ? CORNER_LETTER_BY_FACELET : EDGE_LETTER_BY_FACELET;
    const setups = isCorner ? CORNER_SETUPS : EDGE_SETUPS;

    for (const setup of setups) {
        const buf2 = remapLetter(setup, letterByFacelet, buffer);
        if (buf2 !== buffer) continue;
        const a2 = remapLetter(setup, letterByFacelet, a);
        const b2 = remapLetter(setup, letterByFacelet, b);
        if (!a2 || !b2 || a2 === b2 || a2 === buffer || b2 === buffer) continue;

        let entry = lookupDirect(map, buffer, a2, b2);
        let reversed = false;
        if (!entry) {
            entry = lookupDirect(map, buffer, b2, a2);
            reversed = Boolean(entry);
        }
        if (!entry) continue;

        const mid = reversed ? invertAlg(entry.alg) : entry.alg;
        const undo = invertAlg(setup);
        return {
            ok: true,
            entry,
            alg: joinAlg(setup, mid, undo),
            setup,
            undo,
            matchedLetters: entry.letters,
            via: reversed ? "setup-reverse" : "setup",
            kind: entry.kind,
            pair: a + b,
            buffer,
        };
    }
    return null;
}

/**
 * 按字母对查找三循环公式（角缓冲 J / 棱缓冲 A）。
 * @param {"corner"|"edge"} type
 * @param {string} pair 两个目标字母，如 "DA"
 * @returns {object}
 */
export function findCommByPair(type, pair) {
    const raw = String(pair || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (raw.length !== 2) {
        return { ok: false, reason: "字母对须恰好两个字母", pair: raw };
    }
    const a = raw[0];
    const b = raw[1];
    const check = validateCommPair(type, a, b);
    if (!check.ok) return { ok: false, reason: check.reason, pair: raw };

    ensurePairIndexes();
    const isCorner = type === "corner";
    const buffer = isCorner ? CORNER_BUFFER : EDGE_BUFFER;
    const map = isCorner ? CORNER_BY_LETTERS : EDGE_BY_LETTERS;

    const direct = lookupDirect(map, buffer, a, b);
    if (direct) {
        return {
            ok: true,
            entry: direct,
            alg: direct.alg,
            setup: "",
            undo: "",
            matchedLetters: direct.letters,
            via: "direct",
            kind: direct.kind,
            pair: raw,
            buffer,
        };
    }

    const reverse = lookupDirect(map, buffer, b, a);
    if (reverse) {
        return {
            ok: true,
            entry: reverse,
            alg: invertAlg(reverse.alg),
            setup: "",
            undo: "",
            matchedLetters: reverse.letters,
            via: "reverse",
            kind: reverse.kind,
            pair: raw,
            buffer,
        };
    }

    const setupHit = trySetup(type, a, b);
    if (setupHit) return setupHit;

    return { ok: false, reason: "公式库未收录该字母对", pair: raw };
}

/**
 * 把一段编码串解析成逐对公式（含 setup / 逆序回退）。
 * @param {"corner"|"edge"} type
 * @param {string} sequence
 */
export function formulasForSequence(type, sequence) {
    const { pairs, leftover } = pairsFromSequence(sequence);
    return {
        leftover,
        items: pairs.map((pair) => findCommByPair(type, pair)),
    };
}
