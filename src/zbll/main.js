// ZBLL 页面：编码表 + 状态出码工具 + 出码向导
//
// 状态来源：公式、编码、编码表、或手动填涂。
// 显示：顶面 / 前面颜色按 WCA 官方配色切换；方向只改观察角度。
// 位置显示（中文 / 官方字母）只改 <main> 上的 data-pos，两套标签由 CSS 切换。
import "../offlineNotice.js";
import { cubeThumbSVG, applyAlgToFacelets, normalizeYellowTop } from "../cubeThumb.js";
import { permutationParity } from "../scramble/wca/puzzles/lib/perm.js";
import {
    caseFacelets, canonicalize, describeEncoding, stateOfCode, classRepFacelets,
    cornerPermOf, edgePermsFor,
    CLASS_NAME, CLASS_ORDER, CORNER_LETTERS, EDGE_LETTERS,
    DIRECTION_LABEL, DIRECTION_ROWS, DIRECTION_MOVES,
} from "./code.js";
import {
    describeActions, actionSVG, actionText, actionType, direction, toMoves,
    CORNER_NAMES, CORNER_OFFICIAL, EDGE_NAMES, EDGE_OFFICIAL, TYPE_ORDER,
} from "./actions.js";

const DB = window.ZBLLCodeDB;
const cases = DB ? DB.cases : [];
const caseByPattern = new Map(cases.map((c) => [c.pattern, c]));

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

// 7 个类的读法，标准朝向图下面直接写给人看
const CLASS_READ = {
    H: "四角全拧，1 / 2 交替",
    P: "四角全拧，两个 1 挨着",
    U: "两个 0 相邻，另两个一 2 一 1",
    T: "两个 0 相邻，另两个一 1 一 2",
    L: "两个 0 对角，另两个一 1 一 2",
    S: "一个 0，其余全是 2",
    A: "一个 0，其余全是 1",
};

const view = {
    top: "yellow",
    front: "green",
    direction: 0,
};

// base：当前状态。name / alg 只有从编码表或公式载入时才有；code 只有从编码载入时才有。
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

// 位置同时备好中文和官方字母两套写法，页面按「位置显示」开关只显示一套。
function posText(zh, official) {
    return `<span class="zbll-pos-zh">${escapeHtml(zh)}</span><span class="zbll-pos-en">${escapeHtml(official)}</span>`;
}

// 「位置显示」开关：中文 / 官方字母。切换只改 <main> 上的 data-pos，CSS 决定显示哪套标签。
// 出码工具和出码向导各有一份开关，按下后一起变。
let posMode = "zh";
function posSwitchHTML() {
    return `<div class="zbll-pos" role="group" aria-label="位置显示">
        <button type="button" class="zbll-pos-btn" data-pos="zh" aria-pressed="${posMode === "zh"}">中文</button>
        <button type="button" class="zbll-pos-btn" data-pos="en" aria-pressed="${posMode === "en"}">官方字母</button>
    </div>`;
}

function setPositionMode(mode) {
    posMode = mode;
    $("zbllPage").dataset.pos = mode;
    document.querySelectorAll(".zbll-pos-btn").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.pos === mode));
    });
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

// 状态 → 角 / 棱动作。按状态串缓存，表格重绘时不用重算。
const actionCache = new Map();
function actionsOf(facelets) {
    let actions = actionCache.get(facelets);
    if (!actions) {
        actions = describeActions(facelets);
        actionCache.set(facelets, actions);
    }
    return actions;
}

// 细码 → 表内 case。AUF 变体也归到同一条公式。
function resolveCase(info) {
    const exact = info ? caseByPattern.get(info.pattern) : null;
    const variantTarget = info && DB.variants ? DB.variants[info.pattern] : null;
    const mapped = !exact && variantTarget ? caseByPattern.get(variantTarget) : null;
    return { caseInfo: exact || mapped, isVariant: !exact && !!mapped };
}

// 结果卡的公共部分：码、标签、白话、公式、备注，以及箭头图 + 状态图。
// 出码工具和出码向导共用；工具再补方向标签、编码原因和手动填涂提示。
// 动作白话和箭头图都按归一化后的标准朝向，和码里的角码 / 棱码一一对应。
function cardParts(info, opts = {}) {
    const { caseInfo, isVariant } = resolveCase(info);
    const pattern = caseInfo ? caseInfo.pattern : info.pattern;
    const actions = actionsOf(info.facelets);
    const notes = [];
    // 和规范码比，而不是和表内 case 的码比：细码归到 case 时不算“转了方向”
    if (opts.input && opts.input !== info.pattern) {
        notes.push(`你${opts.verb || "填"}的 ${opts.input} 转到规范方向后是 ${info.pattern}（顶面转 ${DIRECTION_MOVES[info.turns]}）。`);
    }
    if (isVariant) notes.push(`细码 ${info.pattern} 是 ${pattern} 的 AUF 变体，用同一条公式。`);
    if (opts.note) notes.push(opts.note);

    const main = `
        <div class="zbll-code" aria-label="编码 ${pattern}">${pattern}</div>
        <div class="zbll-result-meta">
            <span class="zbll-tag">类 ${escapeHtml(classLabel(pattern[0]))}</span>
            <span class="zbll-tag">角 ${pattern[2]}</span>
            <span class="zbll-tag">棱 ${pattern[4]}</span>
            ${isVariant ? `<span class="zbll-tag zbll-tag-note">AUF 变体 · 细码 ${info.pattern}</span>` : ""}
            ${opts.tags || ""}
        </div>
        <p class="zbll-plain"><b>角</b>${posText(actions.cornerText, actions.cornerOfficial)}<i>${actions.cornerType}</i></p>
        <p class="zbll-plain"><b>棱</b>${posText(actions.edgeText, actions.edgeOfficial)}<i>${actions.edgeType}</i></p>
        <div class="zbll-result-case">${opts.caseHTML || ""}</div>
        ${notes.map((n) => `<p class="zbll-note">${escapeHtml(n)}</p>`).join("")}`;

    const figures = `
        <figure class="zbll-figure">
            ${posSwitchHTML()}
            ${actionSVG(actions.cp, actions.ep, 168)}
            <figcaption>
                <span>动作箭头图（标准朝向）</span>
                <span><i class="zbll-act-key is-corner">蓝色实线 = 角块</i> · <i class="zbll-act-key is-edge">橙色虚线 = 棱块</i></span>
                <span>箭头 = 这块去了哪</span>
            </figcaption>
        </figure>
        <figure class="zbll-figure">
            ${opts.svg || ""}
            <figcaption>${escapeHtml(opts.svgCaption || "状态平面图")}</figcaption>
        </figure>`;
    return { main, figures };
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
    const svg = cubeThumbSVG(shown, manual.active ? 230 : 190, {
        colors: displayColors(),
        skipNormalize: true,
        interactive: manual.active,
        label: `${COLOR_INFO[view.top].name}顶、${COLOR_INFO[view.front].name}前的状态图`,
    });
    box.classList.toggle("zbll-edit", manual.active);

    if (!info) {
        box.innerHTML = `
            <div class="zbll-result-main">
                <div class="zbll-code zbll-code-empty" aria-label="还没有编码">—</div>
                <div class="zbll-result-meta"><span class="zbll-tag">${manual.active ? "继续填涂" : "无法识别"}</span></div>
                <div class="zbll-result-case">点格子填色，颜色合法时自动识别；中心块和下层固定，不用填。</div>
            </div>
            <div class="zbll-result-view">${svg}</div>`;
        return;
    }

    // 公式 / 编号：手动填涂时只认编码表，避免显示过期的公式
    const { caseInfo, isVariant } = resolveCase(info);
    const fromBase = !manual.active && base && base.alg && base.mode !== "scramble";
    const caseName = fromBase ? base.name : (caseInfo && caseInfo.name);
    const alg = fromBase ? base.alg : (caseInfo && caseInfo.alg);
    const formulaBlock = alg
        ? `${caseName ? `<b>${escapeHtml(caseName)}</b>` : ""}<code>${escapeHtml(alg)}</code>`
        : "编码表里没有匹配项（该状态可能不属于 ZBLL）";

    const reason = describeEncoding(info);
    const input = base && base.mode === "code" && view.direction === 0 ? base.code : null;
    const parts = cardParts(info, {
        caseHTML: formulaBlock,
        input,
        tags: `<span class="zbll-tag">方向 ${DIRECTION_MOVES[view.direction]}（${DIRECTION_LABEL[view.direction]}，第 ${view.direction + 1} 行 ${DIRECTION_ROWS[view.direction]} 任取）</span>`
            + `<span class="zbll-tag">配色 ${COLOR_INFO[view.top].name}顶 ${COLOR_INFO[view.front].name}前</span>`,
        svg,
        svgCaption: `状态平面图（${COLOR_INFO[view.top].name}顶 ${COLOR_INFO[view.front].name}前）`,
    });

    box.innerHTML = `
        <div class="zbll-result-main">
            ${parts.main}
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
        <div class="zbll-result-view zbll-figures">${parts.figures}</div>`;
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

// 读码：三位码 → 状态。表内码、细码、任意合法码都能拼出状态。
function loadFromCode() {
    const raw = $("zbllCode").value.toUpperCase().replace(/[^A-Z]/g, "");
    const facelets = raw.length === 3 ? stateOfCode(raw[0], raw[1], raw[2]) : null;
    if (!facelets) {
        showError("填三位码：类 H/P/U/T/L/S/A，角 A–X，棱 O–Z。例：H-B-P、L-Q-T。");
        return;
    }
    const info = canonicalize(facelets);
    if (!info) {
        showError("这个码拼出来的状态不是合法 ZBLL。");
        return;
    }
    exitManual();
    base = { facelets: info.facelets, mode: "code", code: `${raw[0]}-${raw[1]}-${raw[2]}` };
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
    $("zbllFromCode").addEventListener("click", loadFromCode);
    $("zbllCode").addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            loadFromCode();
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
        $("zbllCode").value = "";
        $("zbllResult").hidden = true;
        setDirection(0);
    });
}

// ---- 出码向导：选类 → 摆正 → 认角 → 认棱 ----
const sel = { cls: null, corner: null, edge: null, edgePar: null };

const cornerList = CORNER_LETTERS.split("").map((letter) => {
    const cp = cornerPermOf(letter);
    const perm = toMoves(cp);
    return {
        letter,
        cp,
        perm,
        par: permutationParity(cp),
        type: actionType(perm),
        dir: direction(perm),
        text: actionText(perm, CORNER_NAMES),
        official: actionText(perm, CORNER_OFFICIAL),
    };
});

// 棱的 12 种和角的奇偶绑定：同一奇偶下合法排列的集合相同，取一个代表角排列即可。
// cp 是 code.js 口径（位置 → 块），perm 是动作读法口径（原位 → 现在在哪）。
function edgeListFor(cp, par) {
    return edgePermsFor(cp).map((ep, rank) => {
        const perm = toMoves(ep);
        return {
            letter: EDGE_LETTERS[rank],
            perm,
            par,
            type: actionType(perm),
            dir: direction(perm),
            text: actionText(perm, EDGE_NAMES),
            official: actionText(perm, EDGE_OFFICIAL),
        };
    });
}
const EDGE_LIST_EVEN = edgeListFor(cornerPermOf("A"), 0); // A = 不动，偶排列
const EDGE_LIST_ODD = edgeListFor(cornerPermOf("B"), 1);  // B = 邻换，奇排列

function pickHTML(kind, x) {
    const svg = kind === "corner" ? actionSVG(x.perm, null, 76) : actionSVG(null, x.perm, 76);
    return `<button type="button" class="zbll-pick" data-kind="${kind}" data-letter="${x.letter}" data-par="${x.par}" aria-pressed="false">
        ${svg}
        <span class="zbll-pick-body">
            <span class="zbll-pick-letter">${x.letter}</span>
            <span class="zbll-pick-type">${x.type}${x.dir ? ` · ${x.dir}` : ""}</span>
            <span class="zbll-pick-text">${posText(x.text, x.official)}</span>
        </span>
    </button>`;
}

function pickGroupsHTML(kind, list) {
    return TYPE_ORDER.map((type) => {
        const items = list.filter((x) => x.type === type);
        if (!items.length) return "";
        return `<div class="zbll-pick-group">
            <div class="zbll-pick-group-title">${type}（${items.length}）</div>
            <div class="zbll-picks">${items.map((x) => pickHTML(kind, x)).join("")}</div>
        </div>`;
    }).join("");
}

function classPicture(letter, size) {
    return cubeThumbSVG(classRepFacelets(letter), size, {
        forceFlat: true,
        label: `${classLabel(letter)} 类标准朝向`,
    });
}

function renderWizard() {
    $("zbllClasses").innerHTML = CLASS_ORDER.map((letter) => `
        <button type="button" class="zbll-class-pick${sel.cls === letter ? " active" : ""}" data-cls="${letter}" aria-pressed="${sel.cls === letter}">
            ${classPicture(letter, 76)}
            <b>${classLabel(letter)}</b>
            <span>${CLASS_READ[letter]}</span>
        </button>`).join("");

    if (!sel.cls) {
        $("zbllAlign").textContent = "先在上面选类。";
        $("zbllAlignPic").innerHTML = "";
    } else {
        $("zbllAlign").innerHTML = `把顶面转到和这张图一样，再去认角、认棱。${sel.cls === "H" ? "H 类有两种摆法都算摆正，页面最后会告诉你规范码是哪种。" : ""}`;
        $("zbllAlignPic").innerHTML = classPicture(sel.cls, 120);
    }

    $("zbllCorners").innerHTML = pickGroupsHTML("corner", cornerList);

    const corner = cornerList.find((x) => x.letter === sel.corner);
    if (!corner) {
        $("zbllEdgeHint").textContent = "棱的 12 种和角有关：角是偶排列（不动 / 三换 / 双换）时一种，奇排列（邻换 / 对换 / 四换）时另一种。先选角，这里只留合法的那 12 张。";
        $("zbllEdges").innerHTML = `
            <div class="zbll-pick-group"><div class="zbll-pick-group-title">角为偶排列时</div>${pickGroupsHTML("edge", EDGE_LIST_EVEN)}</div>
            <div class="zbll-pick-group"><div class="zbll-pick-group-title">角为奇排列时</div>${pickGroupsHTML("edge", EDGE_LIST_ODD)}</div>`;
    } else {
        $("zbllEdgeHint").textContent = `角 ${corner.letter} 是${corner.par ? "奇" : "偶"}排列（${corner.type}），下面只列和它配得上的 12 种棱动作。`;
        $("zbllEdges").innerHTML = pickGroupsHTML("edge", edgeListFor(corner.cp, corner.par));
    }

    document.querySelectorAll("#zbllWizard .zbll-pick").forEach((btn) => {
        const on = (btn.dataset.kind === "corner" && btn.dataset.letter === sel.corner)
            || (btn.dataset.kind === "edge" && btn.dataset.letter === sel.edge && btn.dataset.par === String(sel.edgePar));
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-pressed", String(on));
    });

    renderWizardResult();
}

function renderWizardResult() {
    const out = $("zbllWizOut");
    const corner = cornerList.find((x) => x.letter === sel.corner);
    const missing = [];
    if (!sel.cls) missing.push("选类");
    if (!corner) missing.push("认角");
    if (!sel.edge) missing.push("认棱");
    if (missing.length) {
        out.hidden = false;
        out.innerHTML = `<p class="zbll-note">还差：${missing.join("、")}。</p>`;
        return;
    }
    const facelets = stateOfCode(sel.cls, sel.corner, sel.edge);
    const info = facelets ? canonicalize(facelets) : null;
    if (!info) {
        out.hidden = false;
        out.innerHTML = `<p class="zbll-error">这组动作拼出来的状态不是合法 ZBLL。</p>`;
        return;
    }
    const { caseInfo } = resolveCase(info);
    const parts = cardParts(info, {
        input: `${sel.cls}-${sel.corner}-${sel.edge}`,
        verb: "选",
        caseHTML: caseInfo
            ? `<b>${escapeHtml(caseInfo.name)}</b><code>${escapeHtml(caseInfo.alg)}</code>`
            : "编码表里没有匹配项（该状态可能不属于 ZBLL）",
        svg: cubeThumbSVG(info.facelets, 168, { forceFlat: true, label: "状态平面图" }),
        svgCaption: "状态平面图（黄顶绿前）",
    });
    out.hidden = false;
    out.innerHTML = `
        <div class="zbll-result-main">${parts.main}</div>
        <div class="zbll-result-view zbll-figures">${parts.figures}</div>`;
}

function initWizard() {
    $("zbllWizard").addEventListener("click", (event) => {
        const clsBtn = event.target.closest("[data-cls]");
        if (clsBtn) {
            sel.cls = clsBtn.dataset.cls;
            renderWizard();
            return;
        }
        const pick = event.target.closest(".zbll-pick");
        if (!pick) return;
        const { kind, letter, par } = pick.dataset;
        if (kind === "corner") {
            sel.corner = sel.corner === letter ? null : letter;
            const corner = cornerList.find((x) => x.letter === sel.corner);
            if (corner && sel.edge && sel.edgePar !== corner.par) sel.edge = null;
        } else {
            const parNum = Number(par);
            if (sel.edge === letter && sel.edgePar === parNum) {
                sel.edge = null;
            } else {
                sel.edge = letter;
                sel.edgePar = parNum;
            }
        }
        renderWizard();
    });
    renderWizard();
}

// ---- 表格 ----
let thumbObserver = null;

function visibleCases() {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
        if (filter !== "ALL" && c.clsLetter !== filter) return false;
        if (!q) return true;
        const a = actionsOf(c.state);
        return c.name.toLowerCase().includes(q)
            || c.pattern.toLowerCase().includes(q)
            || c.alg.toLowerCase().includes(q)
            || a.cornerText.includes(q) || a.edgeText.includes(q)
            || a.cornerType.includes(q) || a.edgeType.includes(q)
            || a.cornerOfficial.toLowerCase().includes(q) || a.edgeOfficial.toLowerCase().includes(q);
    });
}

function fillThumb(cell) {
    if (cell.dataset.done) return;
    cell.dataset.done = "1";
    cell.innerHTML = cubeThumbSVG(cell.dataset.state, 46, { forceFlat: true, label: "状态缩略图" });
}

// 状态缩略图只在滚进表格视口时才画，避免每次筛选都重画几百张。
function observeThumbs() {
    if (thumbObserver) thumbObserver.disconnect();
    const wrap = $("zbllTableWrap");
    const cells = wrap.querySelectorAll(".zbll-cell-thumb");
    if (!("IntersectionObserver" in window)) {
        cells.forEach(fillThumb);
        return;
    }
    thumbObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            fillThumb(entry.target);
            thumbObserver.unobserve(entry.target);
        }
    }, { root: wrap, rootMargin: "120px" });
    cells.forEach((cell) => thumbObserver.observe(cell));
}

function renderTable() {
    const rows = visibleCases();
    $("zbllTableBody").innerHTML = rows.map((c) => {
        const a = actionsOf(c.state);
        return `
        <tr data-pattern="${c.pattern}" tabindex="0" role="button" aria-label="载入 ${escapeHtml(c.name)}">
            <td class="zbll-cell-name">${escapeHtml(c.name.replace("ZBLL ", ""))}</td>
            <td><span class="zbll-code-pill">${c.pattern}</span></td>
            <td class="zbll-cell-act"><b>${a.cornerType}</b>${posText(a.cornerText, a.cornerOfficial)}</td>
            <td class="zbll-cell-act"><b>${a.edgeType}</b>${posText(a.edgeText, a.edgeOfficial)}</td>
            <td class="zbll-cell-thumb" data-state="${c.state}"></td>
            <td class="zbll-cell-alg"><code>${escapeHtml(c.alg)}</code></td>
        </tr>`;
    }).join("");
    $("zbllCount").textContent = `${rows.length} / ${cases.length} 条`;
    observeThumbs();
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
        const item = caseByPattern.get(row.dataset.pattern);
        if (item) loadCase(item);
    });
    $("zbllTableBody").addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("tr[data-pattern]");
        if (!row) return;
        event.preventDefault();
        const item = caseByPattern.get(row.dataset.pattern);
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
    $("zbllPage").addEventListener("click", (event) => {
        const btn = event.target.closest(".zbll-pos-btn");
        if (btn) setPositionMode(btn.dataset.pos);
    });
    initOrient();
    initPalette();
    initManual();
    initTool();
    initWizard();
    initFilters();
    initTable();
    renderTable();
}

init();
