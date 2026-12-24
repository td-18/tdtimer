// FMC 分步识别与训练页面 UI
//
// 负责三件事：渲染 cubing.js twisty-player 3D 魔方（拖动切换视角但不转体；
// CDN 超时或失败时降级平面图）、按步骤出题/判分、以及展示每步的即时正确率。
// 阶段判定与出题都在 fmc/stages.js。

import {
    WCA_NET_COLORS,
    applyAlgToFaceletsForPuzzle,
    cubeNetSVG,
} from "./cubeThumb.js";
import { loadTwisty } from "./twistyView.js";
import {
    DR_CONDITIONS,
    FMC_EDGES,
    FMC_STEPS,
    HTR_CHOICES,
    createFmcQuestionPicker,
} from "./fmc/stages.js";

// 默认相机视角：白顶绿前，能同时看到 U / F / R 三个面。
export const FMC_CAMERA_DEFAULT = Object.freeze({
    latitude: 35.264,
    longitude: 45,
});

const EDGE_NAMES = FMC_EDGES.map((edge) => edge.key);

// 3D 加载中 / 失败时的保底：三阶六面完整平面展开图（U/L/F/R/B/D 54 格）。
export function renderFmcFallbackSVG(alg, size = 300) {
    try {
        const facelets = applyAlgToFaceletsForPuzzle("3x3", alg || "");
        return cubeNetSVG(facelets, size, {
            colors: WCA_NET_COLORS,
            label: "FMC 3D 视图降级：三阶六面完整平面展开图",
        });
    } catch {
        return "";
    }
}

// 透传给 twisty-player 的配置；movePressInput 设为 none，避免点击带动魔方面转。
export function fmcCubePlayerAttributes(alg, label) {
    return {
        puzzle: "3x3x3",
        visualization: "3D",
        "control-panel": "none",
        background: "none",
        "hint-facelets": "none",
        "experimental-drag-input": "auto",
        "experimental-move-press-input": "none",
        "experimental-setup-alg": alg,
        autoplay: "false",
        "aria-label": label,
    };
}

function formatBadEdges(indices) {
    if (!indices || !indices.length) return "无坏棱";
    return `${indices.length} 条（${indices.map((index) => EDGE_NAMES[index]).join("、")}）`;
}

function conditionText(conditions) {
    const parts = DR_CONDITIONS.map((condition) => (
        `${condition.label} ${conditions[condition.id] ? "✓" : "✗"}`
    ));
    return parts.join("、");
}

function missingConditionsText(conditions) {
    const missing = DR_CONDITIONS
        .filter((condition) => !conditions[condition.id])
        .map((condition) => condition.label);
    return missing.length ? missing.join("、") : "无";
}

function accuracyPercent(correct, total) {
    if (!total) return 0;
    return Math.round((correct / total) * 100);
}

function sameEdgeSet(a, b) {
    if (a.size !== b.length) return false;
    return b.every((index) => a.has(index));
}

function htrExplanation(stage, conditions) {
    if (stage === "htr") {
        return "是 HTR：满足 DR 且整体属于半转群 <U2, D2, R2, L2, F2, B2>，只用 180° 面转即可复原。";
    }
    if (stage === "fake-htr") {
        return "DR 但非 HTR（假 HTR）：三项 DR 条件已满足，但排列不在半转群里，只用 180° 面转不能复原。";
    }
    return `尚未达到 DR（未满足：${missingConditionsText(conditions)}）。`;
}

export function initFmcTrainingUI() {
    const page = document.getElementById("fmcTraining");
    if (!page) return;

    const stepButtons = Array.from(page.querySelectorAll("[data-fmc-step]"));
    const infoBox = document.getElementById("fmcStageInfo");
    const prompt = document.getElementById("fmcPrompt");
    const cubeView = document.getElementById("fmcCubeView");
    const resetViewBtn = document.getElementById("btnFmcResetView");
    const answerArea = document.getElementById("fmcAnswerArea");
    const feedback = document.getElementById("fmcFeedback");
    const scrambleText = document.getElementById("fmcScramble");
    const submitBtn = document.getElementById("btnFmcSubmit");
    const nextBtn = document.getElementById("btnFmcNext");
    const progress = document.getElementById("fmcProgress");
    const accuracy = document.getElementById("fmcAccuracy");
    const streakEl = document.getElementById("fmcStreak");

    const picker = createFmcQuestionPicker();
    const stats = {
        eo: { answered: 0, correct: 0, streak: 0 },
        dr: { answered: 0, correct: 0, streak: 0 },
        htr: { answered: 0, correct: 0, streak: 0 },
    };

    let step = "eo";
    let current = null;
    let selectedEdges = new Set();
    let selectedConditions = new Set();
    let selectedHtrChoice = null;
    let locked = false;
    let cubePlayer = null;
    let twistyReady = false;
    let cubeRenderToken = 0;

    const promptText = {
        eo: "3D 魔方中哪些棱是坏棱？",
        dr: "当前状态已经满足哪些 DR 条件？",
        htr: "当前状态属于哪一类？",
    };

    const currentStats = () => stats[step];

    const updateStats = () => {
        const item = currentStats();
        progress.textContent = `已答 ${item.answered} 题`;
        accuracy.textContent = `正确率 ${accuracyPercent(item.correct, item.answered)}%（${item.correct}/${item.answered}）`;
        streakEl.textContent = `连对 ${item.streak}`;
    };

    const renderStageInfo = () => {
        const meta = FMC_STEPS.find((item) => item.id === step);
        if (!meta || !infoBox) return;
        const heading = document.createElement("h3");
        heading.textContent = `${meta.title} · ${meta.short}`;
        const summary = document.createElement("p");
        summary.textContent = meta.summary;
        const rules = document.createElement("p");
        rules.className = "fmcRuleText";
        rules.textContent = meta.rules;
        const netHint = document.createElement("p");
        netHint.className = "fmcNetHint";
        netHint.textContent = "3D 视图由 cubing.js 提供；拖动空白区域切换视角，只改变观察角度，不转动魔方。";
        infoBox.replaceChildren(heading, summary, rules, netHint);
    };

    const updateStepButtons = () => {
        stepButtons.forEach((button) => {
            const active = button.dataset.fmcStep === step;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    };

    const cubeLabel = "FMC 3D 魔方视图，拖动空白处切换视角";
    const resetPlayerCamera = () => {
        if (!cubePlayer) return;
        cubePlayer.cameraLatitude = FMC_CAMERA_DEFAULT.latitude;
        cubePlayer.cameraLongitude = FMC_CAMERA_DEFAULT.longitude;
    };

    const showCubeFallback = (noteText) => {
        const fallback = document.createElement("div");
        fallback.className = "fmcCubeFallback";
        const svg = current ? renderFmcFallbackSVG(current.alg, 300) : "";
        fallback.innerHTML = `<div class="fmcFallbackSvg">${svg}</div>`
            + `<span class="twistyFallbackNote">${noteText}</span>`;
        cubeView.replaceChildren(fallback);
        return fallback;
    };

    const createCubePlayer = () => {
        const player = document.createElement("twisty-player");
        const attrs = fmcCubePlayerAttributes(current.alg, cubeLabel);
        Object.entries(attrs).forEach(([name, value]) => {
            player.setAttribute(name, value);
        });
        player.cameraLatitude = FMC_CAMERA_DEFAULT.latitude;
        player.cameraLongitude = FMC_CAMERA_DEFAULT.longitude;
        cubeView.replaceChildren(player);
        return player;
    };

    const renderCube = async () => {
        if (!current || !cubeView) return;
        if (cubePlayer && twistyReady) {
            cubePlayer.setAttribute("experimental-setup-alg", current.alg);
            resetPlayerCamera();
            return;
        }
        const token = ++cubeRenderToken;
        const fallback = showCubeFallback("3D 加载中，暂以平面图显示");
        const ready = await loadTwisty();
        if (token !== cubeRenderToken) return;
        twistyReady = ready;
        if (!ready) {
            cubePlayer = null;
            const note = fallback.querySelector(".twistyFallbackNote");
            if (note) note.textContent = "3D 加载失败，已显示平面图";
            return;
        }
        // 等面板完成一次布局再创建 3D 播放器，避免以 0 尺寸初始化。
        await new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
        if (token !== cubeRenderToken) return;
        cubePlayer = createCubePlayer();
    };

    const applyEoMarks = () => {
        const actual = current.answer.badEdges;
        const marks = {};
        for (let index = 0; index < 12; index += 1) {
            const selected = selectedEdges.has(index);
            const isBad = actual.includes(index);
            if (selected && isBad) marks[index] = "correct";
            else if (selected && !isBad) marks[index] = "wrong";
            else if (!selected && isBad) marks[index] = "missed";
        }
        Array.from(answerArea.querySelectorAll("[data-fmc-edge-toggle]")).forEach((button) => {
            const index = Number(button.dataset.fmcEdgeToggle);
            button.disabled = true;
            button.classList.remove("selected");
            button.setAttribute("aria-pressed", String(selectedEdges.has(index)));
            if (marks[index]) button.classList.add(marks[index]);
        });
    };

    const toggleEdge = (edgeIndex) => {
        if (locked || step !== "eo") return;
        if (selectedEdges.has(edgeIndex)) selectedEdges.delete(edgeIndex);
        else selectedEdges.add(edgeIndex);
        const button = answerArea.querySelector(`[data-fmc-edge-toggle="${edgeIndex}"]`);
        if (button) {
            const selected = selectedEdges.has(edgeIndex);
            button.classList.toggle("selected", selected);
            button.setAttribute("aria-pressed", String(selected));
        }
    };

    const renderAnswerArea = () => {
        if (!answerArea) return;
        answerArea.replaceChildren();
        if (step === "eo") {
            const list = document.createElement("div");
            list.className = "fmcEdgeList";
            list.setAttribute("role", "group");
            list.setAttribute("aria-label", "选择坏棱位置");
            FMC_EDGES.forEach((edge) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "fmcEdgeBtn";
                button.dataset.fmcEdgeToggle = String(edge.index);
                button.setAttribute("aria-pressed", "false");
                button.textContent = edge.key;
                button.onclick = () => toggleEdge(edge.index);
                list.appendChild(button);
            });
            const hint = document.createElement("p");
            hint.className = "fmcHint";
            hint.textContent = "拖动 3D 视图空白处切换视角（不转体），点击下面的位置按钮标记坏棱（可多选）。";
            answerArea.append(list, hint);
        } else if (step === "dr") {
            const list = document.createElement("div");
            list.className = "fmcConditionList";
            list.setAttribute("role", "group");
            list.setAttribute("aria-label", "选择满足的 DR 条件");
            DR_CONDITIONS.forEach((condition) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "fmcOptionBtn";
                button.dataset.fmcCondition = condition.id;
                button.setAttribute("aria-pressed", "false");
                button.textContent = condition.label;
                button.onclick = () => {
                    if (locked) return;
                    if (selectedConditions.has(condition.id)) selectedConditions.delete(condition.id);
                    else selectedConditions.add(condition.id);
                    const active = selectedConditions.has(condition.id);
                    button.classList.toggle("selected", active);
                    button.setAttribute("aria-pressed", String(active));
                };
                list.appendChild(button);
            });
            const hint = document.createElement("p");
            hint.className = "fmcHint";
            hint.textContent = "选出所有已经满足的条件；三项全中才是 DR。";
            answerArea.append(list, hint);
        } else {
            const list = document.createElement("div");
            list.className = "fmcChoiceList";
            list.setAttribute("role", "group");
            list.setAttribute("aria-label", "选择状态分类");
            HTR_CHOICES.forEach((choice) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "fmcOptionBtn";
                button.dataset.fmcHtrChoice = choice.id;
                button.setAttribute("aria-pressed", "false");
                button.textContent = choice.label;
                button.onclick = () => {
                    if (locked) return;
                    selectedHtrChoice = choice.id;
                    Array.from(list.querySelectorAll("button")).forEach((other) => {
                        const active = other.dataset.fmcHtrChoice === choice.id;
                        other.classList.toggle("selected", active);
                        other.setAttribute("aria-pressed", String(active));
                    });
                    if (submitBtn) submitBtn.disabled = false;
                };
                list.appendChild(button);
            });
            const hint = document.createElement("p");
            hint.className = "fmcHint";
            hint.textContent = "先判断是否满足 DR，再判断排列是否属于半转群。";
            answerArea.append(list, hint);
        }
    };

    const renderQuestion = () => {
        current = picker.next(step);
        selectedEdges = new Set();
        selectedConditions = new Set();
        selectedHtrChoice = null;
        locked = false;
        if (prompt) prompt.textContent = promptText[step];
        if (feedback) {
            feedback.textContent = "";
            feedback.dataset.kind = "";
        }
        if (scrambleText) {
            scrambleText.textContent = "";
            scrambleText.hidden = true;
        }
        if (nextBtn) nextBtn.hidden = true;
        if (submitBtn) {
            submitBtn.hidden = false;
            submitBtn.disabled = step === "htr";
        }
        renderAnswerArea();
        renderCube();
        updateStats();
    };

    const finishEo = (correct) => {
        const actual = current.answer.badEdges;
        const selected = selectedEdges;
        const wrong = Array.from(selected).filter((index) => !actual.includes(index));
        const missed = actual.filter((index) => !selected.has(index));
        applyEoMarks();
        if (correct) {
            return `正确：坏棱 ${formatBadEdges(actual)}。`;
        }
        return `错误：选错 ${wrong.length} 条、漏选 ${missed.length} 条。正确答案是 ${formatBadEdges(actual)}。`;
    };

    const finishDr = (correct) => {
        const actual = current.answer.conditions;
        Array.from(answerArea.querySelectorAll("[data-fmc-condition]")).forEach((button) => {
            const id = button.dataset.fmcCondition;
            button.disabled = true;
            button.classList.remove("selected");
            button.classList.add(actual[id] ? "correct" : "wrong");
        });
        const prefix = correct ? "正确" : "错误";
        const stateText = current.answer.dr ? "是 DR" : "不是 DR";
        return `${prefix}：${stateText}（${conditionText(actual)}）。`;
    };

    const finishHtr = (correct) => {
        const answerStage = current.answer.stage;
        Array.from(answerArea.querySelectorAll("[data-fmc-htr-choice]")).forEach((button) => {
            const id = button.dataset.fmcHtrChoice;
            button.disabled = true;
            if (id === answerStage) button.classList.add("correct");
            else if (id === selectedHtrChoice) button.classList.add("wrong");
        });
        const prefix = correct ? "正确" : "错误";
        return `${prefix}；正确答案：${htrExplanation(answerStage, current.answer.conditions)}`;
    };

    const submitAnswer = () => {
        if (locked || !current) return;
        if (step === "htr" && !selectedHtrChoice) {
            if (feedback) {
                feedback.dataset.kind = "wrong";
                feedback.textContent = "请先选择一个分类。";
            }
            return;
        }
        locked = true;
        let correct;
        let message;
        if (step === "eo") {
            correct = sameEdgeSet(selectedEdges, current.answer.badEdges);
            message = finishEo(correct);
        } else if (step === "dr") {
            correct = DR_CONDITIONS.every((condition) => (
                selectedConditions.has(condition.id) === Boolean(current.answer.conditions[condition.id])
            ));
            message = finishDr(correct);
        } else {
            correct = selectedHtrChoice === current.answer.stage;
            message = finishHtr(correct);
        }

        const item = currentStats();
        item.answered += 1;
        if (correct) {
            item.correct += 1;
            item.streak += 1;
        } else {
            item.streak = 0;
        }
        updateStats();

        if (feedback) {
            feedback.dataset.kind = correct ? "correct" : "wrong";
            feedback.textContent = message;
        }
        if (scrambleText) {
            scrambleText.textContent = `本题目打乱：${current.alg}`;
            scrambleText.hidden = false;
        }
        if (submitBtn) submitBtn.hidden = true;
        if (nextBtn) {
            nextBtn.hidden = false;
            nextBtn.focus();
        }
    };

    const switchStep = (nextStep) => {
        if (!FMC_STEPS.some((item) => item.id === nextStep)) return;
        step = nextStep;
        updateStepButtons();
        renderStageInfo();
        renderQuestion();
    };

    stepButtons.forEach((button) => {
        button.addEventListener("click", () => switchStep(button.dataset.fmcStep));
    });

    if (resetViewBtn) {
        resetViewBtn.addEventListener("click", () => {
            if (!cubePlayer || !twistyReady) return;
            resetPlayerCamera();
        });
    }

    if (submitBtn) submitBtn.addEventListener("click", submitAnswer);
    if (nextBtn) nextBtn.addEventListener("click", renderQuestion);

    updateStepButtons();
    renderStageInfo();
    renderQuestion();
}
