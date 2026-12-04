// ZBLL 页面：编码表 + 状态出码工具
//
// 状态来源：公式、编码表、或手动填涂。
// 显示：顶面 / 前面颜色按 WCA 官方配色切换；方向只改观察角度。
import { cubeThumbSVG, applyAlgToFacelets, normalizeYellowTop } from "../cubeThumb.js";
import { caseFacelets, canonicalize, describeEncoding, CLASS_NAME, DIRECTION_LABEL, DIRECTION_ROWS, DIRECTION_MOVES } from "./code.js";

const DB = window.ZBLLCodeDB;
const cases = DB ? DB.cases : [];

const $ = (id) => document.getElementById(id);

// ---- WCA 官方配色 ----
// 六个颜色和它们的空间方向（x 右 / y 上 / z 前）。
// 标准：白对黄、绿对蓝、红对橙；白顶绿前时红在右。
const COLOR_ORDER = ["white", "yellow", "green", "blue", "red", "orange"];
const COLOR_INFO = {
    white: { name: "白", hex: "#FFFFFF", vec: [0, 1, 0] },
    yellow: { name: "黄", hex: "#FFFF00", vec: [0, -1, 0] },
    green: { name: "绿", hex: "#33CC33", vec: [0, 0, 1] },
    blue: { name: "蓝", hex: "#2266FF", vec: [0, 0, -1] },
    red: { name: "红", hex: "#FF0000", vec: [1, 0, 0] },
    orange: { name: "橙", hex: "#FFA500", vec: [-1, 0, 0] },
};
const OPPOSITE = {
    white: "yellow", yellow: "white",
    green: "blue", blue: "green",
    red: "orange", orange: "red",
};

const SOLVED_FACELETS = "u".repeat(9) + "r".repeat(9) + "f".repeat(9) + "d".repeat(9) + "l".repeat(9) + "b".repeat(9);

const view = {
    top: "yellow",
    front: "green",
    direction: 0,
};

// base：当前状态。name / alg 只有从编码表或公式载入时才有。
let base = null;
const manual = {
    active: false,
    color: "yellow",
    facelets: null,
    initial: null,
};

let filter = "ALL";
let query = "";

// ---- 小工具 ----
function classLabel(letter) {
    return CLASS_NAME[letter] || letter;
}

function escapeHtml(text) {
    return String(text || "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
}

// 顶面、前面定下后，右面是哪个颜色：右 = 顶 × 前（右手系）
function colorRight(top, front) {
    const [ax, ay, az] = COLOR_INFO[top].vec;
    const [bx, by, bz] = COLOR_INFO[front].vec;
    const vec = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    return COLOR_ORDER.find((c) => {
        const v = COLOR_INFO[c].vec;
        return v[0] === vec[0] && v[1] === vec[1] && v[2] === vec[2];
    }) || null;
}

// 6 个面字母 → 当前配色下的颜色（给渲染器用）
function displayColors() {
    const right = colorRight(view.top, view.front) || "red";
    return {
        u: COLOR_INFO[view.top].hex,
        d: COLOR_INFO[OPPOSITE[view.top]].hex,
        f: COLOR_INFO[view.front].hex,
        b: COLOR_INFO[OPPOSITE[view.front]].hex,
        r: COLOR_INFO[right].hex,
        l: COLOR_INFO[OPPOSITE[right]].hex,
    };
}

// 调色板颜色 → 面字母。比如当前白顶，选“白”就是 u 面。
function letterForColor(color) {
    const hex = COLOR_INFO[color].hex.toLowerCase();
    const colors = displayColors();
    return Object.keys(colors).find((letter) => colors[letter].toLowerCase() === hex) || "u";
}

// 当前要显示的状态：手动模式用填涂结果，否则按方向转 U
function currentFacelets() {
    if (manual.active) return manual.facelets;
    if (!base) return null;
    return view.direction
        ? applyAlgToFacelets(DIRECTION_MOVES[view.direction], base.facelets)
        : base.facelets;
}

// ---- 出码结果 ----
function showError(text) {
    const box = $("zbllResult");
    box.hidden = false;
    box.innerHTML = `<p class="zbll-error">${escapeHtml(text)}</p>`;
}

function renderResult() {
    const shown = currentFacelets();
    if (!shown) return;
    const box = $("zbllResult");
    box.hidden = false;

    const info = canonicalize(shown);
    const reason = describeEncoding(info);
    const svg = cubeThumbSVG(shown, manual.active ? 230 : 190, {
        colors: displayColors(),
        skipNormalize: true,
        interactive: manual.active,
        label: `${COLOR_INFO[view.top].name}顶、${COLOR_INFO[view.front].name}前的状态图`,
    });

    // 细码 → 表内 case。AUF 变体也归到同一条公式。
    const exact = info ? cases.find((c) => c.pattern === info.pattern) : null;
    const variantTarget = info && DB.variants ? DB.variants[info.pattern] : null;
    const mapped = !exact && variantTarget ? cases.find((c) => c.pattern === variantTarget) : null;
    const caseInfo = exact || mapped;
    const isVariant = !exact && !!mapped;
    const displayPattern = caseInfo ? caseInfo.pattern : (info ? info.pattern : null);

    // 公式 / 编号：手动填涂时只认编码表，避免显示过期的公式
    const fromBase = !manual.active && base && base.alg && base.mode !== "scramble";
    const caseName = fromBase ? base.name : (caseInfo && caseInfo.name);
    const alg = fromBase ? base.alg : (caseInfo && caseInfo.alg);

    const codeBlock = displayPattern
        ? `<div class="zbll-code" aria-label="编码 ${displayPattern}">${displayPattern}</div>
           <div class="zbll-result-meta">
               <span class="zbll-tag">类 ${classLabel(caseInfo ? caseInfo.cls : info.cls)}</span>
               <span class="zbll-tag">角 ${caseInfo ? caseInfo.corner : info.corner}</span>
               <span class="zbll-tag">棱 ${caseInfo ? caseInfo.edge : info.edge}</span>
               ${isVariant ? `<span class="zbll-tag zbll-tag-note">AUF 变体 · 细码 ${info.pattern}</span>` : ""}
               <span class="zbll-tag">方向 ${DIRECTION_MOVES[view.direction]}（${DIRECTION_LABEL[view.direction]}，第 ${view.direction + 1} 行 ${DIRECTION_ROWS[view.direction]} 任取）</span>
               <span class="zbll-tag">配色 ${COLOR_INFO[view.top].name}顶 ${COLOR_INFO[view.front].name}前</span>
           </div>`
        : `<div class="zbll-code zbll-code-empty" aria-label="还没有编码">—</div>
           <div class="zbll-result-meta"><span class="zbll-tag">${manual.active ? "继续填涂" : "无法识别"}</span></div>`;

    const formulaBlock = alg
        ? `${caseName ? `<b>${escapeHtml(caseName)}</b>` : ""}<code>${escapeHtml(alg)}</code>`
        : (info ? "编码表里没有匹配项（该状态可能不属于 ZBLL）" : "点格子填色，颜色合法时自动识别；中心块和下层固定，不用填。");

    box.classList.toggle("zbll-edit", manual.active);
    box.innerHTML = `
        <div class="zbll-result-main">
            ${codeBlock}
            <div class="zbll-result-case">${formulaBlock}</div>
            <p class="zbll-note">换顶/前颜色只改显示配色，不改变编码；换方向只改观察角度，编码也不变。${manual.active ? " 点格子填色，再点“手动填涂”退出。" : ""}</p>
            ${reason ? `<div class="zbll-reason">
                <div class="zbll-reason-title">${isVariant ? `细码 ${info.pattern} 的编码原因` : "当前编码原因"}</div>
                <ul>
                    <li><b>类 ${escapeHtml(reason.clsName)}</b>：顶层四角的顶色朝向读作 <code>${reason.co}</code>，与 ${escapeHtml(reason.clsName)} 类的代表朝向 <code>${reason.rep}</code> 一致。</li>
                    <li><b>角码 ${reason.corner}</b>：顶层角块排列 <code>[${reason.cp.join(", ")}]</code> 的 Lehmer 序号是 ${reason.cornerRank}，对应 A–X 的第 ${reason.cornerRank + 1} 个。</li>
                    <li><b>棱码 ${reason.edge}</b>：顶层棱块排列 <code>[${reason.ep.join(", ")}]</code>，在同奇偶的 ${reason.edgeTotal} 种棱排列里排第 ${reason.edgeRank + 1} 个。</li>
                    <li><b>方向 ${DIRECTION_MOVES[view.direction]}</b>：只决定当前观察角度，不写进三位码；编码前会先把状态转回该类代表朝向。</li>
                </ul>
            </div>` : ""}
        </div>
        <div class="zbll-result-view">${svg}</div>
    `;
}

// ---- 载入状态 ----
function loadCase(item) {
    exitManual();
    base = {
        facelets: item.state || item.facelets,
        name: item.name,
        alg: item.alg,
        mode: "case",
    };
    setDirection(0);
    renderResult();
    $("zbllTool").scrollIntoView({ behavior: "smooth", block: "start" });
}

function loadFromAlg() {
    const alg = $("zbllAlg").value.trim();
    if (!alg) {
        showError("先填公式。");
        return;
    }
    let facelets;
    try {
        facelets = $("zbllAlgMode").value === "case"
            ? normalizeYellowTop(caseFacelets(alg))
            : normalizeYellowTop(applyAlgToFacelets(alg));
    } catch {
        showError("公式解析失败，检查一下记号。");
        return;
    }
    const info = canonicalize(facelets);
    if (!info) {
        showError("这个状态不是合法的 ZBLL：顶层四角四棱要都在顶层、棱块朝向已完成、前两层不动。");
        return;
    }
    exitManual();
    base = { facelets: info.facelets, alg, mode: $("zbllAlgMode").value };
    setDirection(0);
    renderResult();
}

// ---- 手动填涂 ----
function enterManual() {
    manual.active = true;
    manual.color = view.top;
    manual.facelets = base ? base.facelets : SOLVED_FACELETS;
    manual.initial = manual.facelets;
    setDirection(0);
    $("zbllPalette").hidden = false;
    $("zbllManualToggle").classList.add("active");
    $("zbllDirection").disabled = true;
    syncPalette();
    renderResult();
}

// 清空本次填涂：回到进入手动模式时的状态
function clearFill() {
    if (!manual.active || !manual.initial) return;
    manual.facelets = manual.initial;
    if (base) base.facelets = manual.initial;
    renderResult();
}

function exitManual() {
    if (!manual.active) return;
    manual.active = false;
    if (manual.facelets) {
        base = base ? { ...base, facelets: manual.facelets } : { facelets: manual.facelets };
    }
    $("zbllPalette").hidden = true;
    $("zbllManualToggle").classList.remove("active");
    $("zbllDirection").disabled = false;
}

function syncPalette() {
    const palette = $("zbllPalette");
    [...palette.children].forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.color === manual.color);
    });
}

function paintIndex(index) {
    if (!manual.facelets) return;
    const letter = letterForColor(manual.color);
    manual.facelets = manual.facelets.slice(0, index) + letter + manual.facelets.slice(index + 1);
    if (base) base.facelets = manual.facelets;
    renderResult();
}

// ---- 控件 ----
function initOrient() {
    const topSel = $("zbllTopColor");
    const frontSel = $("zbllFrontColor");
    const options = COLOR_ORDER.map((c) => `<option value="${c}">${COLOR_INFO[c].name}</option>`).join("");
    topSel.innerHTML = options;
    frontSel.innerHTML = options;
    topSel.value = view.top;
    frontSel.value = view.front;

    const syncFrontOptions = () => {
        const bad = OPPOSITE[view.top];
        [...frontSel.options].forEach((option) => {
            option.disabled = option.value === bad;
        });
        if (frontSel.value === bad) {
            frontSel.value = bad === "green" ? "red" : "green";
            view.front = frontSel.value;
        }
    };
    syncFrontOptions();

    topSel.addEventListener("change", () => {
        view.top = topSel.value;
        syncFrontOptions();
        if (manual.active && !manual.facelets) manual.color = view.top;
        renderResult();
    });
    frontSel.addEventListener("change", () => {
        view.front = frontSel.value;
        renderResult();
    });
    $("zbllDirection").addEventListener("change", (event) => {
        view.direction = Number(event.target.value);
        renderResult();
    });
}

function setDirection(value) {
    view.direction = value;
    $("zbllDirection").value = String(value);
}

function initPalette() {
    const palette = $("zbllPalette");
    palette.innerHTML = COLOR_ORDER.map((color) => `
        <button type="button" class="zbll-swatch" data-color="${color}"
            style="background:${COLOR_INFO[color].hex}" title="${COLOR_INFO[color].name}"
            aria-label="${COLOR_INFO[color].name}"></button>
    `).join("") + `<button type="button" id="zbllClearFill" class="zbll-clear-fill"
        title="清空本次填涂，回到进入手动模式时的状态">清空</button>`;
    palette.addEventListener("click", (event) => {
        if (event.target.closest("#zbllClearFill")) {
            clearFill();
            return;
        }
        const btn = event.target.closest("[data-color]");
        if (!btn) return;
        manual.color = btn.dataset.color;
        syncPalette();
    });
}

function initManual() {
    $("zbllManualToggle").addEventListener("click", () => {
        if (manual.active) {
            exitManual();
            renderResult();
        } else {
            enterManual();
        }
    });
    $("zbllResult").addEventListener("click", (event) => {
        if (!manual.active) return;
        const shape = event.target.closest("[data-idx]");
        if (!shape) return;
        paintIndex(Number(shape.dataset.idx));
    });
}

function initTool() {
    $("zbllFromAlg").addEventListener("click", loadFromAlg);
    $("zbllAlg").addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            loadFromAlg();
        }
    });
    $("zbllSample").addEventListener("click", () => {
        const item = cases[Math.floor(Math.random() * cases.length)];
        $("zbllAlg").value = "";
        loadCase(item);
    });
    $("zbllClear").addEventListener("click", () => {
        exitManual();
        base = null;
        $("zbllAlg").value = "";
        $("zbllResult").hidden = true;
        setDirection(0);
    });
}

// ---- 表格 ----
function visibleCases() {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
        if (filter !== "ALL" && c.clsLetter !== filter) return false;
        if (!q) return true;
        return c.name.toLowerCase().includes(q)
            || c.pattern.toLowerCase().includes(q)
            || c.alg.toLowerCase().includes(q);
    });
}

function renderTable() {
    const rows = visibleCases();
    $("zbllTableBody").innerHTML = rows.map((c) => `
        <tr data-pattern="${c.pattern}" tabindex="0" role="button" aria-label="载入 ${escapeHtml(c.name)}">
            <td class="zbll-cell-name">${escapeHtml(c.name.replace("ZBLL ", ""))}</td>
            <td><span class="zbll-code-pill">${c.pattern}</span></td>
            <td>${classLabel(c.cls)}</td>
            <td>${c.corner}</td>
            <td>${c.edge}</td>
            <td class="zbll-cell-alg"><code>${escapeHtml(c.alg)}</code></td>
        </tr>
    `).join("");
    $("zbllCount").textContent = `${rows.length} / ${cases.length} 条`;
}

function initFilters() {
    const wrap = $("zbllFilters");
    const items = [{ key: "ALL", label: "全部", count: cases.length }]
        .concat(DB.classes.map((c) => ({ key: c.letter, label: c.name, count: c.count })));
    wrap.innerHTML = items.map((item) => `
        <button type="button" class="zbll-chip${item.key === filter ? " active" : ""}"
            data-filter="${item.key}" role="tab" aria-selected="${item.key === filter}">
            ${item.label}<span>${item.count}</span>
        </button>
    `).join("");
    wrap.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-filter]");
        if (!btn) return;
        filter = btn.dataset.filter;
        wrap.querySelectorAll(".zbll-chip").forEach((el) => {
            el.classList.toggle("active", el.dataset.filter === filter);
            el.setAttribute("aria-selected", String(el.dataset.filter === filter));
        });
        renderTable();
    });
}

function initTable() {
    $("zbllTableBody").addEventListener("click", (event) => {
        const row = event.target.closest("tr[data-pattern]");
        if (!row) return;
        const item = cases.find((x) => x.pattern === row.dataset.pattern);
        if (item) loadCase(item);
    });
    $("zbllTableBody").addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("tr[data-pattern]");
        if (!row) return;
        event.preventDefault();
        const item = cases.find((x) => x.pattern === row.dataset.pattern);
        if (item) loadCase(item);
    });

    let timer = 0;
    $("zbllSearch").addEventListener("input", (event) => {
        query = event.target.value;
        clearTimeout(timer);
        timer = setTimeout(renderTable, 120);
    });
}

function init() {
    if (!DB) {
        showError("编码表没有加载（data/zbll-codes.js）。");
        return;
    }
    $("zbllTotal").textContent = cases.length;
    const missing = DB.skipped || [];
    $("zbllNote").textContent = missing.length
        ? `已排除 ${missing.length} 条数据异常公式：${missing.join("、")}。`
        : "";
    initOrient();
    initPalette();
    initManual();
    initTool();
    initFilters();
    initTable();
    renderTable();
}

init();
