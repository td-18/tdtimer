// 提前观察 AUF 训练界面（PLL / ZBLL）。
// 不写计时成绩，不修改 CubeRootDB 原数据；所有答案由当前选中公式实时算出。

import {
    AUF_MODES,
    AUF_OPTIONS,
    AUF_SETS,
    STAY_OPTIONS,
    STICKER_COLORS,
    STICKER_COLOR_NAMES,
    buildAufQuestion,
    getPllAufCases,
    getZbllAufFamilies,
    loadAufAlgPrefs,
    loadAufCustomAlgs,
    resolveCaseAlg,
    saveAufAlgPref,
} from "./aufTraining.js";
import { safeRandom } from "./state.js";
import { decorateTwistyElement, fallbackSVGFor, loadTwisty } from "./twistyView.js";
import { cubeThumbSVG } from "./cubeThumb.js";

const COLOR_LABEL = (code) => STICKER_COLOR_NAMES[code] || code || "?";
const COLOR_HEX = (code) => STICKER_COLORS[code] || "#A3ACB8";
const FORMAT_AUF = (auf) => (auf ? auf : "无 AUF");

function buildFrontStripSVG(frontTopColors, options = {}) {
    const showCenter = Boolean(options.showCenter);
    const centerColor = options.centerColor || "f";
    const highlightSlots = options.highlightSlots || [];
    const width = 216;
    const height = showCenter ? 148 : 84;
    const cell = 56;
    const gap = 8;
    const startX = 16;
    const topY = 14;
    const slotLabels = ["左角", "中棱", "右角"];

    let cells = "";
    for (let i = 0; i < 3; i++) {
        const x = startX + i * (cell + gap);
        const color = COLOR_HEX(frontTopColors[i]);
        const isHighlighted = highlightSlots.includes(i);
        const stroke = isHighlighted ? "#0F172A" : "#334155";
        const sw = isHighlighted ? 4 : 2;
        const glow = isHighlighted
            ? `<rect x="${x - 3}" y="${topY - 3}" width="${cell + 6}" height="${cell + 6}" rx="12" fill="none" stroke="#F59E0B" stroke-width="3" />`
            : "";
        cells += `${glow}<rect x="${x}" y="${topY}" width="${cell}" height="${cell}" rx="9" fill="${color}" stroke="${stroke}" stroke-width="${sw}" />`;
        cells += `<text x="${x + cell / 2}" y="${topY + cell + 14}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">${slotLabels[i]}</text>`;
    }

    if (showCenter) {
        const cx = startX + (cell + gap);
        const cy = topY + cell + 28;
        cells += `<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}" rx="9" fill="${COLOR_HEX(centerColor)}" stroke="#334155" stroke-width="2" />`;
        cells += `<text x="${cx + cell / 2}" y="${cy + cell / 2 + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#0F172A">中心</text>`;
    }

    return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="前面顶排贴纸图">${cells}</svg>`;
}

function buildPlaybackGridSVG(step, wrongMode = false) {
    // 简化正面（F）3×3 + 顶面（U）底排提示，高亮初始位于前面顶排的 3 张贴纸。
    const fd = step.facelets;
    const cell = 36;
    const gap = 4;
    const pad = 10;
    const width = pad * 2 + cell * 3 + gap * 2;
    const height = pad * 2 + cell * 4 + gap * 3 + 12;

    const trackedByCurrent = new Map();
    for (const t of step.tracked) {
        trackedByCurrent.set(t.currentIndex, t);
    }

    const drawSticker = (index, x, y) => {
        const color = COLOR_HEX(fd[index]);
        const tracked = trackedByCurrent.get(index);
        let extra = "";
        let stroke = "#475569";
        let sw = 1.5;
        if (tracked) {
            const stayGlow = tracked.staying || (wrongMode && tracked.onFront);
            stroke = stayGlow ? "#B45309" : "#1D4ED8";
            sw = 3.5;
            extra = `<circle cx="${x + cell / 2}" cy="${y + cell / 2}" r="7" fill="${stayGlow ? "#FDE047" : "#93C5FD"}" stroke="#0F172A" stroke-width="1.5" />`
                + `<text x="${x + cell / 2}" y="${y + cell / 2 + 4}" text-anchor="middle" font-size="10" font-weight="900" fill="#0F172A">${tracked.slot + 1}</text>`;
        }
        return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="6" fill="${color}" stroke="${stroke}" stroke-width="${sw}" />${extra}`;
    };

    let body = "";
    // U 面最靠近 F 面的一行（索引 6, 7, 8）
    for (let c = 0; c < 3; c++) {
        body += drawSticker(6 + c, pad + c * (cell + gap), pad);
    }
    const fTop = pad + cell + 12;
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            const idx = 18 + r * 3 + c;
            body += drawSticker(idx, pad + c * (cell + gap), fTop + r * (cell + gap));
        }
    }

    // 若跟踪贴纸不在 U 底排或 F 面，显示其位置提示
    const offView = step.tracked.filter((t) => {
        const idx = t.currentIndex;
        const inF = idx >= 18 && idx < 27;
        const inUBottom = idx >= 6 && idx <= 8;
        return !inF && !inUBottom;
    });
    const note = offView.length
        ? `<div class="aufPlaybackOff">${offView.map((t) => `贴纸 ${t.slot + 1}（${COLOR_LABEL(t.color)}）当前已离开前面`).join(" · ")}</div>`
        : `<div class="aufPlaybackOff">编号 1/2/3 = 初始前面顶排左角 / 中棱 / 右角（黄圈 = 最终留在前面）</div>`;

    return `<div class="aufPlaybackSvg"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="步骤贴纸跟踪图">${body}</svg>${note}</div>`;
}

export function initAufTrainingUI() {
    const modal = document.getElementById("specialTrainingModal");
    const openBtn = document.getElementById("btnStartAufTraining");
    const panel = document.getElementById("aufTraining");
    const exitBtn = document.getElementById("btnExitAuf");
    if (!modal || !openBtn || !panel || !exitBtn) return;

    const normalBlocks = [
        document.querySelector(".trainerPanel"),
        document.getElementById("trainBar"),
        document.querySelector(".timer-layout"),
    ].filter(Boolean);

    const titleEl = panel.querySelector("#aufTitle");
    const setBar = panel.querySelector("#aufSetBar");
    const modeBar = panel.querySelector("#aufModeBar");
    const casePickWrap = panel.querySelector("#aufCasePickWrap");
    const caseFilter = panel.querySelector("#aufCaseSelect");
    const zbllPicker = panel.querySelector("#aufZbllPicker");
    const algSourceRow = panel.querySelector("#aufAlgSourceRow");
    const algSourceText = panel.querySelector("#aufAlgSourceText");
    const algToggleBtn = panel.querySelector("#btnAufToggleAlg");
    const statsText = panel.querySelector("#aufStatsText");
    const visualBox = panel.querySelector("#aufVisualBox");
    const promptText = panel.querySelector("#aufPromptText");
    const rotationHint = panel.querySelector("#aufRotationHint");
    const optionsBox = panel.querySelector("#aufOptionsBox");
    const feedbackBox = panel.querySelector("#aufFeedbackBox");
    const playbackBox = panel.querySelector("#aufPlaybackBox");
    const playbackStepInfo = panel.querySelector("#aufPlaybackStepInfo");
    const playbackVisual = panel.querySelector("#aufPlaybackVisual");
    const prevStepBtn = panel.querySelector("#btnAufStepPrev");
    const playStepBtn = panel.querySelector("#btnAufStepPlay");
    const nextStepBtn = panel.querySelector("#btnAufStepNext");
    const nextQuestionBtn = panel.querySelector("#btnAufNext");

    const state = {
        set: "PLL",
        mode: AUF_MODES[0].id,
        selectedKey: "ALL",
        currentItem: null,
        cases: [],
        zbllFamilies: [],
        selectedZbllKeys: new Set(),
        zbllInitialized: false,
        expandedZbllFamilies: new Set(),
        question: null,
        answered: false,
        startedAt: 0,
        streak: 0,
        total: 0,
        correct: 0,
        lastReactionMs: null,
        stepIndex: 0,
        playTimer: null,
        wrongAnswer: false,
        playbackPlayer: null,
        playbackToken: 0,
    };

    const playbackAlgEl = document.createElement("p");
    playbackAlgEl.className = "aufAlgSourceText aufPlaybackAlg";
    if (playbackBox && playbackVisual) {
        playbackBox.insertBefore(playbackAlgEl, playbackVisual);
    }

    const stopPlayback = () => {
        if (state.playTimer) {
            clearInterval(state.playTimer);
            state.playTimer = null;
        }
        if (playStepBtn) playStepBtn.textContent = "自动播放";
    };

    const updateStats = () => {
        if (!statsText) return;
        const acc = state.total > 0 ? Math.round((state.correct / state.total) * 100) : 0;
        const rt = state.lastReactionMs !== null ? ` · 反应 ${(state.lastReactionMs / 1000).toFixed(2)}s` : "";
        statsText.textContent = `连对 ${state.streak} · 正确 ${state.correct}/${state.total} (${acc}%)${rt}`;
    };

    const getResolvedForCase = (item) => {
        const customMap = loadAufCustomAlgs();
        const prefMap = loadAufAlgPrefs();
        return resolveCaseAlg(item.key, item.originalAlg, customMap, prefMap);
    };

    const syncZbllData = () => {
        state.zbllFamilies = getZbllAufFamilies();
        const allCases = state.zbllFamilies.flatMap((f) => f.cases);
        if (!state.zbllInitialized) {
            state.selectedZbllKeys = new Set(allCases.map((c) => c.key));
            state.zbllInitialized = true;
        } else {
            const valid = new Set(allCases.map((c) => c.key));
            for (const key of Array.from(state.selectedZbllKeys)) {
                if (!valid.has(key)) state.selectedZbllKeys.delete(key);
            }
        }
        return allCases;
    };

    const renderZbllPicker = () => {
        if (!zbllPicker) return;
        const allCases = syncZbllData();
        const customMap = loadAufCustomAlgs();
        while (zbllPicker.firstChild) zbllPicker.removeChild(zbllPicker.firstChild);

        const summaryBar = document.createElement("div");
        summaryBar.className = "aufZbllSummaryBar";
        const summaryText = document.createElement("span");
        summaryText.className = "aufZbllSummaryText";
        summaryText.textContent = `ZBLL 题池：已选 ${state.selectedZbllKeys.size} / ${allCases.length}（点击大类可展开/折叠）`;
        const globalActions = document.createElement("div");
        globalActions.className = "aufZbllFamilyActions";
        const selectAllBtn = document.createElement("button");
        selectAllBtn.type = "button";
        selectAllBtn.className = "aufMiniBtn";
        selectAllBtn.textContent = "全选全部";
        selectAllBtn.onclick = () => {
            state.selectedZbllKeys = new Set(allCases.map((c) => c.key));
            renderZbllPicker();
            nextQuestion();
        };
        const clearAllBtn = document.createElement("button");
        clearAllBtn.type = "button";
        clearAllBtn.className = "aufMiniBtn";
        clearAllBtn.textContent = "清空";
        clearAllBtn.onclick = () => {
            state.selectedZbllKeys.clear();
            renderZbllPicker();
            nextQuestion();
        };
        globalActions.appendChild(selectAllBtn);
        globalActions.appendChild(clearAllBtn);
        summaryBar.appendChild(summaryText);
        summaryBar.appendChild(globalActions);
        zbllPicker.appendChild(summaryBar);

        const listEl = document.createElement("div");
        listEl.className = "aufZbllFamilyList";
        for (const family of state.zbllFamilies) {
            const details = document.createElement("details");
            details.className = "aufZbllFamily";
            details.open = state.expandedZbllFamilies.has(family.key);
            details.addEventListener("toggle", () => {
                if (details.open) state.expandedZbllFamilies.add(family.key);
                else state.expandedZbllFamilies.delete(family.key);
            });

            const selectedInFamily = family.cases.filter((c) => state.selectedZbllKeys.has(c.key)).length;
            const summary = document.createElement("summary");
            summary.className = "aufZbllFamilySummary";

            const titleWrap = document.createElement("span");
            titleWrap.className = "aufZbllFamilyTitle";
            const titleName = document.createElement("span");
            titleName.textContent = family.key;
            const countSpan = document.createElement("span");
            countSpan.className = "aufZbllFamilyCount";
            countSpan.textContent = `已选 ${selectedInFamily} / ${family.cases.length}`;
            titleWrap.appendChild(titleName);
            titleWrap.appendChild(countSpan);

            const famActions = document.createElement("span");
            famActions.className = "aufZbllFamilyActions";
            const famAll = document.createElement("button");
            famAll.type = "button";
            famAll.className = "aufMiniBtn";
            famAll.textContent = "全选";
            famAll.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                family.cases.forEach((c) => state.selectedZbllKeys.add(c.key));
                renderZbllPicker();
                nextQuestion();
            };
            const famNone = document.createElement("button");
            famNone.type = "button";
            famNone.className = "aufMiniBtn";
            famNone.textContent = "清空";
            famNone.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                family.cases.forEach((c) => state.selectedZbllKeys.delete(c.key));
                renderZbllPicker();
                nextQuestion();
            };
            famActions.appendChild(famAll);
            famActions.appendChild(famNone);

            summary.appendChild(titleWrap);
            summary.appendChild(famActions);
            details.appendChild(summary);

            const grid = document.createElement("div");
            grid.className = "aufZbllCaseGrid";
            for (const item of family.cases) {
                const label = document.createElement("label");
                label.className = "aufZbllCaseItem";
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.checked = state.selectedZbllKeys.has(item.key);
                checkbox.onchange = () => {
                    if (checkbox.checked) state.selectedZbllKeys.add(item.key);
                    else state.selectedZbllKeys.delete(item.key);
                    const nextCount = family.cases.filter((c) => state.selectedZbllKeys.has(c.key)).length;
                    countSpan.textContent = `已选 ${nextCount} / ${family.cases.length}`;
                    summaryText.textContent = `ZBLL 题池：已选 ${state.selectedZbllKeys.size} / ${allCases.length}（点击大类可展开/折叠）`;
                    if (!state.question || !state.selectedZbllKeys.has(state.question.key)) {
                        nextQuestion();
                    }
                };
                const shortName = item.name.replace(/^ZBLL\s+/, "");
                const textSpan = document.createElement("span");
                textSpan.textContent = shortName;
                label.appendChild(checkbox);
                label.appendChild(textSpan);
                if (typeof customMap?.[item.key] === "string" && customMap[item.key].trim()) {
                    const dot = document.createElement("span");
                    dot.className = "aufZbllCustomDot";
                    dot.textContent = "改";
                    label.appendChild(dot);
                }
                grid.appendChild(label);
            }
            details.appendChild(grid);
            listEl.appendChild(details);
        }
        zbllPicker.appendChild(listEl);
    };

    const populateCaseSelect = () => {
        if (titleEl) titleEl.textContent = `提前观察 AUF（${state.set}）`;
        const isZbll = state.set === "ZBLL";
        if (casePickWrap) casePickWrap.hidden = isZbll;
        if (zbllPicker) zbllPicker.hidden = !isZbll;

        if (isZbll) {
            state.cases = syncZbllData();
            renderZbllPicker();
            return;
        }

        state.cases = getPllAufCases();
        if (!caseFilter) return;
        const prev = caseFilter.value || "ALL";
        while (caseFilter.firstChild) caseFilter.removeChild(caseFilter.firstChild);
        const allOpt = document.createElement("option");
        allOpt.value = "ALL";
        allOpt.textContent = `随机全部 PLL（${state.cases.length}）`;
        caseFilter.appendChild(allOpt);
        for (const item of state.cases) {
            const resolved = getResolvedForCase(item);
            const opt = document.createElement("option");
            opt.value = item.key;
            opt.textContent = resolved.hasCustom
                ? `${item.name}（${resolved.source === "custom" ? "自定义" : "原公式"}）`
                : item.name;
            caseFilter.appendChild(opt);
        }
        caseFilter.value = state.cases.some((c) => c.key === prev) ? prev : "ALL";
        state.selectedKey = caseFilter.value;
    };

    const renderSetBar = () => {
        if (!setBar) return;
        while (setBar.firstChild) setBar.removeChild(setBar.firstChild);
        for (const s of AUF_SETS) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `aufModeBtn${state.set === s.id ? " active" : ""}`;
            btn.textContent = s.label;
            btn.onclick = () => {
                if (state.set === s.id) return;
                state.set = s.id;
                state.selectedKey = "ALL";
                renderSetBar();
                populateCaseSelect();
                nextQuestion();
            };
            setBar.appendChild(btn);
        }
    };

    const renderModeBar = () => {
        if (!modeBar) return;
        while (modeBar.firstChild) modeBar.removeChild(modeBar.firstChild);
        for (const m of AUF_MODES) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `aufModeBtn${state.mode === m.id ? " active" : ""}`;
            btn.textContent = m.label;
            btn.onclick = () => {
                if (state.mode === m.id) return;
                state.mode = m.id;
                renderModeBar();
                nextQuestion();
            };
            modeBar.appendChild(btn);
        }
    };

    const updateAlgSourceUI = (item, reveal = true) => {
        if (!algSourceRow || !algSourceText || !algToggleBtn || !item) return;
        const resolved = getResolvedForCase(item);
        const sourceTag = resolved.source === "custom" ? "自定义公式" : "原公式";
        algSourceText.textContent = reveal
            ? `${item.name} · 当前使用${sourceTag}：${resolved.alg}`
            : `当前使用${sourceTag}`;
        if (resolved.hasCustom) {
            algToggleBtn.hidden = false;
            algToggleBtn.textContent = resolved.source === "custom" ? "切回原公式" : "改用自定义";
            algToggleBtn.onclick = () => {
                const nextSource = resolved.source === "custom" ? "original" : "custom";
                saveAufAlgPref(item.key, nextSource);
                populateCaseSelect();
                nextQuestion(item.key);
            };
        } else {
            algToggleBtn.hidden = true;
            algToggleBtn.onclick = null;
        }
    };

    const markQuestionStarted = (q) => {
        if (state.question === q && !state.answered && !state.startedAt) {
            state.startedAt = performance.now();
        }
    };

    const renderQuestionVisual = async (q, options = {}) => {
        if (!visualBox) return;
        while (visualBox.firstChild) visualBox.removeChild(visualBox.firstChild);

        if (state.mode === "stay") {
            visualBox.innerHTML = `<div class="aufFallbackWrap">${buildFrontStripSVG(q.frontTopColors, {
                showCenter: false,
                highlightSlots: options.highlightSlots || [],
            })}${cubeThumbSVG(q.scrambleFacelets, 132, { forceFlat: true, label: "打乱状态图" })}</div>`;
            markQuestionStarted(q);
            return;
        }
        if (state.mode === "auf-front") {
            visualBox.innerHTML = `<div class="aufFallbackWrap">${buildFrontStripSVG(q.frontTopColors, {
                showCenter: true,
                centerColor: q.frontCenterColor,
                highlightSlots: options.highlightSlots || [],
            })}${cubeThumbSVG(q.scrambleFacelets, 132, { forceFlat: true, label: "打乱状态图" })}</div>`;
            markQuestionStarted(q);
            return;
        }

        // 模式 3：完整 3D（cubing.js 失败或 5s 超时自动降级为平面图）
        const fallback = () => {
            if (state.question !== q || !visualBox.isConnected) return;
            while (visualBox.firstChild) visualBox.removeChild(visualBox.firstChild);
            const wrap = document.createElement("div");
            wrap.className = "aufFallbackWrap";
            wrap.innerHTML = fallbackSVGFor("3x3x3", q.scrambleAlg, 210)
                || cubeThumbSVG(q.scrambleFacelets, 210);
            const note = document.createElement("div");
            note.className = "twistyFallbackNote";
            note.textContent = "3D 不可用，已切换平面图";
            wrap.appendChild(note);
            visualBox.appendChild(wrap);
            markQuestionStarted(q);
        };

        try {
            const ready = await loadTwisty({ timeoutMs: 5000 });
            if (state.question !== q) return;
            if (!ready) {
                fallback();
                return;
            }
            const player = document.createElement("twisty-player");
            player.className = "aufTwistyPlayer";
            player.setAttribute("puzzle", "3x3x3");
            player.setAttribute("experimental-setup-alg", q.scrambleAlg);
            player.setAttribute("alg", "");
            player.setAttribute("control-panel", "none");
            player.setAttribute("background", "none");
            player.setAttribute("hint-facelets", "none");
            decorateTwistyElement(player, { label: "提前观察 AUF 观察图" });
            visualBox.appendChild(player);
            markQuestionStarted(q);
        } catch {
            fallback();
        }
    };

    const playbackSetupAlg = (q, stepIndex) => {
        const prefix = q.steps.slice(1, stepIndex + 1).map((s) => s.move).filter(Boolean).join(" ");
        return [q.scrambleAlg, prefix].filter(Boolean).join(" ").trim();
    };

    const resetPlaybackVisual = () => {
        state.playbackToken += 1;
        state.playbackPlayer = null;
        if (playbackVisual) playbackVisual.replaceChildren();
    };

    const preparePlayback3D = (q) => {
        const token = ++state.playbackToken;
        state.playbackPlayer = null;
        if (!playbackVisual) return;
        playbackVisual.innerHTML = buildPlaybackGridSVG(q.steps[state.stepIndex] || q.steps[0], state.wrongAnswer);
        loadTwisty({ timeoutMs: 5000 }).then((ready) => {
            if (token !== state.playbackToken || state.question !== q || !ready) return;
            if (!playbackVisual.isConnected) return;
            const player = document.createElement("twisty-player");
            player.className = "aufTwistyPlayer";
            player.setAttribute("puzzle", "3x3x3");
            player.setAttribute("experimental-setup-alg", playbackSetupAlg(q, state.stepIndex));
            player.setAttribute("alg", "");
            player.setAttribute("control-panel", "none");
            player.setAttribute("background", "none");
            player.setAttribute("hint-facelets", "none");
            player.setAttribute("autoplay", "false");
            decorateTwistyElement(player, { label: `${q.name} 分步回放` });
            state.playbackPlayer = player;
            playbackVisual.replaceChildren(player);
        }).catch(() => {});
    };

    const renderPlaybackStep = () => {
        const q = state.question;
        if (!q || !playbackStepInfo || !playbackVisual) return;
        const step = q.steps[state.stepIndex] || q.steps[0];
        const totalMoves = Math.max(0, q.steps.length - 1);
        const moveText = step.move ? `第 ${state.stepIndex} / ${totalMoves} 步：${step.move}` : "初始状态（执行公式前）";
        playbackStepInfo.textContent = moveText;
        playbackAlgEl.textContent = `公式${q.source === "custom" ? "（自定义）" : ""}：${q.alg}`;
        if (state.playbackPlayer) {
            state.playbackPlayer.setAttribute("experimental-setup-alg", playbackSetupAlg(q, state.stepIndex));
        } else {
            playbackVisual.innerHTML = buildPlaybackGridSVG(step, state.wrongAnswer);
        }
        if (prevStepBtn) prevStepBtn.disabled = state.stepIndex <= 0;
        if (nextStepBtn) nextStepBtn.disabled = state.stepIndex >= q.steps.length - 1;
    };

    const handleAnswer = (chosenValue, buttonEl) => {
        const q = state.question;
        if (!q || state.answered) return;
        state.answered = true;
        updateAlgSourceUI(state.currentItem, true);
        const elapsed = state.startedAt ? Math.max(0, Math.round(performance.now() - state.startedAt)) : 0;
        state.lastReactionMs = elapsed;
        const expected = state.mode === "stay" ? q.stayingKey : q.answerAuf;
        const ok = chosenValue === expected;
        state.total += 1;
        state.wrongAnswer = !ok;
        if (ok) {
            state.correct += 1;
            state.streak += 1;
        } else {
            state.streak = 0;
        }
        updateStats();

        if (optionsBox) {
            optionsBox.querySelectorAll("button").forEach((btn) => {
                btn.disabled = true;
                if (btn.dataset.value === expected) btn.classList.add("is-correct");
                else if (btn === buttonEl && !ok) btn.classList.add("is-wrong");
            });
        }

        const stayingDesc = q.stayingSlots.length
            ? q.stayingSlots.map((slot) => `${["左角", "中棱", "右角"][slot]}（${COLOR_LABEL(q.frontTopColors[slot])}）`).join("、")
            : "无（三个都离开前面）";

        if (feedbackBox) {
            feedbackBox.className = `aufFeedback ${ok ? "is-correct" : "is-wrong"}`;
            const base = ok ? `答对了！（${(elapsed / 1000).toFixed(2)}s）` : `答错了，正确是：${state.mode === "stay" ? q.stayingLabel : FORMAT_AUF(q.answerAuf)}。`;
            feedbackBox.textContent = `${base} ${q.name} · 留在前面的贴纸：${stayingDesc} · 所需 AUF：${FORMAT_AUF(q.answerAuf)}`;
        }

        // 答错时在前面三贴纸图中高亮不动的贴纸。
        if (!ok && state.mode !== "auf-3d" && q.stayingSlots.length) {
            renderQuestionVisual(q, { highlightSlots: q.stayingSlots });
        }

        if (playbackBox) {
            playbackBox.hidden = false;
            state.stepIndex = 0;
            preparePlayback3D(q);
            renderPlaybackStep();
        }
        if (nextQuestionBtn) nextQuestionBtn.hidden = false;
    };

    const renderOptions = () => {
        if (!optionsBox) return;
        while (optionsBox.firstChild) optionsBox.removeChild(optionsBox.firstChild);
        const list = state.mode === "stay" ? STAY_OPTIONS : AUF_OPTIONS;
        for (const opt of list) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "aufOptionBtn";
            btn.dataset.value = opt.value;
            btn.textContent = opt.label;
            btn.onclick = () => handleAnswer(opt.value, btn);
            optionsBox.appendChild(btn);
        }
    };

    const nextQuestion = (forcedKey = "") => {
        stopPlayback();
        if (!state.cases.length) populateCaseSelect();
        if (!state.cases.length) {
            if (promptText) promptText.textContent = `未加载到 ${state.set} 公式数据`;
            return;
        }
        const pool = state.set === "ZBLL"
            ? state.cases.filter((c) => state.selectedZbllKeys.has(c.key))
            : state.cases;
        if (!pool.length) {
            state.question = null;
            state.currentItem = null;
            if (promptText) promptText.textContent = "请先在上方展开至少一个 ZBLL 大类并勾选题目";
            if (visualBox) while (visualBox.firstChild) visualBox.removeChild(visualBox.firstChild);
            if (optionsBox) while (optionsBox.firstChild) optionsBox.removeChild(optionsBox.firstChild);
            if (algSourceText) algSourceText.textContent = "";
            if (algToggleBtn) algToggleBtn.hidden = true;
            if (feedbackBox) {
                feedbackBox.className = "aufFeedback";
                feedbackBox.textContent = "";
            }
            if (rotationHint) rotationHint.hidden = true;
            if (playbackBox) playbackBox.hidden = true;
            resetPlaybackVisual();
            if (nextQuestionBtn) nextQuestionBtn.hidden = true;
            return;
        }
        const pickKey = forcedKey || (state.set === "PLL" && state.selectedKey !== "ALL" ? state.selectedKey : "");
        const item = pickKey
            ? pool.find((c) => c.key === pickKey) || pool[0]
            : pool[Math.floor(safeRandom(Math.random) * pool.length)];
        const resolved = getResolvedForCase(item);
        const aufK = Math.floor(safeRandom(Math.random) * 4);
        const q = buildAufQuestion({
            key: item.key,
            name: item.name,
            alg: resolved.alg,
            source: resolved.source,
            aufK,
            mode: state.mode,
        });
        state.question = q;
        state.currentItem = item;
        state.answered = false;
        state.wrongAnswer = false;
        state.stepIndex = 0;
        state.startedAt = 0;

        updateAlgSourceUI(item, false);
        if (promptText) {
            promptText.textContent = state.mode === "stay"
                ? "下面三张前面顶排贴纸中，哪些在公式做完后还留在前面？"
                : state.mode === "auf-front"
                    ? "根据前面顶排 3 张贴纸和前面中心色，判断做完公式后的 AUF"
                    : "观察完整 3D 状态，判断做完公式后的 AUF";
        }
        if (rotationHint) {
            rotationHint.hidden = !q.hasRotation;
            rotationHint.textContent = q.orientationChanged
                ? "提示：此公式含整体旋转，请先把魔方转回黄顶，再看是 U 还是 U2 / U'"
                : "提示：此公式含宽层/中层/旋转动作，注意最终顶面与前面朝向";
        }
        if (feedbackBox) {
            feedbackBox.className = "aufFeedback";
            feedbackBox.textContent = "";
        }
        if (playbackBox) playbackBox.hidden = true;
        resetPlaybackVisual();
        if (nextQuestionBtn) nextQuestionBtn.hidden = true;

        renderQuestionVisual(q);
        renderOptions();
    };

    const openPanel = () => {
        modal.classList.remove("show");
        normalBlocks.forEach((el) => { el.hidden = true; });
        panel.hidden = false;
        renderSetBar();
        populateCaseSelect();
        renderModeBar();
        updateStats();
        nextQuestion();
    };

    const closePanel = () => {
        stopPlayback();
        panel.hidden = true;
        normalBlocks.forEach((el) => { el.hidden = false; });
    };

    openBtn.onclick = openPanel;
    exitBtn.onclick = closePanel;
    if (caseFilter) {
        caseFilter.onchange = () => {
            state.selectedKey = caseFilter.value;
            nextQuestion();
        };
    }
    if (nextQuestionBtn) nextQuestionBtn.onclick = () => nextQuestion();
    if (prevStepBtn) {
        prevStepBtn.onclick = () => {
            stopPlayback();
            state.stepIndex = Math.max(0, state.stepIndex - 1);
            renderPlaybackStep();
        };
    }
    if (nextStepBtn) {
        nextStepBtn.onclick = () => {
            stopPlayback();
            const max = state.question ? state.question.steps.length - 1 : 0;
            state.stepIndex = Math.min(max, state.stepIndex + 1);
            renderPlaybackStep();
        };
    }
    if (playStepBtn) {
        playStepBtn.onclick = () => {
            const q = state.question;
            if (!q) return;
            if (state.playTimer) {
                stopPlayback();
                return;
            }
            if (state.stepIndex >= q.steps.length - 1) state.stepIndex = 0;
            renderPlaybackStep();
            playStepBtn.textContent = "暂停";
            state.playTimer = setInterval(() => {
                if (state.stepIndex >= q.steps.length - 1) {
                    stopPlayback();
                    return;
                }
                state.stepIndex += 1;
                renderPlaybackStep();
            }, 650);
        };
    }
}
