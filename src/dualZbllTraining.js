// 双面 ZBLL 专项训练：一把打乱同时装进顶层与底层各一个 ZBLL case。
//
// 原理：ZBLL 公式的净效果只动最后一层，所以两条不同 case 的净效果互不干扰。
// 顶层直接采用编码表的 case 状态；底层用共轭 x2 inv(alg) x2 安装——净效果把
// 底层 8 块摆成该 case 的倒置像，顶层与中层净还原。因此：
//   - 中层 4 条棱恒为还原态；
//   - 顶层不含底面色、底层不含顶面色（上下层各自只装自己的块）；
//   - 打乱公式 = inv(顶层公式) x2 inv(底层公式) x2，应用结果与逐贴纸合成完全一致。
// 调度用洗牌队列：抽完一轮再重洗，配合 localStorage 记录已练集合，尽量不重复。

import { applyAlgToFacelets, cubeNetSVG, cubeThumbSVG, SOLVED_FACELETS } from "./cubeThumb.js";
import { invertAlg } from "./algInverse.js";
import { settleWithin } from "./loadGuard.js";
import { safeLS } from "./storage.js";

// 54 贴纸（u r f d l b）中属于 U / D / E 层的位置。
// 侧面上排属于 U 层，下排属于 D 层，中排是 E 层。
export const U_LAYER_POS = [
    0, 1, 2, 3, 4, 5, 6, 7, 8,
    9, 10, 11,
    18, 19, 20,
    45, 46, 47,
    36, 37, 38,
];
export const E_LAYER_POS = [12, 13, 14, 21, 22, 23, 39, 40, 41, 48, 49, 50];
export const D_LAYER_POS = [
    27, 28, 29, 30, 31, 32, 33, 34, 35,
    15, 16, 17,
    24, 25, 26,
    42, 43, 44,
    51, 52, 53,
];

// 双面 ZBLL 使用的 localStorage key（全部为新增，不触碰旧 key）。
export const DUAL_ZBLL_KEYS = {
    seen: "td_dualzbll_seen",
    queue: "td_dualzbll_queue",
    count: "td_dualzbll_count",
    times: "td_dualzbll_times",
    scope: "td_dualzbll_scope",
    timing: "td_dualzbll_timing",
};

// 编码表 7 个大类（cls 字段的真实取值）。
export const DUAL_ZBLL_CLASSES = ["H", "Pi", "U", "T", "L", "S", "AS"];

// 计时模式：按单条公式（顶层 / 底层各一条计时槽）或按整条打乱。
export const TIMING_FORMULA = "formula";
export const TIMING_SCRAMBLE = "scramble";
export const TIMING_MODES = [TIMING_FORMULA, TIMING_SCRAMBLE];
export const TIMING_LABELS = {
    [TIMING_FORMULA]: "按单条公式",
    [TIMING_SCRAMBLE]: "按整条打乱",
};
export const TIMING_SLOT_LABELS = {
    top: "顶层公式",
    bottom: "底层公式",
    all: "整条打乱",
};

function safeRandom(random) {
    const value = Number(random());
    return Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
}

export function shuffleNames(names, random = Math.random) {
    const out = names.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(safeRandom(random) * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// 按大类过滤编码表条目。classes 为空时视为全选。
export function buildCasePool(db, classes = []) {
    const cases = (db && Array.isArray(db.cases)) ? db.cases : [];
    if (!Array.isArray(classes) || !classes.length) return cases.slice();
    const wanted = new Set(classes);
    return cases.filter((item) => wanted.has(item.cls));
}

// 整体转体补偿：有些公式自带 x/y/E 等整体旋转，执行后朝向会歪。
// 搜一条最短的转体序列把「u 中心在顶、f 中心在前」恢复（转体群 24 朝向可达）。
function orientationSuffix(facelets) {
    if (facelets[4] === "u" && facelets[22] === "f") return "";
    const queue = [{ seq: "", cur: facelets }];
    const seen = new Set([facelets]);
    while (queue.length) {
        const item = queue.shift();
        for (const move of ["x", "x'", "y", "y'"]) {
            const seq = item.seq ? item.seq + " " + move : move;
            const cur = applyAlgToFacelets(move, item.cur);
            if (cur[4] === "u" && cur[22] === "f") return seq;
            if (seen.has(cur)) continue;
            seen.add(cur);
            queue.push({ seq, cur });
        }
    }
    return "";
}

// 安装一段打乱并转正朝向，返回最终状态与需要补进打乱公式的转体尾巴。
function installWithOrientation(facelets) {
    const suffix = orientationSuffix(facelets);
    const finalFacelets = suffix ? applyAlgToFacelets(suffix, facelets) : facelets;
    return { facelets: finalFacelets, suffix };
}

// 顶层安装净效果：标准朝向 + 该 case（某 AUF 方向）+ 其余层还原。
export function topInstallFacelets(alg) {
    return installWithOrientation(applyAlgToFacelets(invertAlg(alg), SOLVED_FACELETS)).facelets;
}

// 底层安装净效果：标准朝向 + U/E 层还原 + 底层 8 块摆成该 case 的倒置像。
export function bottomInstallFacelets(alg) {
    const fd = applyAlgToFacelets("x2 " + invertAlg(alg) + " x2", SOLVED_FACELETS);
    return installWithOrientation(fd).facelets;
}

// 逐贴纸合成：U 层取顶层安装态，D 层取底层安装态，E 层保持还原。
export function mergeDualState(topState, bottomState) {
    const out = SOLVED_FACELETS.split("");
    U_LAYER_POS.forEach((index) => { out[index] = topState[index]; });
    D_LAYER_POS.forEach((index) => { out[index] = bottomState[index]; });
    return out.join("");
}

// 一把双面题：打乱公式 + 合成状态 + 两层安装态。
// 打乱公式逐段带转正尾巴，测试断言「公式应用结果 == 逐贴纸合成」。
export function buildDualZbllScramble(caseA, caseB) {
    const top = installWithOrientation(applyAlgToFacelets(invertAlg(caseA.alg), SOLVED_FACELETS));
    const bottom = installWithOrientation(
        applyAlgToFacelets("x2 " + invertAlg(caseB.alg) + " x2", SOLVED_FACELETS)
    );
    const topState = top.facelets;
    const bottomState = bottom.facelets;
    const bottomView = applyAlgToFacelets("x2", bottomState);
    const scramble = [
        invertAlg(caseA.alg),
        top.suffix,
        "x2",
        invertAlg(caseB.alg),
        "x2",
        bottom.suffix,
    ].filter(Boolean).join(" ");
    const combinedState = mergeDualState(topState, bottomState);
    return { scramble, combinedState, topState, bottomState, bottomView };
}

// 三层约束检查（测试与自检共用）。
export function checkDualState(facelets) {
    const fd = String(facelets || "");
    return {
        uNoBottomColor: U_LAYER_POS.every((index) => fd[index] !== "d"),
        dNoTopColor: D_LAYER_POS.every((index) => fd[index] !== "u"),
        eSolved: E_LAYER_POS.every((index) => fd[index] === SOLVED_FACELETS[index]),
    };
}

// 调度：从洗牌队列抽两把不同的 case（顶 / 底各一）。
// 队列空了就整池重洗；同把内顶层与底层不取同名 case。
export function scheduleDualPick(queue, poolNames, random = Math.random) {
    if (!Array.isArray(poolNames) || !poolNames.length) {
        throw new Error("双面 ZBLL 题库为空");
    }
    let rest = Array.isArray(queue) ? queue.filter((name) => poolNames.includes(name)) : [];
    if (!rest.length) rest = shuffleNames(poolNames, random);
    const top = rest.shift();
    if (poolNames.length === 1) {
        return { top, bottom: top, queue: rest };
    }
    let bottomPool = rest.filter((name) => name !== top);
    if (!bottomPool.length) {
        bottomPool = shuffleNames(poolNames.filter((name) => name !== top), random);
    }
    const bottom = bottomPool[0];
    return {
        top,
        bottom,
        queue: rest.filter((name) => name !== bottom),
    };
}

// 所选范围内还没出过题的 case。
export function missingCases(pool, seen = {}) {
    return pool.filter((item) => !seen[item.name]);
}

// seen 映射与 localStorage 数组协议的互转：safeLS 只承载数组（见 storage 守卫）。
export function seenToList(seen = {}) {
    return Object.entries(seen).map(([name, count]) => [name, count]);
}

export function seenFromList(list = []) {
    const seen = {};
    (Array.isArray(list) ? list : []).forEach((row) => {
        if (Array.isArray(row) && row[0]) seen[row[0]] = Number(row[1]) || 0;
    });
    return seen;
}

// 计时显示：1 分钟内 "12.34"，超过后 "1:02.34"。
export function formatClock(ms) {
    const total = Math.max(0, Math.round(Number(ms) || 0));
    const hundredths = Math.floor((total % 1000) / 10);
    const seconds = Math.floor(total / 1000);
    const secText = String(seconds % 60).padStart(2, "0");
    if (seconds < 60) return `${seconds}.${String(hundredths).padStart(2, "0")}`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${secText}.${String(hundredths).padStart(2, "0")}`;
}

// 一条计时统计记录。
export function buildTimingRecord(ts, mode, slot, ms, caseA, caseB) {
    return {
        ts: Number(ts) || 0,
        mode,
        slot,
        ms: Math.max(0, Math.round(Number(ms) || 0)),
        top: caseA.pattern,
        bottom: caseB.pattern,
        topName: caseA.name,
        bottomName: caseB.name,
    };
}

// 动态加载 ZBLL 编码表：训练页首屏不背这 120KB，进板块才注入。
export function ensureZbllData(timeoutMs = 15000) {
    if (window.ZBLLCodeDB && Array.isArray(window.ZBLLCodeDB.cases)) {
        return Promise.resolve(window.ZBLLCodeDB);
    }
    return settleWithin(new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "data/zbll-codes.js";
        script.onload = () => {
            if (window.ZBLLCodeDB && Array.isArray(window.ZBLLCodeDB.cases)) {
                resolve(window.ZBLLCodeDB);
            } else {
                reject(new Error("ZBLL 编码表加载异常"));
            }
        };
        script.onerror = () => reject(new Error("ZBLL 编码表加载失败"));
        document.head.appendChild(script);
    }), timeoutMs, "ZBLL 编码表");
}

export function initDualZbllTrainingUI() {
    const modal = document.getElementById("specialTrainingModal");
    const openBtn = document.getElementById("btnSpecialTrain");
    const startBtn = document.getElementById("btnStartDualZbll");
    const panel = document.getElementById("dualZbllTraining");
    const exitBtn = document.getElementById("btnExitDualZbll");
    if (!modal || !startBtn || !panel || !exitBtn) return;

    const classButtons = Array.from(panel.querySelectorAll("[data-dual-cls]"));
    const scopeSummary = panel.querySelector("#dualScopeSummary");
    const progressSummary = panel.querySelector("#dualProgressSummary");
    const nextBtn = panel.querySelector("#btnDualNext");
    const poolHint = panel.querySelector("#dualPoolHint");
    const topThumb = panel.querySelector("#dualTopThumb");
    const topCaption = panel.querySelector("#dualTopCaption");
    const bottomThumb = panel.querySelector("#dualBottomThumb");
    const bottomCaption = panel.querySelector("#dualBottomCaption");
    const netThumb = panel.querySelector("#dualNetThumb");
    const netCaption = panel.querySelector("#dualNetCaption");
    const scrambleText = panel.querySelector("#dualScrambleText");
    const formulaModeBtn = panel.querySelector("[data-dual-timing='formula']");
    const scrambleModeBtn = panel.querySelector("[data-dual-timing='scramble']");
    const timerRows = {
        top: panel.querySelector("[data-dual-slot='top']"),
        bottom: panel.querySelector("[data-dual-slot='bottom']"),
        all: panel.querySelector("[data-dual-slot='all']"),
    };
    const timerClocks = {
        top: panel.querySelector("#dualClockTop"),
        bottom: panel.querySelector("#dualClockBottom"),
        all: panel.querySelector("#dualClockAll"),
    };
    const timerButtons = {
        top: panel.querySelector("#btnDualTimerTop"),
        bottom: panel.querySelector("#btnDualTimerBottom"),
        all: panel.querySelector("#btnDualTimerAll"),
    };
    const missingList = panel.querySelector("#dualMissingList");
    const missingSummary = panel.querySelector("#dualMissingSummary");
    const statsList = panel.querySelector("#dualStatsList");
    const clearStatsBtn = panel.querySelector("#btnDualClearStats");
    const stage = panel.querySelector(".dualStage");
    const notice = panel.querySelector("#dualNotice");

    const normalBlocks = [
        document.querySelector(".trainerPanel"),
        document.getElementById("trainBar"),
        document.querySelector(".timer-layout"),
    ].filter(Boolean);

    const state = {
        db: null,
        pool: [],
        current: null,
        scope: (() => {
            const saved = safeLS.get(DUAL_ZBLL_KEYS.scope)
                .filter((cls) => DUAL_ZBLL_CLASSES.includes(cls));
            return saved.length ? saved : DUAL_ZBLL_CLASSES.slice();
        })(),
        timing: (() => {
            const saved = safeLS.get(DUAL_ZBLL_KEYS.timing)[0];
            return TIMING_MODES.includes(saved) ? saved : TIMING_FORMULA;
        })(),
        queue: safeLS.get(DUAL_ZBLL_KEYS.queue),
        seen: seenFromList(safeLS.get(DUAL_ZBLL_KEYS.seen)),
        count: Number(safeLS.get(DUAL_ZBLL_KEYS.count)[0]) || 0,
        times: safeLS.get(DUAL_ZBLL_KEYS.times),
    };
    if (!Array.isArray(state.times)) state.times = [];

    let running = null;
    let ticker = null;

    const persistMeta = () => {
        safeLS.set(DUAL_ZBLL_KEYS.scope, state.scope);
        safeLS.set(DUAL_ZBLL_KEYS.timing, [state.timing]);
        safeLS.set(DUAL_ZBLL_KEYS.queue, state.queue);
        safeLS.set(DUAL_ZBLL_KEYS.seen, seenToList(state.seen));
        safeLS.set(DUAL_ZBLL_KEYS.count, [state.count]);
    };

    const refreshScope = () => {
        state.pool = state.db ? buildCasePool(state.db, state.scope) : [];
        state.queue = [];
        persistMeta();
    };

    const updateSummaries = () => {
        const practised = state.pool.filter((item) => state.seen[item.name]).length;
        if (scopeSummary) {
            scopeSummary.textContent = `范围 ${state.scope.length} / ${DUAL_ZBLL_CLASSES.length} 大类 · 题库 ${state.pool.length} case`;
        }
        if (progressSummary) {
            progressSummary.textContent = `已出 ${state.count} 把 · 本范围已练 ${practised} / ${state.pool.length}`;
        }
        if (poolHint) {
            poolHint.hidden = state.pool.length >= 2;
            poolHint.textContent = "所选范围至少需要 2 个 case 才能组成一把双面题";
        }
        if (nextBtn) nextBtn.disabled = state.pool.length < 2;
    };

    const renderMissing = () => {
        if (!missingList || !missingSummary) return;
        const rest = missingCases(state.pool, state.seen);
        missingSummary.textContent = rest.length
            ? `本范围还有 ${rest.length} 个 case 没出过题`
            : "本范围所有 case 都已出过题，队列重新洗牌继续练";
        missingList.replaceChildren();
        rest.forEach((item) => {
            const row = document.createElement("li");
            row.textContent = `${item.pattern} · ${item.name}`;
            missingList.appendChild(row);
        });
    };

    const renderStats = () => {
        if (!statsList) return;
        statsList.replaceChildren();
        if (!state.times.length) {
            const empty = document.createElement("li");
            empty.className = "dualStatsEmpty";
            empty.textContent = "还没有计时记录";
            statsList.appendChild(empty);
            return;
        }
        state.times.forEach((record) => {
            const row = document.createElement("li");
            const when = new Date(record.ts);
            const stamp = `${when.getMonth() + 1}-${String(when.getDate()).padStart(2, "0")} `
                + `${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;
            const slotText = record.mode === TIMING_FORMULA ? (TIMING_SLOT_LABELS[record.slot] || record.slot) : TIMING_SLOT_LABELS.all;
            row.textContent = `${stamp} · ${slotText} · ${formatClock(record.ms)} · ${record.top} × ${record.bottom}`;
            statsList.appendChild(row);
        });
    };

    const setClock = (slot, text) => {
        if (timerClocks[slot]) timerClocks[slot].textContent = text;
    };

    const stopTicker = () => {
        if (ticker) {
            clearInterval(ticker);
            ticker = null;
        }
    };

    const stopTimer = () => {
        if (!running) return;
        stopTicker();
        const { slot, start } = running;
        const ms = Date.now() - start;
        setClock(slot, formatClock(ms));
        const btn = timerButtons[slot];
        if (btn) btn.textContent = "开始";
        running = null;
        refreshTimerButtons();
        if (state.current && state.db) {
            const record = buildTimingRecord(Date.now(), state.timing, slot, ms, state.current.top, state.current.bottom);
            state.times.unshift(record);
            safeLS.set(DUAL_ZBLL_KEYS.times, state.times);
            renderStats();
        }
    };

    const startTimer = (slot) => {
        if (running || !state.current) return;
        running = { slot, start: Date.now() };
        if (timerButtons[slot]) timerButtons[slot].textContent = "停止";
        refreshTimerButtons();
        setClock(slot, formatClock(0));
        stopTicker();
        ticker = setInterval(() => {
            if (!running) return;
            setClock(slot, formatClock(Date.now() - running.start));
        }, 50);
    };

    const refreshTimerButtons = () => {
        const slots = state.timing === TIMING_FORMULA ? ["top", "bottom"] : ["all"];
        Object.keys(timerButtons).forEach((slot) => {
            const btn = timerButtons[slot];
            if (!btn) return;
            const visible = slots.includes(slot);
            const row = timerRows[slot];
            if (row) row.hidden = !visible;
            btn.disabled = !state.current || Boolean(running && running.slot !== slot);
        });
    };

    const toggleTimer = (slot) => {
        if (running && running.slot === slot) {
            stopTimer();
            return;
        }
        startTimer(slot);
    };

    const renderQuestion = () => {
        if (!state.db || state.pool.length < 2) return;
        if (running) stopTimer();
        const poolNames = state.pool.map((item) => item.name);
        const pick = scheduleDualPick(state.queue, poolNames);
        state.queue = pick.queue;
        const byName = new Map(state.pool.map((item) => [item.name, item]));
        const caseA = byName.get(pick.top);
        const caseB = byName.get(pick.bottom);
        state.count += 1;
        state.seen[caseA.name] = (state.seen[caseA.name] || 0) + 1;
        state.seen[caseB.name] = (state.seen[caseB.name] || 0) + 1;
        persistMeta();

        const built = buildDualZbllScramble(caseA, caseB);
        state.current = { top: caseA, bottom: caseB, ...built };

        if (topThumb) topThumb.innerHTML = cubeThumbSVG(built.topState, 150);
        if (bottomThumb) bottomThumb.innerHTML = cubeThumbSVG(built.bottomView, 150);
        if (netThumb) netThumb.innerHTML = cubeNetSVG(built.combinedState, 260);
        if (topCaption) topCaption.textContent = `顶层 ${caseA.pattern}（${caseA.name}）`;
        if (bottomCaption) bottomCaption.textContent = `底层 ${caseB.pattern}（${caseB.name}，翻面视角）`;
        if (netCaption) netCaption.textContent = "整把打乱状态（核对用）";
        if (scrambleText) scrambleText.textContent = built.scramble;
        if (notice) notice.textContent = "";
        if (stage) stage.hidden = false;

        Object.keys(timerClocks).forEach((slot) => setClock(slot, formatClock(0)));
        refreshTimerButtons();
        updateSummaries();
        renderMissing();
    };

    const setTimingMode = (mode) => {
        if (!TIMING_MODES.includes(mode)) return;
        if (running) stopTimer();
        state.timing = mode;
        safeLS.set(DUAL_ZBLL_KEYS.timing, [mode]);
        if (formulaModeBtn) formulaModeBtn.classList.toggle("active", mode === TIMING_FORMULA);
        if (scrambleModeBtn) scrambleModeBtn.classList.toggle("active", mode === TIMING_SCRAMBLE);
        refreshTimerButtons();
    };

    const setScopeFromButtons = () => {
        const selected = classButtons
            .filter((button) => button.classList.contains("active"))
            .map((button) => button.dataset.dualCls)
            .filter((cls) => DUAL_ZBLL_CLASSES.includes(cls));
        state.scope = selected.length ? selected : DUAL_ZBLL_CLASSES.slice();
        classButtons.forEach((button) => {
            const on = state.scope.includes(button.dataset.dualCls);
            button.classList.toggle("active", on);
            button.setAttribute("aria-pressed", String(on));
        });
        refreshScope();
        updateSummaries();
        renderMissing();
        if (state.pool.length >= 2) renderQuestion();
    };

    const closeModal = () => {
        modal.classList.remove("show");
        if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    };

    const showSpecial = () => {
        closeModal();
        normalBlocks.forEach((block) => { block.hidden = true; });
        panel.hidden = false;
        updateSummaries();
        renderMissing();
        renderStats();
        setTimingMode(state.timing);
        if (!state.db) {
            if (notice) notice.textContent = "正在加载 ZBLL 编码表…";
            ensureZbllData().then((db) => {
                state.db = db;
                refreshScope();
                if (notice) notice.textContent = "";
                updateSummaries();
                renderMissing();
                renderQuestion();
            }).catch((error) => {
                if (notice) notice.textContent = error.message || "ZBLL 编码表加载失败，请刷新重试";
            });
        }
    };

    const hideSpecial = () => {
        panel.hidden = true;
        normalBlocks.forEach((block) => { block.hidden = false; });
    };

    classButtons.forEach((button) => {
        const on = state.scope.includes(button.dataset.dualCls);
        button.classList.toggle("active", on);
        button.setAttribute("aria-pressed", String(on));
        button.addEventListener("click", setScopeFromButtons);
    });
    startBtn.addEventListener("click", showSpecial);
    exitBtn.addEventListener("click", hideSpecial);
    if (nextBtn) nextBtn.addEventListener("click", renderQuestion);
    if (formulaModeBtn) formulaModeBtn.addEventListener("click", () => setTimingMode(TIMING_FORMULA));
    if (scrambleModeBtn) scrambleModeBtn.addEventListener("click", () => setTimingMode(TIMING_SCRAMBLE));
    if (timerButtons.top) timerButtons.top.addEventListener("click", () => toggleTimer("top"));
    if (timerButtons.bottom) timerButtons.bottom.addEventListener("click", () => toggleTimer("bottom"));
    if (timerButtons.all) timerButtons.all.addEventListener("click", () => toggleTimer("all"));
    if (clearStatsBtn) {
        clearStatsBtn.addEventListener("click", () => {
            if (!state.times.length) return;
            if (!window.confirm("清空全部双面 ZBLL 计时记录？")) return;
            state.times = [];
            safeLS.set(DUAL_ZBLL_KEYS.times, state.times);
            renderStats();
        });
    }
    if (stage) stage.hidden = true;

    refreshTimerButtons();
}
