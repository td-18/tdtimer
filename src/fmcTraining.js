// FMC 分步识别与训练页面 UI
//
// 负责三件事：渲染可旋转视角的 3D 魔方（EO 可点击选坏棱；拖空白处切换
// 观察角度但不做转体动作）、按步骤出题/判分、以及展示每步的即时正确率。
// 阶段判定与出题都在 fmc/stages.js。

import { WCA_NET_COLORS } from "./cubeThumb.js";
import {
    DR_CONDITIONS,
    FMC_EDGES,
    FMC_STEPS,
    HTR_CHOICES,
    createFmcQuestionPicker,
} from "./fmc/stages.js";

// 与 facelets 的六面顺序一致，几何沿用 cubeThumb 的 3x3 贴纸坐标。
const CUBE_FACES = [
    { key: "u", normal: [0, 1, 0], point: (r, c) => [(2 * c - 2) / 3, 2 / 3, (2 * r - 2) / 3] },
    { key: "r", normal: [1, 0, 0], point: (r, c) => [2 / 3, -(2 * r - 2) / 3, -(2 * c - 2) / 3] },
    { key: "f", normal: [0, 0, 1], point: (r, c) => [(2 * c - 2) / 3, -(2 * r - 2) / 3, 2 / 3] },
    { key: "d", normal: [0, -1, 0], point: (r, c) => [(2 * c - 2) / 3, -2 / 3, -(2 * r - 2) / 3] },
    { key: "l", normal: [-1, 0, 0], point: (r, c) => [-2 / 3, -(2 * r - 2) / 3, (2 * c - 2) / 3] },
    { key: "b", normal: [0, 0, -1], point: (r, c) => [-(2 * c - 2) / 3, -(2 * r - 2) / 3, -2 / 3] },
];

// 默认视角：白顶绿前，能同时看到 U / F / R 三个面。
export const FMC_DEFAULT_VIEW = Object.freeze({
    yaw: (-35 * Math.PI) / 180,
    pitch: (25 * Math.PI) / 180,
});

const STICKER_EDGE = new Map();
FMC_EDGES.forEach((edge) => {
    edge.stickers.forEach((sticker) => STICKER_EDGE.set(sticker, edge.index));
});

const EDGE_NAMES = FMC_EDGES.map((edge) => edge.key);

function rotatePoint(point, yaw, pitch) {
    const [x, y, z] = point;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const x1 = x * cosYaw + z * sinYaw;
    const z1 = -x * sinYaw + z * cosYaw;
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    return [
        x1,
        y * cosPitch - z1 * sinPitch,
        y * sinPitch + z1 * cosPitch,
    ];
}

// 正交投影 3D 视图。只画朝向观察者的三个面；拖视角只改 yaw / pitch，
// 不改 cube 状态，也不产生 x / y / z 转体。
export function renderFmcCube3D(facelets, options = {}) {
    const marks = options.edgeMarks || {};
    const interactive = Boolean(options.interactive);
    const yaw = Number.isFinite(options.yaw) ? options.yaw : FMC_DEFAULT_VIEW.yaw;
    const pitch = Number.isFinite(options.pitch) ? options.pitch : FMC_DEFAULT_VIEW.pitch;
    const polygons = [];

    CUBE_FACES.forEach((face, faceIndex) => {
        if (rotatePoint(face.normal, yaw, pitch)[2] <= 0.001) return;
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < 3; col += 1) {
                const faceletIndex = faceIndex * 9 + row * 3 + col;
                const value = facelets[faceletIndex] || "o";
                const fill = WCA_NET_COLORS[value] || "#cfd8e3";
                const corners = [
                    [row - 0.5, col - 0.5],
                    [row - 0.5, col + 0.5],
                    [row + 0.5, col + 0.5],
                    [row + 0.5, col - 0.5],
                ].map(([r, c]) => rotatePoint(face.point(r, c), yaw, pitch));
                const depth = corners.reduce((sum, point) => sum + point[2], 0) / corners.length;
                const edgeIndex = STICKER_EDGE.get(faceletIndex);
                const classes = ["fmcSticker", "fmcFaceSticker"];
                if (edgeIndex !== undefined) {
                    classes.push("fmcEdgeSticker");
                    if (interactive) classes.push("fmcEdgeStickerClickable");
                    const mark = marks[edgeIndex];
                    if (mark) classes.push(`fmcEdge-${mark}`);
                }
                const edgeAttr = edgeIndex !== undefined ? ` data-fmc-edge="${edgeIndex}"` : "";
                const points = corners
                    .map(([x, y]) => `${x.toFixed(4)},${(-y).toFixed(4)}`)
                    .join(" ");
                polygons.push({
                    depth,
                    markup: `<polygon class="${classes.join(" ")}"${edgeAttr}`
                        + ` points="${points}" fill="${fill}" stroke="#17253b"`
                        + ` stroke-width="0.02" stroke-linejoin="round"/>`,
                });
            }
        }
    });

    polygons.sort((a, b) => a.depth - b.depth);
    const label = options.label || "FMC 3D 魔方视图";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.85 -1.85 3.7 3.7"`
        + ` class="fmcCube3DSvg" role="img" aria-label="${label}">`
        + `${polygons.map((item) => item.markup).join("")}</svg>`;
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
    let currentMarks = {};
    let viewYaw = FMC_DEFAULT_VIEW.yaw;
    let viewPitch = FMC_DEFAULT_VIEW.pitch;
    let dragging = false;
    let dragPointerId = null;
    let dragLastX = 0;
    let dragLastY = 0;

    const promptText = {
        eo: "图中哪些棱是坏棱？",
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
        netHint.textContent = "3D 视图为白顶绿前；拖动空白区域切换视角，只改变观察角度，不转动魔方。";
        infoBox.replaceChildren(heading, summary, rules, netHint);
    };

    const updateStepButtons = () => {
        stepButtons.forEach((button) => {
            const active = button.dataset.fmcStep === step;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    };

    const renderCube = () => {
        if (!current || !cubeView) return;
        const marks = {};
        if (step === "eo") {
            if (locked) {
                Object.assign(marks, currentMarks);
            } else {
                selectedEdges.forEach((edgeIndex) => { marks[edgeIndex] = "selected"; });
            }
        }
        cubeView.innerHTML = renderFmcCube3D(current.facelets, {
            yaw: viewYaw,
            pitch: viewPitch,
            interactive: step === "eo" && !locked,
            edgeMarks: marks,
            label: step === "eo"
                ? "FMC 3D 魔方视图，点击棱贴纸标记坏棱；拖动空白处切换视角"
                : "FMC 3D 魔方视图，拖动空白处切换视角",
        });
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
        currentMarks = marks;
        renderCube();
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
        renderCube();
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
            hint.textContent = "转动视角后点击 3D 魔方上的棱贴纸，或下面的位置按钮来标记坏棱（可多选）。";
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
        currentMarks = {};
        viewYaw = FMC_DEFAULT_VIEW.yaw;
        viewPitch = FMC_DEFAULT_VIEW.pitch;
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

    const PITCH_LIMIT = 1.3;
    const DRAG_ROTATE_SPEED = 0.008;

    const endDrag = (event) => {
        if (!dragging) return;
        if (event && dragPointerId !== null && event.pointerId !== dragPointerId) return;
        dragging = false;
        dragPointerId = null;
        if (cubeView) cubeView.classList.remove("dragging");
        if (cubeView && event && typeof cubeView.releasePointerCapture === "function") {
            try {
                cubeView.releasePointerCapture(event.pointerId);
            } catch {
                // 指针已释放时忽略。
            }
        }
    };

    if (cubeView) {
        cubeView.addEventListener("click", (event) => {
            if (locked || step !== "eo") return;
            const target = event.target;
            if (!target || typeof target.getAttribute !== "function") return;
            const edgeAttr = target.getAttribute("data-fmc-edge");
            if (edgeAttr === null) return;
            toggleEdge(Number(edgeAttr));
        });

        cubeView.addEventListener("pointerdown", (event) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            const target = event.target;
            if (target && typeof target.getAttribute === "function"
                && target.getAttribute("data-fmc-edge") !== null) {
                return;
            }
            dragging = true;
            dragPointerId = event.pointerId;
            dragLastX = event.clientX;
            dragLastY = event.clientY;
            cubeView.classList.add("dragging");
            try {
                cubeView.setPointerCapture(event.pointerId);
            } catch {
                // 不支持指针捕获时仍可通过冒泡拖动。
            }
            event.preventDefault();
        });

        cubeView.addEventListener("pointermove", (event) => {
            if (!dragging || event.pointerId !== dragPointerId) return;
            const dx = event.clientX - dragLastX;
            const dy = event.clientY - dragLastY;
            dragLastX = event.clientX;
            dragLastY = event.clientY;
            if (!dx && !dy) return;
            viewYaw += dx * DRAG_ROTATE_SPEED;
            viewPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, viewPitch + dy * DRAG_ROTATE_SPEED));
            renderCube();
            event.preventDefault();
        });

        cubeView.addEventListener("pointerup", endDrag);
        cubeView.addEventListener("pointercancel", endDrag);
        cubeView.addEventListener("lostpointercapture", () => {
            dragging = false;
            dragPointerId = null;
            cubeView.classList.remove("dragging");
        });
    }

    if (resetViewBtn) {
        resetViewBtn.addEventListener("click", () => {
            viewYaw = FMC_DEFAULT_VIEW.yaw;
            viewPitch = FMC_DEFAULT_VIEW.pitch;
            renderCube();
        });
    }

    if (submitBtn) submitBtn.addEventListener("click", submitAnswer);
    if (nextBtn) nextBtn.addEventListener("click", renderQuestion);

    updateStepButtons();
    renderStageInfo();
    renderQuestion();
}
