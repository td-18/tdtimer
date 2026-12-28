// 桥式板块页面：公式浏览与训练。
//
// 公式区复用公式库（src/formula.js）的「状态卡片 / 家族 → 公式 + 3D 演示」排版：
// 顶部按 双桥 / 基础 / 进阶 一排列出四个槽位与六个分类，点哪个下面只显示哪个；
// 训练复用计时、成绩与平面状态图，记录键沿用 td_records_3x3x3_桥式_<分类>。

import { getRandomAUF, randomOf, state } from "../state.js";
import { initTimer } from "../timer.js";
import { initRecordsUI, renderHist } from "../records.js";
import { invertAlg } from "../algInverse.js";
import { normalizeFormulaAlg, supportsRandomAUF } from "../algNotation.js";
import { renderFlatCube } from "../flatCubeView.js";
import { createEdgesMask, createPairMask, renderFormulaList } from "../formula.js";
import { getFormulaFamilies } from "../formulaFamilies.js";
import { loadTwisty } from "../twistyView.js";
import { ROUX_CATEGORY_GROUPS } from "../formulaSets.js";
import { getRouxSlotAlgSet } from "./algSets.js";
import { ROUX_SLOTS } from "./slotDefs.js";
import { listRouxSlotFastCases, listRouxSlotTableCases } from "./slots.js";

const SLOT_CATEGORY_KEY = "双桥成套公式";
const BASE_SLOT_ID = "base-edges";
const BASE_CATEGORY_KEY = "底棱公式";
const FAST_CATEGORY_KEY = "多备选公式";
const SLOT_IDS = Object.freeze(["fb-fl", "fb-lb", "sb-fr", "sb-rb"]);
const SLOT_SHORT_TITLES = Object.freeze({
    "fb-fl": "FL 槽",
    "fb-lb": "LB 槽",
    "sb-fr": "FR 槽",
    "sb-rb": "RB 槽",
});
// 槽位缩略图与演示的相机经度：转到槽位所在的一侧，LB / RB 在背面，默认视角看不到。
const SLOT_CAMERA_LONGITUDE = Object.freeze({
    "fb-fl": -45,
    "fb-lb": -135,
    "sb-fr": 45,
    "sb-rb": 135,
});
const LEVEL_DEFS = Object.freeze([
    { key: "slot", label: "成套公式" },
    { key: "perState", label: "逐状态公式" },
    { key: "basic", label: "基础" },
    { key: "advanced", label: "进阶" },
]);
// 公式区顶部选择的分组：四个双桥槽位各自独立，逐状态公式（底棱 / 多备选）单独分出，
// 再按基础 / 进阶列分类。逐状态分类里一个状态一张卡，点开看该状态的还原公式。
const SELECTOR_GROUPS = Object.freeze([
    { level: "slot", label: "双桥" },
    { level: "perState", label: "逐状态公式" },
    { level: "basic", label: "基础" },
    { level: "advanced", label: "进阶" },
]);

function categoryList(level) {
    if (level === "slot") {
        return [{ key: SLOT_CATEGORY_KEY, title: "双桥成套公式" }];
    }
    if (level === "perState") {
        return [
            { key: BASE_CATEGORY_KEY, title: "底棱逐状态公式" },
            { key: FAST_CATEGORY_KEY, title: "多备选逐状态公式" },
        ];
    }
    if (level === "basic") {
        return ROUX_CATEGORY_GROUPS.basic.map((key) => ({ key, title: key }));
    }
    return ROUX_CATEGORY_GROUPS.advanced.map((key) => ({ key, title: key }));
}

function allCategories() {
    return LEVEL_DEFS.flatMap((level) => categoryList(level.key));
}

function categoryRows(categoryKey) {
    const db = window.FormulaDB && window.FormulaDB["3x3"];
    const rows = db && db[categoryKey];
    return Array.isArray(rows) ? rows : [];
}

// 逐状态公式的行：一个状态一张卡，点开看该状态的还原公式。
// 底棱取最短表（每状态 1 条）；多备选取高 TPS 表，同一状态的最多 5 条备选
// 合并在同一张状态卡里（训练时只用第一条）。
const baseRowCache = new Map();
const fastRowCache = new Map();

function stateLabel(prefix, stateIndex, suffix) {
    return `${prefix} #${String(stateIndex).padStart(3, "0")}${suffix ? ` · ${suffix}` : ""}`;
}

// 底棱逐状态最短公式：每状态一条，名称带最短步数。
function baseStateRows() {
    if (!baseRowCache.has(BASE_SLOT_ID)) {
        const rows = listRouxSlotTableCases(BASE_SLOT_ID)
            .map((c) => [stateLabel("底棱", c.stateIndex, `${c.stm}步`), c.formula])
            .sort((a, b) => a[0].localeCompare(b[0], "en"));
        baseRowCache.set(BASE_SLOT_ID, rows);
    }
    return baseRowCache.get(BASE_SLOT_ID);
}

// 四槽多备选：一张状态卡 = 一个状态，第三个元素是该状态的全部备选公式
// （详情里逐条列出），卡片缩略图与训练用第一条（主解）。
function fastStateRows() {
    if (!fastRowCache.has("display")) {
        const rows = [];
        for (const slotId of SLOT_IDS) {
            const short = SLOT_SHORT_TITLES[slotId] || slotId;
            for (const c of listRouxSlotFastCases(slotId)) {
                const algs = c.algs.map((alg) => alg.formula);
                rows.push([
                    stateLabel(short, c.stateIndex),
                    algs[0],
                    algs.length > 1 ? algs : undefined,
                ]);
            }
        }
        rows.sort((a, b) => String(a[0]).localeCompare(String(b[0]), "en"));
        fastRowCache.set("display", rows);
    }
    return fastRowCache.get("display");
}

// 训练用：多备选每个状态只用第一条（主解）公式，保证打乱是单条公式的逆。
function fastTrainRows() {
    if (!fastRowCache.has("train")) {
        const rows = [];
        for (const slotId of SLOT_IDS) {
            const short = SLOT_SHORT_TITLES[slotId] || slotId;
            for (const c of listRouxSlotFastCases(slotId)) {
                rows.push([stateLabel(short, c.stateIndex), c.algs[0].formula]);
            }
        }
        rows.sort((a, b) => a[0].localeCompare(b[0], "en"));
        fastRowCache.set("train", rows);
    }
    return fastRowCache.get("train");
}

// 训练用的公式行：双桥成套公式合并四个槽位的标准公式，逐状态分类按状态取表，其余按分类取。
function rawRows(categoryKey) {
    if (categoryKey === SLOT_CATEGORY_KEY) {
        const rows = [];
        for (const slotId of SLOT_IDS) {
            const set = getRouxSlotAlgSet(slotId);
            if (!set) continue;
            for (const formula of set.formulas) {
                rows.push([`${set.title} · ${formula.name}`, formula.alg]);
            }
        }
        return rows;
    }
    if (categoryKey === BASE_CATEGORY_KEY) return baseStateRows();
    if (categoryKey === FAST_CATEGORY_KEY) return fastTrainRows();
    return categoryRows(categoryKey);
}

function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

// 公式区顶部选择的条目：槽位只列本槽的 41 条标准公式，并只给本槽的角和棱上色；
// 底棱 / 多备选按逐状态公式列出并按步数分组；分类只有一组公式。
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

function selectorEntries() {
    const entries = [];
    for (const slotId of SLOT_IDS) {
        const set = getRouxSlotAlgSet(slotId);
        const slot = ROUX_SLOTS.find((item) => item.id === slotId);
        if (!set || !slot) continue;
        const rows = set.formulas.map((formula) => [formula.name, formula.alg]);
        entries.push({
            key: slotId,
            level: "slot",
            short: SLOT_SHORT_TITLES[slotId] || set.title,
            title: set.title,
            note: slotPieceNote(slot),
            catKey: SLOT_CATEGORY_KEY,
            trainKey: SLOT_CATEGORY_KEY,
            trainLabel: "训练双桥成套公式",
            rows,
            count: rows.length,
            mask: slotMask(slot),
            cameraLongitude: SLOT_CAMERA_LONGITUDE[slotId],
        });
    }
    const baseSlot = ROUX_SLOTS.find((item) => item.id === BASE_SLOT_ID);
    if (baseSlot) {
        const rows = baseStateRows();
        entries.push({
            key: BASE_CATEGORY_KEY,
            level: "perState",
            short: "底棱",
            title: "底棱逐状态公式",
            note: `${slotPieceNote(baseSlot)} · 一个状态一条最短公式`,
            catKey: BASE_CATEGORY_KEY,
            trainKey: BASE_CATEGORY_KEY,
            trainLabel: "训练底棱公式",
            rows,
            count: rows.length,
            mask: slotMask(baseSlot),
        });
    }
    const fastRows = fastStateRows();
    if (fastRows.length) {
        entries.push({
            key: FAST_CATEGORY_KEY,
            level: "perState",
            short: "多备选",
            title: "四槽多备选逐状态公式",
            note: "四槽逐状态高 TPS 备选 · 一个状态的公式都在同一张卡里（最多 5 条）",
            trainKey: FAST_CATEGORY_KEY,
            trainLabel: "训练多备选公式",
            rows: fastRows,
            count: fastRows.length,
        });
    }
    for (const level of ["basic", "advanced"]) {
        for (const key of ROUX_CATEGORY_GROUPS[level]) {
            const rows = categoryRows(key);
            entries.push({ key, level, short: key, title: key, trainKey: key, rows, count: rows.length });
        }
    }
    return entries;
}

function createSelectorBar(entries, onPick) {
    const bar = document.createElement("div");
    bar.className = "subTab rouxCatBar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "桥式公式分类");
    for (const group of SELECTOR_GROUPS) {
        const list = entries.filter((entry) => entry.level === group.level);
        if (!list.length) continue;
        const wrap = document.createElement("div");
        wrap.className = "rouxCatGroup";
        const label = document.createElement("span");
        label.className = "rouxCatGroupLabel";
        label.textContent = group.label;
        wrap.appendChild(label);
        for (const entry of list) {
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
    }
}

// 内容区标题行：标题 + 数量说明 + 训练入口；进入家族 / 状态后由 renderer 自己的返回栏接管。
function createPanelHead(entry) {
    const head = document.createElement("div");
    head.className = "caseStateIntro rouxPanelHead";
    const title = document.createElement("b");
    const note = document.createElement("span");
    if (entry.note) {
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
    trainBtn.textContent = entry.trainLabel || (entry.mask ? "训练双桥成套公式" : "训练此分类");
    trainBtn.addEventListener("click", () => selectTrainingCategory(entry.trainKey));
    head.appendChild(title);
    if (note.textContent) head.appendChild(note);
    head.appendChild(trainBtn);
    return head;
}

function renderPanel(panel, entry) {
    clearNode(panel);
    if (!entry) return;
    panel.appendChild(createPanelHead(entry));
    const mount = document.createElement("div");
    if (entry.mask) {
        renderFormulaList(entry.rows, mount, "3x3", "3x3x3", entry.catKey || SLOT_CATEGORY_KEY, {
            intro: false,
            mask: entry.mask,
            cameraLongitude: entry.cameraLongitude,
        });
    } else {
        renderFormulaList(entry.rows, mount, "3x3", "3x3x3", entry.key, { intro: false });
    }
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
    let full = setup;
    if (supportsRandomAUF("3x3")) {
        full = `${getRandomAUF()}${setup} ${getRandomAUF()}`.trim();
    }
    state.scramble = full;
    if (dom.scrambleText) dom.scrambleText.textContent = `[${catKey} · ${name}] 打乱: ${full}`;
    if (dom.warnMsg) {
        dom.warnMsg.style.display = "block";
        dom.warnMsg.textContent = supportsRandomAUF("3x3")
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
            button.classList.toggle("active", button.dataset.rouxView === "training");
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
            button.classList.toggle("active", button.dataset.rouxView === view);
        }
    }
    if (view === "formula") renderFormulaView();
    else populateTrainCategories(dom.trainCat ? dom.trainCat.value : "");
}

export function initRouxBoard() {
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
}
