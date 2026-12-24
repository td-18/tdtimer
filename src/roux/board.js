// 桥式板块页面：基础 / 进阶的公式浏览与训练。
//
// 数据：data/cuberoot.js 的桥式分类（2-Look CMLL、EO4A、CMLL、OH CMLL、SBLS、LSE-EOLR）
// 与双桥成套公式；训练复用计时、成绩与平面状态图，记录键沿用
// td_records_3x3x3_桥式_<分类>。

import { getRandomAUF, randomOf, state } from "../state.js";
import { initTimer } from "../timer.js";
import { initRecordsUI, renderHist } from "../records.js";
import { invertAlg } from "../algInverse.js";
import { normalizeFormulaAlg, supportsRandomAUF } from "../algNotation.js";
import { renderFlatCube } from "../flatCubeView.js";
import { getFormulaFamilies } from "../formulaFamilies.js";
import { ROUX_CATEGORY_GROUPS } from "../formulaSets.js";
import { getRouxSlotAlgSet } from "./algSets.js";

const SLOT_CATEGORY_KEY = "双桥成套公式";
const SLOT_IDS = Object.freeze(["fb-fl", "fb-lb", "sb-fr", "sb-rb"]);

function categoryList(level) {
    if (level === "basic") {
        return [
            {
                key: SLOT_CATEGORY_KEY,
                title: "双桥成套公式",
                note: "FL / LB / FR / RB 四槽共用 F2L 41 条，配抽块触发与 AUF",
            },
            ...ROUX_CATEGORY_GROUPS.basic.map((key) => ({ key, title: key, note: "" })),
        ];
    }
    return ROUX_CATEGORY_GROUPS.advanced.map((key) => ({ key, title: key, note: "" }));
}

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
    const db = window.FormulaDB && window.FormulaDB["3x3"];
    const rows = db && db[categoryKey];
    return Array.isArray(rows) ? rows : [];
}

function makeFormulaGrid(rows, className = "rouxFormulaGrid") {
    const grid = document.createElement("div");
    grid.className = className;
    for (const [name, alg] of rows) {
        const item = document.createElement("div");
        item.className = "rouxFormulaItem";
        const nameEl = document.createElement("span");
        nameEl.className = "rouxFormulaName";
        nameEl.textContent = name;
        const algEl = document.createElement("code");
        algEl.textContent = alg;
        item.appendChild(nameEl);
        item.appendChild(algEl);
        grid.appendChild(item);
    }
    return grid;
}

function renderSlotAlgSet(container, slotId) {
    const detail = getRouxSlotAlgSet(slotId);
    while (container.firstChild) container.removeChild(container.firstChild);
    if (!detail) return;

    const intro = document.createElement("p");
    intro.className = "rouxFormulaNote";
    intro.textContent = `${detail.title}：${detail.hint}。顶层或本槽先用 AUF 对齐 41 条标准公式；底层/异槽先用抽块触发。`;
    container.appendChild(intro);

    const triggerTitle = document.createElement("h4");
    triggerTitle.textContent = "抽块触发";
    container.appendChild(triggerTitle);
    const triggerGrid = document.createElement("div");
    triggerGrid.className = "rouxFormulaGrid";
    if (!detail.triggers.length) {
        const empty = document.createElement("span");
        empty.className = "rouxFormulaEmpty";
        empty.textContent = "本槽无底层/异槽特例，角棱在顶层或本槽即可。";
        triggerGrid.appendChild(empty);
    } else {
        for (const trigger of detail.triggers) {
            const item = document.createElement("div");
            item.className = "rouxFormulaItem";
            const name = document.createElement("span");
            name.className = "rouxFormulaName";
            name.textContent = `${trigger.piece === "corner" ? "角" : "棱"} ${trigger.positionName}`;
            const alg = document.createElement("code");
            alg.textContent = trigger.alg;
            item.appendChild(name);
            item.appendChild(alg);
            triggerGrid.appendChild(item);
        }
    }
    container.appendChild(triggerGrid);

    const formulaTitle = document.createElement("h4");
    formulaTitle.textContent = `标准公式（${detail.formulas.length} 条，按 y 转体映射到本槽）`;
    container.appendChild(formulaTitle);
    const rows = detail.formulas.map((formula) => [formula.name, formula.alg]);
    container.appendChild(makeFormulaGrid(rows));
}

function createFormulaSection(entry, level) {
    const section = document.createElement("section");
    section.className = "rouxFormulaSection";

    const head = document.createElement("div");
    head.className = "rouxFormulaHead";
    const title = document.createElement("h3");
    title.textContent = entry.title;
    head.appendChild(title);
    const rows = rawRows(entry.key);
    const count = document.createElement("span");
    count.className = "rouxFormulaCount";
    count.textContent = `${rows.length} 条`;
    head.appendChild(count);
    const trainBtn = document.createElement("button");
    trainBtn.type = "button";
    trainBtn.className = "rouxTrainJump";
    trainBtn.textContent = "训练此分类";
    trainBtn.addEventListener("click", () => {
        selectTrainingCategory(entry.key);
    });
    head.appendChild(trainBtn);
    section.appendChild(head);

    const noteText = entry.note || (entry.key === SLOT_CATEGORY_KEY ? "" : "");
    if (noteText) {
        const note = document.createElement("p");
        note.className = "rouxFormulaNote";
        note.textContent = noteText;
        section.appendChild(note);
    }
    if (level && entry.key === SLOT_CATEGORY_KEY) {
        const picker = document.createElement("div");
        picker.className = "rouxSlotPicker";
        const label = document.createElement("label");
        label.textContent = "槽位";
        label.htmlFor = "rouxBoardAlgSlot";
        const select = document.createElement("select");
        select.id = "rouxBoardAlgSlot";
        for (const slotId of SLOT_IDS) {
            const set = getRouxSlotAlgSet(slotId);
            if (!set) continue;
            const option = document.createElement("option");
            option.value = slotId;
            option.textContent = set.title;
            select.appendChild(option);
        }
        picker.appendChild(label);
        picker.appendChild(select);
        section.appendChild(picker);
        const detail = document.createElement("div");
        detail.className = "rouxSlotDetail";
        section.appendChild(detail);
        if (select.value) renderSlotAlgSet(detail, select.value);
        select.addEventListener("change", () => renderSlotAlgSet(detail, select.value));
        return section;
    }

    const families = getFormulaFamilies("3x3", entry.key, rows);
    if (families.length > 1) {
        for (const family of families) {
            const familyHead = document.createElement("h4");
            familyHead.textContent = `${family.key}（${family.cases.length}）`;
            section.appendChild(familyHead);
            section.appendChild(makeFormulaGrid(family.cases));
        }
    } else {
        section.appendChild(makeFormulaGrid(rows));
    }
    return section;
}

let currentView = "formula";
let currentLevel = "basic";
let rouxTimer = null;
let dom = {};

function renderFormulaView() {
    if (!dom.formulaContent) return;
    while (dom.formulaContent.firstChild) dom.formulaContent.removeChild(dom.formulaContent.firstChild);
    if (dom.formulaIntro) {
        dom.formulaIntro.textContent = currentLevel === "basic"
            ? "基础：双桥成套公式 + 2-Look CMLL + EO4A，先把桥式和顶层角、LSE 定向跑通。"
            : "进阶：完整 CMLL、OH CMLL、SBLS 与 LSE-EOLR，按家族分组。";
    }
    for (const entry of categoryList(currentLevel)) {
        dom.formulaContent.appendChild(createFormulaSection(entry, currentLevel));
    }
}

function populateTrainCategories(selected = "") {
    if (!dom.trainCat) return;
    while (dom.trainCat.firstChild) dom.trainCat.removeChild(dom.trainCat.firstChild);
    const entries = categoryList(currentLevel);
    for (const entry of entries) {
        const option = document.createElement("option");
        option.value = entry.key;
        option.textContent = `${entry.title}（${rawRows(entry.key).length}）`;
        dom.trainCat.appendChild(option);
    }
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
    const entries = categoryList(currentLevel);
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

function setLevel(level) {
    if (level === currentLevel) return;
    if (state.trainMode) stopRouxTraining();
    currentLevel = level;
    if (dom.levelButtons) {
        for (const button of dom.levelButtons) {
            button.classList.toggle("active", button.dataset.rouxLevel === level);
        }
    }
    if (currentView === "formula") renderFormulaView();
    populateTrainCategories();
}

export function initRouxBoard() {
    dom = {
        formulaPanel: document.getElementById("rouxFormulaPanel"),
        formulaIntro: document.getElementById("rouxFormulaIntro"),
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
        levelButtons: [...document.querySelectorAll("[data-roux-level]")],
    };
    dom.build = () => populateTrainCategories(dom.trainCat ? dom.trainCat.value : "");

    initRecordsUI();
    rouxTimer = initTimer({
        onStop: () => nextRouxTrainingCase(),
    });

    for (const button of dom.viewButtons) {
        button.addEventListener("click", () => setView(button.dataset.rouxView));
    }
    for (const button of dom.levelButtons) {
        button.addEventListener("click", () => setLevel(button.dataset.rouxLevel));
    }
    if (dom.startTrain) dom.startTrain.addEventListener("click", startRouxTraining);
    if (dom.stopTrain) dom.stopTrain.addEventListener("click", stopRouxTraining);
    const nextBtn = document.getElementById("newScrambleBtn");
    if (nextBtn) {
        nextBtn.addEventListener("click", () => {
            if (state.trainMode) nextRouxTrainingCase();
        });
    }

    renderFormulaView();
    populateTrainCategories();
    stopRouxTraining();
}
