import { getRandomAUF, randomOf, state } from "./state.js";
import {
    HIDDEN_PUZZLES,
    getGroupCategories,
    groupCategories,
    normalizeCategories,
} from "./formulaSets.js";
import {
    getPuzzleMeta,
    getTwistyPuzzle,
    normalizeFormulaAlg,
    supportsRandomAUF,
} from "./algNotation.js";
import { renderHist } from "./records.js";
import { pickLsllOneStepCase } from "./lsllLoader.js";
import { renderFlatCube } from "./flatCubeView.js";
import { invertAlg } from "./algInverse.js";
import { confirmLeaveWhen, registerLeaveGuard } from "./leaveGuard.js";
import { loadAufAlgPrefs, loadAufCustomAlgs, resolveCaseAlg } from "./aufTraining.js";
import { parseTrainingQuery } from "./tutorialModel.js";

function resetSetSelect() {
    const select = document.getElementById("trainSetSelect");
    if (!select) return;
    while (select.firstChild) select.removeChild(select.firstChild);

    const all = document.createElement("option");
    all.value = "";
    all.textContent = "整个分组";
    select.appendChild(all);
    select.disabled = true;
}

function fillSetOptions(puzzle, group, selected = "") {
    const select = document.getElementById("trainSetSelect");
    if (!select) return;
    while (select.firstChild) select.removeChild(select.firstChild);

    const all = document.createElement("option");
    all.value = "";
    all.textContent = "整个分组";
    select.appendChild(all);

    getGroupCategories(puzzle, group).forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat.key;
        opt.textContent = cat.key;
        select.appendChild(opt);
    });

    select.disabled = false;
    select.value = selected;
}

function readTrainGroup() {
    const value = document.getElementById("trainGroupSelect").value;
    if (!value) return null;
    const sep = value.indexOf("|");
    return { puzzle: value.slice(0, sep), group: value.slice(sep + 1) };
}

export function showFormulaTrainingView() {
    const plaza = document.getElementById("trainingPlaza");
    const formula = document.getElementById("formulaTraining");
    if (plaza) plaza.hidden = true;
    if (formula) formula.hidden = false;
}

function showTrainingPlaza() {
    const plaza = document.getElementById("trainingPlaza");
    const formula = document.getElementById("formulaTraining");
    if (plaza) plaza.hidden = false;
    if (formula) formula.hidden = true;
}

function syncTrainUI() {
    const mode = state.trainMode;
    const groupSel = document.getElementById("trainGroupSelect");
    const setSel = document.getElementById("trainSetSelect");
    const startBtn = document.getElementById("btnStartTrain");
    const stopBtn = document.getElementById("btnStopTrain");
    const backBtn = document.getElementById("btnBackToPlaza");
    const bar = document.getElementById("trainBar");

    if (mode) {
        groupSel.value = mode[0] + "|" + mode[1];
        fillSetOptions(mode[0], mode[1], mode[2] || "");
        groupSel.disabled = true;
        setSel.disabled = true;
        startBtn.style.display = "none";
        stopBtn.style.display = "inline-block";
        if (backBtn) backBtn.style.display = "none";

        const puzzleName = getPuzzleMeta(mode[0]).short;
        const scope = mode[2] || "整个分组";
        document.getElementById("trainBarText").textContent = `训练中：${puzzleName} · ${mode[1]} · ${scope}`;
        bar.classList.add("show");
    } else {
        groupSel.value = "";
        groupSel.disabled = false;
        resetSetSelect();
        startBtn.style.display = "inline-block";
        startBtn.disabled = true;
        stopBtn.style.display = "none";
        if (backBtn) backBtn.style.display = "inline-block";
        bar.classList.remove("show");
    }
}

function fillTrainGroups() {
    const select = document.getElementById("trainGroupSelect");
    if (!select) return;
    while (select.firstChild) select.removeChild(select.firstChild);

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "选择分组";
    select.appendChild(placeholder);

    const db = window.FormulaDB;
    if (!db) return;

    Object.keys(db)
        .filter((puzzleKey) => HIDDEN_PUZZLES.indexOf(puzzleKey) === -1)
        .forEach((puzzleKey) => {
            const cats = normalizeCategories(puzzleKey, db[puzzleKey]);
            const groups = groupCategories(puzzleKey, cats);
            if (!groups.length) return;

            const optgroup = document.createElement("optgroup");
            optgroup.label = getPuzzleMeta(puzzleKey).short;

            groups.forEach((group) => {
                const opt = document.createElement("option");
                opt.value = puzzleKey + "|" + group.name;
                opt.textContent = group.name;
                optgroup.appendChild(opt);
            });
            select.appendChild(optgroup);
        });
}

let trainingPickToken = 0;

export async function nextTrainingScramble() {
    const mode = state.trainMode;
    if (!mode) return false;
    const pickToken = ++trainingPickToken;
    state.scramble = "";
    const [puzzleKey, groupName, catName] = mode;
    let categories = getGroupCategories(puzzleKey, groupName).filter(
        (cat) =>
            (cat.cases && cat.cases.length) ||
            (puzzleKey === "3x3" && groupName === "LSLL" && cat.key === "LSLL 一步")
    );
    if (catName) categories = categories.filter((cat) => cat.key === catName);

    const scramble = document.getElementById("scrambleText");
    const warn = document.getElementById("warnMsg");
    const cube = document.getElementById("scrambleCube");
    if (!categories.length) {
        state.scramble = "";
        scramble.textContent = "该分组暂无公式";
        warn.style.display = "block";
        warn.textContent = "⚠️ 该分组暂无可用公式";
        return false;
    }

    const cat = randomOf(categories);
    let picked = null;
    if (puzzleKey === "3x3" && groupName === "LSLL" && cat.key === "LSLL 一步") {
        if (scramble) scramble.textContent = "正在加载本族一步 LSLL 公式…";
        warn.style.display = "none";
        try {
            const result = await pickLsllOneStepCase({
                // 默认保持既有族间均匀语义；全 case 均匀需显式改成 "case"。
                distribution: "family",
                avoid: (caseRow) => cat.key + "|" + caseRow[0] === state.trainCase,
            });
            if (pickToken !== trainingPickToken) return false;
            picked = result.caseRow;
        } catch (err) {
            if (pickToken !== trainingPickToken) return false;
            state.scramble = "";
            if (scramble) scramble.textContent = "一步 LSLL 本族公式加载失败";
            warn.style.display = "block";
            warn.textContent = "⚠️ 一步 LSLL 公式加载失败，请重试";
            return false;
        }
    } else {
        for (let attempt = 0; attempt < 8; attempt++) {
            picked = randomOf(cat.cases);
            if (cat.cases.length < 2 || cat.key + "|" + picked[0] !== state.trainCase) break;
        }
    }

    const [name, alg] = picked;
    state.trainCase = cat.key + "|" + name;
    // PLL / ZBLL 公式训练共用公式库设定好的默认公式喜好（原公式 / 自定义）。
    const resolved = puzzleKey === "3x3" && (cat.key === "PLL" || cat.key === "ZBLL")
        ? resolveCaseAlg(`${cat.key}:${name}`, alg, loadAufCustomAlgs(), loadAufAlgPrefs())
        : { alg, source: "original" };
    const isCustom = resolved.source === "custom";
    const displayAlg = normalizeFormulaAlg(puzzleKey, resolved.alg);
    const setup = invertAlg(displayAlg);
    let full = setup;
    if (supportsRandomAUF(puzzleKey)) {
        full = (getRandomAUF() + setup + " " + getRandomAUF()).trim();
    }

    state.scramble = full;
    scramble.textContent = `[${cat.key} · ${name}${isCustom ? " · 自定义" : ""}] 打乱: ${full}`;
    warn.style.display = "block";
    warn.textContent = supportsRandomAUF(puzzleKey)
        ? `提示: 做${isCustom ? "自定义" : "原"}公式（注意 AUF）即可复原`
        : `提示: 打乱为公式的逆序，做${isCustom ? "自定义" : "原"}公式即可复原`;

    if (cube) {
        const puzzle = getTwistyPuzzle(puzzleKey);
        cube.setAttribute("puzzle", puzzle);
        cube.setAttribute("alg", full);
        renderFlatCube(cube, {
            puzzle,
            alg: full,
            label: `${cat.key} ${name} 训练状态`,
        });
    }
    return true;
}

export async function startTraining(puzzle, group, cat = "") {
    const startBtn = document.getElementById("btnStartTrain");
    const oldText = startBtn ? startBtn.textContent : "";
    if (startBtn) {
        startBtn.disabled = true;
        startBtn.textContent = "加载首题中…";
    }

    state.trainMode = [puzzle, group, cat];
    state.trainCase = "";
    const picked = await nextTrainingScramble();
    if (startBtn) startBtn.textContent = oldText || "开始训练";
    if (!picked) {
        state.trainMode = null;
        state.trainCase = "";
        if (startBtn) {
            startBtn.disabled = false;
        }
        return false;
    }

    showFormulaTrainingView();
    syncTrainUI();
    renderHist();
    return true;
}

export function stopTraining() {
    // 让尚未完成的按需加载结果失效，避免退出后旧异步结果改写界面。
    trainingPickToken++;
    state.trainMode = null;
    state.trainCase = "";
    state.scramble = "";
    syncTrainUI();
    renderHist();
    showTrainingPlaza();

    const cube = document.getElementById("scrambleCube");
    if (cube) {
        cube.setAttribute("puzzle", state.puzzle.puzzle || state.puzzle.key);
        cube.removeAttribute("alg");
        renderFlatCube(cube, {
            puzzle: state.puzzle.puzzle || state.puzzle.key,
            alg: "",
            label: "训练待开始",
        });
    }
    const text = document.getElementById("scrambleText");
    if (text) text.textContent = "请选择训练分组";
    const warn = document.getElementById("warnMsg");
    if (warn) {
        warn.style.display = "none";
        warn.textContent = "";
    }
}

export function initTrainingUI(options = {}) {
    const pauseForLeaveConfirm = typeof options.pauseForLeaveConfirm === "function"
        ? options.pauseForLeaveConfirm
        : null;

    fillTrainGroups();
    syncTrainUI();

    const groupSel = document.getElementById("trainGroupSelect");
    const setSel = document.getElementById("trainSetSelect");
    const startBtn = document.getElementById("btnStartTrain");

    const query = parseTrainingQuery(window.location.search);
    if (query) {
        const groupValue = `${query.puzzle}|${query.group}`;
        const hasGroup = Array.from(groupSel.options).some((option) => option.value === groupValue);
        if (hasGroup) {
            showFormulaTrainingView();
            groupSel.value = groupValue;
            fillSetOptions(query.puzzle, query.group, query.cat);
            startBtn.disabled = false;
            if (query.autostart) {
                window.setTimeout(() => {
                    const selected = readTrainGroup();
                    if (!selected) return;
                    startTraining(selected.puzzle, selected.group, setSel.value || "");
                }, 0);
            }
        }
    }

    groupSel.onchange = () => {
        const selected = readTrainGroup();
        if (!selected) {
            resetSetSelect();
            startBtn.disabled = true;
            return;
        }
        fillSetOptions(selected.puzzle, selected.group);
        startBtn.disabled = false;
    };

    startBtn.onclick = async () => {
        const selected = readTrainGroup();
        if (!selected) return;
        await startTraining(selected.puzzle, selected.group, setSel.value || "");
    };

    const isFormulaTrainingActive = () => Boolean(state.trainMode);
    const leaveIfConfirmed = () => {
        if (!confirmLeaveWhen(isFormulaTrainingActive, undefined, {
            onConfirmStart: pauseForLeaveConfirm,
        })) return;
        stopTraining();
    };
    document.getElementById("btnStopTrain").onclick = leaveIfConfirmed;
    document.getElementById("btnExitTrain").onclick = leaveIfConfirmed;
    const backBtn = document.getElementById("btnBackToPlaza");
    if (backBtn) backBtn.onclick = leaveIfConfirmed;
    registerLeaveGuard(isFormulaTrainingActive, {
        onConfirmStart: pauseForLeaveConfirm,
    });
}
