// 桥式板块页面：基础 / 进阶的公式浏览与训练。
//
// 公式区复用公式库（src/formula.js）的「状态卡片 / 家族 → 公式 + 3D 演示」排版，
// 页面上下依次展示基础公式与进阶公式；训练复用计时、成绩与平面状态图，记录键沿用
// td_records_3x3x3_桥式_<分类>。

import { getRandomAUF, randomOf, state } from "../state.js";
import { initTimer } from "../timer.js";
import { initRecordsUI, renderHist } from "../records.js";
import { invertAlg } from "../algInverse.js";
import { normalizeFormulaAlg, supportsRandomAUF } from "../algNotation.js";
import { renderFlatCube } from "../flatCubeView.js";
import { renderFormulaList } from "../formula.js";
import { loadTwisty } from "../twistyView.js";
import { ROUX_CATEGORY_GROUPS } from "../formulaSets.js";
import { getRouxSlotAlgSet } from "./algSets.js";

const SLOT_CATEGORY_KEY = "双桥成套公式";
const SLOT_IDS = Object.freeze(["fb-fl", "fb-lb", "sb-fr", "sb-rb"]);
const LEVEL_DEFS = Object.freeze([
    {
        key: "slot",
        label: "成套公式",
        title: "成套公式",
        note: "双桥成套公式单列：FL / LB / FR / RB 四槽共用 F2L 41 条，配抽块触发与 AUF。",
    },
    {
        key: "basic",
        label: "基础",
        title: "基础公式",
        note: "2-Look CMLL、EO4A，先把顶层角与 LSE 定向跑通。",
    },
    {
        key: "advanced",
        label: "进阶",
        title: "进阶公式",
        note: "CMLL、OH CMLL、SBLS、LSE-EOLR，按家族分组。",
    },
]);

function categoryList(level) {
    if (level === "slot") {
        return [
            {
                key: SLOT_CATEGORY_KEY,
                title: "双桥成套公式",
                note: "FL / LB / FR / RB 四槽共用 F2L 41 条，配抽块触发与 AUF",
            },
        ];
    }
    if (level === "basic") {
        return ROUX_CATEGORY_GROUPS.basic.map((key) => ({ key, title: key, note: "" }));
    }
    return ROUX_CATEGORY_GROUPS.advanced.map((key) => ({ key, title: key, note: "" }));
}

function allCategories() {
    return LEVEL_DEFS.flatMap((level) => categoryList(level.key));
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

function makeCaseBlock(rows, catKey) {
    const mount = document.createElement("div");
    renderFormulaList(rows, mount, "3x3", "3x3x3", catKey);
    return mount;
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
    triggerTitle.textContent = `抽块触发（${detail.triggers.length}）`;
    container.appendChild(triggerTitle);
    if (!detail.triggers.length) {
        const empty = document.createElement("p");
        empty.className = "rouxFormulaNote";
        empty.textContent = "本槽无底层/异槽特例，角棱在顶层或本槽即可。";
        container.appendChild(empty);
    } else {
        const triggerRows = detail.triggers.map((trigger) => [
            `${trigger.piece === "corner" ? "角" : "棱"} ${trigger.positionName}`,
            trigger.alg,
        ]);
        container.appendChild(makeCaseBlock(triggerRows, SLOT_CATEGORY_KEY));
    }

    const formulaTitle = document.createElement("h4");
    formulaTitle.textContent = `标准公式（${detail.formulas.length} 条，按 y 转体映射到本槽）`;
    container.appendChild(formulaTitle);
    const formulaRows = detail.formulas.map((formula) => [formula.name, formula.alg]);
    container.appendChild(makeCaseBlock(formulaRows, SLOT_CATEGORY_KEY));
}

function createFormulaSection(entry) {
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

    if (entry.note) {
        const note = document.createElement("p");
        note.className = "rouxFormulaNote";
        note.textContent = entry.note;
        section.appendChild(note);
    }
    if (entry.key === SLOT_CATEGORY_KEY) {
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

    section.appendChild(makeCaseBlock(rows, entry.key));
    return section;
}

let currentView = "formula";
let rouxTimer = null;
let dom = {};

function renderFormulaView() {
    if (!dom.formulaContent) return;
    while (dom.formulaContent.firstChild) dom.formulaContent.removeChild(dom.formulaContent.firstChild);
    if (dom.formulaIntro) {
        dom.formulaIntro.textContent = "排版与公式库一致：成套公式单列，基础公式在上、进阶公式在下；每个情况先看状态图，点击状态查看公式与 3D 演示。";
    }
    for (const level of LEVEL_DEFS) {
        const block = document.createElement("section");
        block.className = "rouxLevelBlock";
        block.dataset.rouxLevelBlock = level.key;
        const title = document.createElement("h2");
        title.className = "rouxLevelTitle";
        title.textContent = level.title;
        block.appendChild(title);
        const note = document.createElement("p");
        note.className = "rouxFormulaNote";
        note.textContent = level.note;
        block.appendChild(note);
        for (const entry of categoryList(level.key)) {
            block.appendChild(createFormulaSection(entry));
        }
        dom.formulaContent.appendChild(block);
    }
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
