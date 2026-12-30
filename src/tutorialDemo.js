// 教程板块交互演示：3D（cubing.js twisty-player）+ 平面图降级。
// 进入视口后才加载 3D；每一步通过「求逆公式 + 前 k 步」切换状态。
import { normalizeFormulaAlg } from "./algNotation.js";
import { renderFlatCube } from "./flatCubeView.js";
import { loadTwisty } from "./twistyView.js";
import { buildDemoSetupAlg, splitAlgMoves } from "./tutorialModel.js";

const PLAY_INTERVAL_MS = 650;

function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

function makeButton(className, text, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    if (label) button.setAttribute("aria-label", label);
    return button;
}

// 返回 { destroy }，切换课程 / 离开页面时清理定时器与观察器。
export function mountTutorialDemo(container, options) {
    const formulas = (options.formulas || []).filter((item) => item && item.alg);
    if (!container || !formulas.length) return { destroy() {} };

    clearNode(container);
    const state = {
        formulaIndex: 0,
        stepIndex: 0,
        playing: false,
        playTimer: null,
        destroyed: false,
        loadStarted: false,
        loadFailed: false,
        player: null,
        observer: null,
    };

    const root = document.createElement("div");
    root.className = "tutorialDemo";

    const chips = document.createElement("div");
    chips.className = "tutorialDemoChips";
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "选择演示公式");

    const stageWrap = document.createElement("div");
    stageWrap.className = "tutorialDemoStageWrap";

    const stage = document.createElement("div");
    stage.className = "tutorialDemoStage";
    const fallback = document.createElement("div");
    fallback.className = "tutorialDemoFallback";
    const playerMount = document.createElement("div");
    playerMount.className = "tutorialDemoPlayerMount";
    playerMount.hidden = true;
    const note = document.createElement("p");
    note.className = "tutorialDemoNote";
    note.textContent = "3D 加载中，暂以平面图显示";
    stage.appendChild(fallback);
    stage.appendChild(playerMount);

    const formulaLine = document.createElement("p");
    formulaLine.className = "tutorialDemoFormula";

    const stepLine = document.createElement("p");
    stepLine.className = "tutorialDemoStepInfo";
    stepLine.setAttribute("aria-live", "polite");

    const controls = document.createElement("div");
    controls.className = "tutorialDemoControls";
    const resetBtn = makeButton("tutorialDemoBtn", "复位", "回到公式初始状态");
    const prevBtn = makeButton("tutorialDemoBtn", "上一步", "上一步");
    const playBtn = makeButton("tutorialDemoBtn tutorialDemoPlay", "自动播放", "自动播放公式");
    const nextBtn = makeButton("tutorialDemoBtn", "下一步", "下一步");

    controls.appendChild(resetBtn);
    controls.appendChild(prevBtn);
    controls.appendChild(playBtn);
    controls.appendChild(nextBtn);

    stageWrap.appendChild(stage);
    stageWrap.appendChild(note);

    root.appendChild(chips);
    root.appendChild(stageWrap);
    root.appendChild(formulaLine);
    root.appendChild(stepLine);
    root.appendChild(controls);
    container.appendChild(root);

    const currentFormula = () => formulas[state.formulaIndex] || formulas[0];
    const currentAlg = () => normalizeFormulaAlg(options.puzzleKey, currentFormula().alg);
    const currentMoves = () => splitAlgMoves(currentAlg());

    function stopPlay() {
        state.playing = false;
        if (state.playTimer) {
            clearTimeout(state.playTimer);
            state.playTimer = null;
        }
        playBtn.textContent = "自动播放";
    }

    function createPlayer(setupAlg) {
        const player = document.createElement("twisty-player");
        player.className = "tutorialDemoPlayer";
        player.setAttribute("puzzle", options.twistyPuzzle);
        player.setAttribute("experimental-setup-alg", setupAlg);
        player.setAttribute("alg", "");
        player.setAttribute("control-panel", "none");
        player.setAttribute("background", "none");
        player.setAttribute("hint-facelets", "none");
        player.setAttribute("experimental-drag-input", "auto");
        player.setAttribute("experimental-move-press-input", "none");
        player.setAttribute("autoplay", "false");
        player.setAttribute("aria-label", `${currentFormula().name} 公式演示`);
        return player;
    }

    function syncStage() {
        const alg = currentAlg();
        const setupAlg = buildDemoSetupAlg(alg, state.stepIndex);
        renderFlatCube(fallback, {
            puzzle: options.twistyPuzzle,
            alg: setupAlg,
            label: `${currentFormula().name} 第 ${state.stepIndex} 步演示`,
        });
        if (state.player) {
            state.player.setAttribute("experimental-setup-alg", setupAlg);
        } else {
            note.hidden = false;
            note.textContent = state.loadFailed ? "3D 加载失败，已显示平面图" : "3D 加载中，暂以平面图显示";
        }
    }

    function syncText() {
        const formula = currentFormula();
        const moves = currentMoves();
        formulaLine.textContent = `公式：${formula.name} · ${formula.alg}`;
        if (state.stepIndex === 0) {
            stepLine.textContent = `初始状态（共 ${moves.length} 步）`;
        } else {
            stepLine.textContent = `第 ${state.stepIndex} / ${moves.length} 步：${moves[state.stepIndex - 1]}`;
        }
        prevBtn.disabled = state.stepIndex <= 0;
        nextBtn.disabled = state.stepIndex >= moves.length;
        resetBtn.disabled = state.stepIndex === 0;
        playBtn.disabled = moves.length === 0;
        playBtn.textContent = state.playing ? "暂停" : "自动播放";
    }

    function renderStep(resetPlay = false) {
        const moves = currentMoves();
        state.stepIndex = Math.max(0, Math.min(moves.length, state.stepIndex));
        if (resetPlay) stopPlay();
        syncStage();
        syncText();
        if (state.playing && state.stepIndex >= moves.length) stopPlay();
    }

    function schedulePlay() {
        if (!state.playing || state.destroyed) return;
        state.playTimer = setTimeout(() => {
            state.playTimer = null;
            if (!state.playing || state.destroyed) return;
            const moves = currentMoves();
            if (state.stepIndex >= moves.length) {
                stopPlay();
                return;
            }
            state.stepIndex += 1;
            syncStage();
            syncText();
            if (state.stepIndex >= moves.length) stopPlay();
            else schedulePlay();
        }, PLAY_INTERVAL_MS);
    }

    function togglePlay() {
        if (state.playing) {
            stopPlay();
            syncText();
            return;
        }
        const moves = currentMoves();
        if (!moves.length) return;
        if (state.stepIndex >= moves.length) state.stepIndex = 0;
        state.playing = true;
        syncStage();
        syncText();
        schedulePlay();
    }

    function buildChips() {
        formulas.forEach((formula, index) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "tutorialDemoChip";
            chip.textContent = formula.name;
            chip.addEventListener("click", () => {
                if (index === state.formulaIndex) return;
                stopPlay();
                state.formulaIndex = index;
                state.stepIndex = 0;
                syncChips();
                renderStep();
            });
            formulaButtonList.push(chip);
            chips.appendChild(chip);
        });
        syncChips();
    }

    const formulaButtonList = [];
    function syncChips() {
        formulaButtonList.forEach((chip, index) => {
            const active = index === state.formulaIndex;
            chip.classList.toggle("active", active);
            chip.setAttribute("aria-pressed", String(active));
        });
    }

    function ensure3D() {
        if (state.loadStarted || state.destroyed) return;
        state.loadStarted = true;
        loadTwisty({ timeoutMs: 5000 }).then((ready) => {
            if (state.destroyed) return;
            if (!ready) {
                state.loadFailed = true;
                note.hidden = false;
                note.textContent = "3D 加载失败，已显示平面图";
                return;
            }
            const setupAlg = buildDemoSetupAlg(currentAlg(), state.stepIndex);
            const player = createPlayer(setupAlg);
            state.player = player;
            playerMount.replaceChildren(player);
            playerMount.hidden = false;
            fallback.hidden = true;
            note.hidden = true;
        }).catch(() => {
            if (state.destroyed) return;
            state.loadFailed = true;
            note.hidden = false;
            note.textContent = "3D 加载失败，已显示平面图";
        });
    }

    resetBtn.addEventListener("click", () => {
        state.stepIndex = 0;
        renderStep(true);
    });
    prevBtn.addEventListener("click", () => {
        state.stepIndex -= 1;
        renderStep(true);
    });
    nextBtn.addEventListener("click", () => {
        state.stepIndex += 1;
        renderStep(true);
    });
    playBtn.addEventListener("click", togglePlay);

    buildChips();
    renderStep();

    if (typeof IntersectionObserver === "function") {
        state.observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                ensure3D();
                if (state.observer) {
                    state.observer.disconnect();
                    state.observer = null;
                }
            }
        }, { rootMargin: "200px 0px" });
        state.observer.observe(root);
    } else {
        ensure3D();
    }

    return {
        destroy() {
            state.destroyed = true;
            stopPlay();
            if (state.observer) {
                state.observer.disconnect();
                state.observer = null;
            }
            state.player = null;
        },
    };
}
