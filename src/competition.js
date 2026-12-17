// 模拟比赛：可选 WCA 项目（除 FTO / 多盲），线下计时器 / 网站在线计时两套流程。
import { isFormControl } from "./state.js";
import { safeLS, saveWithRetry, useDatabase, updateArrays } from "./storage.js";
import { renderFlatCube } from "./flatCubeView.js";
import { generateCompetitionScrambles, preloadCompetitionScrambler } from "./competitionScramble.js";
import {
    COMPETITION_PUZZLES,
    FORMAT_AO5,
    FORMAT_BO3,
    FORMAT_MO3,
    UNIT_MOVES,
    calcCompetitionAverage,
    competitionAttemptCount,
    competitionFormatFor,
    competitionFormatLabel,
    competitionHasInspection,
    competitionHighlights,
    COMPETITION_HISTORY_LIMIT,
    competitionHistoryKey,
    competitionPenalty,
    competitionRoundLabel,
    competitionUnitFor,
    formatCompetitionAttempt,
    formatCompetitionResult,
    getCompetitionPuzzle,
    normalizeCompetitionHistory,
    parseCompetitionMoves,
    parseCompetitionTime,
} from "./competitionModel.js";
import { HOLD_MS, OBSERVE_MS, OBSERVE_DNF_MS, FMC_LIMIT_MS } from "./stats.js";

const MODE_OFFLINE = "offline";
const MODE_ONLINE = "online";
const MODE_LABELS = {
    [MODE_OFFLINE]: "线下计时器",
    [MODE_ONLINE]: "网站在线计时",
};

const $ = (id) => document.getElementById(id);

export function createRoundSaver(renderHistory, getHistoryKey = () => competitionHistoryKey("3x3x3")) {
    // 每条待写入记录在入队时钉死 historyKey，避免失败重试前切项目写错库。
    // 各项目 key 独立落盘：某个 key 不可读时，不拖死其他项目的待写入。
    const pending = [];

    function groupPending(batch) {
        const byKey = new Map();
        for (const item of batch) {
            const list = byKey.get(item.historyKey) || [];
            list.push(item);
            byKey.set(item.historyKey, list);
        }
        return byKey;
    }

    function dropSaved(saved) {
        if (!saved.size) return;
        pending.splice(0, pending.length, ...pending.filter((item) => !saved.has(item)));
        renderHistory();
    }

    const flush = saveWithRetry("比赛成绩", () => {
        const batch = pending.slice();
        if (!batch.length) return true;
        const byKey = groupPending(batch);

        if (useDatabase) {
            return (async () => {
                const saved = new Set();
                let failed = false;
                for (const [historyKey, items] of byKey) {
                    try {
                        await updateArrays([historyKey], (current) => ({
                            [historyKey]: normalizeCompetitionHistory([
                                ...items.map((item) => item.round),
                                ...current[historyKey],
                            ]),
                        }));
                        items.forEach((item) => saved.add(item));
                    } catch {
                        failed = true;
                    }
                }
                dropSaved(saved);
                return !failed;
            })();
        }

        const saved = new Set();
        let failed = false;
        for (const [historyKey, items] of byKey) {
            const snap = safeLS.snapshot([historyKey]);
            if (!snap) {
                failed = true;
                continue;
            }
            const ok = snap.save({
                [historyKey]: normalizeCompetitionHistory([
                    ...items.map((item) => item.round),
                    ...snap.values[historyKey],
                ]),
            });
            if (!ok) {
                failed = true;
                continue;
            }
            items.forEach((item) => saved.add(item));
        }
        dropSaved(saved);
        return !failed;
    });
    return round => {
        pending.unshift({
            round,
            historyKey: typeof getHistoryKey === "function" ? getHistoryKey() : getHistoryKey,
        });
        if (pending.length > COMPETITION_HISTORY_LIMIT) pending.pop();
        flush();
    };
}

export function initCompetition() {
    const setup = $("competitionSetup");
    if (!setup) return;

    const dom = {
        setup,
        run: $("competitionRun"),
        play: $("competitionPlay"),
        finished: $("competitionFinished"),
        startBtn: $("competitionStartBtn"),
        engineHint: $("competitionEngineHint"),
        setupTitle: $("competitionSetupTitle"),
        setupDesc: $("competitionSetupDesc"),
        eventBtn: $("competitionEventBtn"),
        eventList: $("competitionEventList"),
        modeButtons: Array.from(document.querySelectorAll("[data-competition-mode]")),
        onlineModeBtn: document.querySelector('[data-competition-mode="online"]'),
        historyList: $("competitionHistoryList"),
        attemptTag: $("competitionAttemptTag"),
        modeTag: $("competitionModeTag"),
        eventTag: $("competitionEventTag"),
        exitBtn: $("competitionExitBtn"),
        scrambleText: $("competitionScrambleText"),
        checkBtn: $("btnCheckScramble"),
        scrambleView: $("competitionScrambleView"),
        timerWrap: $("competitionTimerWrap"),
        clock: $("competitionClock"),
        timerHint: $("competitionTimerHint"),
        scrambleDoneBtn: $("btnScrambleDone"),
        endInspectionBtn: $("btnEndInspection"),
        manualEntryBtn: $("btnManualEntry"),
        retryBtn: $("btnCompetitionRetry"),
        entryForm: $("competitionEntryForm"),
        timeField: $("competitionTimeField"),
        movesField: $("competitionMovesField"),
        timeInput: $("competitionTimeInput"),
        movesInput: $("competitionMovesInput"),
        penaltySelect: $("competitionPenaltySelect"),
        inspectionNote: $("competitionInspectionNote"),
        entryError: $("competitionEntryError"),
        resultTitle: $("competitionResultTitle"),
        resultList: $("competitionResultList"),
        averageLabel: $("competitionAverageLabel"),
        averageValue: $("competitionAverageValue"),
        resultNote: $("competitionResultNote"),
        nextBtn: $("btnCompetitionNext"),
        finalAverage: $("competitionFinalAverage"),
        finalMeta: $("competitionFinalMeta"),
        finalList: $("competitionFinalList"),
        againBtn: $("btnCompetitionAgain"),
        backSetupBtn: $("btnCompetitionBackSetup"),
    };

    const resultModal = document.getElementById("competitionResultModal");

    const state = {
        puzzle: getCompetitionPuzzle("3x3x3"),
        mode: null,
        roundToken: 0,
        scrambles: [],
        attemptIndex: 0,
        attempts: [],
        phase: "setup",
        inspectionPenalty: "",
        pressing: false,
        holdPhase: "idle",
        obsAt: 0,
        runningAt: 0,
        obsTimer: null,
        holdTimer: null,
        raf: null,
    };

    function format() {
        return competitionFormatFor(state.puzzle);
    }

    function unit() {
        return competitionUnitFor(state.puzzle);
    }

    function attemptCount() {
        return competitionAttemptCount(format());
    }

    function historyKey() {
        return competitionHistoryKey(state.puzzle.key);
    }

    function puzzleFace() {
        return state.puzzle.puzzle || state.puzzle.key;
    }

    function currentScramble() {
        return state.scrambles[state.attemptIndex] || "";
    }

    function clearTimers() {
        if (state.raf) {
            cancelAnimationFrame(state.raf);
            state.raf = null;
        }
        if (state.obsTimer) {
            clearInterval(state.obsTimer);
            state.obsTimer = null;
        }
        if (state.holdTimer) {
            clearTimeout(state.holdTimer);
            state.holdTimer = null;
        }
    }

    function isResultOpen() {
        return resultModal.classList.contains("show");
    }

    function syncSetupCopy() {
        const fmt = format();
        const roundLabel = competitionRoundLabel(state.puzzle, fmt);
        if (dom.setupTitle) dom.setupTitle.textContent = roundLabel;
        if (dom.setupDesc) {
            if (unit() === UNIT_MOVES) {
                dom.setupDesc.textContent = "按 WCA 最少步赛制出 3 条打乱；开始计时后才显示打乱，60 分钟内填写步数计算 mo3。";
            } else if (fmt === FORMAT_AO5) {
                dom.setupDesc.textContent = "按 WCA 赛制出 5 条打乱，去掉最快和最慢计算 ao5。请先选择计时方式。";
            } else if (fmt === FORMAT_BO3) {
                dom.setupDesc.textContent = "按 WCA 盲拧赛制出 3 条打乱，取三次中的最佳成绩。记忆时间计入成绩，无单独观察。";
            } else if (fmt === FORMAT_MO3) {
                dom.setupDesc.textContent = "按 WCA 赛制出 3 条打乱，三次算术平均计算 mo3。请先选择计时方式。";
            }
        }
        if (dom.eventBtn) dom.eventBtn.textContent = state.puzzle.name;
        if (dom.eventTag) dom.eventTag.textContent = state.puzzle.name;
        if (dom.averageLabel) dom.averageLabel.textContent = competitionFormatLabel(fmt);

        const movesOnly = unit() === UNIT_MOVES;
        if (dom.onlineModeBtn) {
            dom.onlineModeBtn.disabled = movesOnly;
            dom.onlineModeBtn.setAttribute("aria-disabled", String(movesOnly));
            if (movesOnly && state.mode === MODE_ONLINE) selectMode(MODE_OFFLINE);
        }
        if (movesOnly && dom.modeButtons[0]) {
            // 最少步只有填写步数，默认选中线下。
            if (!state.mode) selectMode(MODE_OFFLINE);
        }
        updateStartEnabled();
    }

    function updateStartEnabled() {
        dom.startBtn.disabled = !(state.mode && state.puzzle);
    }

    function selectMode(mode) {
        if (!MODE_LABELS[mode]) return;
        if (mode === MODE_ONLINE && unit() === UNIT_MOVES) return;
        state.mode = mode;
        dom.modeButtons.forEach((button) => {
            const active = button.dataset.competitionMode === mode;
            button.classList.toggle("active", active);
            button.setAttribute("aria-checked", String(active));
        });
        updateStartEnabled();
    }

    function closeEventMenu() {
        if (!dom.eventList) return;
        dom.eventList.classList.remove("show");
        if (dom.eventBtn) dom.eventBtn.setAttribute("aria-expanded", "false");
    }

    function buildEventMenu() {
        if (!dom.eventList || !dom.eventBtn) return;
        dom.eventList.replaceChildren();
        let lastGroup = "";
        COMPETITION_PUZZLES.forEach((puzzle) => {
            if (puzzle.group && puzzle.group !== lastGroup) {
                lastGroup = puzzle.group;
                const label = document.createElement("div");
                label.className = "puzzleGroupLabel";
                label.textContent = puzzle.group;
                dom.eventList.appendChild(label);
            }
            const opt = document.createElement("button");
            opt.type = "button";
            opt.className = "puzzleOption" + (puzzle.key === state.puzzle.key ? " active" : "");
            opt.setAttribute("role", "menuitem");
            opt.textContent = puzzle.name;
            opt.dataset.key = puzzle.key;
            opt.addEventListener("click", () => {
                state.puzzle = puzzle;
                closeEventMenu();
                buildEventMenu();
                syncSetupCopy();
                renderHistory();
                refreshEngineHint();
            });
            dom.eventList.appendChild(opt);
        });
    }

    function refreshEngineHint() {
        if (!dom.engineHint) return;
        dom.engineHint.textContent = `${state.puzzle.name}打乱引擎预热中…`;
        const token = state.puzzle.key;
        preloadCompetitionScrambler(state.puzzle).then((ready) => {
            if (!dom.engineHint || state.puzzle.key !== token) return;
            dom.engineHint.textContent = ready
                ? `${state.puzzle.name}打乱引擎已就绪`
                : "打乱引擎预热失败，开始时会重试";
        });
    }

    function paintInspectionClock() {
        if (state.phase !== "inspect" || state.pressing) return;
        if (!competitionHasInspection(state.puzzle)) {
            dom.clock.className = "";
            dom.clock.textContent = "0.00";
            return;
        }
        const elapsed = performance.now() - state.obsAt;
        dom.clock.className = "observe";
        if (state.inspectionPenalty === "+2") {
            dom.clock.textContent = "+2";
            return;
        }
        dom.clock.textContent = String(Math.ceil((OBSERVE_MS - elapsed) / 1000));
    }

    function updateInspection() {
        if (state.phase !== "inspect" || !competitionHasInspection(state.puzzle)) return;
        const elapsed = performance.now() - state.obsAt;
        if (elapsed >= OBSERVE_DNF_MS) {
            state.inspectionPenalty = "DNF";
            recordAttempt({ time: 0, penalty: "DNF" });
            return;
        }
        if (elapsed >= OBSERVE_MS) {
            if (state.inspectionPenalty !== "+2") {
                state.inspectionPenalty = "+2";
                dom.timerHint.textContent = "观察已满 15 秒：+2；满 17 秒判 DNF。";
            }
            if (!state.pressing) {
                dom.clock.className = "observe";
                dom.clock.textContent = "+2";
            }
            return;
        }
        paintInspectionClock();
    }

    function formatFmcClock(remainingMs) {
        const total = Math.max(0, Math.ceil(remainingMs / 1000));
        const minutes = Math.floor(total / 60);
        const seconds = total % 60;
        return `${minutes}:${String(seconds).padStart(2, "0")}`;
    }

    function revealFmcScramble() {
        const scramble = currentScramble();
        dom.scrambleText.textContent = scramble;
        // 最少步一经放出就常显打乱与平面图，填写步数时也不收起。
        dom.checkBtn.hidden = true;
        dom.checkBtn.setAttribute("aria-expanded", "true");
        dom.scrambleView.hidden = false;
        renderFlatCube(dom.scrambleView, {
            puzzle: puzzleFace(),
            alg: scramble,
            whiteTop: true,
            puzzleLabel: state.puzzle.name,
            label: "当前打乱状态的平面展开图",
        });
    }

    function showScramble() {
        state.phase = "scramble";
        state.inspectionPenalty = "";
        state.pressing = false;
        state.holdPhase = "idle";
        clearTimers();

        dom.play.hidden = false;
        dom.finished.hidden = true;
        dom.exitBtn.hidden = false;
        dom.attemptTag.textContent = `第 ${state.attemptIndex + 1} / ${attemptCount()} 次`;
        if (dom.eventTag) dom.eventTag.textContent = state.puzzle.name;
        dom.scrambleView.hidden = true;
        dom.checkBtn.setAttribute("aria-expanded", "false");
        dom.clock.className = "";
        dom.endInspectionBtn.hidden = true;
        dom.manualEntryBtn.hidden = true;
        dom.manualEntryBtn.textContent = "填写成绩";
        dom.retryBtn.hidden = true;
        dom.entryForm.hidden = true;
        dom.entryError.hidden = true;
        dom.scrambleDoneBtn.hidden = false;
        dom.scrambleDoneBtn.disabled = false;

        if (unit() === UNIT_MOVES) {
            // 最少步：计时前不提供打乱/平面图，开始计时后再常显。
            dom.scrambleText.textContent = "打乱将在开始计时后显示";
            dom.checkBtn.hidden = true;
            dom.clock.textContent = formatFmcClock(FMC_LIMIT_MS);
            dom.timerHint.textContent = "准备好后点击「开始计时」。打乱与平面图此时才会显示，作答限时 60 分钟。";
            dom.scrambleDoneBtn.textContent = "开始计时";
            if (dom.timerWrap) dom.timerWrap.hidden = false;
            return;
        }

        dom.scrambleText.textContent = currentScramble();
        dom.checkBtn.hidden = false;
        dom.clock.textContent = "0.00";
        dom.scrambleDoneBtn.textContent = "打乱完成";
        if (!competitionHasInspection(state.puzzle)) {
            dom.timerHint.textContent = state.mode === MODE_OFFLINE
                ? "先核对打乱，准备好后点击「打乱完成」填写成绩（无单独观察）。"
                : "先核对打乱，准备好后点击「打乱完成」开始计时（记忆时间计入成绩）。";
        } else {
            dom.timerHint.textContent = "先核对打乱，准备好后点击「打乱完成」进入观察。";
        }
        if (dom.timerWrap) dom.timerWrap.hidden = false;
    }

    function toggleScrambleView() {
        if (unit() === UNIT_MOVES) return;
        if (state.phase !== "scramble") return;
        const open = dom.scrambleView.hidden;
        dom.scrambleView.hidden = !open;
        dom.checkBtn.setAttribute("aria-expanded", String(open));
        if (!open) return;
        renderFlatCube(dom.scrambleView, {
            puzzle: puzzleFace(),
            alg: currentScramble(),
            whiteTop: true,
            puzzleLabel: state.puzzle.name,
            label: "当前打乱状态的平面展开图",
        });
    }

    function beginManualEntry(hint) {
        state.phase = "manual";
        clearTimers();
        dom.scrambleDoneBtn.hidden = true;
        dom.scrambleDoneBtn.textContent = "打乱完成";
        if (unit() === UNIT_MOVES) {
            revealFmcScramble();
            if (dom.timerWrap) dom.timerWrap.hidden = false;
        } else {
            dom.checkBtn.hidden = true;
            dom.scrambleView.hidden = true;
            dom.checkBtn.setAttribute("aria-expanded", "false");
            if (dom.timerWrap) dom.timerWrap.hidden = false;
            dom.clock.textContent = "—";
        }
        dom.clock.className = "";
        dom.endInspectionBtn.hidden = true;
        dom.retryBtn.hidden = true;
        dom.manualEntryBtn.hidden = false;
        if (unit() !== UNIT_MOVES) dom.manualEntryBtn.textContent = "填写成绩";
        dom.timerHint.textContent = hint;
    }

    function startFmcAttempt() {
        if (state.phase !== "scramble" || unit() !== UNIT_MOVES) return;
        state.phase = "running";
        state.runningAt = performance.now();
        clearTimers();
        revealFmcScramble();
        dom.scrambleDoneBtn.hidden = true;
        dom.manualEntryBtn.hidden = false;
        dom.manualEntryBtn.textContent = "填写步数";
        dom.clock.className = "";
        dom.clock.textContent = formatFmcClock(FMC_LIMIT_MS);
        dom.timerHint.textContent = "计时中：打乱与平面图保持显示。写完后点「填写步数」。满 60 分钟将自动进入填写。";
        if (dom.timerWrap) dom.timerWrap.hidden = false;
        if (document.activeElement && typeof document.activeElement.blur === "function") {
            document.activeElement.blur();
        }
        const loop = () => {
            if (state.phase !== "running" || unit() !== UNIT_MOVES) return;
            const remaining = FMC_LIMIT_MS - (performance.now() - state.runningAt);
            if (remaining <= 0) {
                dom.clock.textContent = formatFmcClock(0);
                beginManualEntry("60 分钟已到。请填写本题步数（1–80），或选 DNF。");
                openEntryForm();
                return;
            }
            dom.clock.textContent = formatFmcClock(remaining);
            state.raf = requestAnimationFrame(loop);
        };
        loop();
    }

    function startAfterScramble() {
        if (state.phase !== "scramble") return;
        if (unit() === UNIT_MOVES) {
            startFmcAttempt();
            return;
        }
        if (!competitionHasInspection(state.puzzle)) {
            if (state.mode === MODE_OFFLINE) {
                beginManualEntry("无单独观察。请用线下计时器计时（含记忆），完成后点「填写成绩」。");
                return;
            }
            state.phase = "inspect";
            state.inspectionPenalty = "";
            state.pressing = false;
            state.holdPhase = "idle";
            dom.scrambleDoneBtn.hidden = true;
            dom.checkBtn.hidden = true;
            dom.scrambleView.hidden = true;
            dom.checkBtn.setAttribute("aria-expanded", "false");
            dom.entryForm.hidden = true;
            dom.entryError.hidden = true;
            dom.manualEntryBtn.hidden = true;
            dom.retryBtn.hidden = true;
            dom.endInspectionBtn.hidden = true;
            dom.clock.className = "";
            dom.clock.textContent = "0.00";
            dom.timerHint.textContent = "盲拧：长按计时区或空格，变绿后松开开始（记忆计入时间）。";
            if (document.activeElement && typeof document.activeElement.blur === "function") {
                document.activeElement.blur();
            }
            return;
        }
        startInspection();
    }

    function startInspection() {
        if (state.phase !== "scramble") return;
        state.phase = "inspect";
        state.inspectionPenalty = "";
        state.pressing = false;
        state.holdPhase = "idle";
        dom.scrambleDoneBtn.hidden = true;
        dom.checkBtn.hidden = true;
        dom.scrambleView.hidden = true;
        dom.checkBtn.setAttribute("aria-expanded", "false");
        dom.entryForm.hidden = true;
        dom.entryError.hidden = true;
        dom.manualEntryBtn.hidden = true;
        dom.retryBtn.hidden = true;
        dom.clock.className = "observe";
        dom.clock.textContent = "15";
        if (state.mode === MODE_OFFLINE) {
            dom.endInspectionBtn.hidden = false;
            dom.timerHint.textContent = "观察中：按空格或点「结束观察」，随后用线下计时器计时。";
        } else {
            dom.endInspectionBtn.hidden = true;
            dom.timerHint.textContent = "观察中：长按计时区或空格，变绿后松开开始。";
        }
        if (document.activeElement && typeof document.activeElement.blur === "function") {
            document.activeElement.blur();
        }
        state.obsAt = performance.now();
        state.obsTimer = setInterval(updateInspection, 100);
    }

    function endOfflineInspection() {
        if (state.phase !== "inspect" || state.mode !== MODE_OFFLINE) return;
        if (!competitionHasInspection(state.puzzle)) return;
        const elapsed = performance.now() - state.obsAt;
        if (elapsed >= OBSERVE_DNF_MS) {
            recordAttempt({ time: 0, penalty: "DNF" });
            return;
        }
        state.inspectionPenalty = elapsed >= OBSERVE_MS ? "+2" : "";
        beginManualEntry(state.inspectionPenalty === "+2"
            ? "观察 +2 已自动计入。请用线下计时器计时，完成后点「填写成绩」。"
            : "请用线下计时器计时，完成后点「填写成绩」。");
    }

    function syncEntryFields() {
        const moves = unit() === UNIT_MOVES;
        if (dom.timeField) dom.timeField.hidden = moves;
        if (dom.movesField) dom.movesField.hidden = !moves;
        if (!dom.penaltySelect) return;
        const keep = moves ? new Set(["", "DNF"]) : null;
        Array.from(dom.penaltySelect.options).forEach((option) => {
            if (!keep) {
                option.hidden = false;
                return;
            }
            option.hidden = !keep.has(option.value);
        });
        if (moves && !keep.has(dom.penaltySelect.value)) dom.penaltySelect.value = "";
    }

    function openEntryForm() {
        if (state.phase !== "manual") return;
        syncEntryFields();
        dom.entryForm.hidden = false;
        dom.entryError.hidden = true;
        dom.manualEntryBtn.hidden = true;
        if (dom.timeInput) dom.timeInput.value = "";
        if (dom.movesInput) dom.movesInput.value = "";
        dom.penaltySelect.value = "";
        dom.inspectionNote.hidden = state.inspectionPenalty !== "+2";
        dom.inspectionNote.textContent = "观察 +2 已自动计入。只选其他判罚，再选 +2 即合计 +4。";
        if (unit() === UNIT_MOVES) revealFmcScramble();
        const focusEl = unit() === UNIT_MOVES ? dom.movesInput : dom.timeInput;
        if (focusEl) focusEl.focus();
    }

    function submitEntry(event) {
        event.preventDefault();
        if (state.phase !== "manual") return;
        const penalty = dom.penaltySelect.value;
        if (unit() === UNIT_MOVES) {
            if (penalty === "DNF") {
                recordAttempt({ moves: 0, penalty: "DNF" });
                return;
            }
            const parsed = parseCompetitionMoves(dom.movesInput.value);
            if (parsed === null) {
                dom.entryError.hidden = false;
                dom.entryError.textContent = "请输入 1–80 的整数步数。";
                dom.movesInput.focus();
                return;
            }
            recordAttempt({ moves: parsed, penalty: "" });
            return;
        }

        let time = 0;
        if (penalty !== "DNF") {
            const parsed = parseCompetitionTime(dom.timeInput.value);
            if (parsed === null) {
                dom.entryError.hidden = false;
                dom.entryError.textContent = "请输入有效成绩，例如 12.34 或 1:23.45。";
                dom.timeInput.focus();
                return;
            }
            time = parsed;
        }
        const finalPenalty = competitionPenalty(state.inspectionPenalty, penalty);
        recordAttempt({ time, penalty: finalPenalty });
    }

    function renderAttemptList(list, attempts) {
        const fmt = format();
        const count = attemptCount();
        const highlights = competitionHighlights(attempts, fmt);
        const resultUnit = unit();
        list.replaceChildren();
        for (let index = 0; index < count; index += 1) {
            const attempt = attempts[index];
            const row = document.createElement("li");
            row.className = "competition-result-item";
            if (!attempt) row.classList.add("pending");
            if (index === highlights.bestIndex || index === highlights.worstIndex) {
                row.classList.add("dropped");
            }

            const number = document.createElement("span");
            number.className = "competition-result-index";
            number.textContent = `第 ${index + 1} 次`;

            const time = document.createElement("span");
            time.className = "competition-result-time";
            if (!attempt) {
                time.textContent = "—";
            } else {
                const text = formatCompetitionAttempt(attempt, resultUnit);
                const parentheses = index === highlights.bestIndex || index === highlights.worstIndex;
                time.textContent = parentheses ? `(${text})` : text;
                if (attempt.penalty === "DNF") time.classList.add("dnf");
            }

            row.append(number, time);
            list.appendChild(row);
        }
    }

    function closeResult() {
        resultModal.classList.remove("show");
    }

    function renderResult() {
        const count = state.attempts.length;
        const total = attemptCount();
        const fmt = format();
        dom.resultTitle.textContent = count >= total ? "本轮成绩" : `第 ${count} 次成绩`;
        renderAttemptList(dom.resultList, state.attempts);
        const average = calcCompetitionAverage(state.attempts, fmt);
        if (dom.averageLabel) dom.averageLabel.textContent = competitionFormatLabel(fmt);
        if (count < total) {
            dom.averageValue.textContent = `还需 ${total - count} 次`;
        } else {
            dom.averageValue.textContent = average === null
                ? "DNF"
                : formatCompetitionResult(average, unit());
        }
        if (unit() === UNIT_MOVES) {
            dom.resultNote.textContent = "最少步成绩已记录。";
        } else {
            dom.resultNote.textContent = state.mode === MODE_ONLINE
                ? "线上计时成绩与观察罚时已自动记录，不可修改。"
                : "线下成绩与判罚已记录。";
        }
        dom.nextBtn.textContent = count >= total ? "完成本轮" : "下一打乱";
    }

    const enqueueRound = createRoundSaver(renderHistory, historyKey);

    function saveRound() {
        const resultUnit = unit();
        const attempts = state.attempts.map((attempt) => (
            resultUnit === UNIT_MOVES
                ? { moves: attempt.moves, penalty: attempt.penalty }
                : { time: attempt.time, penalty: attempt.penalty }
        ));
        enqueueRound({
            date: new Date().toLocaleString(),
            mode: state.mode,
            eventId: state.puzzle.eventId,
            format: format(),
            unit: resultUnit,
            attempts,
        });
    }

    function recordAttempt(attempt) {
        if (state.phase === "result" || state.phase === "finished") return;
        clearTimers();
        state.pressing = false;
        state.holdPhase = "idle";
        if (unit() === UNIT_MOVES) {
            state.attempts.push({
                moves: Math.max(0, Math.round(Number(attempt.moves) || 0)),
                penalty: attempt.penalty,
            });
        } else {
            state.attempts.push({
                time: Math.max(0, Math.round(Number(attempt.time) || 0)),
                penalty: attempt.penalty,
            });
        }
        state.phase = "result";
        if (state.attempts.length >= attemptCount()) saveRound();
        dom.scrambleDoneBtn.hidden = true;
        dom.endInspectionBtn.hidden = true;
        dom.manualEntryBtn.hidden = true;
        dom.entryForm.hidden = true;
        renderResult();
        resultModal.classList.add("show");
        dom.nextBtn.focus();
    }

    function showFinished() {
        state.phase = "finished";
        dom.play.hidden = true;
        dom.finished.hidden = false;
        dom.exitBtn.hidden = true;
        dom.attemptTag.textContent = "本轮完成";
        const average = calcCompetitionAverage(state.attempts, format());
        dom.finalAverage.textContent = average === null
            ? "DNF"
            : formatCompetitionResult(average, unit());
        dom.finalMeta.textContent = `${MODE_LABELS[state.mode]} · ${competitionRoundLabel(state.puzzle)}`;
        renderAttemptList(dom.finalList, state.attempts);
    }

    function advanceAfterResult() {
        if (!isResultOpen()) return;
        closeResult();
        if (state.attempts.length >= attemptCount()) {
            showFinished();
            return;
        }
        state.attemptIndex += 1;
        showScramble();
    }

    function startOnlineTimer() {
        clearTimers();
        state.phase = "running";
        state.runningAt = performance.now();
        dom.clock.className = "";
        dom.clock.textContent = "0.00";
        dom.timerHint.textContent = "计时中：按空格或点击计时区停表。";
        const loop = () => {
            if (state.phase !== "running") return;
            dom.clock.textContent = ((performance.now() - state.runningAt) / 1000).toFixed(2);
            state.raf = requestAnimationFrame(loop);
        };
        loop();
    }

    function stopOnlineTimer() {
        if (state.phase !== "running") return;
        // 最少步用倒计时窗口，不靠点击停表记成绩。
        if (unit() === UNIT_MOVES) return;
        recordAttempt({
            time: performance.now() - state.runningAt,
            penalty: state.inspectionPenalty,
        });
    }

    function pressInspectionTimer() {
        if (state.phase !== "inspect" || state.mode !== MODE_ONLINE) return;
        if (state.pressing || state.holdPhase !== "idle") return;
        state.pressing = true;
        state.holdPhase = "ready";
        dom.clock.className = "ready";
        dom.clock.textContent = "0.00";
        dom.timerHint.textContent = "别松手，变绿后松开开始。";
        state.holdTimer = setTimeout(() => {
            state.holdTimer = null;
            if (state.phase === "inspect" && state.pressing && state.holdPhase === "ready") {
                state.holdPhase = "go";
                dom.clock.className = "go";
                dom.timerHint.textContent = "松开开始计时。";
            }
        }, HOLD_MS);
    }

    function releaseInspectionTimer() {
        if (!state.pressing) return;
        state.pressing = false;
        if (state.holdTimer) {
            clearTimeout(state.holdTimer);
            state.holdTimer = null;
        }
        if (state.phase !== "inspect") return;
        if (state.holdPhase === "go") {
            // 松手可能刚好跨过阈值，不能依赖上一次 100ms 轮询。
            updateInspection();
            if (state.phase === "inspect") startOnlineTimer();
            return;
        }
        state.holdPhase = "idle";
        paintInspectionClock();
        dom.timerHint.textContent = competitionHasInspection(state.puzzle)
            ? "观察中：长按计时区或空格，变绿后松开开始。"
            : "盲拧：长按计时区或空格，变绿后松开开始（记忆计入时间）。";
    }

    function onTimerPointerDown(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (state.phase === "running") {
            if (unit() === UNIT_MOVES) return;
            event.preventDefault();
            stopOnlineTimer();
            return;
        }
        if (state.phase !== "inspect") return;
        event.preventDefault();
        if (state.mode === MODE_OFFLINE) {
            endOfflineInspection();
            return;
        }
        pressInspectionTimer();
    }

    function onTimerPointerUp() {
        if (state.phase !== "inspect" || state.mode !== MODE_ONLINE) return;
        releaseInspectionTimer();
    }

    function onKeyDown(event) {
        if (event.code !== "Space") return;
        if (isResultOpen() || isFormControl(event.target)) return;
        if (state.phase !== "inspect" && state.phase !== "running") return;
        if (state.phase === "running" && unit() === UNIT_MOVES) return;
        event.preventDefault();
        if (event.repeat) return;
        if (state.phase === "running") {
            stopOnlineTimer();
            return;
        }
        if (state.mode === MODE_OFFLINE) {
            endOfflineInspection();
            return;
        }
        pressInspectionTimer();
    }

    function onKeyUp(event) {
        if (event.code !== "Space") return;
        if (isResultOpen() || isFormControl(event.target)) return;
        if (state.phase !== "inspect" || state.mode !== MODE_ONLINE) return;
        event.preventDefault();
        releaseInspectionTimer();
    }

    async function startRound() {
        if (!state.mode || !state.puzzle) return;
        const token = ++state.roundToken;
        const total = attemptCount();
        clearTimers();
        closeResult();
        state.scrambles = [];
        state.attemptIndex = 0;
        state.attempts = [];
        state.phase = "loading";
        state.pressing = false;
        state.holdPhase = "idle";

        dom.setup.hidden = true;
        dom.run.hidden = false;
        dom.play.hidden = false;
        dom.finished.hidden = true;
        dom.exitBtn.hidden = false;
        dom.modeTag.textContent = MODE_LABELS[state.mode];
        if (dom.eventTag) dom.eventTag.textContent = state.puzzle.name;
        dom.attemptTag.textContent = `第 1 / ${total} 次`;
        dom.scrambleText.textContent = `正在生成 ${total} 条打乱…`;
        dom.scrambleView.hidden = true;
        dom.checkBtn.hidden = true;
        dom.checkBtn.setAttribute("aria-expanded", "false");
        dom.scrambleDoneBtn.hidden = true;
        dom.scrambleDoneBtn.disabled = true;
        dom.endInspectionBtn.hidden = true;
        dom.manualEntryBtn.hidden = true;
        dom.retryBtn.hidden = true;
        dom.entryForm.hidden = true;
        dom.entryError.hidden = true;
        dom.clock.className = "";
        dom.clock.textContent = "0.00";
        dom.timerHint.textContent = "打乱生成中…";
        if (dom.timerWrap) dom.timerWrap.hidden = false;

        try {
            const result = await generateCompetitionScrambles(state.puzzle, (progress) => {
                if (token !== state.roundToken) return;
                if (progress.phase === "init" && Number.isFinite(progress.percent)) {
                    dom.scrambleText.textContent = `打乱引擎初始化 ${Math.round(progress.percent)}%`;
                } else if (progress.phase === "solve" && progress.current) {
                    dom.scrambleText.textContent = `正在生成打乱 ${Math.min(progress.current, total)}/${total}`;
                } else if (progress.phase === "legacy" && progress.total) {
                    dom.scrambleText.textContent = `正在生成打乱 ${progress.current}/${progress.total}`;
                }
            });
            if (token !== state.roundToken) return;
            state.scrambles = result.scrambles;
            showScramble();
        } catch (error) {
            if (token !== state.roundToken) return;
            state.phase = "error";
            console.log("模拟比赛打乱生成失败", error);
            dom.scrambleText.textContent = "打乱生成失败，请检查网络后重试。";
            dom.timerHint.textContent = "本地打乱和 cubing.js 都不可用。";
            dom.scrambleDoneBtn.hidden = true;
            dom.retryBtn.hidden = false;
        }
    }

    async function renderHistory() {
        const key = historyKey();
        const fmt = format();
        const resultUnit = unit();
        let raw;
        try {
            raw = useDatabase ? (await updateArrays([key]))[key] : safeLS.get(key, null);
        } catch { raw = null; }
        if (!raw) {
            dom.historyList.textContent = "比赛历史读取失败，请检查浏览器存储。";
            return;
        }
        const rounds = normalizeCompetitionHistory(raw, {
            format: fmt,
            unit: resultUnit,
            eventId: state.puzzle.eventId,
        });
        dom.historyList.replaceChildren();
        if (!rounds.length) {
            const empty = document.createElement("p");
            empty.className = "competition-history-empty";
            empty.textContent = "还没有完成过一轮比赛。";
            dom.historyList.appendChild(empty);
            return;
        }

        for (const round of rounds.slice(0, 10)) {
            const item = document.createElement("div");
            item.className = "competition-history-item";

            const head = document.createElement("div");
            head.className = "competition-history-head-row";
            const date = document.createElement("strong");
            date.textContent = round.date || "未记录时间";
            const mode = document.createElement("span");
            mode.textContent = MODE_LABELS[round.mode] || round.mode;
            head.append(date, mode);

            const times = document.createElement("div");
            times.className = "competition-history-times";
            const highlights = competitionHighlights(round.attempts, round.format || fmt);
            round.attempts.forEach((attempt, index) => {
                const span = document.createElement("span");
                const text = formatCompetitionAttempt(attempt, round.unit || resultUnit);
                const parentheses = index === highlights.bestIndex || index === highlights.worstIndex;
                span.textContent = parentheses ? `(${text})` : text;
                if (attempt.penalty === "DNF") span.classList.add("dnf");
                times.appendChild(span);
            });

            const average = document.createElement("span");
            average.className = "competition-history-average";
            const label = competitionFormatLabel(round.format || fmt);
            average.textContent = `${label} ${round.average === null
                ? "DNF"
                : formatCompetitionResult(round.average, round.unit || resultUnit)}`;
            times.appendChild(average);

            item.append(head, times);
            dom.historyList.appendChild(item);
        }
    }

    function showSetup() {
        state.roundToken += 1;
        clearTimers();
        closeResult();
        state.phase = "setup";
        state.scrambles = [];
        state.attempts = [];
        state.attemptIndex = 0;
        state.pressing = false;
        state.holdPhase = "idle";
        state.inspectionPenalty = "";
        dom.run.hidden = true;
        dom.finished.hidden = true;
        dom.play.hidden = false;
        dom.setup.hidden = false;
        dom.entryForm.hidden = true;
        dom.retryBtn.hidden = true;
        syncSetupCopy();
        renderHistory();
    }

    function exitRound() {
        if (state.phase === "setup") return;
        if (state.attempts.length > 0 && state.attempts.length < attemptCount()) {
            if (!confirm("本轮还未完成，确定退出吗？")) return;
        }
        showSetup();
    }

    dom.modeButtons.forEach((button) => {
        button.addEventListener("click", () => selectMode(button.dataset.competitionMode));
    });
    if (dom.eventBtn && dom.eventList) {
        dom.eventBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            const open = !dom.eventList.classList.contains("show");
            dom.eventList.classList.toggle("show", open);
            dom.eventBtn.setAttribute("aria-expanded", String(open));
        });
        document.addEventListener("click", (event) => {
            if (!dom.eventList.classList.contains("show")) return;
            if (event.target.closest("#competitionEventPicker")) return;
            closeEventMenu();
        });
    }
    dom.startBtn.addEventListener("click", startRound);
    dom.checkBtn.addEventListener("click", toggleScrambleView);
    dom.scrambleDoneBtn.addEventListener("click", (event) => {
        event.currentTarget.blur();
        startAfterScramble();
    });
    dom.endInspectionBtn.addEventListener("click", (event) => {
        event.currentTarget.blur();
        endOfflineInspection();
    });
    dom.manualEntryBtn.addEventListener("click", (event) => {
        event.currentTarget.blur();
        if (state.phase === "running" && unit() === UNIT_MOVES) {
            beginManualEntry("请填写本题步数（1–80）。");
            openEntryForm();
            return;
        }
        openEntryForm();
    });
    dom.retryBtn.addEventListener("click", startRound);
    dom.entryForm.addEventListener("submit", submitEntry);
    dom.nextBtn.addEventListener("click", advanceAfterResult);
    resultModal.addEventListener("click", (event) => {
        if (event.target === resultModal) advanceAfterResult();
    });
    dom.exitBtn.addEventListener("click", exitRound);
    dom.againBtn.addEventListener("click", startRound);
    dom.backSetupBtn.addEventListener("click", showSetup);
    dom.timerWrap.addEventListener("pointerdown", onTimerPointerDown);
    document.addEventListener("pointerup", onTimerPointerUp);
    document.addEventListener("pointercancel", onTimerPointerUp);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    buildEventMenu();
    syncSetupCopy();
    renderHistory();
    refreshEngineHint();
}
