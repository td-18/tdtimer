// 计时状态机：idle → readyCount(0.48s) → ready → running；支持 15s 观察
import { isFormControl, state } from "./state.js";
import { addRecord, recordsKey } from "./records.js";
import { effectiveTimeMs, HOLD_MS, OBSERVE_MS, OBSERVE_DNF_MS } from "./stats.js";
import { loadTimerPrefs } from "./timerPrefs.js";

let audioCtx = null;
function beep(freq, ms) {
    if (!loadTimerPrefs().sound) return;
    try {
        audioCtx ??= new AudioContext();
        const play = () => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.frequency.value = freq;
            gain.gain.value = 0.05;
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + ms / 1000);
        };
        if (audioCtx.state === "suspended") {
            audioCtx.resume().then(play).catch(() => {});
            return;
        }
        play();
    } catch { /* 无音频设备时忽略 */ }
}

export function initTimer(options = {}) {
    const onStart = typeof options.onStart === "function" ? options.onStart : null;
    const onStop = typeof options.onStop === "function" ? options.onStop : null;
    const tDom = document.getElementById("timeDisplay");
    let tState = "idle";
    let startAt = 0;
    let raf = null;
    let readyTimer = null;
    let obsTimer = null;
    let beepTimers = [];
    let obsAt = 0;
    let over = false;
    let pressAt = 0;
    let wasIdle = false;
    let pressing = null;
    let attempt = null;
    let beeped8 = false;
    let beeped12 = false;
    function lockAttempt() {
        if (attempt) return;
        const controls = document.querySelectorAll("#newScrambleBtn, #puzzleMainBtn, #btnStartTrain, #btnStopTrain, #btnExitTrain, #observeCheckbox");
        attempt = { key: recordsKey(), scramble: state.scramble, controls: [...controls].filter(el => !el.disabled) };
        for (const control of attempt.controls) control.disabled = true;
        const puzzleList = document.getElementById("puzzleDropdownList");
        if (puzzleList) puzzleList.dataset.locked = "true";
    }
    function unlockAttempt() {
        if (!attempt) return;
        for (const control of attempt.controls) control.disabled = false;
        const puzzleList = document.getElementById("puzzleDropdownList");
        if (puzzleList) delete puzzleList.dataset.locked;
        attempt = null;
    }

    function clearTimers() {
        if (raf) { cancelAnimationFrame(raf); raf = null; }
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        if (obsTimer) { clearInterval(obsTimer); obsTimer = null; }
        for (const timer of beepTimers) clearTimeout(timer);
        beepTimers = [];
    }

    // 8 s / 12 s 蜂鸣按剩余时间定点触发，不依赖 100 ms 轮询；倒计时与罚时判定仍走轮询。
    function armObservationBeeps() {
        for (const timer of beepTimers) clearTimeout(timer);
        beepTimers = [];
        const elapsed = performance.now() - obsAt;
        if (!beeped8) {
            beepTimers.push(setTimeout(() => {
                if (beeped8) return;
                beeped8 = true;
                beep(660, 90);
            }, Math.max(0, 8000 - elapsed)));
        }
        if (!beeped12) {
            beepTimers.push(setTimeout(() => {
                if (beeped12) return;
                beeped12 = true;
                beep(520, 120);
            }, Math.max(0, 12000 - elapsed)));
        }
    }

    function reset() {
        clearTimers();
        unlockAttempt();
        pressing = null;
        tState = "idle";
        over = false;
        tDom.className = "";
        tDom.textContent = "0.00";
    }

    function startTimer() {
        lockAttempt();
        clearTimers();
        startAt = performance.now();
        tState = "running";
        if (onStart) onStart();
        tDom.className = "";
        const loop = () => {
            if (tState !== "running") return;
            tDom.textContent = loadTimerPrefs().hideRunningTime
                ? "计时中"
                : ((performance.now() - startAt) / 1000).toFixed(2);
            raf = requestAnimationFrame(loop);
        };
        loop();
    }

    function stopTimer() {
        if (tState !== "running") {
            reset();
            return;
        }
        const time = performance.now() - startAt;
        const penalty = over ? "+2" : "";
        tDom.textContent = (effectiveTimeMs(time, penalty) / 1000).toFixed(2);
        addRecord(time, attempt.scramble, penalty, attempt.key);
        unlockAttempt();
        tState = "idle";
        over = false;
        clearTimers();
        tDom.className = "";
        if (onStop) onStop();
    }

    function updateObservation() {
        const elapsed = performance.now() - obsAt;
        if (elapsed >= OBSERVE_DNF_MS) {
            addRecord(0, attempt.scramble, "DNF", attempt.key);
            reset();
            tDom.className = "observe";
            tDom.textContent = "DNF";
            if (onStop) onStop();
            return false;
        }
        over = elapsed >= OBSERVE_MS;
        // 轮询兜底：页面降速时定点蜂鸣可能被推迟，这里按同一标记补一次。
        if (elapsed >= 8000 && !beeped8) {
            beeped8 = true;
            beep(660, 90);
        }
        if (elapsed >= 12000 && !beeped12) {
            beeped12 = true;
            beep(520, 120);
        }
        if (tState === "observe") {
            tDom.textContent = over ? "+2" : String(Math.ceil((OBSERVE_MS - elapsed) / 1000));
        }
        return true;
    }

    function startObserve() {
        clearTimers();
        tState = "observe";
        obsAt = performance.now();
        over = false;
        beeped8 = false;
        beeped12 = false;
        tDom.className = "observe";
        tDom.textContent = "15";
        obsTimer = setInterval(updateObservation, 100);
        armObservationBeeps();
    }

    function press() {
        if (tState === "running") {
            stopTimer();
            return;
        }
        if (tState === "readyCount" || tState === "ready") return;
        if (tState === "idle" || tState === "observe") {
            lockAttempt();
            pressAt = performance.now();
            tState = "readyCount";
            tDom.className = "ready";
            if (wasIdle) tDom.textContent = "0.00";
            readyTimer = setTimeout(() => {
                if (tState === "readyCount") {
                    tState = "ready";
                    tDom.className = "go";
                    beep(880, 70);
                }
            }, HOLD_MS);
        }
    }

    function release() {
        const held = performance.now() - pressAt;
        clearTimeout(readyTimer);
        readyTimer = null;

        if (tState === "ready") {
            if (!obsTimer || updateObservation()) startTimer();
        } else if (tState === "readyCount") {
            if (held < HOLD_MS && wasIdle && state.observe) {
                startObserve();
            } else if (obsTimer) {
                resumeObservation();
            } else {
                reset();
            }
        }
    }

    function resumeObservation() {
        tState = "observe";
        tDom.className = "observe";
        if (!updateObservation()) return;
        if (!obsTimer) obsTimer = setInterval(updateObservation, 100);
    }

    function cancelPress() {
        if (pressing === null) return;
        pressing = null;
        clearTimeout(readyTimer);
        if (obsTimer) resumeObservation();
        else if (tState !== "running") reset();
    }

    // 外部设备（蓝牙计时器）控制：只影响状态机，不改键盘 / 触控路径
    function externalArm() {
        if (tState === "running") return;
        clearTimers();
        tState = "ready";
        over = false;
        tDom.className = "go";
        tDom.textContent = "0.00";
        beep(880, 70);
    }

    function externalStart() {
        if (tState === "running") return;
        startTimer();
    }

    function externalStop() {
        if (tState !== "running") return;
        stopTimer();
    }

    function externalCancelReady() {
        if (tState !== "ready" && tState !== "readyCount") return;
        clearTimers();
        unlockAttempt();
        tState = "idle";
        tDom.className = "";
    }

    function externalReset() {
        if (tState === "running") return;
        reset();
    }

    // 左侧面板、仪表盘下方历史 / 统计、3D 魔方、弹窗、按钮都不触发计时
    function isInteractive(target) {
        if (!target || typeof target.closest !== "function") return false;
        return target.closest("header") ||
            target.closest("button") ||
            target.closest("input") ||
            target.closest("label") ||
            target.closest(".trainerPanel") ||
            target.closest("#dualZbllTraining") ||
            target.closest("#puzzleDropdownList") ||
            target.closest(".puzzleOption") ||
            target.closest("#detailModal") ||
            target.closest("#settingsModal") ||
            target.closest("#manualRecordModal") ||
            target.closest(".left-col") ||
            target.closest(".tdb-panels") ||
            target.closest("#historyPanel") ||
            target.closest("#statPanel") ||
            target.closest("#formula") ||
            target.closest("#bluetoothModal") ||
            target.closest("#trainBar") ||
            target.closest("#scrambleViewer");
    }

    // 双面 ZBLL 面板有自己的空格停表，主页计时器不要抢。
    function isDualPanelOpen() {
        const panel = document.getElementById("dualZbllTraining");
        return !!(panel && !panel.hidden);
    }

    function down(source, target) {
        if (pressing !== null || (source !== "Space" && isInteractive(target)) || (tState === "idle" && !state.scramble)) return;
        if (document.querySelector("#detailModal.show, #settingsModal.show, #bluetoothModal.show, #manualRecordModal.show")) return;
        pressing = source;
        wasIdle = tState === "idle";
        press();
    }

    function up(source) {
        if (pressing !== source) return;
        pressing = null;
        if (tState !== "running") release();
    }

    document.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        down(e.pointerId, e.target);
    });
    document.addEventListener("pointerup", (e) => up(e.pointerId));
    document.addEventListener("pointercancel", (e) => {
        if (pressing === e.pointerId) cancelPress();
    });
    window.addEventListener("blur", cancelPress);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) cancelPress();
        else if (obsTimer) updateObservation();
    });
    document.addEventListener("contextmenu", (e) => {
        if (isInteractive(e.target)) return;
        e.preventDefault();
    });
    document.addEventListener("keydown", (e) => {
        if (e.code !== "Space") return;
        if (e.defaultPrevented || e.target.closest?.("#retryRecords")) return;
        if (isFormControl(e.target)) return;
        if (isDualPanelOpen()) return;
        e.preventDefault();
        if (e.repeat) return;
        down("Space", e.target);
    });
    document.addEventListener("keyup", (e) => {
        if (e.code !== "Space") return;
        if (pressing !== "Space") return;
        e.preventDefault();
        up("Space");
    });

    /** 离开确认弹窗前暂停；取消时补回墙钟间隙，避免观察误判或成绩偏长。 */
    function pauseForLeaveConfirm() {
        if (tState !== "running" && tState !== "observe"
            && tState !== "ready" && tState !== "readyCount") {
            return null;
        }
        const pausedAt = performance.now();
        const savedState = tState;
        const remainingReady = readyTimer && (savedState === "readyCount")
            ? Math.max(0, HOLD_MS - (pausedAt - pressAt))
            : 0;
        clearTimers();

        return () => {
            const delta = performance.now() - pausedAt;
            if (savedState === "running" && tState === "running") {
                startAt += delta;
                const loop = () => {
                    if (tState !== "running") return;
                    tDom.textContent = loadTimerPrefs().hideRunningTime
                        ? "计时中"
                        : ((performance.now() - startAt) / 1000).toFixed(2);
                    raf = requestAnimationFrame(loop);
                };
                loop();
                return;
            }
            if (savedState === "observe" && tState === "observe") {
                obsAt += delta;
                if (!updateObservation()) return;
                if (!obsTimer) obsTimer = setInterval(updateObservation, 100);
                armObservationBeeps();
                return;
            }
            if ((savedState === "ready" || savedState === "readyCount")
                && (tState === "ready" || tState === "readyCount")) {
                pressAt += delta;
                if (savedState === "readyCount" && tState === "readyCount") {
                    readyTimer = setTimeout(() => {
                        if (tState === "readyCount") {
                            tState = "ready";
                            tDom.className = "go";
                        }
                    }, remainingReady);
                }
            }
        };
    }

    return {
        isRunning: () => tState === "running",
        pauseForLeaveConfirm,
        external: {
            arm: externalArm,
            start: externalStart,
            stop: externalStop,
            cancelReady: externalCancelReady,
            reset: externalReset,
        },
    };
}
