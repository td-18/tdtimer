// 提前观察 AUF 训练（PLL / ZBLL）纯逻辑与本地偏好存取。
// 不写计时成绩，不修改 CubeRootDB 原数据；所有答案由当前选中公式实时算出。

import { invertAlg } from "./algInverse.js";
import { getFormulaFamilies } from "./formulaFamilies.js";
import { safeLS } from "./storage.js";

export const AUF_CUSTOM_ALGS_KEY = "td_auf_custom_algs";
export const AUF_ALG_PREFS_KEY = "td_auf_alg_prefs";

export const AUF_SETS = [
    { id: "PLL", label: "PLL" },
    { id: "ZBLL", label: "ZBLL" },
];

export const AUF_OPTIONS = [
    { value: "", label: "无 AUF" },
    { value: "U", label: "U" },
    { value: "U2", label: "U2" },
    { value: "U'", label: "U'" },
];

export const STAY_OPTIONS = [
    { value: "none", label: "三个都离开前面" },
    { value: "0", label: "只有左角不动" },
    { value: "1", label: "只有棱不动" },
    { value: "2", label: "只有右角不动" },
    { value: "0,1", label: "左角和棱不动" },
    { value: "0,2", label: "左右角不动" },
    { value: "1,2", label: "棱和右角不动" },
    { value: "0,1,2", label: "三个都留在前面" },
];

export const AUF_MODES = [
    { id: "stay", label: "模式 1 · 判断不动贴纸" },
    { id: "auf-front", label: "模式 2 · 三贴纸+中心色" },
    { id: "auf-3d", label: "模式 3 · 完整 3D 测速" },
];

export const FRONT_TOP_INDICES = [18, 19, 20];
export const FRONT_CENTER_INDEX = 22;
export const TOP_CENTER_INDEX = 4;

export const STICKER_COLORS = {
    u: "#FFFF00",
    r: "#FF0000",
    f: "#33CC33",
    d: "#FFFFFF",
    l: "#FFA500",
    b: "#2266FF",
    o: "#A3ACB8",
};

export const STICKER_COLOR_NAMES = {
    u: "黄",
    r: "红",
    f: "绿",
    d: "白",
    l: "橙",
    b: "蓝",
};

const FACE_KEYS = ["u", "r", "f", "d", "l", "b"];
const SOLVED_3X3 = FACE_KEYS.map((k) => k.repeat(9)).join("");

const FACE_DEFS = [
    { key: "u", normal: [0, 1, 0], pos: (r, c) => [2 * c - 2, 2, 2 * r - 2] },
    { key: "r", normal: [1, 0, 0], pos: (r, c) => [2, -(2 * r - 2), -(2 * c - 2)] },
    { key: "f", normal: [0, 0, 1], pos: (r, c) => [2 * c - 2, -(2 * r - 2), 2] },
    { key: "d", normal: [0, -1, 0], pos: (r, c) => [2 * c - 2, -2, -(2 * r - 2)] },
    { key: "l", normal: [-1, 0, 0], pos: (r, c) => [-2, -(2 * r - 2), 2 * c - 2] },
    { key: "b", normal: [0, 0, -1], pos: (r, c) => [-(2 * c - 2), -(2 * r - 2), -2] },
];

const FACE_MOVES = {
    U: { axis: "y", sign: 1, angle: -90 },
    D: { axis: "y", sign: -1, angle: 90 },
    R: { axis: "x", sign: 1, angle: -90 },
    L: { axis: "x", sign: -1, angle: 90 },
    F: { axis: "z", sign: 1, angle: -90 },
    B: { axis: "z", sign: -1, angle: 90 },
};

const SLICE_MOVES = {
    M: { axis: "x", angle: 90 },
    E: { axis: "y", angle: 90 },
    S: { axis: "z", angle: -90 },
};

const ROTATION_MOVES = {
    x: { axis: "x", angle: -90 },
    y: { axis: "y", angle: -90 },
    z: { axis: "z", angle: -90 },
};

const keyOf = (pos, normal) => `${pos[0]},${pos[1]},${pos[2]}|${normal[0]},${normal[1]},${normal[2]}`;

const SLOT_MAP = (() => {
    const map = new Map();
    FACE_DEFS.forEach((def, fi) => {
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                map.set(keyOf(def.pos(r, c), def.normal), fi * 9 + r * 3 + c);
            }
        }
    });
    return map;
})();

function rotateVec([x, y, z], axis, angle) {
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const clean = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v));
    if (axis === "x") return [clean(x), clean(y * cos - z * sin), clean(y * sin + z * cos)];
    if (axis === "y") return [clean(x * cos + z * sin), clean(y), clean(-x * sin + z * cos)];
    return [clean(x * cos - y * sin), clean(x * sin + y * cos), clean(z)];
}

export function tokenizeAlg(alg) {
    return String(alg || "")
        .trim()
        .split(/\s+/)
        .filter((token) => token && !/^\[.*\]$/.test(token));
}

function parseMove3x3(token) {
    const t = String(token || "").trim();
    if (!t || /^\[.*\]$/.test(t)) return null;
    const m = t.match(/^(\d*)([UDLRFBudlrfbMESmesxyz])(w?)(\d*)(')?$/);
    if (!m) return null;

    const prefix = m[1];
    const letter = m[2];
    const wideFlag = m[3] === "w";
    const power = m[4] ? Number(m[4]) : 1;
    const prime = m[5] === "'";
    const turns = prime ? (4 - (power % 4)) % 4 : power % 4;
    if (!turns) return { axis: "x", layers: [], angle: 0, turns: 0, isRotationLike: false };

    if (/[xyz]/.test(letter)) {
        return { ...ROTATION_MOVES[letter], layers: [-2, 0, 2], turns, isRotationLike: true };
    }

    if (/[MESmes]/.test(letter)) {
        const upper = letter.toUpperCase();
        return { ...SLICE_MOVES[upper], layers: [0], turns, isRotationLike: true };
    }

    const face = letter.toUpperCase();
    const move = FACE_MOVES[face];
    if (!move) return null;

    const lowerCaseFace = /[udlrfb]/.test(letter);
    const wide = wideFlag || lowerCaseFace;
    const start = wide ? 1 : (prefix ? Number(prefix) : 1);
    const count = wide ? (prefix ? Number(prefix) : 2) : 1;
    if (start < 1 || start + count - 1 > 3) return null;

    const layers = [];
    for (let i = 0; i < count; i++) {
        layers.push(move.sign * (4 - 2 * (start + i)));
    }
    return {
        axis: move.axis,
        layers,
        angle: move.angle,
        turns,
        isRotationLike: wide,
    };
}

export function normalizeCustomAlg(alg) {
    const tokens = String(alg || "").trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return { ok: false, alg: "", error: "公式不能为空" };
    for (const token of tokens) {
        if (/^\[.*\]$/.test(token)) continue;
        if (!parseMove3x3(token)) {
            return { ok: false, alg: "", error: `无法识别的步骤：${token}` };
        }
    }
    return { ok: true, alg: tokens.join(" "), error: "" };
}

function createTrackedStickers(facelets = SOLVED_3X3) {
    const fd = String(facelets || SOLVED_3X3).padEnd(54, "o");
    const stickers = [];
    FACE_DEFS.forEach((def, fi) => {
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                const index = fi * 9 + r * 3 + c;
                stickers.push({
                    originIndex: index,
                    color: fd[index],
                    pos: def.pos(r, c),
                    normal: def.normal.slice(),
                });
            }
        }
    });
    return stickers;
}

function applyMoveToTracked(stickers, move) {
    if (!move || !move.turns) return;
    const coordIndex = move.axis === "x" ? 0 : move.axis === "y" ? 1 : 2;
    for (let i = 0; i < move.turns; i++) {
        for (const sticker of stickers) {
            if (!move.layers.includes(sticker.pos[coordIndex])) continue;
            sticker.pos = rotateVec(sticker.pos, move.axis, move.angle);
            sticker.normal = rotateVec(sticker.normal, move.axis, move.angle);
        }
    }
}

function trackedToFacelets(stickers) {
    const out = new Array(54).fill("o");
    for (const sticker of stickers) {
        const index = SLOT_MAP.get(keyOf(sticker.pos, sticker.normal));
        if (index !== undefined) out[index] = sticker.color;
    }
    return out.join("");
}

function isOnFrontFace(index) {
    return index >= 18 && index < 27;
}

function snapshotTracked(stickers, watchOriginIndices) {
    return watchOriginIndices.map((originIndex, slot) => {
        const sticker = stickers[originIndex];
        const currentIndex = SLOT_MAP.get(keyOf(sticker.pos, sticker.normal));
        return {
            slot,
            originIndex,
            currentIndex,
            color: sticker.color,
            onFront: isOnFrontFace(currentIndex),
        };
    });
}

export function applyAlgTracked(alg, startFacelets = SOLVED_3X3) {
    const stickers = createTrackedStickers(startFacelets);
    const tokens = tokenizeAlg(alg);
    const watch = FRONT_TOP_INDICES.slice();
    const steps = [{
        move: "",
        facelets: trackedToFacelets(stickers),
        tracked: snapshotTracked(stickers, watch),
    }];
    let containsRotationMove = false;
    for (const token of tokens) {
        const move = parseMove3x3(token);
        if (!move) continue;
        if (move.isRotationLike) containsRotationMove = true;
        applyMoveToTracked(stickers, move);
        steps.push({
            move: token,
            facelets: trackedToFacelets(stickers),
            tracked: snapshotTracked(stickers, watch),
        });
    }
    return {
        finalFacelets: steps[steps.length - 1].facelets,
        steps,
        containsRotationMove,
    };
}

export function stayingSlotsToKey(slots) {
    if (!slots || !slots.length) return "none";
    return [...slots].sort((a, b) => a - b).join(",");
}

export function formatStayingLabel(slots) {
    const key = stayingSlotsToKey(slots);
    const found = STAY_OPTIONS.find((opt) => opt.value === key);
    if (found) return found.label.replace("？", "，");
    const names = ["左角", "棱", "右角"];
    return slots.map((i) => names[i]).join("、") + "不动";
}

function computeRequiredAuf(faceletsAfterAlg) {
    // 尝试 U0 / U / U2 / U'，看哪一步让前顶排与前中心一致（对含旋转公式同样实时成立）。
    for (const candidate of ["", "U", "U2", "U'"]) {
        const fd = candidate ? applyAlgTracked(candidate, faceletsAfterAlg).finalFacelets : faceletsAfterAlg;
        const centerF = fd[FRONT_CENTER_INDEX];
        const centerR = fd[13];
        const centerB = fd[49];
        const centerL = fd[40];
        const matchF = fd[18] === centerF && fd[19] === centerF && fd[20] === centerF;
        const matchR = fd[9] === centerR && fd[10] === centerR && fd[11] === centerR;
        const matchB = fd[45] === centerB && fd[46] === centerB && fd[47] === centerB;
        const matchL = fd[36] === centerL && fd[37] === centerL && fd[38] === centerL;
        if (matchF && matchR && matchB && matchL) return candidate;
    }
    // 兜底：若旋转导致顶层不是黄面（如只做前顶排对比），返回最匹配前中心的 U 转动。
    for (const candidate of ["", "U", "U2", "U'"]) {
        const fd = candidate ? applyAlgTracked(candidate, faceletsAfterAlg).finalFacelets : faceletsAfterAlg;
        const centerF = fd[FRONT_CENTER_INDEX];
        if (fd[18] === centerF && fd[19] === centerF && fd[20] === centerF) return candidate;
    }
    return "";
}

export function analyzeAufCase(alg) {
    const cleanAlg = String(alg || "").trim();
    const { finalFacelets, steps, containsRotationMove } = applyAlgTracked(cleanAlg, SOLVED_3X3);
    const lastTracked = steps[steps.length - 1].tracked;
    const stayingSlots = lastTracked.filter((t) => t.onFront).map((t) => t.slot);
    const finalTopCenter = finalFacelets[TOP_CENTER_INDEX];
    const finalFrontCenter = finalFacelets[FRONT_CENTER_INDEX];
    const orientationChanged = finalTopCenter !== "u" || finalFrontCenter !== "f";
    return {
        alg: cleanAlg,
        stayingSlots,
        stayingKey: stayingSlotsToKey(stayingSlots),
        stayingLabel: formatStayingLabel(stayingSlots),
        containsRotationMove,
        orientationChanged,
        hasRotation: containsRotationMove || orientationChanged,
        finalTopCenter,
        finalFrontCenter,
        steps,
    };
}

export function buildAufQuestion({
    key = "",
    name = "",
    alg = "",
    source = "original",
    aufK = 0,
    mode = "auf-3d",
} = {}) {
    const k = ((Number(aufK) || 0) % 4 + 4) % 4;
    const kMove = k === 1 ? "U" : k === 2 ? "U2" : k === 3 ? "U'" : "";
    const inv = invertAlg(alg);
    const scrambleAlg = [kMove, inv].filter(Boolean).join(" ").trim();
    const scrambleFacelets = applyAlgTracked(scrambleAlg, SOLVED_3X3).finalFacelets;
    const run = applyAlgTracked(alg, scrambleFacelets);
    const lastTracked = run.steps[run.steps.length - 1].tracked;
    const stayingSlots = lastTracked.filter((t) => t.onFront).map((t) => t.slot);
    const answerAuf = computeRequiredAuf(run.finalFacelets);
    const finalTopCenter = run.finalFacelets[TOP_CENTER_INDEX];
    const finalFrontCenter = run.finalFacelets[FRONT_CENTER_INDEX];
    const orientationChanged = finalTopCenter !== "u" || finalFrontCenter !== "f";

    // 若公式把原本在前面顶排的某张贴纸留在了前面，标记为 staying=true。
    const stayingSet = new Set(stayingSlots);
    const steps = run.steps.map((step) => ({
        ...step,
        tracked: step.tracked.map((t) => ({ ...t, staying: stayingSet.has(t.slot) })),
    }));

    return {
        key: key || name,
        name,
        alg: String(alg || "").trim(),
        source,
        aufK: k,
        mode,
        scrambleAlg,
        scrambleFacelets,
        frontTopColors: FRONT_TOP_INDICES.map((idx) => scrambleFacelets[idx]),
        frontCenterColor: scrambleFacelets[FRONT_CENTER_INDEX],
        stayingSlots,
        stayingKey: stayingSlotsToKey(stayingSlots),
        stayingLabel: formatStayingLabel(stayingSlots),
        answerAuf,
        containsRotationMove: run.containsRotationMove,
        orientationChanged,
        hasRotation: run.containsRotationMove || orientationChanged,
        steps,
    };
}

export function loadAufCustomAlgs() {
    const raw = safeLS.get(AUF_CUSTOM_ALGS_KEY, {});
    return raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
}

export function saveAufCustomAlg(caseKey, alg) {
    const check = normalizeCustomAlg(alg);
    if (!check.ok) return { ok: false, error: check.error };
    const map = loadAufCustomAlgs();
    map[String(caseKey)] = check.alg;
    const saved = safeLS.set(AUF_CUSTOM_ALGS_KEY, map);
    return saved
        ? { ok: true, alg: check.alg }
        : { ok: false, error: "保存失败，请检查浏览器存储空间" };
}

export function deleteAufCustomAlg(caseKey) {
    const map = loadAufCustomAlgs();
    delete map[String(caseKey)];
    const saved = safeLS.set(AUF_CUSTOM_ALGS_KEY, map);
    if (!saved) return { ok: false, error: "删除失败，请检查浏览器存储空间" };
    // 删除自定义公式时，自动回退到原公式偏好。
    const prefs = loadAufAlgPrefs();
    if (prefs[String(caseKey)] === "custom") {
        delete prefs[String(caseKey)];
        safeLS.set(AUF_ALG_PREFS_KEY, prefs);
    }
    return { ok: true };
}

export function loadAufAlgPrefs() {
    const raw = safeLS.get(AUF_ALG_PREFS_KEY, {});
    return raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
}

export function saveAufAlgPref(caseKey, source) {
    const prefs = loadAufAlgPrefs();
    if (source === "custom") prefs[String(caseKey)] = "custom";
    else delete prefs[String(caseKey)];
    return safeLS.set(AUF_ALG_PREFS_KEY, prefs);
}

export function resolveCaseAlg(caseKey, originalAlg, customMap = {}, prefMap = {}) {
    const k = String(caseKey);
    const customAlg = typeof customMap?.[k] === "string" ? customMap[k].trim() : "";
    const hasCustom = Boolean(customAlg);
    const wantsCustom = prefMap?.[k] === "custom";
    if (wantsCustom && hasCustom) {
        return { alg: customAlg, source: "custom", customAlg, hasCustom };
    }
    return { alg: String(originalAlg || "").trim(), source: "original", customAlg, hasCustom };
}

export function getPllAufCases(db = null) {
    const root = db || (typeof window !== "undefined" ? window.CubeRootDB : null);
    const rows = root?.["3x3"]?.["PLL"] || [];
    return rows
        .filter((row) => Array.isArray(row) && row[0] && row[1])
        .map(([name, alg]) => ({
            key: `PLL:${name}`,
            name: String(name),
            family: "PLL",
            originalAlg: String(alg).trim(),
        }));
}

export function getZbllAufFamilies(db = null) {
    const root = db || (typeof window !== "undefined" ? window.CubeRootDB : null);
    const rows = (root?.["3x3"]?.["ZBLL"] || []).filter((row) => Array.isArray(row) && row[0] && row[1]);
    if (!rows.length) return [];
    const grouped = getFormulaFamilies("3x3", "ZBLL", rows);
    const sourceFamilies = grouped.length ? grouped : [{ key: "ZBLL", cases: rows }];
    return sourceFamilies.map(({ key, cases }) => ({
        key,
        cases: cases.map(([name, alg]) => ({
            key: `ZBLL:${name}`,
            name: String(name),
            family: key,
            originalAlg: String(alg).trim(),
        })),
    }));
}

export function getZbllAufCases(db = null) {
    return getZbllAufFamilies(db).flatMap((family) => family.cases);
}

export function getAufCasesForSet(setKey, db = null) {
    return setKey === "ZBLL" ? getZbllAufCases(db) : getPllAufCases(db);
}
