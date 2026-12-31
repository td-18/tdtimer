// 五阶（5x5 Redux / Freeslice 主线）训练界面：
// - Redux / Freeslice 6 阶段分段计时与历史瓶颈汇总
// - 4 阶段专项出题 + 页面内存会话统计
// - L2E 末棱 / 奇偶识别与衔接计时
//
// 纯界面层：核心逻辑与存储全部复用 fiveTraining.js，平面图复用 flatCubeView.js。

import {
    FIVE_DRILL_STAGES,
    FIVE_ENDGAME_MODES,
    FIVE_ENDGAME_TYPES,
    FIVE_REDUX_STAGES,
    appendFiveSplitRecord,
    checkFiveEndgameAnswer,
    clearFiveSplitHistory,
    computeFiveSplitMetrics,
    generateFiveEndgameQuestion,
    generateFiveStageDrill,
    loadFiveSplitHistory,
    pickFiveScramble,
    summarizeFiveSplitHistory,
} from "./fiveTraining.js";
import { renderFlatCube } from "./flatCubeView.js";
import { confirmLeaveWhen, registerLeaveGuard } from "./leaveGuard.js";

const FIVE_PUZZLE = "5x5x5";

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

export function initFiveTrainingUI() {
    const startBtn = document.getElementById("btnStartFiveTraining");
    const panel = document.getElementById("fiveTraining");
    const exitBtn = document.getElementById("btnExitFiveTraining");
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
        document.getElementById("fourTraining"),
    ].filter((element) => element && element !== panel);

    const tabButtons = Array.from(panel.querySelectorAll("[data-five-tab]"));
    const tabPanels = Array.from(panel.querySelectorAll("[data-five-panel]"));

    const splitScrambleEl = panel.querySelector("#fiveSplitScramble");
    const splitCubeEl = panel.querySelector("#fiveSplitCube");
    const splitProgressEl = panel.querySelector("#fiveSplitProgress");
    const splitClockBtn = panel.querySelector("#btnFiveSplitClock");
    const splitActionBtn = panel.querySelector("#btnFiveSplitAction");
    const splitClockHint = panel.querySelector("#fiveSplitClockHint");
    const splitResetBtn = panel.querySelector("#btnFiveSplitReset");
    const newScrambleBtn = panel.querySelector("#btnFiveNewScramble");
    const splitTotalEl = panel.querySelector("#fiveSplitTotal");
    const splitBottleneckEl = panel.querySelector("#fiveSplitBottleneck");
    const splitBreakdownEl = panel.querySelector("#fiveSplitBreakdown");
    const clearHistoryBtn = panel.querySelector("#btnFiveClearHistory");
    const splitHistorySummaryEl = panel.querySelector("#fiveSplitHistorySummary");

    const drillStageButtons = Array.from(panel.querySelectorAll("[data-five-drill-stage]"));
    const drillScrambleEl = panel.querySelector("#fiveDrillScramble");
    const drillHintEl = panel.querySelector("#fiveDrillHint");
    const drillCubeEl = panel.querySelector("#fiveDrillCube");
    const drillClockBtn = panel.querySelector("#btnFiveDrillClock");
    const drillActionBtn = panel.querySelector("#btnFiveDrillAction");
    const drillClockHint = panel.querySelector("#fiveDrillClockHint");
    const drillNextBtn = panel.querySelector("#btnFiveDrillNext");
    const drillFeedbackEl = panel.querySelector("#fiveDrillFeedback");
    const drillCurrentStatsEl = panel.querySelector("#fiveDrillCurrentStats");
    const drillAllStatsEl = panel.querySelector("#fiveDrillAllStats");

    const endgameModeButtons = Array.from(panel.querySelectorAll("[data-five-endgame-mode]"));
    const endgameFilterButtons = Array.from(panel.querySelectorAll("[data-five-endgame-type]"));
    const endgameScrambleEl = panel.querySelector("#fiveEndgameScramble");
    const endgameCubeEl = panel.querySelector("#fiveEndgameCube");
    const endgameRecognizePanel = panel.querySelector("#fiveEndgameRecognizePanel");
    const endgameTimedPanel = panel.querySelector("#fiveEndgameTimedPanel");
    const endgameRecognizeStatsEl = panel.querySelector("#fiveEndgameRecognizeStats");
    const endgameTimedStatsEl = panel.querySelector("#fiveEndgameTimedStats");
    const endgameOptionsEl = panel.querySelector("#fiveEndgameOptions");
    const endgameFeedbackEl = panel.querySelector("#fiveEndgameFeedback");
    const endgameTimedResultEl = panel.querySelector("#fiveEndgameTimedResult");
    const endgameClockBtn = panel.querySelector("#btnFiveEndgameClock");
    const endgameActionBtn = panel.querySelector("#btnFiveEndgameAction");
    const endgameClockHint = panel.querySelector("#fiveEndgameClockHint");
    const endgameNextBtn = panel.querySelector("#btnFiveEndgameNext");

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
        FIVE_DRILL_STAGES.map((stage) => [
            stage.id,
            { count: 0, lastMs: null, bestMs: null, totalMs: 0 },
        ])
    );
    const drill = {
        stageId: FIVE_DRILL_STAGES[0].id,
        question: null,
        running: false,
        startedAt: 0,
        shownMs: null,
        ticker: null,
    };

    const endgame = {
        mode: "recognize",
        allowedTypes: new Set(FIVE_ENDGAME_TYPES.map((item) => item.id)),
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
        return FIVE_DRILL_STAGES.find((stage) => stage.id === stageId) || FIVE_DRILL_STAGES[0];
    }

    // ---------- Tab 1：Redux / Freeslice 分段计时 ----------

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
        FIVE_REDUX_STAGES.forEach((stage, index) => {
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
                const nextStage = FIVE_REDUX_STAGES[split.stageIndex + 1];
                splitActionBtn.textContent = nextStage ? `切到下一段（${nextStage.short}）` : "完成最后一段";
            } else if (split.phase === "done") {
                splitActionBtn.textContent = "再来一把";
            } else {
                splitActionBtn.textContent = `开始第 1 段（${FIVE_REDUX_STAGES[0].short}）`;
            }
        }
        if (!splitClockHint) return;
        if (split.phase === "running") {
            const stage = FIVE_REDUX_STAGES[split.stageIndex];
            splitClockHint.textContent = `正在计时：第 ${split.stageIndex + 1} / ${FIVE_REDUX_STAGES.length} 段 · ${stage.name}（${stage.short}）`;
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
        const summary = summarizeFiveSplitHistory(loadFiveSplitHistory());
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
        split.scramble = pickFiveScramble();
        if (splitScrambleEl) splitScrambleEl.textContent = split.scramble;
        renderFlatCube(splitCubeEl, {
            puzzle: FIVE_PUZZLE,
            alg: split.scramble,
            label: "五阶 Redux / Freeslice 分段计时打乱",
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
        split.stageIndex = FIVE_REDUX_STAGES.length;
        const metrics = computeFiveSplitMetrics(split.stageTimes);
        split.lastMetrics = metrics;
        appendFiveSplitRecord({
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
            if (split.stageIndex >= FIVE_REDUX_STAGES.length - 1) {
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

    // ---------- Tab 2：五阶阶段专项 ----------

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
            const active = button.dataset.fiveDrillStage === drill.stageId;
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
        FIVE_DRILL_STAGES.forEach((stage) => {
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
            puzzle: FIVE_PUZZLE,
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
        drill.question = generateFiveStageDrill(drill.stageId);
        renderDrillQuestion();
        renderDrillStageButtons();
        renderDrillStats();
    }

    function setDrillStage(stageId) {
        if (drill.stageId === stageId) return;
        if (!FIVE_DRILL_STAGES.some((stage) => stage.id === stageId)) return;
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

    // ---------- Tab 3：五阶末棱与奇偶专项 ----------

    function clearEndgameTicker() {
        if (!endgame.timedTicker) return;
        clearInterval(endgame.timedTicker);
        endgame.timedTicker = null;
    }

    function updateEndgameClock() {
        if (endgameClockBtn) {
            const ms = endgame.timedRunning
                ? Math.max(0, performance.now() - endgame.timedStartedAt)
                : (endgame.timedShownMs ?? 0);
            endgameClockBtn.textContent = formatTime(ms);
            endgameClockBtn.classList.toggle("running", endgame.timedRunning);
        }
        if (endgameActionBtn) {
            endgameActionBtn.textContent = endgame.timedRunning ? "停止计时" : "开始计时";
            endgameActionBtn.classList.toggle("running", endgame.timedRunning);
        }
        if (!endgameClockHint) return;
        if (endgame.timedRunning) {
            endgameClockHint.textContent = "计时中：点击或按空格停止";
        } else if (endgame.timedShownMs !== null) {
            endgameClockHint.textContent = "已停表：查看末棱类型与提示，再点下一题";
        } else {
            endgameClockHint.textContent = "点击或按空格开始/停止";
        }
    }

    function renderEndgameButtons() {
        endgameModeButtons.forEach((button) => {
            const active = button.dataset.fiveEndgameMode === endgame.mode;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        endgameFilterButtons.forEach((button) => {
            const active = endgame.allowedTypes.has(button.dataset.fiveEndgameType);
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function renderEndgamePanels() {
        const recognizing = endgame.mode === "recognize";
        if (endgameRecognizePanel) endgameRecognizePanel.hidden = !recognizing;
        if (endgameTimedPanel) endgameTimedPanel.hidden = recognizing;
    }

    function updateEndgameRecognizeStats() {
        if (!endgameRecognizeStatsEl) return;
        const accuracy = endgame.total > 0
            ? Math.round((endgame.correct / endgame.total) * 100)
            : 0;
        endgameRecognizeStatsEl.textContent = `连对 ${endgame.streak} · 正确 ${endgame.correct}/${endgame.total} (${accuracy}%)`;
    }

    function updateEndgameTimedStats() {
        if (!endgameTimedStatsEl) return;
        const average = endgame.timedCount > 0
            ? endgame.timedTotalMs / endgame.timedCount
            : null;
        endgameTimedStatsEl.textContent = `本次会话：完成 ${endgame.timedCount} 次 · 最近 ${formatTimeLabel(endgame.timedLastMs)} · 均时 ${formatTimeLabel(average)} · 最佳 ${formatTimeLabel(endgame.timedBestMs)}`;
    }

    function cancelEndgameTimer() {
        clearEndgameTicker();
        endgame.timedRunning = false;
        endgame.timedStartedAt = 0;
        endgame.timedShownMs = null;
        updateEndgameClock();
    }

    function renderEndgameOptions() {
        if (!endgameOptionsEl) return;
        endgameOptionsEl.replaceChildren();
        FIVE_ENDGAME_TYPES.forEach((type) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "fourOptionBtn";
            button.dataset.fiveEndgameOption = type.id;
            button.textContent = type.label;
            button.onclick = () => answerEndgame(type.id, button);
            endgameOptionsEl.appendChild(button);
        });
    }

    function renderEndgameQuestion() {
        if (!endgame.question) return;
        if (endgameScrambleEl) endgameScrambleEl.textContent = endgame.question.scramble;
        renderFlatCube(endgameCubeEl, {
            puzzle: FIVE_PUZZLE,
            alg: endgame.question.scramble,
            label: "五阶末棱 / 奇偶专项打乱",
        });
        if (endgame.mode === "recognize") renderEndgameOptions();
    }

    function nextEndgameQuestion() {
        cancelEndgameTimer();
        endgame.question = generateFiveEndgameQuestion({
            allowedTypes: Array.from(endgame.allowedTypes),
        });
        endgame.answered = false;
        if (endgameFeedbackEl) {
            endgameFeedbackEl.textContent = "";
            endgameFeedbackEl.dataset.kind = "";
        }
        if (endgameTimedResultEl) {
            endgameTimedResultEl.textContent = "";
            endgameTimedResultEl.dataset.kind = "";
        }
        if (endgameNextBtn) endgameNextBtn.hidden = true;
        renderEndgamePanels();
        renderEndgameQuestion();
        updateEndgameRecognizeStats();
        updateEndgameTimedStats();
        updateEndgameClock();
    }

    function answerEndgame(selectedType, buttonEl) {
        if (!endgame.question || endgame.answered) return;
        endgame.answered = true;
        const result = checkFiveEndgameAnswer(endgame.question, selectedType);
        endgame.total += 1;
        if (result.correct) {
            endgame.correct += 1;
            endgame.streak += 1;
        } else {
            endgame.streak = 0;
        }
        if (endgameOptionsEl) {
            Array.from(endgameOptionsEl.querySelectorAll("button")).forEach((button) => {
                button.disabled = true;
                if (button.dataset.fiveEndgameOption === result.expectedType) {
                    button.classList.add("correct");
                } else if (button === buttonEl && !result.correct) {
                    button.classList.add("wrong");
                }
            });
        }
        if (endgameFeedbackEl) {
            endgameFeedbackEl.dataset.kind = result.correct ? "correct" : "wrong";
            const prefix = result.correct
                ? "答对了！"
                : `答错了，正确是：${result.expectedLabel}。`;
            endgameFeedbackEl.textContent = `${prefix} ${result.solutionHint}`;
        }
        updateEndgameRecognizeStats();
        if (endgameNextBtn) {
            endgameNextBtn.hidden = false;
            endgameNextBtn.focus();
        }
    }

    function startEndgameTimer() {
        clearEndgameTicker();
        endgame.timedRunning = true;
        endgame.timedStartedAt = performance.now();
        endgame.timedShownMs = null;
        if (endgameTimedResultEl) {
            endgameTimedResultEl.textContent = "";
            endgameTimedResultEl.dataset.kind = "";
        }
        if (endgameNextBtn) endgameNextBtn.hidden = true;
        updateEndgameClock();
        endgame.timedTicker = setInterval(updateEndgameClock, 50);
    }

    function stopEndgameTimerAndRecord() {
        clearEndgameTicker();
        const elapsed = Math.max(0, performance.now() - endgame.timedStartedAt);
        endgame.timedRunning = false;
        endgame.timedShownMs = elapsed;
        endgame.timedCount += 1;
        endgame.timedLastMs = elapsed;
        endgame.timedTotalMs += elapsed;
        endgame.timedBestMs = endgame.timedBestMs === null
            ? elapsed
            : Math.min(endgame.timedBestMs, elapsed);
        updateEndgameClock();
        const question = endgame.question;
        if (endgameTimedResultEl) {
            endgameTimedResultEl.dataset.kind = "info";
            endgameTimedResultEl.textContent = question
                ? `本题末棱 / 奇偶类型：${question.label} · ${question.solutionHint}`
                : "本题已完成";
        }
        updateEndgameTimedStats();
        if (endgameNextBtn) {
            endgameNextBtn.hidden = false;
            endgameNextBtn.focus();
        }
    }

    function endgameTimedTap() {
        if (endgame.timedRunning) stopEndgameTimerAndRecord();
        else startEndgameTimer();
    }

    function setEndgameMode(mode) {
        if (endgame.mode === mode) return;
        if (!FIVE_ENDGAME_MODES.some((item) => item.id === mode)) return;
        endgame.mode = mode;
        renderEndgameButtons();
        nextEndgameQuestion();
    }

    function toggleEndgameType(typeId) {
        if (!FIVE_ENDGAME_TYPES.some((type) => type.id === typeId)) return;
        if (endgame.allowedTypes.has(typeId)) {
            if (endgame.allowedTypes.size <= 1) return;
            endgame.allowedTypes.delete(typeId);
        } else {
            endgame.allowedTypes.add(typeId);
        }
        renderEndgameButtons();
        nextEndgameQuestion();
    }

    // ---------- Tab 切换、面板显隐与离开确认 ----------

    function renderTabUI() {
        tabButtons.forEach((button) => {
            const active = button.dataset.fiveTab === activeTab;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });
        tabPanels.forEach((element) => {
            element.hidden = element.dataset.fivePanel !== activeTab;
        });
    }

    function setActiveTab(tab) {
        if (tab !== "split" && tab !== "drill" && tab !== "endgame") return;
        if (tab === activeTab) return;
        if (tab !== "split") cancelSplitTimer();
        if (tab !== "drill") cancelDrillTimer();
        if (tab !== "endgame") cancelEndgameTimer();
        activeTab = tab;
        renderTabUI();
        if (tab === "drill" && !drill.question) nextDrillQuestion();
        if (tab === "endgame" && !endgame.question) nextEndgameQuestion();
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
        cancelEndgameTimer();
        renderTabUI();
        setSplitScramble();
        resetDrillTimer();
        drill.question = generateFiveStageDrill(drill.stageId);
        renderDrillQuestion();
        renderDrillStageButtons();
        renderDrillStats();
        renderEndgameButtons();
        nextEndgameQuestion();
    }

    function hideSpecial() {
        cancelSplitTimer();
        cancelDrillTimer();
        cancelEndgameTimer();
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

    const isFiveTrainingActive = () => !panel.hidden;
    const leaveFiveIfConfirmed = () => {
        if (!confirmLeaveWhen(isFiveTrainingActive)) return;
        hideSpecial();
    };

    function isInteractiveTarget(target) {
        if (!target || typeof target.closest !== "function") return false;
        return Boolean(target.closest("input, textarea, select, button, a, [contenteditable='true']"));
    }

    // ---------- 事件绑定与初始渲染 ----------

    startBtn.onclick = showSpecial;
    exitBtn.onclick = leaveFiveIfConfirmed;

    tabButtons.forEach((button) => {
        button.onclick = () => setActiveTab(button.dataset.fiveTab);
    });

    if (newScrambleBtn) newScrambleBtn.onclick = setSplitScramble;
    if (splitResetBtn) splitResetBtn.onclick = () => resetSplitAttempt(true);
    if (splitClockBtn) splitClockBtn.onclick = splitTap;
    if (splitActionBtn) splitActionBtn.onclick = splitTap;
    if (clearHistoryBtn) {
        clearHistoryBtn.onclick = () => {
            clearFiveSplitHistory();
            renderSplitHistory();
        };
    }

    drillStageButtons.forEach((button) => {
        button.onclick = () => setDrillStage(button.dataset.fiveDrillStage);
    });
    if (drillClockBtn) drillClockBtn.onclick = drillTap;
    if (drillActionBtn) drillActionBtn.onclick = drillTap;
    if (drillNextBtn) drillNextBtn.onclick = nextDrillQuestion;

    endgameModeButtons.forEach((button) => {
        button.onclick = () => setEndgameMode(button.dataset.fiveEndgameMode);
    });
    endgameFilterButtons.forEach((button) => {
        button.onclick = () => toggleEndgameType(button.dataset.fiveEndgameType);
    });
    if (endgameClockBtn) endgameClockBtn.onclick = endgameTimedTap;
    if (endgameActionBtn) endgameActionBtn.onclick = endgameTimedTap;
    if (endgameNextBtn) endgameNextBtn.onclick = nextEndgameQuestion;

    // 捕获阶段先于主页计时器的空格监听，避免五阶专项的空格被普通计时器吞掉。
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
        } else if (activeTab === "endgame" && endgame.mode === "timed") {
            event.preventDefault();
            endgameTimedTap();
        }
    }, true);

    registerLeaveGuard(isFiveTrainingActive);

    renderSplitProgress();
    updateSplitClock();
    renderSplitResult();
    renderSplitHistory();
    renderDrillStageButtons();
    renderDrillStats();
    updateDrillClock();
    renderEndgameButtons();
    renderEndgamePanels();
    updateEndgameRecognizeStats();
    updateEndgameTimedStats();
    updateEndgameClock();
}
