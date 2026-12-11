// 盲拧页装配：编码表、排列循环编码练习与公式查询（含三循环公式库 / 3D 预览）。

import {
    CORNER_BUFFER_FACELET,
    CORNER_LETTER_BY_FACELET,
    EDGE_BUFFER_FACELET,
    EDGE_LETTER_BY_FACELET,
    FACE_COLORS,
    FACE_ORDER,
    computeMemo,
    createSolvedState,
    cubieToFacelets,
    formatCycles,
    isCornerFacelet,
    isEdgeFacelet,
    normalizeSequence,
    randomPermutationState,
} from "./bld/letterScheme.js";
import { BLD_FORMULAS, BLD_BASIC_FORMULAS } from "./bld/formulas.js";
import { BLD_COMM_FORMULAS } from "./bld/commFormulas.js";
import { decorateTwistyElement, loadTwisty } from "./twistyView.js";

// 公式查询完整列表 = 基础/彳亍条目 + CubeRoot 三循环公式库（角 378 / 棱 440）。
const ALL_FORMULAS = [...BLD_FORMULAS, ...BLD_COMM_FORMULAS];

const NET_POSITIONS = {
    U: [1, 0],
    L: [0, 1],
    F: [1, 1],
    R: [2, 1],
    B: [3, 1],
    D: [1, 2],
};

const STATE = {
    schemeMode: "corner",
    practice: null,
    memo: null,
    answered: false,
    stats: { total: 0, correct: 0 },
    page: "train",
    filter: "all",
    query: "",
};

function textColorFor(face) {
    return face === "D" || face === "U" ? "#111111" : "#ffffff";
}

function netSVG(facelets, options = {}) {
    const mode = options.mode || "none";
    const buffers = options.buffers || [];
    const cells = [];

    FACE_ORDER.forEach((face, faceIndex) => {
        const [faceX, faceY] = NET_POSITIONS[face];
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                const index = faceIndex * 9 + row * 3 + col;
                const faceLetter = facelets[index] || face;
                const fill = FACE_COLORS[faceLetter] || "#cfd8e3";
                const x = faceX * 3 + col;
                const y = faceY * 3 + row;
                const cornerLetter = isCornerFacelet(index) ? CORNER_LETTER_BY_FACELET[index] : "";
                const edgeLetter = isEdgeFacelet(index) ? EDGE_LETTER_BY_FACELET[index] : "";
                let letter = "";
                let dimmed = false;
                if (mode === "corner") {
                    letter = cornerLetter;
                    dimmed = !cornerLetter && Boolean(edgeLetter);
                    if (!letter) letter = edgeLetter;
                } else if (mode === "edge") {
                    letter = edgeLetter;
                    dimmed = !edgeLetter && Boolean(cornerLetter);
                    if (!letter) letter = cornerLetter;
                }
                const isBuffer = buffers.includes(index);
                const stroke = isBuffer ? "#111111" : "#475569";
                const strokeWidth = isBuffer ? 0.09 : 0.035;
                const dash = isBuffer ? ` stroke-dasharray="0.18 0.12"` : "";
                const text = letter
                    ? `<text x="${x + 0.5}" y="${y + 0.56}" text-anchor="middle"`
                        + ` font-size="${dimmed ? 0.34 : 0.46}" font-weight="800"`
                        + ` fill="${textColorFor(faceLetter)}" fill-opacity="${dimmed ? 0.3 : 1}"`
                        + ` font-family="system-ui, sans-serif">${letter}</text>`
                    : "";
                cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"`
                    + ` stroke="${stroke}" stroke-width="${strokeWidth}"${dash}/>${text}`);
            }
        }
    });

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.15 -0.15 12.3 9.3" role="img"`
        + ` aria-label="${options.label || "三阶魔方六面展开图"}">${cells.join("")}</svg>`;
}

function renderScheme() {
    const net = document.getElementById("bldSchemeNet");
    const legend = document.getElementById("bldSchemeLegend");
    if (!net || !legend) return;
    const isCorner = STATE.schemeMode === "corner";
    const buffer = isCorner ? CORNER_BUFFER_FACELET : EDGE_BUFFER_FACELET;
    net.innerHTML = netSVG(cubieToFacelets(createSolvedState()), {
        mode: STATE.schemeMode,
        buffers: [buffer],
        label: isCorner ? "角块彳亍编码表" : "棱块彳亍编码表",
    });
    legend.textContent = isCorner
        ? "角块缓冲 ULB，U 面缓冲贴纸字母 D；棱块缓冲 UF，U 面缓冲贴纸字母 A。"
        : "棱块缓冲 UF，U 面缓冲贴纸字母 A；角块缓冲 ULB，U 面缓冲贴纸字母 D。";
}

function setSchemeMode(mode) {
    STATE.schemeMode = mode === "edge" ? "edge" : "corner";
    document.querySelectorAll("[data-scheme]").forEach((button) => {
        const active = button.dataset.scheme === STATE.schemeMode;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
    renderScheme();
}

function switchTab(tab) {
    const isScheme = tab === "scheme";
    const schemeButton = document.getElementById("tabScheme");
    const practiceButton = document.getElementById("tabPractice");
    const schemeView = document.getElementById("schemeView");
    const practiceView = document.getElementById("practiceView");
    if (!schemeButton || !practiceButton) return;
    schemeButton.classList.toggle("active", isScheme);
    practiceButton.classList.toggle("active", !isScheme);
    schemeButton.setAttribute("aria-selected", String(isScheme));
    practiceButton.setAttribute("aria-selected", String(!isScheme));
    schemeView.hidden = !isScheme;
    practiceView.hidden = isScheme;
    if (!isScheme) ensurePractice();
}

function renderStats() {
    const stats = document.getElementById("bldStats");
    if (!stats) return;
    const accuracy = STATE.stats.total
        ? Math.round((STATE.stats.correct / STATE.stats.total) * 100)
        : 0;
    stats.textContent = `已答 ${STATE.stats.total} 题 · 正确率 ${accuracy}%`;
}

function ensurePractice() {
    if (!STATE.practice) newQuestion();
}

function newQuestion() {
    STATE.practice = randomPermutationState();
    STATE.memo = computeMemo(STATE.practice);
    STATE.answered = false;

    const net = document.getElementById("bldPracticeNet");
    if (net) {
        net.innerHTML = netSVG(cubieToFacelets(STATE.practice), {
            mode: "none",
            buffers: [CORNER_BUFFER_FACELET, EDGE_BUFFER_FACELET],
            label: "编码练习的魔方状态",
        });
    }

    const cornerInput = document.getElementById("bldCornerInput");
    const edgeInput = document.getElementById("bldEdgeInput");
    if (cornerInput) cornerInput.value = "";
    if (edgeInput) edgeInput.value = "";

    const submit = document.getElementById("bldSubmit");
    const reveal = document.getElementById("bldReveal");
    if (submit) submit.disabled = false;
    if (reveal) reveal.disabled = false;

    const feedback = document.getElementById("bldFeedback");
    if (feedback) {
        feedback.textContent = "";
        feedback.className = "bld-feedback";
    }

    const answer = document.getElementById("bldAnswer");
    if (answer) {
        answer.hidden = true;
        answer.textContent = "";
    }

    const parity = document.getElementById("bldParity");
    if (parity) {
        parity.textContent = STATE.memo.parity ? "奇偶：有" : "奇偶：无";
        parity.classList.toggle("is-parity", STATE.memo.parity);
    }

    renderStats();
}

function answerHTML() {
    const corner = STATE.memo.corner;
    const edge = STATE.memo.edge;
    const cycles = [
        `角块：${corner.letters || "（空）"}${corner.cycles.length > 1 ? `  ${formatCycles(corner.cycles)}` : ""}`,
        `棱块：${edge.letters || "（空）"}${edge.cycles.length > 1 ? `  ${formatCycles(edge.cycles)}` : ""}`,
    ];
    return cycles.join("<br>");
}

function showAnswer() {
    const answer = document.getElementById("bldAnswer");
    if (!answer || !STATE.memo) return;
    answer.innerHTML = `<strong>参考答案</strong><br>${answerHTML()}`;
    answer.hidden = false;
}

function submitAnswer() {
    if (!STATE.memo || STATE.answered) return;
    const cornerInput = document.getElementById("bldCornerInput");
    const edgeInput = document.getElementById("bldEdgeInput");
    const feedback = document.getElementById("bldFeedback");
    const submit = document.getElementById("bldSubmit");
    const reveal = document.getElementById("bldReveal");
    if (!cornerInput || !edgeInput || !feedback) return;

    const corner = normalizeSequence(cornerInput.value);
    const edge = normalizeSequence(edgeInput.value);
    if (!corner && !edge) {
        feedback.textContent = "先填写角块或棱块编码。";
        feedback.className = "bld-feedback";
        return;
    }

    const cornerOk = corner === STATE.memo.corner.letters;
    const edgeOk = edge === STATE.memo.edge.letters;
    STATE.answered = true;
    STATE.stats.total += 1;
    if (cornerOk && edgeOk) STATE.stats.correct += 1;

    feedback.textContent = cornerOk && edgeOk
        ? "正确。"
        : `需要再核对：角块${cornerOk ? "正确" : "不同"}，棱块${edgeOk ? "正确" : "不同"}。`;
    feedback.className = `bld-feedback ${cornerOk && edgeOk ? "is-correct" : "is-wrong"}`;
    showAnswer();
    renderStats();
    if (submit) submit.disabled = true;
    if (reveal) reveal.disabled = true;
}

function formulaCardHTML(item) {
    return `
        <article class="bld-formula" data-formula="${item.id}">
            <div class="bld-formula-head">
                <strong>${item.name}</strong>
                <span class="bld-tag">${item.tag}</span>
            </div>
            <code class="bld-alg">${item.alg}</code>
            <p class="bld-hint">${item.note}</p>
            <div class="bld-formula-foot">
                ${item.comm ? `<code class="bld-comm">${item.comm}</code>` : ""}
                <button type="button" class="bld-copy" data-copy="${item.id}">复制</button>
            </div>
        </article>
    `;
}

function renderFormulas() {
    const list = document.getElementById("bldFormulaList");
    if (list) list.innerHTML = BLD_BASIC_FORMULAS.map(formulaCardHTML).join("");
    renderFormulaFilters();
    renderFormulaQuery();
}

const FORMULA_FILTERS = [
    { key: "all", label: "全部" },
    { key: "comm-corner", label: "角" },
    { key: "comm-edge", label: "棱" },
    { key: "basic", label: "基础" },
];

function formulaMatches(item, query) {
    if (!query) return true;
    const q = query.toUpperCase().replace(/\s+/g, "");
    const letters = (item.letters || "").toUpperCase();
    const hay = [
        item.name,
        item.id,
        item.tag,
        item.note,
        item.comm,
    ].filter(Boolean).join(" ").toUpperCase().replace(/\s+/g, "");
    if (letters.includes(q) || hay.includes(q)) return true;
    // 支持乱序字母对，如输入 "RG" 命中 DGR / DRG
    if (/^[A-Z]{2}$/.test(q)) {
        return letters.includes(q[0]) && letters.includes(q[1]);
    }
    return false;
}

function renderFormulaFilters() {
    const box = document.getElementById("bldFormulaFilters");
    if (!box || box.dataset.ready) return;
    box.dataset.ready = "1";
    box.innerHTML = FORMULA_FILTERS.map((f) => `
        <button type="button" class="${STATE.filter === f.key ? "active" : ""}"
            data-filter="${f.key}" aria-pressed="${STATE.filter === f.key}">${f.label}</button>
    `).join("");
}

// ── 3D 预览：点击公式卡片后用单个 twisty-player 播放该公式 ─────────────────
let previewItemId = null;

function hidePreview() {
    previewItemId = null;
    const box = document.getElementById("bldPreview");
    const stage = document.getElementById("bldPreviewStage");
    if (stage) stage.replaceChildren();
    if (box) box.hidden = true;
}

function showPreview(item) {
    previewItemId = item.id;
    const box = document.getElementById("bldPreview");
    const stage = document.getElementById("bldPreviewStage");
    const name = document.getElementById("bldPreviewName");
    const alg = document.getElementById("bldPreviewAlg");
    const note = document.getElementById("bldPreviewNote");
    if (!box || !stage) return;
    if (name) name.textContent = item.name;
    if (alg) alg.textContent = item.alg;
    if (note) note.textContent = item.note || "";
    stage.replaceChildren();

    const player = document.createElement("twisty-player");
    player.setAttribute("puzzle", "3x3x3");
    player.setAttribute("alg", item.alg);
    player.setAttribute("control-panel", "none");
    player.setAttribute("background", "none");
    player.setAttribute("hint-facelets", "none");
    player.className = "bld-preview-player";
    const tryPlay = () => {
        if (previewItemId !== item.id) return;
        try {
            const maybePromise = player.play();
            if (maybePromise && typeof maybePromise.catch === "function") {
                maybePromise.catch(() => {});
            }
        } catch {
            // 播放失败保持静态终态
        }
    };
    // CDN 就绪前 / 失败时由 twistyView 显示平面图降级
    decorateTwistyElement(player, {
        puzzle: "3x3x3",
        alg: item.alg,
        label: "盲拧公式平面图",
        onReady: tryPlay,
    });
    stage.appendChild(player);
    box.hidden = false;
    loadTwisty().then((ok) => {
        // decorateTwistyElement 在 CDN 已就绪时会直接跳过，这里补触发播放
        if (ok) tryPlay();
    });
}

function togglePreview(item) {
    if (previewItemId === item.id) {
        hidePreview();
        return;
    }
    showPreview(item);
}

function renderFormulaQuery() {
    const grid = document.getElementById("bldFormulaGrid");
    const count = document.getElementById("bldFormulaCount");
    const empty = document.getElementById("bldFormulaEmpty");
    if (!grid) return;
    const items = ALL_FORMULAS.filter((item) =>
        (STATE.filter === "all" || item.kind === STATE.filter)
        && formulaMatches(item, STATE.query));
    grid.innerHTML = items.map(formulaCardHTML).join("");
    if (count) count.textContent = `${items.length} / ${ALL_FORMULAS.length} 条`;
    if (empty) empty.hidden = items.length > 0;
}

function switchPage(page) {
    const trainButton = document.getElementById("pageTrain");
    const formulasButton = document.getElementById("pageFormulas");
    const trainView = document.getElementById("trainView");
    const formulaView = document.getElementById("formulaView");
    if (!trainButton || !formulasButton || !trainView || !formulaView) return;
    const isTrain = page !== "formulas";
    STATE.page = isTrain ? "train" : "formulas";
    trainButton.classList.toggle("active", isTrain);
    formulasButton.classList.toggle("active", !isTrain);
    trainButton.setAttribute("aria-selected", String(isTrain));
    formulasButton.setAttribute("aria-selected", String(!isTrain));
    trainView.hidden = !isTrain;
    formulaView.hidden = isTrain;
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        area.remove();
        return ok;
    }
}

function init() {
    const schemeButtons = document.querySelectorAll("[data-scheme]");
    schemeButtons.forEach((button) => {
        button.addEventListener("click", () => setSchemeMode(button.dataset.scheme));
    });

    const schemeTab = document.getElementById("tabScheme");
    const practiceTab = document.getElementById("tabPractice");
    if (schemeTab) schemeTab.addEventListener("click", () => switchTab("scheme"));
    if (practiceTab) practiceTab.addEventListener("click", () => switchTab("practice"));

    const submit = document.getElementById("bldSubmit");
    if (submit) submit.addEventListener("click", submitAnswer);
    const reveal = document.getElementById("bldReveal");
    if (reveal) reveal.addEventListener("click", showAnswer);
    const next = document.getElementById("bldNext");
    if (next) next.addEventListener("click", newQuestion);

    ["bldCornerInput", "bldEdgeInput"].forEach((id) => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener("keydown", (event) => {
                if (event.key === "Enter") submitAnswer();
            });
        }
    });

    const pageTrain = document.getElementById("pageTrain");
    const pageFormulas = document.getElementById("pageFormulas");
    if (pageTrain) pageTrain.addEventListener("click", () => switchPage("train"));
    if (pageFormulas) pageFormulas.addEventListener("click", () => switchPage("formulas"));

    const filtersBox = document.getElementById("bldFormulaFilters");
    if (filtersBox) {
        filtersBox.addEventListener("click", (event) => {
            const chip = event.target.closest("[data-filter]");
            if (!chip) return;
            STATE.filter = chip.dataset.filter;
            filtersBox.querySelectorAll("[data-filter]").forEach((btn) => {
                const on = btn.dataset.filter === STATE.filter;
                btn.classList.toggle("active", on);
                btn.setAttribute("aria-pressed", String(on));
            });
            renderFormulaQuery();
        });
    }

    const searchInput = document.getElementById("bldFormulaSearch");
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            STATE.query = searchInput.value.trim();
            renderFormulaQuery();
        });
    }

    const copyHandler = async (event) => {
        const button = event.target.closest("[data-copy]");
        if (!button) return;
        const item = ALL_FORMULAS.find((entry) => entry.id === button.dataset.copy);
        if (!item) return;
        const ok = await copyText(item.alg);
        button.textContent = ok ? "已复制" : "复制失败";
        setTimeout(() => {
            button.textContent = "复制";
        }, 1200);
    };
    const formulaList = document.getElementById("bldFormulaList");
    if (formulaList) formulaList.addEventListener("click", copyHandler);
    const formulaGrid = document.getElementById("bldFormulaGrid");
    if (formulaGrid) {
        formulaGrid.addEventListener("click", copyHandler);
        formulaGrid.addEventListener("click", (event) => {
            if (event.target.closest("[data-copy]")) return;
            const card = event.target.closest("[data-formula]");
            if (!card) return;
            const item = ALL_FORMULAS.find((entry) => entry.id === card.dataset.formula);
            if (!item) return;
            togglePreview(item);
        });
    }

    const previewClose = document.getElementById("bldPreviewClose");
    if (previewClose) previewClose.addEventListener("click", () => hidePreview());

    renderScheme();
    renderFormulas();
    renderStats();
    if (location.hash === "#formulas") switchPage("formulas");
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
