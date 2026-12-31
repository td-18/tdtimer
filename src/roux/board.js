// 桥式板块页面：公式浏览与训练。
//
// 公式区复用公式库（src/formula.js）的「状态卡片 / 家族 → 公式 + 3D 演示」排版：
// 顶部按 基础 / 进阶 两行列出分类，点哪个下面只显示哪个；
// 训练复用计时、成绩与平面状态图，记录键沿用 td_records_3x3x3_桥式_<分类>。

import { getRandomAUF, randomOf, state } from "../state.js";
import { initTimer } from "../timer.js";
import { initRecordsUI, renderHist } from "../records.js";
import { invertAlg } from "../algInverse.js";
import { normalizeFormulaAlg, supportsRandomAUF } from "../algNotation.js";
import { renderFlatCube } from "../flatCubeView.js";
import { createEdgesMask, createPairMask, createPiecesMask, renderFormulaList } from "../formula.js";
import { getFormulaFamilies } from "../formulaFamilies.js";
import { loadTwisty } from "../twistyView.js";
import { ROUX_CATEGORY_GROUPS, RENAMED_CATS } from "../formulaSets.js";
import { ROUX_SLOTS } from "./slotDefs.js";
import { listRouxLsFastCases, listRouxNonStandardFastCases, listRouxSlotFastCases } from "./slots.js";
import { parseBridgeQuery } from "../tutorialModel.js";
import { ROUX_LSE_1_ROWS } from "../../data/roux-lse-1.js";
import { ROUX_CMLL_EO_CONTROL_ROWS, ROUX_CMLL_EO_PRESERVE_ROWS } from "../../data/roux-cmll-eo.js";

const LSE_1_CAT = "LSE-1";
const CMLL_EO_CONTROL_CAT = "CMLL 控 EO";
const CMLL_EO_PRESERVE_CAT = "CMLL 保 EO";
const CMLL_EO_CORNERS = Object.freeze([0, 1, 2, 3]); // 顶层四角
// LSE-1 / EO4A 只看 LSE 六棱：UR / UF / UL / UB / DF / DB；角块、E 层棱与底棱全部隐藏。
const LSE_EDGES = Object.freeze([0, 1, 2, 3, 5, 7]);
// 双桥 / SBLS 只看桥块棱：DR / DL / FR / FL / BL / BR（去掉全部 LSE 六棱，含 M 棱与顶层棱）。
const BRIDGE_EDGES = Object.freeze([4, 6, 8, 9, 10, 11]);
const BRIDGE_CORNERS = Object.freeze([4, 5, 6, 7]); // 只保留底层四角
const SBLS_CORNERS = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]); // SBLS 保留全部角块
const BASE_SLOT_ID = "base-edges";
const BASE_CATEGORY_KEY = "底棱公式";
const SLOT_IDS = Object.freeze(["fb-fl", "fb-lb", "sb-fr", "sb-rb"]);
const SLOT_SHORT_TITLES = Object.freeze({
    "fb-fl": "FL 槽",
    "fb-lb": "BL 槽",
    "sb-fr": "FR 槽",
    "sb-rb": "BR 槽",
});
// 槽位训练记录键沿用旧槽名，避免既有成绩换键丢失。
const SLOT_TRAIN_KEYS = Object.freeze({
    "fb-fl": "FL 槽公式",
    "fb-lb": "LB 槽公式",
    "sb-fr": "FR 槽公式",
    "sb-rb": "RB 槽公式",
});
// 槽位缩略图与演示的相机经度：转到槽位所在的一侧，BL / BR 在背面，默认视角看不到。
// 各槽再偏 15°，让外侧主色更靠近画面中心：FL / FR 看绿，BL / BR 看蓝。
const SLOT_CAMERA_LONGITUDE = Object.freeze({
    "fb-fl": -30,
    "fb-lb": -120,
    "sb-fr": 30,
    "sb-rb": 150,
});
// 四槽按桥归组：左桥（FL + BL）、右桥（FR + BR）；key 沿用旧训练记录键。
const BRIDGE_GROUP_DEFS = Object.freeze([
    Object.freeze({ key: "第一桥公式", short: "左桥", title: "左桥逐状态公式", slots: ["fb-fl", "fb-lb"] }),
    Object.freeze({ key: "第二桥公式", short: "右桥", title: "右桥逐状态公式", slots: ["sb-fr", "sb-rb"] }),
]);
// LS（Last Slot）分类：槽内一块已在槽位（可扭转 / 翻转），另一块在顶层。
// E = 棱在槽 + 角在顶层，C = 角在槽 + 棱在顶层；先分 E-LS / C-LS，再按前（FL / FR）、
// 后（BL / BR）合并为两组，每组 48 状态（每槽 24 条）。
const LS_CATEGORY_DEFS = Object.freeze([
    Object.freeze({ key: "E-LS-F", kind: "edge", slots: Object.freeze(["fb-fl", "sb-fr"]) }),
    Object.freeze({ key: "E-LS-B", kind: "edge", slots: Object.freeze(["fb-lb", "sb-rb"]) }),
    Object.freeze({ key: "C-LS-F", kind: "corner", slots: Object.freeze(["fb-fl", "sb-fr"]) }),
    Object.freeze({ key: "C-LS-B", kind: "corner", slots: Object.freeze(["fb-lb", "sb-rb"]) }),
]);
// 非标分类：既非标准态（两片都在顶层）也非 E/C-LS 的逐状态公式。
// 按前（FL / FR）、后（BL / BR）合并为两组，每组内各槽按原状态顺序重编 001–N。
const NON_STANDARD_CATEGORY_DEFS = Object.freeze([
    Object.freeze({
        key: "非标-F",
        title: "非标 · 前（FL / FR 槽）",
        slots: Object.freeze(["fb-fl", "sb-fr"]),
    }),
    Object.freeze({
        key: "非标-B",
        title: "非标 · 后（BL / BR 槽）",
        slots: Object.freeze(["fb-lb", "sb-rb"]),
    }),
]);
const LEVEL_DEFS = Object.freeze([
    { key: "basic", label: "基础" },
    { key: "advanced", label: "进阶" },
]);
// 公式区顶部选择的分组：基础一行、进阶换行；逐状态分类与非标同套状态卡形式。
const SELECTOR_GROUPS = Object.freeze([
    { level: "basic", label: "基础" },
    { level: "advanced", label: "进阶" },
]);
// 顶部下拉合并：基础四槽收进 per state，进阶 E-LS / C-LS 各自按前 / 后二选一。
const SELECTOR_MENU_DEFS = Object.freeze([
    Object.freeze({
        level: "basic",
        key: "per-state",
        label: "per state",
        title: "逐状态公式 · FL 槽 / BL 槽 / FR 槽 / BR 槽",
        children: Object.freeze(SLOT_IDS.map(slotTrainKey)),
    }),
    Object.freeze({
        level: "advanced",
        key: "E-LS",
        label: "E-LS",
        title: "E-LS-F / E-LS-B",
        children: Object.freeze(["E-LS-F", "E-LS-B"]),
    }),
    Object.freeze({
        level: "advanced",
        key: "C-LS",
        label: "C-LS",
        title: "C-LS-F / C-LS-B",
        children: Object.freeze(["C-LS-F", "C-LS-B"]),
    }),
    Object.freeze({
        level: "advanced",
        key: "CMLL-EO",
        label: "CMLL+EO",
        title: "CMLL 控 EO / CMLL 保 EO",
        children: Object.freeze([CMLL_EO_CONTROL_CAT, CMLL_EO_PRESERVE_CAT]),
    }),
]);

function slotTrainKey(slotId) {
    return SLOT_TRAIN_KEYS[slotId] || `${SLOT_SHORT_TITLES[slotId]}公式`;
}

function categoryList(level) {
    if (level === "basic") {
        return [
            ...SLOT_IDS.map((slotId) => ({ key: slotTrainKey(slotId), title: `${SLOT_SHORT_TITLES[slotId]}逐状态公式` })),
            ...ROUX_CATEGORY_GROUPS.basic.map((key) => ({ key, title: key })),
            { key: BASE_CATEGORY_KEY, title: "底棱逐状态公式" },
        ];
    }
    return [
        ...BRIDGE_GROUP_DEFS.map((group) => ({ key: group.key, title: group.title })),
        ...LS_CATEGORY_DEFS.map((def) => ({ key: def.key, title: def.key })),
        ...NON_STANDARD_CATEGORY_DEFS.map((def) => ({ key: def.key, title: def.title })),
        ...ROUX_CATEGORY_GROUPS.advanced.map((key) => ({ key, title: key })),
    ];
}

function allCategories() {
    return LEVEL_DEFS.flatMap((level) => categoryList(level.key));
}

function categoryRows(categoryKey) {
    // 展示名（非标 / 伪槽）→ 数据原始键（Adv F2L / Pseudo F2L）。
    const dbKey = Object.entries(RENAMED_CATS).find(([, renamed]) => renamed === categoryKey)?.[0] || categoryKey;
    const db = window.FormulaDB && window.FormulaDB["3x3"];
    const rows = db && db[dbKey];
    return Array.isArray(rows) ? rows : [];
}

// 逐状态公式的行：一个状态一张卡，点开看该状态的还原公式。
// 五个槽都用高 TPS 多备选表（主解 + 备选，同一状态的备选都挂在同一张卡里）。
// 行的第三个元素是备选公式数组（详情里逐条列出）；第二元素是主解，训练与缩略图都用它。
const stateRowCache = new Map();

function stateLabel(prefix, stateIndex) {
    return `${prefix} #${String(stateIndex).padStart(3, "0")}`;
}

// 槽位逐状态公式：一个状态的公式都在同一张卡里（主解在前，最多 5 条）。
function slotStateRows(slotId) {
    if (!stateRowCache.has(slotId)) {
        const prefix = slotId === BASE_SLOT_ID ? "底棱" : (SLOT_SHORT_TITLES[slotId] || slotId);
        const rows = listRouxSlotFastCases(slotId)
            .map((c) => {
                const algs = c.algs.map((alg) => alg.formula);
                return [
                    stateLabel(prefix, c.stateIndex),
                    algs[0],
                    algs.length > 1 ? algs : undefined,
                ];
            })
            .sort((a, b) => String(a[0]).localeCompare(String(b[0]), "en"));
        stateRowCache.set(slotId, rows);
    }
    return stateRowCache.get(slotId);
}

// LS / 非标逐状态公式：按槽位顺序合并，每槽内按「位置类型 + 朝向字母」命名。
// 名称形如 TS-a01：TS = 角在顶层 / 棱在错误槽，a = 角朝向 0 × 棱不翻，01 为同槽同组内
// 按原状态顺序的序号。
function letteredSlotRows(cacheKey, slotIds, listCasesForSlot) {
    if (!stateRowCache.has(cacheKey)) {
        const rows = [];
        for (const slotId of slotIds) {
            const cases = listCasesForSlot(slotId).sort((a, b) => a.stateIndex - b.stateIndex);
            const counters = new Map();
            for (const c of cases) {
                const group = `${c.location}-${c.orientation}`;
                const serial = (counters.get(group) || 0) + 1;
                counters.set(group, serial);
                const label = `${SLOT_SHORT_TITLES[slotId] || slotId} ${group}${String(serial).padStart(2, "0")}`;
                const algs = c.algs.map((alg) => alg.formula);
                rows.push([
                    label,
                    algs[0],
                    algs.length > 1 ? algs : undefined,
                ]);
            }
        }
        stateRowCache.set(cacheKey, rows);
    }
    return stateRowCache.get(cacheKey);
}

// LS 逐状态公式：E-LS = 棱在本位、角在顶层（TH），C-LS = 角在本位、棱在顶层（HT）。
function lsSlotRows(kind, slotIds) {
    return letteredSlotRows(
        `ls:${kind}:${slotIds.join(",")}`,
        slotIds,
        (slotId) => listRouxLsFastCases(kind, [slotId]),
    );
}

// 非标逐状态公式：同样按前 / 后方向合并两槽。
function nonStandardSlotRows(slotIds) {
    return letteredSlotRows(
        `nonstd:${slotIds.join(",")}`,
        slotIds,
        (slotId) => listRouxNonStandardFastCases([slotId]),
    );
}

// 训练用的公式行：逐状态分类直接用状态卡行（打乱只取行里的主解公式），其余按分类取。
function rawRows(categoryKey) {
    if (categoryKey === BASE_CATEGORY_KEY) return slotStateRows(BASE_SLOT_ID);
    if (SLOT_IDS.some((slotId) => slotTrainKey(slotId) === categoryKey)) {
        return slotStateRows(SLOT_IDS.find((slotId) => slotTrainKey(slotId) === categoryKey));
    }
    const group = BRIDGE_GROUP_DEFS.find((item) => item.key === categoryKey);
    if (group) return group.slots.flatMap((slotId) => slotStateRows(slotId));
    const ls = LS_CATEGORY_DEFS.find((item) => item.key === categoryKey);
    if (ls) return lsSlotRows(ls.kind, ls.slots);
    const nonStandard = NON_STANDARD_CATEGORY_DEFS.find((item) => item.key === categoryKey);
    if (nonStandard) return nonStandardSlotRows(nonStandard.slots);
    return categoryRows(categoryKey);
}

function registerRouxLse1LookRows() {
    const db = window.FormulaDB && window.FormulaDB["3x3"];
    if (!db) return;
    db[LSE_1_CAT] = ROUX_LSE_1_ROWS;
    db[CMLL_EO_CONTROL_CAT] = ROUX_CMLL_EO_CONTROL_ROWS;
    db[CMLL_EO_PRESERVE_CAT] = ROUX_CMLL_EO_PRESERVE_ROWS;
}

function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

// 公式区顶部选择的条目：基础 / 进阶两行；逐状态分类一个状态一张卡。
function slotPieceNote(slot) {
    return `本槽 = ${slot.ownPieces.map((piece) => piece.name).join(" + ")}`;
}

function slotMask(slot) {
    const edges = slot.ownPieces.filter((piece) => piece.type === "edge").map((piece) => piece.id);
    if (slot.ownPieces.every((piece) => piece.type === "edge")) {
        return createEdgesMask(edges);
    }
    const corner = slot.ownPieces.find((piece) => piece.type === "corner");
    const edge = slot.ownPieces.find((piece) => piece.type === "edge");
    return createPairMask(corner.id, edge.id);
}

// LS 状态只显示本槽完成时已还原的部分（含前序槽 / 左桥）和要还原的 LS 角棱块，其余色块隐藏。
const lsViewCache = new Map();
function lsSlotView(slotId) {
    if (lsViewCache.has(slotId)) return lsViewCache.get(slotId);
    const slot = ROUX_SLOTS.find((item) => item.id === slotId);
    if (!slot || !slot.ownPieces.some((piece) => piece.type === "corner")) return null;
    const pieces = [...slot.pieces];
    if (slot.preserveLeft) {
        const leftBlock = ROUX_SLOTS.find((item) => item.id === "fb-lb");
        if (leftBlock) pieces.push(...leftBlock.pieces);
    }
    const corners = [...new Set(pieces.filter((piece) => piece.type === "corner").map((piece) => piece.id))];
    const edges = [...new Set(pieces.filter((piece) => piece.type === "edge").map((piece) => piece.id))];
    const view = {
        mask: createPiecesMask(corners, edges),
        cameraLongitude: SLOT_CAMERA_LONGITUDE[slotId],
    };
    lsViewCache.set(slotId, view);
    return view;
}

function selectorEntries() {
    const entries = [];
    for (const slotId of SLOT_IDS) {
        const slot = ROUX_SLOTS.find((item) => item.id === slotId);
        if (!slot) continue;
        const rows = slotStateRows(slotId);
        if (!rows.length) continue;
        entries.push({
            key: slotTrainKey(slotId),
            level: "basic",
            short: SLOT_SHORT_TITLES[slotId] || slotId,
            title: `${slot.title}逐状态公式`,
            note: `${slotPieceNote(slot)} · 一个状态的公式都在同一张卡里（最多 5 条）`,
            catKey: slotTrainKey(slotId),
            trainKey: slotTrainKey(slotId),
            rows,
            count: rows.length,
            mask: slotMask(slot),
            cameraLongitude: SLOT_CAMERA_LONGITUDE[slotId],
        });
    }
    for (const key of ROUX_CATEGORY_GROUPS.basic) {
        const rows = categoryRows(key);
        const entry = { key, level: "basic", short: key, title: key, trainKey: key, rows, count: rows.length };
        if (key === "EO4A") entry.mask = createEdgesMask(LSE_EDGES);
        entries.push(entry);
    }
    const baseSlot = ROUX_SLOTS.find((item) => item.id === BASE_SLOT_ID);
    if (baseSlot) {
        const rows = slotStateRows(BASE_SLOT_ID);
        entries.push({
            key: BASE_CATEGORY_KEY,
            level: "basic",
            short: "底棱",
            title: "底棱逐状态公式",
            note: `${slotPieceNote(baseSlot)} · 一个状态的公式都在同一张卡里（最多 5 条）`,
            catKey: BASE_CATEGORY_KEY,
            trainKey: BASE_CATEGORY_KEY,
            rows,
            count: rows.length,
            mask: slotMask(baseSlot),
        });
    }
    for (const group of BRIDGE_GROUP_DEFS) {
        const rows = group.slots.flatMap((slotId) => slotStateRows(slotId));
        if (!rows.length) continue;
        const slotNames = group.slots.map((slotId) => SLOT_SHORT_TITLES[slotId] || slotId).join(" + ");
        entries.push({
            key: group.key,
            level: "advanced",
            short: group.short,
            title: group.title,
            note: `${slotNames} · 一个状态的公式都在同一张卡里（最多 5 条）`,
            catKey: group.key,
            trainKey: group.key,
            rows,
            count: rows.length,
            mask: createPiecesMask(BRIDGE_CORNERS, BRIDGE_EDGES),
        });
    }
    for (const def of LS_CATEGORY_DEFS) {
        const rows = lsSlotRows(def.kind, def.slots);
        if (!rows.length) continue;
        const perSlot = rows.length / def.slots.length;
        const rowViews = def.slots.flatMap((slotId) => {
            const view = lsSlotView(slotId);
            return Array.from({ length: perSlot }, () => view);
        });
        entries.push({
            key: def.key,
            level: "advanced",
            short: def.key,
            title: def.key,
            note: "",
            catKey: def.key,
            trainKey: def.key,
            rows,
            rowViews,
            count: rows.length,
        });
    }
    for (const def of NON_STANDARD_CATEGORY_DEFS) {
        const rows = nonStandardSlotRows(def.slots);
        if (!rows.length) continue;
        const perSlot = rows.length / def.slots.length;
        const rowViews = def.slots.flatMap((slotId) => {
            const view = lsSlotView(slotId);
            return Array.from({ length: perSlot }, () => view);
        });
        entries.push({
            key: def.key,
            level: "advanced",
            short: def.key,
            title: def.title,
            note: "",
            catKey: def.key,
            trainKey: def.key,
            rows,
            rowViews,
            count: rows.length,
        });
    }
    for (const key of ROUX_CATEGORY_GROUPS.advanced) {
        const rows = categoryRows(key);
        const entry = { key, level: "advanced", short: key, title: key, trainKey: key, rows, count: rows.length };
        if (key === LSE_1_CAT) entry.mask = createEdgesMask(LSE_EDGES);
        if (key === CMLL_EO_CONTROL_CAT || key === CMLL_EO_PRESERVE_CAT) {
            entry.mask = createPiecesMask(CMLL_EO_CORNERS, LSE_EDGES);
        }
        if (key === "SBLS") entry.mask = createPiecesMask(SBLS_CORNERS, BRIDGE_EDGES);
        entries.push(entry);
    }
    return entries;
}

function closeSelectorMenus(bar) {
    if (!bar) return;
    for (const drop of bar.querySelectorAll(".rouxCatDrop.open")) {
        drop.classList.remove("open");
        const button = drop.querySelector("button[data-menu-key]");
        const menu = drop.querySelector(".rouxCatMenu");
        if (button) button.setAttribute("aria-expanded", "false");
        if (menu) menu.hidden = true;
    }
}

function createSelectorMenu(menuDef, menuEntries, onPick, bar) {
    const drop = document.createElement("div");
    drop.className = "rouxCatDrop";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rouxCatMenuBtn";
    button.dataset.menuKey = menuDef.key;
    button.title = menuDef.title;
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
    button.textContent = menuDef.label;
    const caret = document.createElement("span");
    caret.className = "rouxCatCaret";
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = "▾";
    button.appendChild(caret);
    const count = document.createElement("span");
    count.className = "catCount";
    count.textContent = String(menuEntries.reduce((total, entry) => total + entry.count, 0));
    button.appendChild(count);
    button._rouxChildKeys = menuDef.children;

    const menu = document.createElement("div");
    menu.className = "rouxCatMenu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", menuDef.label);
    menu.hidden = true;
    for (const entry of menuEntries) {
        const item = document.createElement("button");
        item.type = "button";
        item.dataset.entryKey = entry.key;
        item.setAttribute("role", "menuitemradio");
        item.setAttribute("aria-checked", "false");
        item.title = entry.title;
        item.textContent = entry.short;
        const itemCount = document.createElement("span");
        itemCount.className = "catCount";
        itemCount.textContent = String(entry.count);
        item.appendChild(itemCount);
        item.addEventListener("click", () => {
            closeSelectorMenus(bar);
            onPick(entry.key);
        });
        menu.appendChild(item);
    }

    button.addEventListener("click", () => {
        const willOpen = !drop.classList.contains("open");
        closeSelectorMenus(bar);
        if (!willOpen) return;
        drop.classList.add("open");
        const rect = drop.getBoundingClientRect();
        drop.classList.toggle("menuRight", rect.left + 170 > window.innerWidth - 8);
        button.setAttribute("aria-expanded", "true");
        menu.hidden = false;
    });
    drop.appendChild(button);
    drop.appendChild(menu);
    return drop;
}

function createSelectorBar(entries, onPick) {
    const bar = document.createElement("div");
    bar.className = "subTab rouxCatBar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "桥式公式分类");
    const menuByChild = new Map();
    for (const menuDef of SELECTOR_MENU_DEFS) {
        for (const childKey of menuDef.children) menuByChild.set(childKey, menuDef);
    }
    for (const group of SELECTOR_GROUPS) {
        const list = entries.filter((entry) => entry.level === group.level);
        if (!list.length) continue;
        const wrap = document.createElement("div");
        wrap.className = "rouxCatGroup";
        const label = document.createElement("span");
        label.className = "rouxCatGroupLabel";
        label.textContent = group.label;
        wrap.appendChild(label);
        const renderedMenus = new Set();
        for (const entry of list) {
            const menuDef = menuByChild.get(entry.key);
            if (menuDef) {
                if (renderedMenus.has(menuDef.key)) continue;
                renderedMenus.add(menuDef.key);
                const menuEntries = menuDef.children
                    .map((key) => list.find((item) => item.key === key))
                    .filter(Boolean);
                if (menuEntries.length) {
                    wrap.appendChild(createSelectorMenu(menuDef, menuEntries, onPick, bar));
                }
                continue;
            }
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.entryKey = entry.key;
            button.title = entry.title;
            button.textContent = entry.short;
            const count = document.createElement("span");
            count.className = "catCount";
            count.textContent = String(entry.count);
            button.appendChild(count);
            button.addEventListener("click", () => onPick(entry.key));
            wrap.appendChild(button);
        }
        bar.appendChild(wrap);
    }
    return bar;
}

function syncSelectorBar(bar, activeKey) {
    for (const button of bar.querySelectorAll("button[data-entry-key]")) {
        const active = button.dataset.entryKey === activeKey;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
        if (button.getAttribute("role") === "menuitemradio") {
            button.setAttribute("aria-checked", active ? "true" : "false");
        }
    }
    for (const button of bar.querySelectorAll("button[data-menu-key]")) {
        const active = (button._rouxChildKeys || []).includes(activeKey);
        button.classList.toggle("active", active);
    }
}

// 内容区标题行：标题 + 数量说明 + 训练入口；进入家族 / 状态后由 renderer 自己的返回栏接管。
function createPanelHead(entry) {
    const head = document.createElement("div");
    head.className = "caseStateIntro rouxPanelHead";
    const title = document.createElement("b");
    const note = document.createElement("span");
    if (entry.note !== undefined) {
        title.textContent = entry.title;
        note.textContent = entry.note;
    } else {
        const families = getFormulaFamilies("3x3", entry.key, entry.rows);
        title.textContent = families.length > 1 ? `${entry.key} · 分类` : entry.key;
        note.textContent = families.length > 1
            ? `共 ${families.length} 组 / ${entry.count.toLocaleString()} 个 case · 点击分类查看公式`
            : `共 ${entry.count.toLocaleString()} 个 case · 点击状态查看公式`;
    }
    const trainBtn = document.createElement("button");
    trainBtn.type = "button";
    trainBtn.className = "rouxTrainJump";
    trainBtn.textContent = "训练此分类";
    trainBtn.addEventListener("click", () => selectTrainingCategory(entry.trainKey));
    head.appendChild(title);
    head.appendChild(note);
    head.appendChild(trainBtn);
    return head;
}

function renderPanel(panel, entry) {
    clearNode(panel);
    if (!entry) return;
    panel.appendChild(createPanelHead(entry));
    const mount = document.createElement("div");
    const renderOptions = { intro: false };
    if (entry.rowViews) {
        renderOptions.rowView = (row, index) => entry.rowViews[index] || null;
    } else if (entry.mask) {
        renderOptions.mask = entry.mask;
        renderOptions.cameraLongitude = entry.cameraLongitude;
    }
    renderFormulaList(entry.rows, mount, "3x3", "3x3x3", entry.catKey || entry.key, renderOptions);
    panel.appendChild(mount);
}

let currentView = "formula";
let currentEntryKey = "";
let rouxTimer = null;
let dom = {};

function renderFormulaView() {
    if (!dom.formulaContent) return;
    clearNode(dom.formulaContent);
    const entries = selectorEntries();
    if (!entries.some((entry) => entry.key === currentEntryKey)) {
        currentEntryKey = entries.length ? entries[0].key : "";
    }
    const panel = document.createElement("section");
    panel.className = "rouxPanel";
    const bar = createSelectorBar(entries, (key) => {
        if (key === currentEntryKey) return;
        currentEntryKey = key;
        syncSelectorBar(bar, key);
        renderPanel(panel, entries.find((entry) => entry.key === key));
    });
    syncSelectorBar(bar, currentEntryKey);
    renderPanel(panel, entries.find((entry) => entry.key === currentEntryKey));
    dom.formulaContent.appendChild(bar);
    dom.formulaContent.appendChild(panel);
}

function populateTrainCategories(selected = "") {
    if (!dom.trainCat) return;
    while (dom.trainCat.firstChild) dom.trainCat.removeChild(dom.trainCat.firstChild);
    for (const level of LEVEL_DEFS) {
        const group = document.createElement("optgroup");
        group.label = level.label;
        for (const entry of categoryList(level.key)) {
            const option = document.createElement("option");
            option.value = entry.key;
            option.textContent = `${entry.title}（${rawRows(entry.key).length}）`;
            group.appendChild(option);
        }
        dom.trainCat.appendChild(group);
    }
    const entries = allCategories();
    if (selected && entries.some((entry) => entry.key === selected)) {
        dom.trainCat.value = selected;
    } else if (entries.length) {
        dom.trainCat.value = entries[0].key;
    }
    dom.trainCat.disabled = false;
}

function nextRouxTrainingCase() {
    const mode = state.trainMode;
    if (!mode) return false;
    const catKey = mode[2];
    const cases = rawRows(catKey);
    if (!cases.length) {
        state.scramble = "";
        if (dom.scrambleText) dom.scrambleText.textContent = "该分类暂无公式";
        if (dom.warnMsg) {
            dom.warnMsg.style.display = "block";
            dom.warnMsg.textContent = "⚠️ 该分类暂无可用公式";
        }
        return false;
    }
    let picked = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
        picked = randomOf(cases);
        if (cases.length < 2 || catKey + "|" + picked[0] !== state.trainCase) break;
    }
    const [name, alg] = picked;
    state.trainCase = `${catKey}|${name}`;
    const displayAlg = normalizeFormulaAlg("3x3", alg);
    const setup = invertAlg(displayAlg);
    const allowAuf = supportsRandomAUF("3x3") && catKey !== LSE_1_CAT;
    let full = setup;
    if (allowAuf) {
        full = `${getRandomAUF()}${setup} ${getRandomAUF()}`.trim();
    }
    state.scramble = full;
    if (dom.scrambleText) dom.scrambleText.textContent = `[${catKey} · ${name}] 打乱: ${full}`;
    if (dom.warnMsg) {
        dom.warnMsg.style.display = "block";
        dom.warnMsg.textContent = allowAuf
            ? "提示: 做原公式（注意 AUF）即可复原"
            : "提示: 打乱为公式的逆序，做原公式即可复原";
    }
    if (dom.scrambleCube) {
        renderFlatCube(dom.scrambleCube, {
            puzzle: "3x3x3",
            alg: full,
            label: `${catKey} ${name} 训练状态`,
        });
    }
    return true;
}

function syncTrainingButtons() {
    const active = Boolean(state.trainMode);
    if (dom.startTrain) {
        dom.startTrain.disabled = active;
        dom.startTrain.style.display = active ? "none" : "inline-block";
    }
    if (dom.stopTrain) {
        dom.stopTrain.style.display = active ? "inline-block" : "none";
    }
    if (dom.trainCat) dom.trainCat.disabled = active;
}

function stopRouxTraining() {
    state.trainMode = null;
    state.trainCase = "";
    state.scramble = "";
    if (rouxTimer) rouxTimer.external.reset();
    if (dom.scrambleText) dom.scrambleText.textContent = "请选择桥式训练分类";
    if (dom.warnMsg) {
        dom.warnMsg.style.display = "none";
        dom.warnMsg.textContent = "";
    }
    if (dom.scrambleCube) {
        renderFlatCube(dom.scrambleCube, {
            puzzle: "3x3x3",
            alg: "",
            label: "桥式训练待开始",
        });
    }
    syncTrainingButtons();
    if (dom.build) dom.build();
    renderHist();
}

function startRouxTraining() {
    if (!dom.trainCat) return false;
    const catKey = dom.trainCat.value;
    if (!catKey) return false;
    state.trainMode = ["3x3x3", "桥式", catKey];
    state.trainCase = "";
    if (rouxTimer) rouxTimer.external.reset();
    if (!nextRouxTrainingCase()) {
        state.trainMode = null;
        state.trainCase = "";
        syncTrainingButtons();
        return false;
    }
    syncTrainingButtons();
    renderHist();
    if (dom.historyTab) dom.historyTab.click();
    return true;
}

function selectTrainingCategory(catKey) {
    currentView = "training";
    if (dom.formulaPanel) dom.formulaPanel.hidden = true;
    if (dom.trainingPanel) dom.trainingPanel.hidden = false;
    if (dom.viewButtons) {
        for (const button of dom.viewButtons) {
            const active = button.dataset.rouxView === "training";
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        }
    }
    const entries = allCategories();
    if (!entries.some((entry) => entry.key === catKey)) return;
    populateTrainCategories(catKey);
    const startBtn = dom.startTrain;
    if (startBtn) startBtn.focus();
}

function setView(view) {
    if (view === currentView) return;
    if (currentView === "training" && state.trainMode) stopRouxTraining();
    currentView = view;
    if (dom.formulaPanel) dom.formulaPanel.hidden = view !== "formula";
    if (dom.trainingPanel) dom.trainingPanel.hidden = view !== "training";
    if (dom.viewButtons) {
        for (const button of dom.viewButtons) {
            const active = button.dataset.rouxView === view;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        }
    }
    if (view === "formula") renderFormulaView();
    else populateTrainCategories(dom.trainCat ? dom.trainCat.value : "");
}

export function initRouxBoard() {
    registerRouxLse1LookRows();
    dom = {
        formulaPanel: document.getElementById("rouxFormulaPanel"),
        formulaContent: document.getElementById("rouxFormulaContent"),
        trainingPanel: document.getElementById("rouxTrainingPanel"),
        trainCat: document.getElementById("rouxTrainCat"),
        startTrain: document.getElementById("btnStartTrain"),
        stopTrain: document.getElementById("btnStopTrain"),
        scrambleText: document.getElementById("scrambleText"),
        warnMsg: document.getElementById("warnMsg"),
        scrambleCube: document.getElementById("scrambleCube"),
        historyTab: document.getElementById("btnHistoryTab"),
        build: null,
        viewButtons: [...document.querySelectorAll("[data-roux-view]")],
    };
    dom.build = () => populateTrainCategories(dom.trainCat ? dom.trainCat.value : "");

    initRecordsUI();
    rouxTimer = initTimer({
        onStop: () => nextRouxTrainingCase(),
    });

    document.addEventListener("click", (event) => {
        for (const drop of document.querySelectorAll(".rouxCatDrop.open")) {
            if (drop.contains(event.target)) continue;
            const bar = drop.closest(".rouxCatBar");
            closeSelectorMenus(bar);
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeSelectorMenus(document.querySelector(".rouxCatBar"));
    });

    for (const button of dom.viewButtons) {
        button.addEventListener("click", () => setView(button.dataset.rouxView));
    }
    if (dom.startTrain) dom.startTrain.addEventListener("click", startRouxTraining);
    if (dom.stopTrain) dom.stopTrain.addEventListener("click", stopRouxTraining);
    const nextBtn = document.getElementById("newScrambleBtn");
    if (nextBtn) {
        nextBtn.addEventListener("click", () => {
            if (state.trainMode) nextRouxTrainingCase();
        });
    }

    loadTwisty();
    renderFormulaView();
    populateTrainCategories();
    stopRouxTraining();

    const query = parseBridgeQuery(window.location.search);
    if (query.view === "training" && query.cat) {
        const valid = allCategories().some((entry) => entry.key === query.cat);
        if (valid) {
            selectTrainingCategory(query.cat);
            startRouxTraining();
        }
    }
}
