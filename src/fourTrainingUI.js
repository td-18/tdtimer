// 四阶（4x4 Yau 主线）训练界面：
// - Yau 6 阶段分段计时与历史瓶颈汇总
// - 4 阶段专项出题 + 页面内存会话统计
// - OLL / PLL 奇偶识别与衔接计时
//
// 纯界面层：核心逻辑与存储全部复用 fourTraining.js，平面图复用 flatCubeView.js。

import {
    FOUR_DRILL_STAGES,
    PARITY_TYPES,
    YAU_STAGES,
    appendSplitRecord,
    checkParityAnswer,
    clearSplitHistory,
    computeSplitMetrics,
    generateParityQuestion,
    generateStageDrill,
    loadSplitHistory,
    pickFourScramble,
    summarizeSplitHistory,
} from "./fourTraining.js";
import { renderFlatCube } from "./flatCubeView.js";
import { confirmLeaveWhen, registerLeaveGuard } from "./leaveGuard.js";

const FOUR_PUZZLE = "4x4x4";

function formatTime(ms) {
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "-";
    if (ms < 60000) return (ms / 1000).toFixed(2);
    const minutes = Math.floor(ms / 60000);
    const seconds = (ms % 60000) / 1000;
    return `${minutes}:${seconds.toFixed(2).padStart(5, "0")}`;
}

function formatTimeLabel(ms) {
    const text = formatTime(ms);
    return text === "-" ? text : `${text}s`;
}

function formatPercent(ratio) {
    return `${(ratio * 100).toFixed(1)}%`;
}

export function initFourTrainingUI() {
    const startBtn = document.getElementById("btnStartFourTraining");
    const panel = document.getElementById("fourTraining");
    const exitBtn = document.getElementById("btnExitFourTraining");
    if (!startBtn || !panel || !exitBtn) return;

    const normalBlocks = [
        document.getElementById("trainingPlaza"),
        document.getElementById("formulaTraining"),
    ].filter(Boolean);
    const otherPanels = [
        document.getElementById("sixStickerTraining"),
        document.getElementById("cornerRecognitionTraining"),
        document.getElementById("dualZbllTraining"),
        document.getElementById("aufTraining"),
        document.getElementById("fiveTraining"),
    ].filter((element) => element && element !== panel);

    const tabButtons = Array.from(panel.querySelectorAll("[data-four-tab]"));
    const tabPanels = Array.from(panel.querySelectorAll("[data-four-panel]"));

    const splitScrambleEl = panel.querySelector("#fourSplitScramble");
    const splitCubeEl = panel.querySelector("#fourSplitCube");
    const splitProgressEl = panel.querySelector("#fourSplitProgress");
    const splitClockBtn = panel.querySelector("#btnFourSplitClock");
    const splitActionBtn = panel.querySelector("#btnFourSplitAction");
    const splitClockHint = panel.querySelector("#fourSplitClockHint");
    const splitResetBtn = panel.querySelector("#btnFourSplitReset");
    const newScrambleBtn = panel.querySelector("#btnFourNewScramble");
    const splitTotalEl = panel.querySelector("#fourSplitTotal");
    const splitBottleneckEl = panel.querySelector("#fourSplitBottleneck");
    const splitBreakdownEl = panel.querySelector("#fourSplitBreakdown");
    const clearHistoryBtn = panel.querySelector("#btnFourClearHistory");
    const splitHistorySummaryEl = panel.querySelector("#fourSplitHistorySummary");

    const drillStageButtons = Array.from(panel.querySelectorAll("[data-four-drill-stage]"));
    const drillScrambleEl = panel.querySelector("#fourDrillScramble");
    const drillHintEl = panel.querySelector("#fourDrillHint");
    const drillCubeEl = panel.querySelector("#fourDrillCube");
    const drillClockBtn = panel.querySelector("#btnFourDrillClock");
    const drillActionBtn = panel.querySelector("#btnFourDrillAction");
    const drillClockHint = panel.querySelector("#fourDrillClockHint");
    const drillNextBtn = panel.querySelector("#btnFourDrillNext");
    const drillFeedbackEl = panel.querySelector("#fourDrillFeedback");
    const drillCurrentStatsEl = panel.querySelector("#fourDrillCurrentStats");
    const drillAllStatsEl = panel.querySelector("#fourDrillAllStats");

    const parityModeButtons = Array.from(panel.querySelectorAll("[data-four-parity-mode]"));
    const parityFilterButtons = Array.from(panel.querySelectorAll("[data-four-parity-type]"));
    const parityScrambleEl = panel.querySelector("#fourParityScramble");
    const parityCubeEl = panel.querySelector("#fourParityCube");
    const parityRecognizePanel = panel.querySelector("#fourParityRecognizePanel");
    const parityTimedPanel = panel.querySelector("#fourParityTimedPanel");
    const parityRecognizeStatsEl = panel.querySelector("#fourParityRecognizeStats");
    const parityTimedStatsEl = panel.querySelector("#fourParityTimedStats");
    const parityOptionsEl = panel.querySelector("#fourParityOptions");
    const parityFeedbackEl = panel.querySelector("#fourParityFeedback");
    const parityTimedResultEl = panel.querySelector("#fourParityTimedResult");
    const parityClockBtn = panel.querySelector("#btnFourParityClock");
    const parityActionBtn = panel.querySelector("#btnFourParityAction");
    const parityClockHint = panel.querySelector("#fourParityClockHint");
    const parityNextBtn = panel.querySelector("#btnFourParityNext");

    let activeTab = "split";
    let savedVisibility = null;

    const split = {
        scramble: "",
        phase: "idle",
        stageIndex: 0,
        stageTimes: [],
        stageStartedAt: 0,
        ticker: null,
        lastMetrics: null,
    };

    const drillStats = new Map(
        FOUR_DRILL_STAGES.map((stage) => [
            stage.id,
            { count: 0, lastMs: null, bestMs: null, totalMs: 0 },
        ])
    );
    const drill = {
        stageId: FOUR_DRILL_STAGES[0].id,
        question: null,
        running: false,
        startedAt: 0,
        shownMs: null,
        ticker: null,
    };

    const parity = {
        mode: "recognize",
        allowedTypes: new Set(PARITY_TYPES.map((item) => item.id)),
        question: null,
        answered: false,
        streak: 0,
        total: 0,
        correct: 0,
        timedRunning: false,
        timedStartedAt: 0,
        timedTicker: null,
        timedShownMs: null,
        timedCount: 0,
        timedLastMs: null,
        timedBestMs: null,
        timedTotalMs: 0,
    };

    function drillStageMeta(stageId) {
        return FOUR_DRILL_STAGES.find((stage) => stage.id === stageId) || FOUR_DRILL_STAGES[0];
    }

    // ---------- Tab 1：Yau 分段计时 ----------

    function clearSplitTicker() {
        if (!split.ticker) return;
        clearInterval(split.ticker);
        split.ticker = null;
    }

    function splitElapsedMs() {
        if (split.phase === "running") {
            const done = split.stageTimes.reduce((sum, value) => sum + value, 0);
            return done + Math.max(0, performance.now() - split.stageStartedAt);
        }
        if (split.phase === "done" && split.lastMetrics) return split.lastMetrics.totalMs;
        return 0;
    }

    function renderSplitProgress() {
        if (!splitProgressEl) return;
        splitProgressEl.replaceChildren();
        YAU_STAGES.forEach((stage, index) => {
            const item = document.createElement("span");
            item.className = "fourStageStep";
            item.dataset.stage = stage.id;
            if (split.phase === "running") {
                if (index < split.stageIndex) item.classList.add("done");
                else if (index === split.stageIndex) {
                    item.classList.add("current");
                    item.setAttribute("aria-current", "step");
                }
            } else if (split.phase === "done") {
                item.classList.add("done");
            }
            item.textContent = stage.short;
            item.title = stage.name;
            splitProgressEl.appendChild(item);
        });
    }

    function updateSplitClock() {
        if (!splitClockBtn) return;
        splitClockBtn.textContent = formatTime(splitElapsedMs());
        splitClockBtn.classList.toggle("running", split.phase === "running");
        if (splitActionBtn) {
            const isRunning = split.phase === "running";
            splitActionBtn.classList.toggle("running", isRunning);
            if (isRunning) {
                const nextStage = YAU_STAGES[split.stageIndex + 1];
                splitActionBtn.textContent = nextStage ? `切到下一段（${nextStage.short}）` : "完成最后一段";
            } else if (split.phase === "done") {
                splitActionBtn.textContent = "再来一把";
            } else {
                splitActionBtn.textContent = `开始第 1 段（${YAU_STAGES[0].short}）`;
            }
        }
        if (!splitClockHint) return;
        if (split.phase === "running") {
            const stage = YAU_STAGES[split.stageIndex];
            splitClockHint.textContent = `正在计时：第 ${split.stageIndex + 1} / ${YAU_STAGES.length} 段 · ${stage.name}（${stage.short}）`;
        } else if (split.phase === "done") {
            splitClockHint.textContent = "本把已完成：点击或按空格可重新计时";
        } else {
            splitClockHint.textContent = "点击或按空格开始第 1 段（F2C）";
        }
    }

    function renderSplitResult() {
        if (!splitTotalEl || !splitBottleneckEl || !splitBreakdownEl) return;
        if (!split.lastMetrics) {
            splitTotalEl.textContent = split.phase === "running"
                ? "计时中…"
                : "尚未完成一次分段计时";
            splitBottleneckEl.hidden = true;
            splitBottleneckEl.textContent = "";
            splitBreakdownEl.replaceChildren();
            return;
        }

        const metrics = split.lastMetrics;
        const bottleneck = metrics.bottleneck;
        splitTotalEl.textContent = `本把总时间：${formatTimeLabel(metrics.totalMs)}`;
        splitBottleneckEl.hidden = false;
        const delta = bottleneck.deltaRatio;
        const deltaText = delta > 0
            ? `超出目标 ${(delta * 100).toFixed(1)} 个百分点`
            : `低于目标 ${(Math.abs(delta) * 100).toFixed(1)} 个百分点`;
        splitBottleneckEl.textContent = `自动瓶颈：${bottleneck.name}（${bottleneck.short}）· 占比 ${formatPercent(bottleneck.ratio)} / 目标 ${formatPercent(bottleneck.targetRatio)} · ${deltaText}`;

        splitBreakdownEl.replaceChildren();
        metrics.stages.forEach((stage) => {
            const row = document.createElement("div");
            row.className = "fourBreakdownRow";
            if (stage.id === bottleneck.id) row.classList.add("bottleneck");

            const head = document.createElement("div");
            head.className = "fourBreakdownHead";
            const name = document.createElement("span");
            name.className = "fourBreakdownName";
            name.textContent = `${stage.name}（${stage.short}）`;
            const value = document.createElement("span");
            value.className = "fourBreakdownValue";
            value.textContent = `${formatTimeLabel(stage.ms)} · ${formatPercent(stage.ratio)} / 目标 ${formatPercent(stage.targetRatio)}`;
            head.append(name, value);

            const track = document.createElement("div");
            track.className = "fourBarTrack";
            const fill = document.createElement("span");
            fill.className = "fourBarFill";
            fill.style.width = `${Math.min(100, stage.ratio * 100)}%`;
            const target = document.createElement("span");
            target.className = "fourBarTarget";
            target.style.left = `${Math.min(100, stage.targetRatio * 100)}%`;
            track.append(fill, target);

            row.append(head, track);
            splitBreakdownEl.appendChild(row);
        });
    }

    function renderSplitHistory() {
        if (!splitHistorySummaryEl) return;
        const summary = summarizeSplitHistory(loadSplitHistory());
        if (clearHistoryBtn) clearHistoryBtn.disabled = summary.count === 0;
        if (summary.count === 0) {
            splitHistorySummaryEl.textContent = "总把数 0 · 均时 - · 长期瓶颈 -";
            return;
        }
        const bottleneck = summary.bottleneck;
        splitHistorySummaryEl.textContent = `总把数 ${summary.count} · 均时 ${formatTimeLabel(summary.averageTotalMs)} · 最佳 ${formatTimeLabel(summary.bestTotalMs)} · 长期瓶颈：${bottleneck.name}（${formatPercent(bottleneck.averageRatio)} / 目标 ${formatPercent(bottleneck.targetRatio)}）`;
    }

    function resetSplitAttempt(clearResult = true) {
        clearSplitTicker();
        split.phase = "idle";
        split.stageIndex = 0;
        split.stageTimes = [];
        split.stageStartedAt = 0;
        if (clearResult) split.lastMetrics = null;
        renderSplitProgress();
        updateSplitClock();
        renderSplitResult();
    }

    function setSplitScramble() {
        split.scramble = pickFourScramble();
        if (splitScrambleEl) splitScrambleEl.textContent = split.scramble;
        renderFlatCube(splitCubeEl, {
            puzzle: FOUR_PUZZLE,
            alg: split.scramble,
            label: "四阶 Yau 分段计时打乱",
        });
        resetSplitAttempt(true);
    }

    function beginSplitAttempt() {
        clearSplitTicker();
        split.phase = "running";
        split.stageIndex = 0;
        split.stageTimes = [];
        split.stageStartedAt = performance.now();
        split.lastMetrics = null;
        renderSplitProgress();
        updateSplitClock();
        renderSplitResult();
        split.ticker = setInterval(updateSplitClock, 50);
    }

    function finishSplitAttempt() {
        clearSplitTicker();
        split.phase = "done";
        split.stageIndex = YAU_STAGES.length;
        const metrics = computeSplitMetrics(split.stageTimes);
        split.lastMetrics = metrics;
        appendSplitRecord({
            totalMs: metrics.totalMs,
            stageTimesMs: split.stageTimes.slice(),
            scramble: split.scramble,
            date: new Date().toISOString(),
        });
        renderSplitProgress();
        updateSplitClock();
        renderSplitResult();
        renderSplitHistory();
    }

    function splitTap() {
        if (split.phase === "running") {
            const now = performance.now();
            const elapsed = Math.max(0, now - split.stageStartedAt);
            split.stageTimes.push(elapsed);
            if (split.stageIndex >= YAU_STAGES.length - 1) {
                finishSplitAttempt();
                return;
            }
            split.stageIndex += 1;
            split.stageStartedAt = now;
            renderSplitProgress();
            updateSplitClock();
            return;
        }
        beginSplitAttempt();
    }

    function cancelSplitTimer() {
        if (split.phase !== "running") return;
        resetSplitAttempt(true);
    }

    // ---------- Tab 2：Yau 阶段专项 ----------

    function clearDrillTicker() {
        if (!drill.ticker) return;
        clearInterval(drill.ticker);
        drill.ticker = null;
    }

    function updateDrillClock() {
        if (drillClockBtn) {
            const ms = drill.running
                ? Math.max(0, performance.now() - drill.startedAt)
                : (drill.shownMs ?? 0);
            drillClockBtn.textContent = formatTime(ms);
            drillClockBtn.classList.toggle("running", drill.running);
        }
        if (drillActionBtn) {
            drillActionBtn.textContent = drill.running ? "停止计时" : "开始计时";
            drillActionBtn.classList.toggle("running", drill.running);
        }
        if (!drillClockHint) return;
        if (drill.running) {
            drillClockHint.textContent = "计时中：点击或按空格停止";
        } else if (drill.shownMs !== null) {
            drillClockHint.textContent = "已停表：点击或按空格重新计时，或下一题";
        } else {
            drillClockHint.textContent = "点击或按空格开始/停止";
        }
    }

    function renderDrillStageButtons() {
        drillStageButtons.forEach((button) => {
            const active = button.dataset.fourDrillStage === drill.stageId;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function renderDrillStats() {
        const currentStage = drillStageMeta(drill.stageId);
        const currentBucket = drillStats.get(currentStage.id);
        if (drillCurrentStatsEl) {
            const avg = currentBucket.count > 0
                ? currentBucket.totalMs / currentBucket.count
                : null;
            drillCurrentStatsEl.textContent = `本阶段（${currentStage.name}）：练习 ${currentBucket.count} 次 · 最近 ${formatTimeLabel(currentBucket.lastMs)} · 最佳 ${formatTimeLabel(currentBucket.bestMs)} · 均时 ${formatTimeLabel(avg)}`;
        }
        if (!drillAllStatsEl) return;
        drillAllStatsEl.replaceChildren();
        FOUR_DRILL_STAGES.forEach((stage) => {
            const bucket = drillStats.get(stage.id);
            const avg = bucket.count > 0 ? bucket.totalMs / bucket.count : null;
            const item = document.createElement("div");
            item.className = "fourStatItem";
            if (stage.id === drill.stageId) item.classList.add("active");
            const title = document.createElement("strong");
            title.textContent = stage.name;
            const countLine = document.createElement("span");
            countLine.textContent = `练习 ${bucket.count} 次 · 均时 ${formatTimeLabel(avg)}`;
            const detailLine = document.createElement("span");
            detailLine.textContent = `最近 ${formatTimeLabel(bucket.lastMs)} · 最佳 ${formatTimeLabel(bucket.bestMs)}`;
            item.append(title, countLine, detailLine);
            drillAllStatsEl.appendChild(item);
        });
    }

    function renderDrillQuestion() {
        if (!drill.question) return;
        const stage = drillStageMeta(drill.stageId);
        if (drillScrambleEl) drillScrambleEl.textContent = drill.question.scramble;
        if (drillHintEl) drillHintEl.textContent = drill.question.hint;
        renderFlatCube(drillCubeEl, {
            puzzle: FOUR_PUZZLE,
            alg: drill.question.scramble,
            label: `${stage.name} 阶段专项打乱`,
        });
    }

    function resetDrillTimer() {
        clearDrillTicker();
        drill.running = false;
        drill.startedAt = 0;
        drill.shownMs = null;
        if (drillFeedbackEl) drillFeedbackEl.textContent = "";
        updateDrillClock();
    }

    function nextDrillQuestion() {
        resetDrillTimer();
        drill.question = generateStageDrill(drill.stageId);
        renderDrillQuestion();
        renderDrillStageButtons();
        renderDrillStats();
    }

    function setDrillStage(stageId) {
        if (drill.stageId === stageId) return;
        if (!FOUR_DRILL_STAGES.some((stage) => stage.id === stageId)) return;
        drill.stageId = stageId;
        nextDrillQuestion();
    }

    function startDrillTimer() {
        clearDrillTicker();
        drill.running = true;
        drill.startedAt = performance.now();
        drill.shownMs = null;
        if (drillFeedbackEl) drillFeedbackEl.textContent = "";
        updateDrillClock();
        drill.ticker = setInterval(updateDrillClock, 50);
    }

    function stopDrillTimerAndRecord() {
        clearDrillTicker();
        const elapsed = Math.max(0, performance.now() - drill.startedAt);
        drill.running = false;
        drill.shownMs = elapsed;
        const bucket = drillStats.get(drill.stageId);
        bucket.count += 1;
        bucket.lastMs = elapsed;
        bucket.bestMs = bucket.bestMs === null ? elapsed : Math.min(bucket.bestMs, elapsed);
        bucket.totalMs += elapsed;
        updateDrillClock();
        if (drillFeedbackEl) {
            drillFeedbackEl.textContent = `本题 ${formatTimeLabel(elapsed)} · 已记入 ${drillStageMeta(drill.stageId).name} 本次会话`;
        }
        renderDrillStats();
    }

    function drillTap() {
        if (drill.running) stopDrillTimerAndRecord();
        else startDrillTimer();
    }

    function cancelDrillTimer() {
        if (!drill.running) return;
        clearDrillTicker();
        drill.running = false;
        drill.startedAt = 0;
        drill.shownMs = null;
        updateDrillClock();
    }

    // ---------- Tab 3：四阶奇偶专项 ----------

    function clearParityTicker() {
        if (!parity.timedTicker) return;
        clearInterval(parity.timedTicker);
        parity.timedTicker = null;
    }

    function updateParityClock() {
        if (parityClockBtn) {
            const ms = parity.timedRunning
                ? Math.max(0, performance.now() - parity.timedStartedAt)
                : (parity.timedShownMs ?? 0);
            parityClockBtn.textContent = formatTime(ms);
            parityClockBtn.classList.toggle("running", parity.timedRunning);
        }
        if (parityActionBtn) {
            parityActionBtn.textContent = parity.timedRunning ? "停止计时" : "开始计时";
            parityActionBtn.classList.toggle("running", parity.timedRunning);
        }
        if (!parityClockHint) return;
        if (parity.timedRunning) {
            parityClockHint.textContent = "计时中：点击或按空格停止";
        } else if (parity.timedShownMs !== null) {
            parityClockHint.textContent = "已停表：查看奇偶类型与提示，再点下一题";
        } else {
            parityClockHint.textContent = "点击或按空格开始/停止";
        }
    }

    function renderParityButtons() {
        parityModeButtons.forEach((button) => {
            const active = button.dataset.fourParityMode === parity.mode;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        parityFilterButtons.forEach((button) => {
            const active = parity.allowedTypes.has(button.dataset.fourParityType);
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function renderParityPanels() {
        const recognizing = parity.mode === "recognize";
        if (parityRecognizePanel) parityRecognizePanel.hidden = !recognizing;
        if (parityTimedPanel) parityTimedPanel.hidden = recognizing;
    }

    function updateParityRecognizeStats() {
        if (!parityRecognizeStatsEl) return;
        const accuracy = parity.total > 0
            ? Math.round((parity.correct / parity.total) * 100)
            : 0;
        parityRecognizeStatsEl.textContent = `连对 ${parity.streak} · 正确 ${parity.correct}/${parity.total} (${accuracy}%)`;
    }

    function updateParityTimedStats() {
        if (!parityTimedStatsEl) return;
        const average = parity.timedCount > 0
            ? parity.timedTotalMs / parity.timedCount
            : null;
        parityTimedStatsEl.textContent = `本次会话：完成 ${parity.timedCount} 次 · 最近 ${formatTimeLabel(parity.timedLastMs)} · 均时 ${formatTimeLabel(average)} · 最佳 ${formatTimeLabel(parity.timedBestMs)}`;
    }

    function cancelParityTimer() {
        clearParityTicker();
        parity.timedRunning = false;
        parity.timedStartedAt = 0;
        parity.timedShownMs = null;
        updateParityClock();
    }

    function renderParityOptions() {
        if (!parityOptionsEl) return;
        parityOptionsEl.replaceChildren();
        PARITY_TYPES.forEach((type) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "fourOptionBtn";
            button.dataset.fourParityOption = type.id;
            button.textContent = type.label;
            button.onclick = () => answerParity(type.id, button);
            parityOptionsEl.appendChild(button);
        });
    }

    function renderParityQuestion() {
        if (!parity.question) return;
        if (parityScrambleEl) parityScrambleEl.textContent = parity.question.scramble;
        renderFlatCube(parityCubeEl, {
            puzzle: FOUR_PUZZLE,
            alg: parity.question.scramble,
            label: "四阶奇偶专项打乱",
        });
        if (parity.mode === "recognize") renderParityOptions();
    }

    function nextParityQuestion() {
        cancelParityTimer();
        parity.question = generateParityQuestion({
            allowedTypes: Array.from(parity.allowedTypes),
        });
        parity.answered = false;
        if (parityFeedbackEl) {
            parityFeedbackEl.textContent = "";
            parityFeedbackEl.dataset.kind = "";
        }
        if (parityTimedResultEl) {
            parityTimedResultEl.textContent = "";
            parityTimedResultEl.dataset.kind = "";
        }
        if (parityNextBtn) parityNextBtn.hidden = true;
        renderParityPanels();
        renderParityQuestion();
        updateParityRecognizeStats();
        updateParityTimedStats();
        updateParityClock();
    }

    function answerParity(selectedType, buttonEl) {
        if (!parity.question || parity.answered) return;
        parity.answered = true;
        const result = checkParityAnswer(parity.question, selectedType);
        parity.total += 1;
        if (result.correct) {
            parity.correct += 1;
            parity.streak += 1;
        } else {
            parity.streak = 0;
        }
        if (parityOptionsEl) {
            Array.from(parityOptionsEl.querySelectorAll("button")).forEach((button) => {
                button.disabled = true;
                if (button.dataset.fourParityOption === result.expectedType) {
                    button.classList.add("correct");
                } else if (button === buttonEl && !result.correct) {
                    button.classList.add("wrong");
                }
            });
        }
        if (parityFeedbackEl) {
            parityFeedbackEl.dataset.kind = result.correct ? "correct" : "wrong";
            const prefix = result.correct
                ? "答对了！"
                : `答错了，正确是：${result.expectedLabel}。`;
            parityFeedbackEl.textContent = `${prefix} ${result.solutionHint}`;
        }
        updateParityRecognizeStats();
        if (parityNextBtn) {
            parityNextBtn.hidden = false;
            parityNextBtn.focus();
        }
    }

    function startParityTimer() {
        clearParityTicker();
        parity.timedRunning = true;
        parity.timedStartedAt = performance.now();
        parity.timedShownMs = null;
        if (parityTimedResultEl) {
            parityTimedResultEl.textContent = "";
            parityTimedResultEl.dataset.kind = "";
        }
        if (parityNextBtn) parityNextBtn.hidden = true;
        updateParityClock();
        parity.timedTicker = setInterval(updateParityClock, 50);
    }

    function stopParityTimerAndRecord() {
        clearParityTicker();
        const elapsed = Math.max(0, performance.now() - parity.timedStartedAt);
        parity.timedRunning = false;
        parity.timedShownMs = elapsed;
        parity.timedCount += 1;
        parity.timedLastMs = elapsed;
        parity.timedTotalMs += elapsed;
        parity.timedBestMs = parity.timedBestMs === null
            ? elapsed
            : Math.min(parity.timedBestMs, elapsed);
        updateParityClock();
        const question = parity.question;
        if (parityTimedResultEl) {
            parityTimedResultEl.dataset.kind = "info";
            parityTimedResultEl.textContent = question
                ? `本题奇偶类型：${question.label} · ${question.solutionHint}`
                : "本题已完成";
        }
        updateParityTimedStats();
        if (parityNextBtn) {
            parityNextBtn.hidden = false;
            parityNextBtn.focus();
        }
    }

    function parityTimedTap() {
        if (parity.timedRunning) stopParityTimerAndRecord();
        else startParityTimer();
    }

    function setParityMode(mode) {
        if (parity.mode === mode) return;
        parity.mode = mode;
        renderParityButtons();
        nextParityQuestion();
    }

    function toggleParityType(typeId) {
        if (!PARITY_TYPES.some((type) => type.id === typeId)) return;
        if (parity.allowedTypes.has(typeId)) {
            if (parity.allowedTypes.size <= 1) return;
            parity.allowedTypes.delete(typeId);
        } else {
            parity.allowedTypes.add(typeId);
        }
        renderParityButtons();
        nextParityQuestion();
    }

    // ---------- Tab 切换、面板显隐与离开确认 ----------

    function renderTabUI() {
        tabButtons.forEach((button) => {
            const active = button.dataset.fourTab === activeTab;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });
        tabPanels.forEach((element) => {
            element.hidden = element.dataset.fourPanel !== activeTab;
        });
    }

    function setActiveTab(tab) {
        if (tab !== "split" && tab !== "drill" && tab !== "parity") return;
        if (tab === activeTab) return;
        if (tab !== "split") cancelSplitTimer();
        if (tab !== "drill") cancelDrillTimer();
        if (tab !== "parity") cancelParityTimer();
        activeTab = tab;
        renderTabUI();
        if (tab === "drill" && !drill.question) nextDrillQuestion();
        if (tab === "parity" && !parity.question) nextParityQuestion();
    }

    function showSpecial() {
        savedVisibility = new Map();
        [...normalBlocks, ...otherPanels].forEach((element) => {
            savedVisibility.set(element, element.hidden);
            element.hidden = true;
        });
        panel.hidden = false;
        cancelSplitTimer();
        cancelDrillTimer();
        cancelParityTimer();
        renderTabUI();
        setSplitScramble();
        resetDrillTimer();
        drill.question = generateStageDrill(drill.stageId);
        renderDrillQuestion();
        renderDrillStageButtons();
        renderDrillStats();
        renderParityButtons();
        nextParityQuestion();
    }

    function hideSpecial() {
        cancelSplitTimer();
        cancelDrillTimer();
        cancelParityTimer();
        panel.hidden = true;
        if (savedVisibility) {
            savedVisibility.forEach((wasHidden, element) => {
                element.hidden = wasHidden;
            });
            savedVisibility = null;
            return;
        }
        normalBlocks.forEach((element) => { element.hidden = false; });
        otherPanels.forEach((element) => { element.hidden = true; });
    }

    const isFourTrainingActive = () => !panel.hidden;
    const leaveFourIfConfirmed = () => {
        if (!confirmLeaveWhen(isFourTrainingActive)) return;
        hideSpecial();
    };

    function isInteractiveTarget(target) {
        if (!target || typeof target.closest !== "function") return false;
        return Boolean(target.closest("input, textarea, select, button, a, [contenteditable='true']"));
    }

    // ---------- 事件绑定与初始渲染 ----------

    startBtn.onclick = showSpecial;
    exitBtn.onclick = leaveFourIfConfirmed;

    tabButtons.forEach((button) => {
        button.onclick = () => setActiveTab(button.dataset.fourTab);
    });

    if (newScrambleBtn) newScrambleBtn.onclick = setSplitScramble;
    if (splitResetBtn) splitResetBtn.onclick = () => resetSplitAttempt(true);
    if (splitClockBtn) splitClockBtn.onclick = splitTap;
    if (splitActionBtn) splitActionBtn.onclick = splitTap;
    if (clearHistoryBtn) {
        clearHistoryBtn.onclick = () => {
            clearSplitHistory();
            renderSplitHistory();
        };
    }

    drillStageButtons.forEach((button) => {
        button.onclick = () => setDrillStage(button.dataset.fourDrillStage);
    });
    if (drillClockBtn) drillClockBtn.onclick = drillTap;
    if (drillActionBtn) drillActionBtn.onclick = drillTap;
    if (drillNextBtn) drillNextBtn.onclick = nextDrillQuestion;

    parityModeButtons.forEach((button) => {
        button.onclick = () => setParityMode(button.dataset.fourParityMode);
    });
    parityFilterButtons.forEach((button) => {
        button.onclick = () => toggleParityType(button.dataset.fourParityType);
    });
    if (parityClockBtn) parityClockBtn.onclick = parityTimedTap;
    if (parityActionBtn) parityActionBtn.onclick = parityTimedTap;
    if (parityNextBtn) parityNextBtn.onclick = nextParityQuestion;

    // 捕获阶段先于主页计时器的空格监听，避免四阶专项的空格被普通计时器吞掉。
    document.addEventListener("keydown", (event) => {
        if (panel.hidden) return;
        if (event.key !== " " && event.code !== "Space") return;
        if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.defaultPrevented || isInteractiveTarget(event.target)) return;
        if (activeTab === "split") {
            event.preventDefault();
            splitTap();
        } else if (activeTab === "drill") {
            event.preventDefault();
            drillTap();
        } else if (activeTab === "parity" && parity.mode === "timed") {
            event.preventDefault();
            parityTimedTap();
        }
    }, true);

    registerLeaveGuard(isFourTrainingActive);

    renderSplitProgress();
    updateSplitClock();
    renderSplitResult();
    renderSplitHistory();
    renderDrillStageButtons();
    renderDrillStats();
    updateDrillClock();
    renderParityButtons();
    renderParityPanels();
    updateParityRecognizeStats();
    updateParityTimedStats();
    updateParityClock();
}
