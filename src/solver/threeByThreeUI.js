// 三阶求解器页面交互（供 solver.html 三阶模式调用）
// 职责与二阶 twoByTwoUI.js 对齐：封装 HTM 最优（含原生 H48 / WASM SIMD128 多线程）、
// 任意起止完整解、DR 降群、动作族候选与自检交互，并复用常驻 Worker 缓存大表与线程池。

import { createThreeByThreeProvider } from "../scramble/wca/puzzles/333/provider.js";
import { invertMoves, movesToString, stringToMoves } from "../scramble/wca/puzzles/333/cubie.js";
import {
    COMMON_FAMILIES,
    generateCandidates,
    resolveStartState,
    resolveStatePair,
    solveBetween,
    solveToDR,
} from "./index.js";
import { applyFilter } from "./filter.js";
import { runSelfTest } from "./selftest.js";

export const NATIVE_OPT_SIZES_MIB = Object.freeze({
    1: 29,
    2: 116,
    3: 232,
    4: 464,
    5: 928,
});

export const OPTIMAL_ENGINE_MODES = Object.freeze(["auto", "wasm", "fast", "legacy"]);

const PRESETS = [
    { id: "PLL/T", formula: "R U R' U' R' F R2 U' R' U' R U R' F'", faces: ["R", "U", "F"], length: 14 },
    { id: "PLL/Rb", formula: "R' U2 R U2 R' F R U R' U' R' F' R2 U'", faces: ["R", "U", "F"], length: 14 },
    { id: "PLL/L", formula: "L' U' L F L' U' L U L F' L2 U L U", faces: ["L", "U", "F"], length: 14 },
    { id: "PLL/Na", formula: "R F U' R' U R U F' R2 F' R U R U' R' F", faces: ["R", "U", "F"], length: 16 },
];

const OPTIMAL_REASON_TEXT = Object.freeze({
    "node-limit": "节点预算用尽",
    "time-limit": "时间预算用尽",
    "budget-projection": "按已完成层预估下一层会超出预算，提前停止（未完成最优性证明）",
    "cancelled": "已取消",
    "max-depth": "已搜到最大深度仍无解",
    "lower-bound-exceeds-max-depth": "下界已超过最大深度",
});

function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

export function formatEngineLabel(result) {
    if (!result) return "基础 IDA*";
    if (result.usedNativeH48Wasm && result.usedNativeH48Threads > 1) {
        return `多线程 WASM SIMD128（${result.usedNativeH48Threads} 线程）`;
    }
    if (result.usedNativeH48Wasm) {
        return "单线程 WASM SIMD128";
    }
    if (result.usedNativeH48FastSearch) {
        return "原生 H48 JS 双查表";
    }
    if (result.usedAsyncSearch) {
        return "分片异步 IDA*";
    }
    return "基础 IDA*";
}

export function formatNodesPerSec(nodes, elapsedMs) {
    const n = Number(nodes);
    const ms = Number(elapsedMs);
    if (!Number.isFinite(n) || !Number.isFinite(ms) || n <= 0 || ms <= 0) return "";
    const rate = (n * 1000) / ms;
    if (rate >= 1_000_000) return `${(rate / 1_000_000).toFixed(rate >= 10_000_000 ? 1 : 2)}M 节点/秒`;
    if (rate >= 1_000) return `${(rate / 1_000).toFixed(1)}K 节点/秒`;
    return `${Math.round(rate).toLocaleString()} 节点/秒`;
}

export function buildOptimalRequest(options = {}) {
    const nativeH48Opt = Number.isInteger(options.nativeH48Opt) && options.nativeH48Opt >= 1 && options.nativeH48Opt <= 5
        ? options.nativeH48Opt
        : 0;
    const engineMode = OPTIMAL_ENGINE_MODES.includes(options.engineMode) ? options.engineMode : "auto";
    const parsedThreads = Number(options.threads);
    const nativeH48Threads = Number.isInteger(parsedThreads) && parsedThreads > 0 ? parsedThreads : null;

    return {
        start: options.start,
        maxDepth: Math.max(0, Math.min(30, Number(options.maxDepth) || 0)),
        nodeLimit: Math.max(1, Math.floor(Number(options.nodeLimit) || 1)),
        timeLimitMs: Math.max(0, Math.floor(Number(options.timeLimitMs) || 0)),
        symmetryCornerPdb: Boolean(options.symmetryCornerPdb),
        referencePdb: Boolean(options.referencePdb),
        cpermSlicePdb: Boolean(options.cpermSlicePdb),
        cpermSlicePdbShards: Boolean(options.cpermSlicePdb),
        nativeH48Opt,
        nativeH48FastSearch: engineMode !== "legacy",
        nativeH48Wasm: engineMode === "auto" || engineMode === "wasm",
        nativeH48Parallel: engineMode === "auto",
        nativeH48Threads,
        budgetProjection: options.budgetProjection !== false,
        cacheEngine: options.cacheEngine !== false,
    };
}

export function formatOptimalProgress(data = {}) {
    const phase = data.phase;
    if (phase === "tables") return "准备二阶段表（首次约 1–2 秒）…";
    if (phase === "symmetry-pdb") return "加载对称压缩角表（首次约 13 MiB，之后走缓存）…";
    if (phase === "symmetry-pdb-failed") return `对称角表加载失败（${data.error}），退回其余可用下界继续…`;
    if (phase === "reference-pdb") return "加载参考三表（首次约 166 MiB，之后走缓存）…";
    if (phase === "reference-pdb-failed") return `参考三表加载失败（${data.error}），退回其余可用下界继续…`;
    if (phase === "joint-pdb-shards") return "加载联合表 cperm×slice（按分片取用，约 19 MiB）…";
    if (phase === "joint-pdb") return "加载联合表 cperm×slice（约 19 MiB）…";
    if (phase === "joint-pdb-failed") return `联合表加载失败（${data.error}），退回其余可用下界继续…`;
    if (phase === "native-h48") {
        const mib = NATIVE_OPT_SIZES_MIB[data.variant] || "?";
        return `加载原生 Opt${data.variant}（首次约 ${mib} MiB，之后走内存缓存）…`;
    }
    if (phase === "native-h48-failed") {
        return `原生 Opt${data.variant} 加载失败（${data.error}），退回其余可用下界继续…`;
    }
    if (phase === "upper-bound") return "求上界解（二阶段 + 下界贪心）…";
    if (phase === "engine-init") {
        return data.mode === "parallel"
            ? `初始化多线程共享内存 WASM SIMD128 引擎（Opt${data.variant}）…`
            : `初始化单线程 WASM SIMD128 引擎（Opt${data.variant}）…`;
    }
    const depth = Number.isInteger(data.completedDepth) ? data.completedDepth : 0;
    const nodes = Number(data.nodes) || 0;
    return `搜索中：已完成深度 ${depth}，已搜索 ${nodes.toLocaleString()} 节点…`;
}

export function describeCompleteProof(result) {
    const refine = result?.refine;
    if (!refine) return "";
    if (refine.provenOptimal) {
        return refine.improved
            ? `已证明最优（二阶段原解 ${result.baselineTotal} 步，已由最优搜索缩短）`
            : "已证明最优（已确认不存在更短解）";
    }
    if (refine.provenLowerBound == null) {
        return `解 ${result.total} 步超过 ${refine.limit} 步，未复核最优性`;
    }
    return `已证明至少 ${refine.provenLowerBound} 步，超出下界 ${result.total - refine.provenLowerBound} 步`;
}

function nextPaint() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

async function copyText(text) {
    if (!text) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // 回退到临时 textarea 复制
    }
    try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
    } catch {
        return false;
    }
}

export function initThreeByThreeSolverUI(root) {
    if (!root) return;

    const solveModeEl = root.querySelector("#solveMode");
    const presetFieldEl = root.querySelector("#presetField");
    const presetEl = root.querySelector("#preset");
    const startClassFieldEl = root.querySelector("#startClassField");
    const startClassEl = root.querySelector("#startClass");
    const fromFieldEl = root.querySelector("#fromField");
    const fromEl = root.querySelector("#fromState");
    const randomBtn = root.querySelector("#s333Random");
    const goalClassFieldEl = root.querySelector("#goalClassField");
    const goalClassEl = root.querySelector("#goalClass");
    const toFieldEl = root.querySelector("#toField");
    const toEl = root.querySelector("#toState");
    const stateLinksEl = root.querySelector("#stateLinks");
    const swapStatesEl = root.querySelector("#swapStates");
    const invertFromEl = root.querySelector("#invertFrom");
    const invertToEl = root.querySelector("#invertTo");
    const candidateOptionsEl = root.querySelector("#candidateOptions");
    const facesEl = root.querySelector("#faces");
    const modeEl = root.querySelector("#mode");
    const lengthEl = root.querySelector("#length");
    const limitEl = root.querySelector("#limit");

    const optimalOptionsEl = root.querySelector("#optimalOptions");
    const optimalNativeOptEl = root.querySelector("#optimalNativeOpt");
    const optimalEngineEl = root.querySelector("#optimalEngine");
    const optimalThreadsEl = root.querySelector("#optimalThreads");
    const optimalEnvHintEl = root.querySelector("#optimalEnvHint");
    const optimalDepthEl = root.querySelector("#optimalDepth");
    const optimalNodesEl = root.querySelector("#optimalNodes");
    const optimalTimeEl = root.querySelector("#optimalTime");
    const optimalSymmetryEl = root.querySelector("#optimalSymmetry");
    const optimalReferenceEl = root.querySelector("#optimalReference");
    const optimalJointEl = root.querySelector("#optimalJoint");
    const optimalBudgetProjectionEl = root.querySelector("#optimalBudgetProjection");
    const disposeCacheBtn = root.querySelector("#disposeCache");

    const runEl = root.querySelector("#run");
    const cancelEl = root.querySelector("#cancel");
    const statusEl = root.querySelector("#status");

    const solutionCardEl = root.querySelector("#s333SolutionCard");
    const solutionHeadEl = root.querySelector("#s333SolutionHead");
    const solutionMovesEl = root.querySelector("#s333SolutionMoves");
    const solutionMetaEl = root.querySelector("#s333SolutionMeta");
    const solutionExtraEl = root.querySelector("#s333SolutionExtra");
    const copySolutionBtn = root.querySelector("#s333CopySolution");

    const resultCard = root.querySelector("#resultCard");
    const resultBody = root.querySelector("#result");
    const filterFacesEl = root.querySelector("#filterFaces");
    const minLengthEl = root.querySelector("#minLength");
    const maxLengthEl = root.querySelector("#maxLength");
    const filterStatusEl = root.querySelector("#filterStatus");

    const selftestStatusEl = root.querySelector("#selftestStatus");
    const selftestListEl = root.querySelector("#selftestList");
    const runSelftestEl = root.querySelector("#runSelftest");

    const provider333 = createThreeByThreeProvider();
    let optimalWorker = null;
    let optimalRequestId = 0;
    let activeOptimalId = 0;
    let cancelFallbackTimer = null;
    let cachedOptVariant = 0;
    let lastResult = null;
    let lastCopyText = "";

    presetEl.innerHTML = PRESETS.map((item, index) => `<option value="${index}">${item.id}</option>`).join("")
        + `<option value="-1">自定义公式</option>`;

    function updateEnvHint() {
        if (!optimalEnvHintEl) return;
        const isolated = typeof self !== "undefined" && Boolean(self.crossOriginIsolated);
        const hasSab = typeof SharedArrayBuffer !== "undefined";
        const hc = typeof navigator !== "undefined" && Number.isFinite(navigator.hardwareConcurrency)
            ? Math.min(16, Math.max(1, Number(navigator.hardwareConcurrency)))
            : 1;
        if (isolated && hasSab && hc > 1) {
            optimalEnvHintEl.textContent = `跨源隔离已开启：选 Opt1–Opt5 时自动启用多线程共享内存 WASM SIMD128（本机默认 ${hc} 线程，共享 1 份内存）。`;
        } else if (hc <= 1) {
            optimalEnvHintEl.textContent = "本机可用并发线程为 1，选 Opt1–Opt5 时使用单线程 WASM SIMD128。";
        } else {
            optimalEnvHintEl.textContent = "当前页面未开启跨源隔离（无 SharedArrayBuffer），选 Opt1–Opt5 时自动降级为单线程 WASM SIMD128。";
        }
    }

    function syncDisposeButton() {
        if (!disposeCacheBtn) return;
        disposeCacheBtn.hidden = !cachedOptVariant;
        if (cachedOptVariant) {
            disposeCacheBtn.textContent = `释放 Opt${cachedOptVariant} 内存缓存`;
        }
    }

    function syncEngineControls() {
        const hasNativeOpt = Number(optimalNativeOptEl.value) > 0;
        optimalEngineEl.disabled = !hasNativeOpt;
        optimalThreadsEl.disabled = !hasNativeOpt || optimalEngineEl.value !== "auto";
    }

    function syncStateFields() {
        const mode = solveModeEl.value;
        const isOptimal = mode === "optimal";
        const isComplete = mode === "complete";
        const isDR = mode === "dr";
        const isCandidates = mode === "candidates";

        presetFieldEl.hidden = !isCandidates;
        startClassFieldEl.hidden = isOptimal;
        goalClassFieldEl.hidden = !(isComplete || isCandidates);
        candidateOptionsEl.hidden = !isCandidates;
        optimalOptionsEl.hidden = !isOptimal;

        const startByClass = !isOptimal && Boolean(startClassEl.value);
        if (startByClass) fromEl.value = "";
        fromEl.disabled = startByClass;
        fromEl.placeholder = startByClass
            ? "由起点类别随机决定"
            : "输入打乱或点右上角生成随机打乱（留空 = 复原态）";
        fromFieldEl.hidden = startByClass;

        const showGoal = isComplete || isCandidates;
        const goalByClass = showGoal && Boolean(goalClassEl.value);
        if (goalByClass) toEl.value = "";
        toEl.disabled = goalByClass;
        toEl.placeholder = goalByClass ? "由目标类别随机决定" : "留空 = 复原态";
        toFieldEl.hidden = !showGoal || goalByClass;

        stateLinksEl.hidden = !(!fromFieldEl.hidden && !toFieldEl.hidden);

        runEl.textContent = isOptimal
            ? "求 HTM 最优解"
            : isComplete
                ? "求完整解"
                : isDR
                    ? "求 DR"
                    : "生成候选";
    }

    function syncFaces(faces) {
        for (const input of facesEl.querySelectorAll("input")) {
            input.checked = faces.includes(input.value);
        }
    }

    function selected(container) {
        return [...container.querySelectorAll("input:checked")].map((input) => input.value);
    }

    function applyPreset(index) {
        const preset = PRESETS[index];
        if (!preset) return;
        fromEl.value = movesToString(invertMoves(stringToMoves(preset.formula)));
        toEl.value = "";
        goalClassEl.value = "";
        startClassEl.value = "";
        lengthEl.value = preset.length;
        syncFaces(preset.faces);
        syncStateFields();
    }

    function showSolutionCard({ badgeClass, badgeText, title, movesText, copyValue, metaLines, extraHtml = "" }) {
        lastCopyText = copyValue || "";
        solutionHeadEl.innerHTML = `<span class="tag ${badgeClass}">${escapeHtml(badgeText)}</span> <b>${escapeHtml(title)}</b>`;
        solutionMovesEl.textContent = movesText;
        copySolutionBtn.hidden = !lastCopyText;
        copySolutionBtn.textContent = "复制解法";
        solutionMetaEl.innerHTML = metaLines.filter(Boolean).join("<br>");
        solutionExtraEl.innerHTML = extraHtml;
        solutionExtraEl.hidden = !extraHtml;
        solutionCardEl.hidden = false;
    }

    function hideAllResults() {
        resultCard.hidden = true;
        solutionCardEl.hidden = true;
    }

    copySolutionBtn.addEventListener("click", async () => {
        if (!lastCopyText) return;
        const ok = await copyText(lastCopyText);
        copySolutionBtn.textContent = ok ? "已复制" : "复制失败";
        setTimeout(() => {
            copySolutionBtn.textContent = "复制解法";
        }, 1200);
    });

    randomBtn.addEventListener("click", async () => {
        randomBtn.disabled = true;
        if (startClassEl.value) {
            startClassEl.value = "";
            syncStateFields();
        }
        statusEl.textContent = "正在生成随机三阶打乱（首次建表约 1–2 秒）…";
        try {
            const [scramble] = await provider333.generate({ count: 1 });
            fromEl.value = scramble;
            presetEl.value = "-1";
            const loadMs = provider333.meta.tableBuildMs != null
                ? `${Math.round(provider333.meta.tableBuildMs)}ms`
                : "";
            statusEl.textContent = `已生成随机三阶打乱${loadMs ? `（二阶段表 ${loadMs}）` : ""}`;
        } catch (error) {
            statusEl.textContent = `生成随机打乱失败：${error.message}`;
        } finally {
            randomBtn.disabled = false;
        }
    });

    presetEl.addEventListener("change", () => applyPreset(Number(presetEl.value)));
    startClassEl.addEventListener("change", syncStateFields);
    goalClassEl.addEventListener("change", syncStateFields);
    solveModeEl.addEventListener("change", () => {
        hideAllResults();
        statusEl.textContent = "";
        syncStateFields();
    });
    optimalNativeOptEl.addEventListener("change", syncEngineControls);
    optimalEngineEl.addEventListener("change", syncEngineControls);

    swapStatesEl.addEventListener("click", (event) => {
        event.preventDefault();
        const temp = fromEl.value;
        fromEl.value = toEl.value;
        toEl.value = temp;
    });

    invertFromEl.addEventListener("click", (event) => {
        event.preventDefault();
        const text = fromEl.value.trim();
        if (!text) return;
        fromEl.value = movesToString(invertMoves(stringToMoves(text)));
    });

    invertToEl.addEventListener("click", (event) => {
        event.preventDefault();
        const text = toEl.value.trim();
        if (!text) return;
        toEl.value = movesToString(invertMoves(stringToMoves(text)));
    });

    function currentFilter() {
        return {
            allowedFaces: selected(filterFacesEl),
            minLength: Number(minLengthEl.value) || 0,
            maxLength: Number(maxLengthEl.value) || 30,
            requireVerified: true,
        };
    }

    function renderFiltered() {
        if (!lastResult) return;
        const filter = currentFilter();
        const { kept, rejected } = applyFilter(lastResult.candidates, filter);
        const displayLimit = Math.max(1, Number(limitEl.value) || 20);
        const display = kept.slice(0, displayLimit);

        filterStatusEl.innerHTML = `候选 ${lastResult.candidates.length} 条 → 保留 <b>${kept.length}</b> 条，排除 ${rejected.length} 条`
            + (kept.length > display.length ? `，显示前 ${display.length} 条` : "");

        resultBody.innerHTML = display.map((row) => {
            const tag = row.sameAsSource
                ? `<span class="tag tag-source">等于起点</span>`
                : row.inverseOfSource
                    ? `<span class="tag tag-source">起点取逆</span>`
                    : `<span class="tag tag-new">新解</span>`;
            return `<tr><td class="len">${row.length}</td><td class="moves">${escapeHtml(row.moves)}</td><td>${tag}</td><td class="from">${escapeHtml(row.foundIn.join(" "))}</td></tr>`;
        }).join("") || `<tr><td colspan="4" class="empty">${lastResult.candidates.length
            ? "筛选把候选全排除了，放宽条件试试"
            : "这个长度下没算出候选：试试加大长度，或只固定起点/终点一端"}</td></tr>`;
    }

    for (const el of [filterFacesEl, minLengthEl, maxLengthEl]) {
        el.addEventListener("change", renderFiltered);
        el.addEventListener("input", renderFiltered);
    }

    function setOptimalBusy(busy) {
        runEl.disabled = busy;
        cancelEl.hidden = !busy;
        if (disposeCacheBtn) disposeCacheBtn.disabled = busy;
    }

    function clearCancelFallback() {
        if (cancelFallbackTimer !== null) {
            clearTimeout(cancelFallbackTimer);
            cancelFallbackTimer = null;
        }
    }

    function ensureOptimalWorker() {
        if (optimalWorker) return optimalWorker;
        optimalWorker = new Worker(new URL("./optimal/worker.js", import.meta.url), { type: "module" });
        optimalWorker.onmessage = (event) => {
            const message = event.data || {};
            if (message.type === "disposed") {
                cachedOptVariant = 0;
                syncDisposeButton();
                statusEl.textContent = "已释放原生 Opt 表与并行线程池内存。";
                return;
            }
            if (message.id !== activeOptimalId) return;
            if (message.type === "progress") {
                statusEl.textContent = formatOptimalProgress(message.data || {});
                return;
            }
            clearCancelFallback();
            if (message.type === "error") {
                statusEl.textContent = `失败：${message.error}`;
                setOptimalBusy(false);
                return;
            }
            if (message.type !== "result") return;
            const result = message.data;
            cachedOptVariant = result.usedNativeH48Opt || 0;
            syncDisposeButton();

            const optimal = result.status === "optimal";
            const engineLabel = formatEngineLabel(result);
            const rateText = formatNodesPerSec(result.nodes, result.elapsedMs);
            const extras = [
                result.usedNativeH48Opt
                    ? `原生 Opt${result.usedNativeH48Opt}${result.reusedNativeH48Cache ? "（命中缓存）" : ""}`
                    : null,
                result.usedSymmetryCornerPdb ? "对称压缩角表" : null,
                result.usedReferencePdb ? "参考三表" : null,
                result.usedCpermSlicePdb ? "联合表 cperm×slice" : null,
            ].filter(Boolean);

            const proofNote = optimal
                ? (result.proof === "upper-bound"
                    ? "证明方式：穷尽更浅深度，上界解即最优"
                    : result.proof === "trivial"
                        ? "起点已是复原态"
                        : "证明方式：最优搜索直接命中")
                : `原因：${OPTIMAL_REASON_TEXT[result.reason] || result.reason || "达到搜索边界"}`;

            const warnings = [
                result.nativeH48Error ? `<span class="warn">原生 Opt 加载失败：${escapeHtml(result.nativeH48Error)}</span>` : "",
                result.symmetryPdbError ? `<span class="warn">对称角表加载失败：${escapeHtml(result.symmetryPdbError)}</span>` : "",
                result.referencePdbError ? `<span class="warn">参考三表加载失败：${escapeHtml(result.referencePdbError)}</span>` : "",
                result.cpermSlicePdbError ? `<span class="warn">联合表加载失败：${escapeHtml(result.cpermSlicePdbError)}</span>` : "",
            ].filter(Boolean);

            const timingLine = [
                `引擎：<b>${escapeHtml(engineLabel)}</b>`,
                extras.length ? `下界：${escapeHtml(extras.join(" + "))}` : "下界：基础三阶表",
            ].join(" · ");

            const statsLine = [
                `节点 ${result.nodes.toLocaleString()}`,
                `搜索 ${Math.round(result.elapsedMs)}ms`,
                rateText || null,
                result.upperBoundMs == null ? null : `上界 ${Math.round(result.upperBoundMs)}ms`,
                result.shardWaitMs ? `分片等待 ${Math.round(result.shardWaitMs)}ms` : null,
            ].filter(Boolean).join(" · ");

            if (optimal) {
                showSolutionCard({
                    badgeClass: "tag-new",
                    badgeText: "已证明最优",
                    title: `${result.length} 步 HTM 最优解`,
                    movesText: result.text || "（复原态，0 步）",
                    copyValue: result.text || "",
                    metaLines: [proofNote, timingLine, statsLine, ...warnings],
                });
                statusEl.textContent = `已完成：${result.length} 步最优解（${engineLabel}${rateText ? `，${rateText}` : ""}）。`;
            } else {
                const boundText = result.provenLowerBound > 0
                    ? `已证明至少 ${result.provenLowerBound} 步`
                    : "尚未证明任何步数下界";
                const hasUpper = Boolean(result.upperBound);
                showSolutionCard({
                    badgeClass: "tag-bad",
                    badgeText: result.status === "incomplete" ? "未完成（预算用尽）" : "未完成（超出范围）",
                    title: hasUpper ? `${boundText}，已知 ${result.upperBound.length} 步上界解` : boundText,
                    movesText: hasUpper ? result.upperBound.text : "（未找到可用上界解）",
                    copyValue: hasUpper ? result.upperBound.text : "",
                    metaLines: [proofNote, timingLine, statsLine, ...warnings],
                });
                statusEl.textContent = `搜索提前结束：${boundText}${hasUpper ? `，当前已知 ${result.upperBound.length} 步解` : ""}。`;
            }

            setOptimalBusy(false);
        };
        optimalWorker.onerror = (event) => {
            clearCancelFallback();
            statusEl.textContent = `失败：${event.message || "Worker 加载失败"}`;
            optimalWorker = null;
            cachedOptVariant = 0;
            syncDisposeButton();
            setOptimalBusy(false);
        };
        return optimalWorker;
    }

    function runOptimal() {
        let start;
        try {
            start = resolveStartState({
                from: fromEl.value,
            });
        } catch (error) {
            statusEl.textContent = `失败：${error.message}`;
            return;
        }
        hideAllResults();
        setOptimalBusy(true);
        statusEl.textContent = "准备求解环境…";
        const id = ++optimalRequestId;
        activeOptimalId = id;
        const worker = ensureOptimalWorker();
        const request = buildOptimalRequest({
            start: { cp: start.cube.cp, co: start.cube.co, ep: start.cube.ep, eo: start.cube.eo },
            maxDepth: optimalDepthEl.value,
            nodeLimit: optimalNodesEl.value,
            timeLimitMs: optimalTimeEl.value,
            symmetryCornerPdb: optimalSymmetryEl.checked,
            referencePdb: optimalReferenceEl.checked,
            cpermSlicePdb: optimalJointEl.checked,
            nativeH48Opt: Number(optimalNativeOptEl.value) || 0,
            engineMode: optimalEngineEl.value,
            threads: optimalThreadsEl.value,
            budgetProjection: optimalBudgetProjectionEl ? optimalBudgetProjectionEl.checked : true,
            cacheEngine: true,
        });
        worker.postMessage({ id, type: "search", ...request });
    }

    cancelEl.addEventListener("click", () => {
        if (!optimalWorker || !activeOptimalId) return;
        const cancellingId = activeOptimalId;
        optimalWorker.postMessage({ id: cancellingId, type: "cancel" });
        statusEl.textContent = "正在停止搜索…";
        clearCancelFallback();
        cancelFallbackTimer = setTimeout(() => {
            if (!optimalWorker || activeOptimalId !== cancellingId) return;
            optimalWorker.terminate();
            optimalWorker = null;
            cachedOptVariant = 0;
            syncDisposeButton();
            statusEl.textContent = "搜索已强制取消。";
            setOptimalBusy(false);
        }, 1500);
    });

    if (disposeCacheBtn) {
        disposeCacheBtn.addEventListener("click", () => {
            if (!optimalWorker) return;
            const id = ++optimalRequestId;
            optimalWorker.postMessage({ id, type: "dispose" });
        });
    }

    async function runComplete() {
        runEl.disabled = true;
        hideAllResults();
        statusEl.textContent = "准备二阶段表（首次约 1–2 秒）…";

        let pair;
        try {
            pair = resolveStatePair({
                from: startClassEl.value ? "" : fromEl.value,
                fromClass: startClassEl.value || undefined,
                to: goalClassEl.value ? "" : toEl.value,
                toClass: goalClassEl.value || undefined,
            });
        } catch (error) {
            statusEl.textContent = `失败：${error.message}`;
            runEl.disabled = false;
            return;
        }

        statusEl.innerHTML = `起点 <b>${escapeHtml(pair.fromSource)}</b> → 结束 <b>${escapeHtml(pair.toSource)}</b><br>二阶段求解中…`;
        await nextPaint();

        let result;
        try {
            result = await solveBetween(pair.fromCube, pair.toCube, {
                timeLimitMs: 5000,
                refine: true,
                onProgress: ({ table, percent }) => {
                    statusEl.textContent = `建表：${table} ${percent}%…`;
                },
                onRefineProgress: ({ completedDepth, nodes }) => {
                    statusEl.textContent = `复核最优性：已完成深度 ${completedDepth}，节点 ${nodes.toLocaleString()}…`;
                },
            });
        } catch (error) {
            statusEl.textContent = `失败：${error.message}`;
            runEl.disabled = false;
            return;
        }

        if (!result.verified) {
            statusEl.innerHTML = `起点 <b>${escapeHtml(pair.fromSource)}</b> → 结束 <b>${escapeHtml(pair.toSource)}</b><br><span class="warn">失败：${escapeHtml(result.reason || "未通过复核")}</span>`;
        } else {
            const proofText = describeCompleteProof(result);
            const proven = Boolean(result.refine?.provenOptimal);
            showSolutionCard({
                badgeClass: proven ? "tag-new" : "tag-source",
                badgeText: proven ? "已证明最优" : "二阶段完整解",
                title: `${result.total} 步完整解`,
                movesText: result.text || "（起点已是目标状态，0 步）",
                copyValue: result.text || "",
                metaLines: [
                    `起点 ${escapeHtml(pair.fromSource)} → 结束 ${escapeHtml(pair.toSource)}`,
                    proofText ? escapeHtml(proofText) : "",
                    `已用块模型复核 · 耗时 ${Math.round(result.elapsedMs)}ms${result.nodes ? ` · 搜索节点 ${result.nodes.toLocaleString()}` : ""}`,
                    result.refine && result.refine.status !== "skipped"
                        ? `<span class="dim">最优复核：${result.refine.nodes.toLocaleString()} 节点 / ${Math.round(result.refine.elapsedMs)}ms</span>`
                        : "",
                ],
            });
            statusEl.textContent = `已完成：${result.total} 步完整解（已复核）。`;
        }
        runEl.disabled = false;
    }

    async function runDR() {
        runEl.disabled = true;
        hideAllResults();
        statusEl.textContent = "准备二阶段表（首次约 1–2 秒）…";

        let start;
        try {
            start = resolveStartState({
                from: startClassEl.value ? "" : fromEl.value,
                fromClass: startClassEl.value || undefined,
            });
        } catch (error) {
            statusEl.textContent = `失败：${error.message}`;
            runEl.disabled = false;
            return;
        }

        statusEl.innerHTML = `起点 <b>${escapeHtml(start.source)}</b> → DR<br>DR 搜索中…`;
        await nextPaint();

        let result;
        try {
            result = await solveToDR(start.cube, {
                maxSolutions: 64,
                timeLimitMs: 10000,
                nodeLimit: 20_000_000,
                onProgress: ({ table, percent }) => {
                    statusEl.textContent = `建表：${table} ${percent}%…`;
                },
            });
        } catch (error) {
            statusEl.textContent = `失败：${error.message}`;
            runEl.disabled = false;
            return;
        }

        if (!result.verified) {
            statusEl.innerHTML = `起点 <b>${escapeHtml(start.source)}</b> → DR（Domino）<br><span class="warn">失败：${escapeHtml(result.reason || "未通过复核")}</span>`;
        } else if (result.alreadyDR) {
            showSolutionCard({
                badgeClass: "tag-new",
                badgeText: "已是 DR",
                title: "0 步（twist / flip / slice = 0）",
                movesText: "（起点已是 DR 状态）",
                copyValue: "",
                metaLines: [`起点 ${escapeHtml(start.source)} → DR（Domino）`],
            });
            statusEl.textContent = "起点已是 DR 状态（0 步）。";
        } else {
            const others = result.solutions.slice(1, 9);
            const extraHtml = result.solutionCount > 1
                ? `<div class="rule"></div><div class="mini">同长度候选 ${result.solutionCount} 条${result.truncated ? "（搜索预算用完，可能还有更多）" : ""}：</div>`
                    + `<div class="sol-alt-list">${others.map((row) => `<code>${escapeHtml(row.text)}</code>`).join("")}${result.solutionCount > 9 ? "<span class=\"dim\">…</span>" : ""}</div>`
                : "";
            showSolutionCard({
                badgeClass: "tag-new",
                badgeText: "DR 最短解",
                title: `${result.total} 步到达 Domino 子群`,
                movesText: result.text,
                copyValue: result.text,
                metaLines: [
                    `起点 ${escapeHtml(start.source)} → DR（Domino）`,
                    `已复核：twist / flip / slice = 0 · 耗时 ${Math.round(result.elapsedMs)}ms${result.nodes ? ` · 搜索节点 ${result.nodes.toLocaleString()}` : ""}`,
                ],
                extraHtml,
            });
            statusEl.textContent = `已完成：${result.total} 步 DR 解（同长候选 ${result.solutionCount} 条）。`;
        }
        runEl.disabled = false;
    }

    async function runCandidates() {
        const faces = selected(facesEl);
        if (!faces.length) {
            statusEl.textContent = "至少选一个面";
            return;
        }

        runEl.disabled = true;
        hideAllResults();
        statusEl.textContent = `计算中：目标长度 ${lengthEl.value} 步…`;

        await nextPaint();

        const families = modeEl.value === "union" ? [faces, ...COMMON_FAMILIES] : [faces];

        let result;
        try {
            result = generateCandidates({
                from: startClassEl.value ? "" : fromEl.value,
                fromClass: startClassEl.value || undefined,
                to: goalClassEl.value ? "" : toEl.value,
                toClass: goalClassEl.value || undefined,
                families,
                length: Number(lengthEl.value) || 14,
                deadlineMs: 40000,
            });
        } catch (error) {
            statusEl.textContent = `失败：${error.message}`;
            runEl.disabled = false;
            return;
        }

        lastResult = result;
        const { case: info, search, stats } = result;

        const familyLines = search.families.map((run) => {
            if (run.skipped) {
                return `&nbsp;&nbsp;<span class="warn">${escapeHtml(run.faces.join(""))}：跳过（${escapeHtml(run.reason)}）</span>`;
            }
            const flag = run.reduced ? ` <span class="warn">降长度（${escapeHtml(run.reason)}）</span>`
                : run.truncated ? ` <span class="dim">截断 ${run.forwardReached}/${run.backwardReached}</span>`
                : "";
            return `&nbsp;&nbsp;${escapeHtml(run.faces.join(""))}：${run.length} 步，节点 ${run.forwardNodes}/${run.backwardNodes}，候选 ${run.meetings}，${run.elapsedMs}ms${flag}`;
        }).join("<br>");

        const startText = info.sourceClass ? info.source : (info.source || "复原态");
        const startMeta = info.sourceClass ? "" : `（${info.length} 步）`;
        statusEl.innerHTML =
            `起点 <b>${escapeHtml(startText)}</b>${startMeta} → 结束 <b>${escapeHtml(info.targetClass ? info.targetLabel : (info.target || "复原态"))}</b><br>`
            + `目标长度 ${search.requestedLength}${search.length !== search.requestedLength ? ` → 实际 ${search.length}` : ""}，节点上限 ${search.nodeCeiling.toLocaleString()}/侧<br>`
            + familyLines + `<br>`
            + `合计候选 ${stats.total} 条（通过 ${stats.verified}），耗时 ${stats.elapsedMs}ms`
            + (stats.total === 0
                ? `<br><span class="warn">族内没有候选。起止相距较远时，把产出类型切到「完整解」或「HTM 最优求解」。</span>`
                : "");

        resultCard.hidden = false;
        renderFiltered();
        runEl.disabled = false;
    }

    runEl.addEventListener("click", async () => {
        const mode = solveModeEl.value;
        if (mode === "optimal") {
            runOptimal();
            return;
        }
        if (mode === "complete") {
            await runComplete();
            return;
        }
        if (mode === "dr") {
            await runDR();
            return;
        }
        await runCandidates();
    });

    runSelftestEl.addEventListener("click", async () => {
        runSelftestEl.disabled = true;
        selftestListEl.innerHTML = "";
        selftestStatusEl.textContent = "运行中…";
        await nextPaint();

        let results;
        try {
            results = await runSelfTest({
                onStep: async (label) => {
                    selftestStatusEl.textContent = `运行中：${label}`;
                    await nextPaint();
                },
            });
        } catch (error) {
            selftestStatusEl.textContent = `自检异常：${error.message}`;
            runSelftestEl.disabled = false;
            return;
        }

        const pass = results.filter((row) => row.ok).length;
        const fail = results.length - pass;
        selftestStatusEl.innerHTML = `共 ${results.length} 项：<b style="color:var(--color-ok)">通过 ${pass}</b>`
            + (fail ? `，<b style="color:var(--color-danger)">失败 ${fail}</b>` : "");
        selftestListEl.innerHTML = results.map((row) => {
            const detail = row.detail ? ` <span class="dim">${escapeHtml(row.detail)}</span>` : "";
            return `<li class="${row.ok ? "ok" : "bad"}"><b>${row.ok ? "PASS" : "FAIL"}</b> ${escapeHtml(row.name)}${detail}</li>`;
        }).join("");
        runSelftestEl.disabled = false;
    });

    // 默认进入三阶 HTM 最优求解模式，直接显示打乱输入框与随机三阶打乱按钮
    presetEl.value = "-1";
    startClassEl.value = "";
    goalClassEl.value = "";
    modeEl.value = "union";
    solveModeEl.value = "optimal";
    syncFaces(["R", "U", "F"]);
    updateEnvHint();
    syncEngineControls();
    syncDisposeButton();
    syncStateFields();
}
