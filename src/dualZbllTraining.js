// 双面 ZBLL 专项训练：一把打乱同时装进顶层与底层各一个 ZBLL case。
//
// 原理：ZBLL 公式的净效果只动最后一层，所以两条不同 case 的净效果互不干扰。
// 顶层直接采用编码表的 case 状态；底层用共轭 x2 inv(alg) x2 安装——净效果把
// 底层 8 块摆成该 case 的倒置像，顶层与中层净还原。因此：
//   - 中层 4 条棱恒为还原态；
//   - 顶层不含底面色、底层不含顶面色（上下层各自只装自己的块）；
//   - 打乱公式 = inv(顶层公式) x2 inv(底层公式) x2，应用结果与逐贴纸合成完全一致。
// 调度用洗牌队列：抽完一轮再重洗，配合 localStorage 记录已练集合，尽量不重复；
// DNF 或明显偏慢的 case 会提高出题权重。

import { applyAlgToFacelets, cubeNetSVG, cubeThumbSVG, SOLVED_FACELETS } from "./cubeThumb.js";
import { invertAlg } from "./algInverse.js";
import { settleWithin } from "./loadGuard.js";
import { trainingSnapshot, saveWithRetry } from "./storage.js";
import { safeRandom, shuffle } from "./state.js";
import { HOLD_MS, effectiveTimeMs, PENALTY_DNF, PENALTY_PLUS2 } from "./stats.js";
import { confirmLeaveWhen, registerLeaveGuard } from "./leaveGuard.js";
import { loadAufAlgPrefs, loadAufCustomAlgs, resolveCaseAlg } from "./aufTraining.js";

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

// 计时模式：按单个状态（一把只练一个 case）/ 按整条打乱 / 不计时。
export const TIMING_FORMULA = "formula";
export const TIMING_SCRAMBLE = "scramble";
export const TIMING_NONE = "none";
export const TIMING_MODES = [TIMING_FORMULA, TIMING_SCRAMBLE, TIMING_NONE];

// 单条成绩的惩罚标记。
export const PENALTIES = ["", "p2", "dnf"];

export function shuffleNames(names, random = Math.random) {
    return shuffle(names, random);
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
// 打乱优先用求解器：把合成状态解回还原态，再取逆，保证只有 URFDLB 面转，
// 不出现宽动作、中层（M/S/E）和整体转体（x/y/z）。没有求解器时退回公式打乱。
export function buildDualZbllScramble(caseA, caseB, solver) {
    const top = installWithOrientation(applyAlgToFacelets(invertAlg(caseA.alg), SOLVED_FACELETS));
    const bottom = installWithOrientation(
        applyAlgToFacelets("x2 " + invertAlg(caseB.alg) + " x2", SOLVED_FACELETS)
    );
    const topState = top.facelets;
    const bottomState = bottom.facelets;
    const bottomView = applyAlgToFacelets("x2", bottomState);
    const combinedState = mergeDualState(topState, bottomState);
    const solved = scrambleFromState(combinedState, solver);
    const scramble = solved || [
        invertAlg(caseA.alg),
        top.suffix,
        "x2",
        invertAlg(caseB.alg),
        "x2",
        bottom.suffix,
    ].filter(Boolean).join(" ");
    return { scramble, combinedState, topState, bottomState, bottomView };
}

// 状态 → 解法 → 取逆。解法只用面转，输出因此也不会带宽动作或中层转。
export function scrambleFromState(state, solver) {
    if (!solver || typeof solver.solve !== "function") return "";
    const fd = String(state || "");
    if (fd.length !== 54) return "";
    const solution = String(solver.solve(fd.toUpperCase()) || "").replace(/\s+/g, " ").trim();
    if (!solution) return "";
    return invertAlg(solution).replace(/\s+/g, " ").trim();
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

// 出题权重：默认 1；出现过 DNF 加 3；最近一次比该 case 最佳慢 25% 以上再加 1。
// 「DNF 加权，慢的加一次」——只影响调度概率，不改训练规则与成绩。
export function caseWeight(records = []) {
    const list = Array.isArray(records) ? records : [];
    let weight = 1;
    if (list.some((record) => record && record.penalty === "dnf")) weight += 3;
    const latest = list[0];
    const valid = list.filter((record) => record && record.penalty !== "dnf");
    if (latest && latest.penalty !== "dnf" && valid.length > 1) {
        const best = Math.min(...valid.map(effectiveMs));
        if (best > 0 && effectiveMs(latest) > best * 1.25) weight += 1;
    }
    return weight;
}

// 按 case 汇总出题权重，只返回需要加权的 case。
export function buildWeights(records = []) {
    const byName = new Map();
    (Array.isArray(records) ? records : []).forEach((record) => {
        if (!record || !record.name) return;
        if (!byName.has(record.name)) byName.set(record.name, []);
        byName.get(record.name).push(record);
    });
    const weights = {};
    byName.forEach((list, name) => {
        const weight = caseWeight(list);
        if (weight > 1) weights[name] = weight;
    });
    return weights;
}

function weightOf(weights, name) {
    const value = Number(weights && weights[name]);
    return Number.isFinite(value) && value > 0 ? value : 1;
}

// 按权重不放回抽一个名字。
function pickWeighted(names, weights, random) {
    if (!names.length) return undefined;
    let total = 0;
    for (const name of names) total += weightOf(weights, name);
    let point = safeRandom(random) * total;
    let fallback = names[names.length - 1];
    for (const name of names) {
        fallback = name;
        point -= weightOf(weights, name);
        if (point < 0) return name;
    }
    return fallback;
}

// 调度：从洗牌队列抽两把不同的 case（顶 / 底各一）。
// 队列空了就整池重洗；同把内顶层与底层不取同名 case。
// weights 只影响抽取顺序，不改变「抽完一轮再重洗」的覆盖性质。
export function scheduleDualPick(queue, poolNames, random = Math.random, weights = {}) {
    if (!Array.isArray(poolNames) || !poolNames.length) {
        throw new Error("双面 ZBLL 题库为空");
    }
    let rest = Array.isArray(queue) ? queue.filter((name) => poolNames.includes(name)) : [];
    if (!rest.length) rest = shuffleNames(poolNames, random);
    const top = pickWeighted(rest, weights, random);
    const restAfterTop = rest.filter((name) => name !== top);
    if (poolNames.length === 1) {
        return { top, bottom: top, queue: [] };
    }
    let bottomPool = restAfterTop;
    if (!bottomPool.length) {
        bottomPool = shuffleNames(poolNames.filter((name) => name !== top), random);
    }
    const bottom = pickWeighted(bottomPool, weights, random);
    return {
        top,
        bottom,
        queue: restAfterTop.filter((name) => name !== bottom),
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

// 一条成绩只归属一个 case——练公式时没人关心它出现在顶层还是底层。
export function buildCaseRecord(ts, mode, ms, item, penalty = "") {
    return {
        ts: Number(ts) || 0,
        mode,
        name: item.name,
        pattern: item.pattern,
        ms: Math.max(0, Math.round(Number(ms) || 0)),
        penalty: normalizePenalty(penalty),
    };
}

export function normalizePenalty(value) {
    return PENALTIES.includes(value) ? value : "";
}

// 惩罚后的有效时间：+2 加两秒；DNF 记为 Infinity（不参与最佳）。
export function effectiveMs(record) {
    if (!record) return 0;
    const ms = Math.max(0, Math.round(Number(record.ms) || 0));
    const penalty = record.penalty === "dnf"
        ? PENALTY_DNF
        : (record.penalty === "p2" ? PENALTY_PLUS2 : "");
    const value = effectiveTimeMs(ms, penalty);
    return value === null ? 0 : value;
}

// 成绩展示文案：DNF 直接写 DNF，+2 展示加罚后的时间。
export function formatRecordMs(record) {
    if (!record) return formatClock(0);
    const value = effectiveMs(record);
    return Number.isFinite(value) ? formatClock(value) : "DNF";
}

// 旧结构（slot / top / bottom）→ 新结构：一条成绩一个 case。
// formula 记录归属被计时的那个 case；scramble 记录同时计入顶、底两个 case。
export function normalizeRecords(list = []) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach((raw) => {
        if (!raw || typeof raw !== "object") return;
        if (raw.name && raw.pattern !== undefined) {
            out.push({
                ts: Number(raw.ts) || 0,
                mode: TIMING_MODES.includes(raw.mode) ? raw.mode : TIMING_FORMULA,
                name: String(raw.name),
                pattern: String(raw.pattern),
                ms: Math.max(0, Math.round(Number(raw.ms) || 0)),
                penalty: normalizePenalty(raw.penalty),
            });
            return;
        }
        const ms = Math.max(0, Math.round(Number(raw.ms) || 0));
        const ts = Number(raw.ts) || 0;
        const penalty = normalizePenalty(raw.penalty);
        if (raw.mode === TIMING_SCRAMBLE) {
            if (raw.topName) out.push({ ts, mode: TIMING_SCRAMBLE, name: raw.topName, pattern: raw.top, ms, penalty });
            if (raw.bottomName) out.push({ ts, mode: TIMING_SCRAMBLE, name: raw.bottomName, pattern: raw.bottom, ms, penalty });
            return;
        }
        const name = raw.slot === "bottom" ? raw.bottomName : raw.topName;
        const pattern = raw.slot === "bottom" ? raw.bottom : raw.top;
        if (name) out.push({ ts, mode: TIMING_FORMULA, name, pattern, ms, penalty });
    });
    return out;
}

// 按 case 分组：每组给出次数、最佳、最近一次与 DNF 数。
export function groupRecordsByCase(records = []) {
    const groups = [];
    const index = new Map();
    (Array.isArray(records) ? records : []).forEach((record) => {
        if (!record || !record.name) return;
        let group = index.get(record.name);
        if (!group) {
            group = { name: record.name, pattern: record.pattern || "", records: [] };
            index.set(record.name, group);
            groups.push(group);
        }
        group.records.push(record);
    });
    groups.forEach((group) => {
        const valid = group.records.filter((record) => record.penalty !== "dnf");
        group.count = group.records.length;
        group.dnfCount = group.count - valid.length;
        group.best = valid.length ? Math.min(...valid.map(effectiveMs)) : null;
        group.latest = group.records[0] || null;
    });
    return groups;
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

// 动态加载 min2phase 求解器（cstimer 同款）：只用来把状态解回还原态。
export function ensureMin2Phase(timeoutMs = 15000) {
    const ready = () => window.min2phase && typeof window.min2phase.solve === "function";
    if (ready()) return Promise.resolve(window.min2phase);
    return settleWithin(new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "vendor/cstimer-scramble/lib/min2phase.js";
        script.onload = () => {
            if (ready()) resolve(window.min2phase);
            else reject(new Error("打乱求解器加载异常"));
        };
        script.onerror = () => reject(new Error("打乱求解器加载失败"));
        document.head.appendChild(script);
    }), timeoutMs, "打乱求解器");
}

export async function initDualZbllTrainingUI() {
    const modal = document.getElementById("specialTrainingModal");
    const openBtn = document.getElementById("btnSpecialTrain");
    const startBtn = document.getElementById("btnStartDualZbll");
    const panel = document.getElementById("dualZbllTraining");
    const exitBtn = document.getElementById("btnExitDualZbll");
    if (!modal || !startBtn || !panel || !exitBtn) return;

    const classButtons = Array.from(panel.querySelectorAll("[data-dual-cls]"));
    const modeButtons = Array.from(panel.querySelectorAll("[data-dual-mode]"));
    const scopeSummary = panel.querySelector("#dualScopeSummary");
    const progressSummary = panel.querySelector("#dualProgressSummary");
    const poolHint = panel.querySelector("#dualPoolHint");
    const startView = panel.querySelector("#dualStart");
    const runView = panel.querySelector("#dualRun");
    const resultView = panel.querySelector("#dualResult");
    const statsView = panel.querySelector("#dualStatsPanel");
    const roundTag = panel.querySelector("#dualRoundTag");
    const nextBtn = panel.querySelector("#btnDualNext");
    const finishBtn = panel.querySelector("#btnDualFinish");
    const caseThumb = panel.querySelector("#dualCaseThumb");
    const caseCaption = panel.querySelector("#dualCaseCaption");
    const scrambleText = panel.querySelector("#dualScrambleText");
    const clockBtn = panel.querySelector("#btnDualClock");
    const clockHint = panel.querySelector("#dualClockHint");
    const resultText = panel.querySelector("#dualResultText");
    const viewStatsBtn = panel.querySelector("#btnDualViewStats");
    const exitRoundBtn = panel.querySelector("#btnDualExitRound");
    const closeStatsBtn = panel.querySelector("#btnDualCloseStats");
    const statsList = panel.querySelector("#dualStatsList");
    const clearStatsBtn = panel.querySelector("#btnDualClearStats");
    const notice = panel.querySelector("#dualNotice");

    const normalBlocks = [
        document.querySelector(".trainerPanel"),
        document.getElementById("trainBar"),
        document.querySelector(".timer-layout"),
    ].filter(Boolean);

    startBtn.disabled = true;
    const snapshot = await trainingSnapshot(Object.values(DUAL_ZBLL_KEYS)).catch(() => null);
    startBtn.disabled = false;
    const read = key => snapshot?.values[key] ?? [];
    const state = {
        db: null,
        solver: null,
        pool: [],
        current: null,
        slot: "top",
        mode: (() => {
            const saved = read(DUAL_ZBLL_KEYS.timing)[0];
            return TIMING_MODES.includes(saved) ? saved : TIMING_FORMULA;
        })(),
        scope: (() => {
            const saved = read(DUAL_ZBLL_KEYS.scope)
                .filter((cls) => DUAL_ZBLL_CLASSES.includes(cls));
            return saved.length ? saved : DUAL_ZBLL_CLASSES.slice();
        })(),
        queue: read(DUAL_ZBLL_KEYS.queue),
        seen: seenFromList(read(DUAL_ZBLL_KEYS.seen)),
        count: Number(read(DUAL_ZBLL_KEYS.count)[0]) || 0,
        times: normalizeRecords(read(DUAL_ZBLL_KEYS.times)),
    };

    let running = null;
    let ticker = null;
    let readyTimer = null;
    // 单状态模式一把两题：先第 1 题、再第 2 题，各记一笔。
    const roundMs = { top: null, bottom: null, last: 0 };
    // 整次训练的累计，结算只在整个训练结束时给。
    const session = { scrambles: 0, questions: 0 };
    // 与主计时器一致的启动规则：按住 0.48s 进入可开始状态，松开才开始。
    // idle（待命）→ ready（按住）→ go（可松开开始）→ running
    let phase = "idle";

    let dirty = {};
    const flush = saveWithRetry("双 ZBLL 训练数据", async () => {
        const batch = structuredClone(dirty);
        const current = dirty;
        if (!await snapshot?.save(batch)) return false;
        if (current === dirty) dirty = {};
        return true;
    });
    const persistMeta = () => {
        dirty = { ...dirty };
        dirty[DUAL_ZBLL_KEYS.scope] = state.scope;
        dirty[DUAL_ZBLL_KEYS.timing] = [state.mode];
        dirty[DUAL_ZBLL_KEYS.queue] = state.queue;
        dirty[DUAL_ZBLL_KEYS.seen] = seenToList(state.seen);
        dirty[DUAL_ZBLL_KEYS.count] = [state.count];
        flush();
    };

    const persistTimes = () => {
        dirty = { ...dirty, [DUAL_ZBLL_KEYS.times]: state.times };
        flush();
    };

    const refreshScope = () => {
        // 双面 ZBLL 同样遵循每个 case 的默认公式喜好，替换为自定义公式参与打乱与展示。
        const customMap = loadAufCustomAlgs();
        const prefMap = loadAufAlgPrefs();
        state.pool = state.db
            ? buildCasePool(state.db, state.scope).map((item) => {
                const resolved = resolveCaseAlg(`ZBLL:${item.name}`, item.alg, customMap, prefMap);
                return { ...item, alg: resolved.alg, isCustom: resolved.source === "custom" };
            })
            : [];
        state.queue = [];
        persistMeta();
    };

    const updateSummaries = () => {
        const practised = state.pool.filter((item) => state.seen[item.name]).length;
        if (scopeSummary) {
            scopeSummary.textContent = `本次训练范围 ${state.scope.length} / ${DUAL_ZBLL_CLASSES.length} 大类 · 题库 ${state.pool.length} case`;
        }
        if (progressSummary) {
            progressSummary.textContent = `已出 ${state.count} 把 · 本范围已练 ${practised} / ${state.pool.length}`;
        }
        if (poolHint) {
            poolHint.hidden = state.pool.length >= 2;
            poolHint.textContent = "所选范围至少需要 2 个 case 才能组成一把双面题";
        }
        modeButtons.forEach((button) => {
            const on = button.dataset.dualMode === state.mode;
            button.classList.toggle("active", on);
            button.setAttribute("aria-pressed", String(on));
        });
        if (nextBtn) nextBtn.disabled = state.pool.length < 2;
    };

    const renderStats = () => {
        if (!statsList) return;
        statsList.replaceChildren();
        const groups = groupRecordsByCase(state.times);
        if (!groups.length) {
            const empty = document.createElement("p");
            empty.className = "dualStatsEmpty";
            empty.textContent = "还没有计时记录";
            statsList.appendChild(empty);
            return;
        }
        groups.forEach((group) => {
            const card = document.createElement("section");
            card.className = "dualCaseGroup";
            const head = document.createElement("div");
            head.className = "dualCaseHead";
            const title = document.createElement("strong");
            title.textContent = group.pattern ? `${group.pattern}（${group.name}）` : group.name;
            const meta = document.createElement("span");
            const best = group.best === null ? "—" : formatClock(group.best);
            meta.textContent = `${group.count} 次 · 最佳 ${best}`
                + (group.dnfCount ? ` · DNF ${group.dnfCount}` : "");
            head.append(title, meta);
            card.appendChild(head);

            const list = document.createElement("ol");
            list.className = "dualRecordList";
            group.records.forEach((record) => {
                list.appendChild(renderRecordRow(record));
            });
            card.appendChild(list);
            statsList.appendChild(card);
        });
    };

    const renderRecordRow = (record) => {
        const row = document.createElement("li");
        row.className = "dualRecordRow";
        if (record.penalty) row.dataset.penalty = record.penalty;

        const when = new Date(record.ts);
        const stamp = document.createElement("span");
        stamp.className = "dualRecordStamp";
        stamp.textContent = `${when.getMonth() + 1}-${String(when.getDate()).padStart(2, "0")} `
            + `${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;

        const value = document.createElement("span");
        value.className = "dualRecordValue";
        value.textContent = formatRecordMs(record);

        const actions = document.createElement("span");
        actions.className = "dualRecordActions";
        [["p2", "+2"], ["dnf", "DNF"], ["", "清除"]].forEach(([penalty, label]) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "dualPenaltyBtn";
            button.textContent = label;
            button.classList.toggle("active", record.penalty === penalty);
            button.addEventListener("click", () => {
                record.penalty = penalty;
                persistTimes();
                renderStats();
            });
            actions.appendChild(button);
        });

        row.append(stamp, value, actions);
        return row;
    };

    const stopTicker = () => {
        if (ticker) {
            clearInterval(ticker);
            ticker = null;
        }
    };

    const setClock = (text) => {
        if (clockBtn) clockBtn.textContent = text;
    };

    const setClockClass = (name) => {
        if (!clockBtn) return;
        clockBtn.classList.remove("ready", "go", "running");
        if (name) clockBtn.classList.add(name);
    };

    const clearReady = () => {
        if (readyTimer) {
            clearTimeout(readyTimer);
            readyTimer = null;
        }
    };

    // 直接丢弃当前计时（换题 / 退出时用），不写成绩。
    const abortClock = () => {
        clearReady();
        stopTicker();
        running = null;
        phase = "idle";
        setClockClass("");
    };

    const armClock = () => {
        abortClock();
        setClock(formatClock(0));
        if (clockHint) clockHint.textContent = "按住空格或数字准备，松开开始";
    };

    const stopClock = () => {
        if (phase !== "running" || !running) return;
        stopTicker();
        const ms = performance.now() - running.start;
        const slot = state.slot;
        running = null;
        phase = "idle";
        setClockClass("");
        roundMs.last = ms;
        if (state.mode === TIMING_FORMULA) roundMs[slot] = ms;
        recordResult(ms);
        session.questions += 1;
        // 单状态模式：第 1 题停表后换第 2 题；第 2 题也停表就自动进下一把，
        // 不打断节奏，整次训练的结算放到「结束训练」。
        if (state.mode === TIMING_FORMULA) {
            if (slot !== "bottom") {
                state.slot = "bottom";
                renderCase();
                armClock();
                if (clockHint) clockHint.textContent = "第 2 题：按住准备，松开开始";
                return;
            }
            session.scrambles += 1;
            startRound();
            return;
        }
        session.scrambles += 1;
        showResult();
    };

    const startClock = () => {
        if (state.mode === TIMING_NONE || !state.current) return;
        clearReady();
        running = { start: performance.now() };
        phase = "running";
        setClockClass("running");
        setClock(formatClock(0));
        if (clockHint) clockHint.textContent = "点击数字或按空格停表";
        stopTicker();
        ticker = setInterval(() => {
            if (!running) return;
            setClock(formatClock(performance.now() - running.start));
        }, 50);
    };

    // 按下：运行中则停表；否则进入准备态，按住满 HOLD_MS 才允许开始。
    const pressClock = () => {
        if (state.mode === TIMING_NONE || !state.current) return;
        if (phase === "running") {
            stopClock();
            return;
        }
        if (phase !== "idle") return;
        phase = "ready";
        setClockClass("ready");
        if (clockHint) clockHint.textContent = "别松手，变绿再松开";
        clearReady();
        readyTimer = setTimeout(() => {
            readyTimer = null;
            if (phase === "ready") {
                phase = "go";
                setClockClass("go");
            }
        }, HOLD_MS);
    };

    // 松开：已经变绿才真正开始；提前松开就是取消。
    const releaseClock = () => {
        if (phase === "go") {
            startClock();
            return;
        }
        if (phase === "ready") {
            clearReady();
            phase = "idle";
            setClockClass("");
            if (clockHint) clockHint.textContent = "按住空格或数字准备，松开开始";
        }
    };

    const recordResult = (ms) => {
        if (!state.current) return;
        const { top, bottom } = state.current;
        const ts = Date.now();
        if (state.mode === TIMING_SCRAMBLE) {
            state.times.unshift(buildCaseRecord(ts, TIMING_SCRAMBLE, ms, top));
            state.times.unshift(buildCaseRecord(ts, TIMING_SCRAMBLE, ms, bottom));
        } else if (state.mode === TIMING_FORMULA) {
            const item = state.slot === "bottom" ? bottom : top;
            state.times.unshift(buildCaseRecord(ts, TIMING_FORMULA, ms, item));
        } else {
            return;
        }
        persistTimes();
    };

    const showResult = () => {
        if (runView) runView.hidden = true;
        if (resultView) resultView.hidden = false;
        if (statsView) statsView.hidden = true;
        if (!resultText) return;
        if (state.mode === TIMING_FORMULA) {
            resultText.textContent = `本次训练 ${session.scrambles} 把 · ${session.questions} 题`;
            return;
        }
        const names = state.current
            ? `${state.current.top.pattern} × ${state.current.bottom.pattern}`
            : "";
        resultText.textContent = `${formatClock(roundMs.last)} · ${names}`;
    };

    // 结束整次训练：停表并给结算（单状态模式在这里才看汇总）。
    const finishSession = () => {
        abortClock();
        if (!state.current) {
            showStart();
            return;
        }
        showResult();
    };

    const renderCase = () => {
        if (!state.current) return;
        const { top, bottom, built } = state.current;
        const caseLabel = (item) => `${item.pattern}（${item.name}${item.isCustom ? " · 自定义" : ""}）`;
        if (state.mode === TIMING_FORMULA) {
            const isBottom = state.slot === "bottom";
            const item = isBottom ? bottom : top;
            // 自定义公式优先按它自己的逆公式算平面图，避免与原公式 AUF 不同时图文不一致。
            const thumbState = item.isCustom
                ? installWithOrientation(applyAlgToFacelets(invertAlg(item.alg), SOLVED_FACELETS)).facelets
                : item.state;
            if (caseThumb) caseThumb.innerHTML = cubeThumbSVG(thumbState, 180, { forceFlat: true });
            if (caseCaption) caseCaption.textContent = caseLabel(item);
            if (roundTag) {
                roundTag.textContent = `第 ${isBottom ? 2 : 1} / 2 题 · ${item.pattern}`;
            }
        } else {
            if (caseThumb) caseThumb.innerHTML = cubeNetSVG(built.combinedState, 280);
            if (caseCaption) {
                caseCaption.textContent = `${caseLabel(top)} × ${caseLabel(bottom)}`;
            }
            if (roundTag) roundTag.textContent = "整条打乱";
        }
        if (scrambleText) scrambleText.textContent = built.scramble;
    };

    const startRound = () => {
        if (!state.db || state.pool.length < 2) return;
        abortClock();
        const poolNames = state.pool.map((item) => item.name);
        const weights = buildWeights(state.times);
        const pick = scheduleDualPick(state.queue, poolNames, Math.random, weights);
        state.queue = pick.queue;
        const byName = new Map(state.pool.map((item) => [item.name, item]));
        const caseA = byName.get(pick.top);
        const caseB = byName.get(pick.bottom);
        if (!caseA || !caseB) return;
        state.count += 1;
        state.seen[caseA.name] = (state.seen[caseA.name] || 0) + 1;
        state.seen[caseB.name] = (state.seen[caseB.name] || 0) + 1;
        state.slot = "top";
        roundMs.top = null;
        roundMs.bottom = null;
        roundMs.last = 0;
        persistMeta();

        const built = buildDualZbllScramble(caseA, caseB, state.solver);
        state.current = { top: caseA, bottom: caseB, built };

        if (startView) startView.hidden = true;
        if (resultView) resultView.hidden = true;
        if (statsView) statsView.hidden = true;
        if (runView) runView.hidden = false;
        if (notice) notice.textContent = "";
        renderCase();
        updateSummaries();
        if (state.mode === TIMING_NONE) {
            armClock();
            if (clockBtn) clockBtn.hidden = true;
            if (clockHint) clockHint.textContent = "不计时模式：看完点「下一把」";
        } else {
            if (clockBtn) clockBtn.hidden = false;
            armClock();
        }
    };

    const showStart = () => {
        abortClock();
        if (startView) startView.hidden = false;
        if (runView) runView.hidden = true;
        if (resultView) resultView.hidden = true;
        if (statsView) statsView.hidden = true;
        state.current = null;
        updateSummaries();
    };

    const setMode = (mode) => {
        if (!TIMING_MODES.includes(mode)) return;
        state.mode = mode;
        persistMeta();
        updateSummaries();
        startRound();
    };

    // 大类范围是整次训练的设置：点一下切换选中，至少保留一个大类。
    const applyScope = () => {
        state.scope = classButtons
            .filter((button) => button.classList.contains("active"))
            .map((button) => button.dataset.dualCls)
            .filter((cls) => DUAL_ZBLL_CLASSES.includes(cls));
        if (!state.scope.length) state.scope = DUAL_ZBLL_CLASSES.slice();
        refreshScope();
        updateSummaries();
        if (!startView || startView.hidden) showStart();
    };

    const toggleScope = (button) => {
        const on = button.classList.contains("active");
        const activeCount = classButtons.filter((item) => item.classList.contains("active")).length;
        if (on && activeCount <= 1) return;
        button.classList.toggle("active", !on);
        button.setAttribute("aria-pressed", String(!on));
        applyScope();
    };

    const closeModal = () => {
        modal.classList.remove("show");
        if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    };

    const showSpecial = () => {
        if (!snapshot) return alert("无法读取双 ZBLL 训练数据，请检查浏览器存储后刷新页面。");
        closeModal();
        normalBlocks.forEach((block) => { block.hidden = true; });
        panel.hidden = false;
        session.scrambles = 0;
        session.questions = 0;
        if (notice) notice.textContent = "";
        if (!state.db) {
            if (notice) notice.textContent = "正在加载 ZBLL 编码表…";
            ensureZbllData().then(async (db) => {
                state.db = db;
                refreshScope();
                updateSummaries();
                showStart();
                if (notice) notice.textContent = "";
                // 求解器只影响打乱写法；加载失败就退回公式打乱，不挡训练。
                state.solver = await ensureMin2Phase().catch(() => null);
                if (!state.solver && notice) {
                    notice.textContent = "打乱求解器加载失败，暂用公式打乱（可能含中层或双层转）";
                }
            }).catch((error) => {
                if (notice) notice.textContent = error.message || "ZBLL 编码表加载失败，请刷新重试";
            });
        } else {
            updateSummaries();
            showStart();
        }
    };

    const hideSpecial = () => {
        abortClock();
        panel.hidden = true;
        normalBlocks.forEach((block) => { block.hidden = false; });
    };

    // 已离开开始页（跑题 / 结算 / 成绩）时视为进行中。
    const isDualSessionActive = () => !panel.hidden && Boolean(startView?.hidden);

    const pauseClockForConfirm = () => {
        if (phase !== "running" || !running) return null;
        const pausedAt = performance.now();
        const start = running.start;
        stopTicker();
        return () => {
            if (phase !== "running" || !running) return;
            running.start = start + (performance.now() - pausedAt);
            stopTicker();
            ticker = setInterval(() => {
                if (!running) return;
                setClock(formatClock(performance.now() - running.start));
            }, 50);
        };
    };

    const leaveSpecialIfConfirmed = () => {
        if (!confirmLeaveWhen(isDualSessionActive, undefined, {
            onConfirmStart: pauseClockForConfirm,
        })) return;
        hideSpecial();
    };

    registerLeaveGuard(isDualSessionActive, {
        onConfirmStart: pauseClockForConfirm,
    });

    classButtons.forEach((button) => {
        const on = state.scope.includes(button.dataset.dualCls);
        button.classList.toggle("active", on);
        button.setAttribute("aria-pressed", String(on));
        button.addEventListener("click", () => toggleScope(button));
    });
    modeButtons.forEach((button) => {
        button.addEventListener("click", () => setMode(button.dataset.dualMode));
    });
    startBtn.addEventListener("click", showSpecial);
    exitBtn.addEventListener("click", leaveSpecialIfConfirmed);
    if (nextBtn) nextBtn.addEventListener("click", () => { if (state.db) startRound(); });
    if (finishBtn) finishBtn.addEventListener("click", finishSession);
    if (clockBtn) {
        clockBtn.addEventListener("pointerdown", (event) => {
            if (event.button !== undefined && event.button !== 0) return;
            event.preventDefault();
            pressClock();
        });
    }
    if (viewStatsBtn) {
        viewStatsBtn.addEventListener("click", () => {
            if (resultView) resultView.hidden = true;
            if (statsView) statsView.hidden = false;
            renderStats();
        });
    }
    if (closeStatsBtn) {
        closeStatsBtn.addEventListener("click", () => {
            if (statsView) statsView.hidden = true;
            if (resultView) resultView.hidden = false;
        });
    }
    if (exitRoundBtn) exitRoundBtn.addEventListener("click", leaveSpecialIfConfirmed);
    if (clearStatsBtn) {
        clearStatsBtn.addEventListener("click", () => {
            if (!state.times.length) return;
            if (!window.confirm("清空全部双面 ZBLL 计时记录？")) return;
            state.times = [];
            persistTimes();
            renderStats();
        });
    }

    // 空格：按住准备、变绿后松开开始；运行中按下即停表。只在面板可见时接管，
    // 避免和主页计时器的空格冲突。
    const isSpaceUsable = (event) => {
        if (event.code !== "Space" || panel.hidden) return false;
        const target = event.target;
        if (target && typeof target.closest === "function" &&
            target.closest('input,textarea,select,[contenteditable="true"]')) return false;
        return true;
    };
    document.addEventListener("keydown", (event) => {
        if (!isSpaceUsable(event)) return;
        event.preventDefault();
        if (event.repeat) return;
        pressClock();
    });
    document.addEventListener("keyup", (event) => {
        if (!isSpaceUsable(event)) return;
        event.preventDefault();
        releaseClock();
    });
    // 鼠标 / 触屏按住数字后松手，与空格同一套规则。
    document.addEventListener("pointerup", () => releaseClock());

    if (resultView) resultView.hidden = true;
    if (runView) runView.hidden = true;
    if (statsView) statsView.hidden = true;
    updateSummaries();
}
