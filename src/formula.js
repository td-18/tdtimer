// 公式库：模块/分类浏览、3D 演示、训练模式
import { state } from "./state.js";
import { genScr, invertAlg, resetScrambleCache } from "./scramble.js";
import { showTab } from "./ui.js";
import { renderHist } from "./records.js";

function buildFormulaUI() {
    const container = document.getElementById("dynamicFormulaUI");
    while (container.firstChild) container.removeChild(container.firstChild);

    const db = window.FormulaDB;
    if (!db || !Object.keys(db).length) {
        const err = document.createElement("div");
        err.style = "color:#c82423; padding:20px; text-align:center; font-weight:bold;";
        err.textContent = "⚠️ 外部数据未加载";
        const retry = document.createElement("button");
        retry.textContent = "点击重试";
        retry.style = "padding:10px 20px;font-size:16px;margin-top:10px;display:block;margin-left:auto;margin-right:auto;";
        retry.onclick = () => location.reload();
        container.appendChild(err);
        container.appendChild(retry);
        return;
    }

    const moduleTab = document.createElement("div");
    moduleTab.className = "moduleTab";
    const contentArea = document.createElement("div");
    const puzzleNames = { "3x3": "三阶公式库", "2x2": "二阶公式库", "lsll": "LSLL 公式库" };

    Object.keys(db).forEach((puzzleKey, idx) => {
        const modBtn = document.createElement("button");
        modBtn.type = "button";
        modBtn.textContent = puzzleNames[puzzleKey] || (puzzleKey + " 公式库");
        if (idx === 0) modBtn.classList.add("active");

        const puzzleData = db[puzzleKey];
        const puzzleDiv = document.createElement("div");
        puzzleDiv.style.display = idx === 0 ? "block" : "none";

        const subTab = document.createElement("div");
        subTab.className = "subTab";
        const subContentWrap = document.createElement("div");
        const puzzleType = puzzleKey === "2x2" ? "2x2x2" : "3x3x3";
        const renders = [];
        let activeCat = 0;

        Object.keys(puzzleData).forEach((catKey, catIdx) => {
            const subBtn = document.createElement("button");
            subBtn.type = "button";
            subBtn.textContent = catKey;
            if (catIdx === 0) subBtn.classList.add("active");

            const listDiv = document.createElement("div");
            listDiv.style.display = catIdx === 0 ? "block" : "none";

            // 懒渲染：切到该分类时才生成列表（1LLL 有 3000+ 条）
            const ensureRendered = () => {
                if (listDiv.dataset.rendered === "1") return;
                renderFormulaList(puzzleData[catKey], listDiv, puzzleType);
                listDiv.dataset.rendered = "1";
            };
            renders.push(ensureRendered);

            subBtn.onclick = () => {
                activeCat = catIdx;
                Array.from(subTab.children).forEach((c) => c.classList.remove("active"));
                subBtn.classList.add("active");
                Array.from(subContentWrap.children).forEach((c) => (c.style.display = "none"));
                listDiv.style.display = "block";
                ensureRendered();
            };
            subTab.appendChild(subBtn);
            subContentWrap.appendChild(listDiv);
        });

        puzzleDiv.appendChild(subTab);
        puzzleDiv.appendChild(subContentWrap);

        modBtn.onclick = () => {
            Array.from(moduleTab.children).forEach((c) => c.classList.remove("active"));
            modBtn.classList.add("active");
            Array.from(contentArea.children).forEach((c) => (c.style.display = "none"));
            puzzleDiv.style.display = "block";
            if (renders[activeCat]) renders[activeCat]();
        };

        // 默认模块先把第一个分类渲染出来
        if (idx === 0 && renders[0]) renders[0]();

        moduleTab.appendChild(modBtn);
        contentArea.appendChild(puzzleDiv);
    });

    container.appendChild(moduleTab);
    container.appendChild(contentArea);
}

function renderFormulaList(raw, containerDiv, puzzleType) {
    raw.forEach(([name, alg]) => {
        const item = document.createElement("div");
        item.className = "formulaItem";
        item.dataset.open = "false";

        const nameEl = document.createElement("b");
        nameEl.textContent = name;
        item.appendChild(nameEl);
        item.appendChild(document.createTextNode("：" + alg));

        const viewer = document.createElement("div");
        viewer.className = "twistContainer";
        item.appendChild(viewer);

        item.onclick = (e) => {
            if (e.target.tagName.toLowerCase() === "twisty-player") return;
            const box = item.querySelector(".twistContainer");

            if (item.dataset.open === "true") {
                while (box.firstChild) box.removeChild(box.firstChild);
                item.dataset.open = "false";
                return;
            }

            // 一次只展开一个
            document.querySelectorAll(".formulaItem").forEach((el) => {
                const t = el.querySelector(".twistContainer");
                if (t) while (t.firstChild) t.removeChild(t.firstChild);
                el.dataset.open = "false";
            });

            // 保留整体旋转（x/y/z），twisty-player 可以直接演示
            const displayAlg = alg.replace(/['’]2/g, "2").trim();
            const setup = invertAlg(displayAlg);

            try {
                const player = document.createElement("twisty-player");
                player.setAttribute("puzzle", puzzleType);
                player.setAttribute("experimental-setup-alg", setup);
                player.setAttribute("alg", displayAlg);
                player.setAttribute("control-panel", "playback");
                player.setAttribute("autoplay", "false");
                box.appendChild(player);
            } catch (err) {
                box.textContent = "⚠️ 当前环境不支持3D渲染";
            }
            item.dataset.open = "true";
        };

        containerDiv.appendChild(item);
    });
}

function syncTrainButtons() {
    const mode = state.trainMode;
    document.getElementById("btnTrainOLL").classList.toggle("active", !!mode && mode[0] === "3x3" && mode[1] === "OLL");
    document.getElementById("btnTrainPLL").classList.toggle("active", !!mode && mode[0] === "3x3" && mode[1] === "PLL");
    document.getElementById("btnTrain2x2").classList.toggle("active", !!mode && mode[0] === "2x2");
    document.getElementById("btnStopTrain").style.display = mode ? "inline-block" : "none";
}

export function startTraining(puzzle, category) {
    state.trainMode = [puzzle, category];
    state.trainCase = "";
    syncTrainButtons();
    showTab("timer");
    resetScrambleCache();
    renderHist();
    genScr();
}

export function stopTraining() {
    state.trainMode = null;
    state.trainCase = "";
    syncTrainButtons();
    const cube = document.getElementById("scrambleCube");
    if (cube) cube.setAttribute("puzzle", state.puzzle.puzzle || state.puzzle.key);
    resetScrambleCache();
    renderHist();
    genScr();
}

export function initFormulaUI() {
    buildFormulaUI();
    syncTrainButtons();

    document.getElementById("btnTrainOLL").onclick = () => startTraining("3x3", "OLL");
    document.getElementById("btnTrainPLL").onclick = () => startTraining("3x3", "PLL");
    document.getElementById("btnTrain2x2").onclick = () => startTraining("2x2", "OLL");
    document.getElementById("btnStopTrain").onclick = () => stopTraining();
}
