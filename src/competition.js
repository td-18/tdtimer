// 模拟比赛：三阶固定 5 次，线下计时器 / 网站在线计时两套流程。
import { isFormControl, pList } from "./state.js";
import { safeLS, saveWithRetry, useDatabase, updateArrays } from "./storage.js";
import { renderFlatCube } from "./flatCubeView.js";
import { generateCompetitionScrambles, preloadCompetitionScrambler } from "./competitionScramble.js";
import {
    COMPETITION_ATTEMPTS,
    COMPETITION_HISTORY_LIMIT,
    calcCompetitionAverage,
    competitionHighlights,
    competitionPenalty,
    formatCompetitionAttempt,
    formatCompetitionTime,
    normalizeCompetitionHistory,
    parseCompetitionTime,
} from "./competitionModel.js";
import { HOLD_MS, OBSERVE_MS, OBSERVE_DNF_MS } from "./stats.js";
import {
    confirmLeaveWhen,
    installLeaveShell,
    registerLeaveGuard,
} from "./leaveGuard.js";

const HISTORY_KEY = "td_competition_3x3x3";
const MODE_OFFLINE = "offline";
const MODE_ONLINE = "online";
const MODE_LABELS = {
    [MODE_OFFLINE]: "线下计时器",
    [MODE_ONLINE]: "网站在线计时",
};

const PUZZLE = pList.find((item) => item.key === "3x3x3") || pList[0];
const PUZZLE_KEY = PUZZLE.puzzle || PUZZLE.key;

const $ = (id) => document.getElementById(id);

/** 保留 competition-clock 基类，避免颜色 / 字号样式被 className 整段覆盖冲掉。 */
export function competitionClockClassName(phase = "") {
    return phase ? `competition-clock ${phase}` : "competition-clock";
}

/** 本轮进行中（含打乱 / 观察 / 计时 / 成绩卡）；离开会清空未完成成绩。 */
export function isCompetitionRoundActive(phase) {
    return phase !== "setup" && phase !== "finished";
}

const EXIT_CONFIRM_MESSAGE = "本轮还未完成，退出后当前进度将丢失，确定退出吗？";

export function createRoundSaver(renderHistory) {
    const pending = [];
    const flush = saveWithRetry("比赛成绩", () => {
        if (useDatabase) {
            const batch = pending.slice();
            return updateArrays([HISTORY_KEY], current => ({
                [HISTORY_KEY]: normalizeCompetitionHistory([...batch, ...current[HISTORY_KEY]]),
            })).then(() => {
                pending.splice(0, pending.length, ...pending.filter(round => !batch.includes(round)));
                renderHistory();
                return true;
            });
        }
        const history = safeLS.get(HISTORY_KEY, null);
        if (!history) return false;
        const rounds = normalizeCompetitionHistory([...pending, ...history]);
        if (!safeLS.set(HISTORY_KEY, rounds)) return false;
        pending.length = 0;
        renderHistory();
        return true;
    });
    return round => {
        pending.unshift(round);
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
        modeButtons: Array.from(document.querySelectorAll("[data-competition-mode]")),
        historyList: $("competitionHistoryList"),
        attemptTag: $("competitionAttemptTag"),
        modeTag: $("competitionModeTag"),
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
        timeInput: $("competitionTimeInput"),
        penaltySelect: $("competitionPenaltySelect"),
        inspectionNote: $("competitionInspectionNote"),
        entryError: $("competitionEntryError"),
        resultTitle: $("competitionResultTitle"),
        resultList: $("competitionResultList"),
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

    function currentScramble() {
        return state.scrambles[state.attemptIndex] || "";
    }

    function setClockPhase(phase = "") {
        dom.clock.className = competitionClockClassName(phase);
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

    function selectMode(mode) {
        if (!MODE_LABELS[mode]) return;
        state.mode = mode;
        dom.modeButtons.forEach((button) => {
            const active = button.dataset.competitionMode === mode;
            button.classList.toggle("active", active);
            button.setAttribute("aria-checked", String(active));
        });
        dom.startBtn.disabled = false;
    }

    function paintInspectionClock() {
        if (state.phase !== "inspect" || state.pressing) return;
        const elapsed = performance.now() - state.obsAt;
        setClockPhase("observe");
        if (state.inspectionPenalty === "+2") {
            dom.clock.textContent = "+2";
            return;
        }
        dom.clock.textContent = String(Math.ceil((OBSERVE_MS - elapsed) / 1000));
    }

    function updateInspection() {
        if (state.phase !== "inspect") return;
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
                setClockPhase("observe");
                dom.clock.textContent = "+2";
            }
            return;
        }
        paintInspectionClock();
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
        dom.attemptTag.textContent = `第 ${state.attemptIndex + 1} / ${COMPETITION_ATTEMPTS} 次`;
        dom.scrambleText.textContent = currentScramble();
        dom.scrambleView.hidden = true;
        dom.checkBtn.hidden = false;
        dom.checkBtn.setAttribute("aria-expanded", "false");
        setClockPhase();
        dom.clock.textContent = "0.00";
        dom.timerHint.textContent = "先核对打乱，准备好后点击「打乱完成」进入观察。";
        dom.scrambleDoneBtn.hidden = false;
        dom.scrambleDoneBtn.disabled = false;
        dom.endInspectionBtn.hidden = true;
        dom.manualEntryBtn.hidden = true;
        dom.retryBtn.hidden = true;
        dom.entryForm.hidden = true;
        dom.entryError.hidden = true;
    }

    function toggleScrambleView() {
        if (state.phase !== "scramble") return;
        const open = dom.scrambleView.hidden;
        dom.scrambleView.hidden = !open;
        dom.checkBtn.setAttribute("aria-expanded", String(open));
        if (!open) return;
        renderFlatCube(dom.scrambleView, {
            puzzle: PUZZLE_KEY,
            alg: currentScramble(),
            whiteTop: true,
            label: "当前打乱状态的六面平面展开图",
        });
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
        setClockPhase("observe");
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
        const elapsed = performance.now() - state.obsAt;
        if (elapsed >= OBSERVE_DNF_MS) {
            recordAttempt({ time: 0, penalty: "DNF" });
            return;
        }
        state.inspectionPenalty = elapsed >= OBSERVE_MS ? "+2" : "";
        clearTimers();
        state.phase = "manual";
        setClockPhase();
        dom.clock.textContent = "—";
        dom.endInspectionBtn.hidden = true;
        dom.manualEntryBtn.hidden = false;
        dom.timerHint.textContent = state.inspectionPenalty === "+2"
            ? "观察 +2 已自动计入。请用线下计时器计时，完成后点「填写成绩」。"
            : "请用线下计时器计时，完成后点「填写成绩」。";
    }

    function openEntryForm() {
        if (state.phase !== "manual") return;
        dom.entryForm.hidden = false;
        dom.entryError.hidden = true;
        dom.manualEntryBtn.hidden = true;
        dom.timeInput.value = "";
        dom.penaltySelect.value = "";
        dom.inspectionNote.hidden = state.inspectionPenalty !== "+2";
        dom.inspectionNote.textContent = "观察 +2 已自动计入。只选其他判罚，再选 +2 即合计 +4。";
        dom.timeInput.focus();
    }

    function submitEntry(event) {
        event.preventDefault();
        if (state.phase !== "manual") return;
        const penalty = dom.penaltySelect.value;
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
        const highlights = competitionHighlights(attempts);
        list.replaceChildren();
        for (let index = 0; index < COMPETITION_ATTEMPTS; index += 1) {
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
                const text = formatCompetitionAttempt(attempt);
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
        dom.resultTitle.textContent = count >= COMPETITION_ATTEMPTS
            ? "本轮成绩"
            : `第 ${count} 次成绩`;
        renderAttemptList(dom.resultList, state.attempts);
        const average = calcCompetitionAverage(state.attempts);
        if (count < COMPETITION_ATTEMPTS) {
            dom.averageValue.textContent = `还需 ${COMPETITION_ATTEMPTS - count} 次`;
        } else {
            dom.averageValue.textContent = average === null ? "DNF" : formatCompetitionTime(average);
        }
        dom.resultNote.textContent = state.mode === MODE_ONLINE
            ? "线上计时成绩与观察罚时已自动记录，不可修改。"
            : "线下成绩与判罚已记录。";
        dom.nextBtn.textContent = count >= COMPETITION_ATTEMPTS ? "完成本轮" : "下一打乱";
    }

    const enqueueRound = createRoundSaver(renderHistory);

    function saveRound() {
        const attempts = state.attempts.map((attempt) => ({
            time: attempt.time,
            penalty: attempt.penalty,
        }));
        enqueueRound({ date: new Date().toLocaleString(), mode: state.mode, attempts });
    }

    function recordAttempt(attempt) {
        if (state.phase === "result" || state.phase === "finished") return;
        clearTimers();
        state.pressing = false;
        state.holdPhase = "idle";
        state.attempts.push({
            time: Math.max(0, Math.round(Number(attempt.time) || 0)),
            penalty: attempt.penalty,
        });
        state.phase = "result";
        if (state.attempts.length >= COMPETITION_ATTEMPTS) saveRound();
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
        const average = calcCompetitionAverage(state.attempts);
        dom.finalAverage.textContent = average === null ? "DNF" : formatCompetitionTime(average);
        dom.finalMeta.textContent = `${MODE_LABELS[state.mode]} · 三阶 5 次平均`;
        renderAttemptList(dom.finalList, state.attempts);
    }

    function advanceAfterResult() {
        if (!isResultOpen()) return;
        closeResult();
        if (state.attempts.length >= COMPETITION_ATTEMPTS) {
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
        setClockPhase();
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
        setClockPhase("ready");
        dom.clock.textContent = "0.00";
        dom.timerHint.textContent = "别松手，变绿后松开开始。";
        state.holdTimer = setTimeout(() => {
            state.holdTimer = null;
            if (state.phase === "inspect" && state.pressing && state.holdPhase === "ready") {
                state.holdPhase = "go";
                setClockPhase("go");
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
        dom.timerHint.textContent = "观察中：长按计时区或空格，变绿后松开开始。";
    }

    function onTimerPointerDown(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (state.phase === "running") {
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
        if (!state.mode) return;
        const token = ++state.roundToken;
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
        dom.attemptTag.textContent = `第 1 / ${COMPETITION_ATTEMPTS} 次`;
        dom.scrambleText.textContent = "正在生成 5 条打乱…";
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
        setClockPhase();
        dom.clock.textContent = "0.00";
        dom.timerHint.textContent = "打乱生成中…";

        try {
            const result = await generateCompetitionScrambles((progress) => {
                if (token !== state.roundToken) return;
                if (progress.phase === "init" && Number.isFinite(progress.percent)) {
                    dom.scrambleText.textContent = `打乱引擎初始化 ${Math.round(progress.percent)}%`;
                } else if (progress.phase === "solve" && progress.current) {
                    dom.scrambleText.textContent = `正在生成打乱 ${Math.min(progress.current, COMPETITION_ATTEMPTS)}/${COMPETITION_ATTEMPTS}`;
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
            dom.timerHint.textContent = "本地三阶打乱和 cubing.js 都不可用。";
            dom.scrambleDoneBtn.hidden = true;
            dom.retryBtn.hidden = false;
        }
    }

    async function renderHistory() {
        let raw;
        try {
            raw = useDatabase ? (await updateArrays([HISTORY_KEY]))[HISTORY_KEY] : safeLS.get(HISTORY_KEY, null);
        } catch { raw = null; }
        if (!raw) {
            dom.historyList.textContent = "比赛历史读取失败，请检查浏览器存储。";
            return;
        }
        const rounds = normalizeCompetitionHistory(raw);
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
            const highlights = competitionHighlights(round.attempts);
            round.attempts.forEach((attempt, index) => {
                const span = document.createElement("span");
                const text = formatCompetitionAttempt(attempt);
                const parentheses = index === highlights.bestIndex || index === highlights.worstIndex;
                span.textContent = parentheses ? `(${text})` : text;
                if (attempt.penalty === "DNF") span.classList.add("dnf");
                times.appendChild(span);
            });

            const average = document.createElement("span");
            average.className = "competition-history-average";
            average.textContent = `ao5 ${round.average === null ? "DNF" : formatCompetitionTime(round.average)}`;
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
        renderHistory();
    }

    /** 弹确认前暂停观察 / 计时，取消时把墙钟间隙补回起点，避免误 +2 / DNF。 */
    function pauseTimingForConfirm() {
        const phase = state.phase;
        if (phase !== "inspect" && phase !== "running") return null;

        const pausedAt = performance.now();
        const holdPhase = state.holdPhase;
        const pressing = state.pressing;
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

        return () => {
            const delta = performance.now() - pausedAt;
            if (phase === "inspect" && state.phase === "inspect") {
                state.obsAt += delta;
                state.obsTimer = setInterval(updateInspection, 100);
                if (pressing && holdPhase === "ready" && state.pressing && state.holdPhase === "ready") {
                    state.holdTimer = setTimeout(() => {
                        state.holdTimer = null;
                        if (state.phase === "inspect" && state.pressing && state.holdPhase === "ready") {
                            state.holdPhase = "go";
                            setClockPhase("go");
                            dom.timerHint.textContent = "松开开始计时。";
                        }
                    }, HOLD_MS);
                }
                if (!state.pressing) paintInspectionClock();
                return;
            }
            if (phase === "running" && state.phase === "running") {
                state.runningAt += delta;
                const loop = () => {
                    if (state.phase !== "running") return;
                    dom.clock.textContent = ((performance.now() - state.runningAt) / 1000).toFixed(2);
                    state.raf = requestAnimationFrame(loop);
                };
                loop();
            }
        };
    }

    function exitRound() {
        if (state.phase === "setup") return;
        if (!confirmLeaveWhen(
            () => isCompetitionRoundActive(state.phase),
            EXIT_CONFIRM_MESSAGE,
            { onConfirmStart: pauseTimingForConfirm },
        )) {
            return;
        }
        showSetup();
    }

    registerLeaveGuard(() => isCompetitionRoundActive(state.phase), {
        onConfirmStart: pauseTimingForConfirm,
    });
    installLeaveShell({ message: EXIT_CONFIRM_MESSAGE });

    dom.modeButtons.forEach((button) => {
        button.addEventListener("click", () => selectMode(button.dataset.competitionMode));
    });
    dom.startBtn.addEventListener("click", startRound);
    dom.checkBtn.addEventListener("click", toggleScrambleView);
    dom.scrambleDoneBtn.addEventListener("click", (event) => {
        event.currentTarget.blur();
        startInspection();
    });
    dom.endInspectionBtn.addEventListener("click", (event) => {
        event.currentTarget.blur();
        endOfflineInspection();
    });
    dom.manualEntryBtn.addEventListener("click", (event) => {
        event.currentTarget.blur();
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

    renderHistory();
    preloadCompetitionScrambler().then((ready) => {
        if (!dom.engineHint) return;
        dom.engineHint.textContent = ready
            ? "三阶打乱引擎已就绪"
            : "打乱引擎预热失败，开始时会重试";
    });
}
