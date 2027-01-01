// 「架构与依赖」板块：把 data/arch-map.js 的快照渲染成板块级架构导图与依赖清单。
// 纯前端、无外部依赖；数据由 tools/build-arch-map.mjs 生成。

import "./offlineNotice.js";
import { ARCH_MAP_DATA } from "../data/arch-map.js";

const DATA = ARCH_MAP_DATA;
const SVG_NS = "http://www.w3.org/2000/svg";
const KIND_TAGS = {
    pages: "PAGE",
    timer: "TIMER",
    scramble: "SCRAMBLE",
    formula: "FORMULA",
    bld: "BLD",
    zbll: "ZBLL",
    solver: "SOLVER",
    roux: "ROUX",
    hardware: "HARDWARE",
    data: "DATA",
    tests: "TESTS",
    tools: "TOOLS",
    external: "EXTERNAL",
};
// 参考分层图：接入层 → 业务模块 / 本地数据层 → 用户自己的设备 → 工程与外部。
const LAYERS = [
    {
        id: "access",
        step: "01",
        title: "接入层 · 响应式网页",
        subtitle: "HTML + CSS + 原生 ES Module，零框架、零构建",
        chips: ["HTML 页面", "CSS 设计令牌", "原生 ES Module", "无框架 / 无构建"],
    },
    { id: "business", step: "02", title: "业务模块", subtitle: "计时、打乱、训练、统计与专项功能" },
    { id: "storage", step: "03", title: "本地数据层", subtitle: "IndexedDB 成绩主库、localStorage 设置与静态数据" },
    {
        id: "runtime",
        step: "04",
        title: "用户自己的设备",
        subtitle: "浏览器运行时与外部能力降级",
        chips: ["Web Worker", "Web Bluetooth", "IndexedDB / localStorage", "cubing.js 失败降级", "无账号 · 无云端数据库"],
        footnote: "数据由用户掌握，无需账号和云端数据库。",
    },
    { id: "engineering", step: "05", title: "工程与外部", subtitle: "开发期测试、工具链与外部依赖，不进入前端运行时" },
];
const LAYER_INDEX = new Map(LAYERS.map((layer, index) => [layer.id, index]));

function svgNode(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const key of Object.keys(attrs || {})) node.setAttribute(key, attrs[key]);
    return node;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function collectLeaves(node, out = []) {
    if (node.children && node.children.length) {
        for (const child of node.children) collectLeaves(child, out);
    } else {
        out.push(node);
    }
    return out;
}

// 板块级卡片：每个 root 子节点就是一张卡，叶子节点是右侧详情里的模块清单。
const boards = (DATA.tree.children || []).map((node, index) => {
    const leaves = collectLeaves(node);
    const files = leaves.map((leaf) => leaf.meta && leaf.meta.file).filter(Boolean);
    const layerIndex = LAYER_INDEX.has(node.layer) ? LAYER_INDEX.get(node.layer) : LAYERS.length - 1;
    return {
        id: "b" + index,
        label: node.label,
        note: node.note || "",
        kind: node.kind,
        layerId: LAYERS[layerIndex].id,
        layerIndex,
        leaves,
        files,
    };
});
const boardById = new Map(boards.map((board) => [board.id, board]));
const boardByFile = new Map();
for (const board of boards) {
    for (const file of board.files) boardByFile.set(file, board);
}

// 跨板块依赖：统计 src 模块 import，再补上页面挂载的入口模块。
const edgeMap = new Map();
function addEdge(from, to) {
    if (!from || !to || from === to) return;
    const key = from.id + "->" + to.id;
    const edge = edgeMap.get(key) || { from, to, count: 0 };
    edge.count += 1;
    edgeMap.set(key, edge);
}
for (const mod of DATA.modules) {
    const from = boardByFile.get(mod.file);
    for (const target of mod.out) addEdge(from, boardByFile.get(target));
}
const pageBoard = boards.find((board) => board.kind === "pages");
if (pageBoard) {
    for (const leaf of pageBoard.leaves) {
        const match = String(leaf.note || "").match(/→\s*(src\/[^\s]+?\.js)/);
        if (match) addEdge(pageBoard, boardByFile.get(match[1]));
    }
}
const edges = [...edgeMap.values()];
const outgoing = new Map(boards.map((board) => [board.id, []]));
const incoming = new Map(boards.map((board) => [board.id, []]));
for (const edge of edges) {
    outgoing.get(edge.from.id).push(edge);
    incoming.get(edge.to.id).push(edge);
}
for (const list of outgoing.values()) list.sort((a, b) => b.count - a.count || a.to.label.localeCompare(b.to.label));
for (const list of incoming.values()) list.sort((a, b) => b.count - a.count || a.from.label.localeCompare(b.from.label));

const boardEl = document.getElementById("archBoard");
const canvasEl = document.getElementById("archCanvas");
const columnsEl = document.getElementById("archColumns");
const edgesSvg = document.getElementById("archEdges");
const detailEl = document.getElementById("archDetail");
const legend = document.getElementById("archLegend");
const searchInput = document.getElementById("archSearch");

const DEFAULT_BOARD_ID = boards.length ? boards[0].id : "";
let selectedId = DEFAULT_BOARD_ID;
let hoverId = null;
let currentQuery = "";
const cardEls = new Map();
let edgeEls = [];

function createBoardCard(board) {
    const card = el("button", "arch-board-card arch-kind-" + board.kind);
    card.type = "button";
    card.dataset.board = board.id;
    card.setAttribute("aria-pressed", board.id === selectedId ? "true" : "false");
    const top = el("span", "arch-card-top");
    top.append(
        el("span", "arch-card-tag", KIND_TAGS[board.kind] || String(board.kind).toUpperCase()),
        el("span", "arch-card-num", board.leaves.length + " 项")
    );
    card.append(top, el("span", "arch-card-title", board.label), el("span", "arch-card-note", board.note));
    const leaves = el("span", "arch-card-leaves");
    const names = board.leaves.map((leaf) => leaf.label);
    const limit = board.kind === "pages" ? 6 : 4;
    for (const name of names.slice(0, limit)) leaves.appendChild(el("span", "arch-card-leaf", name));
    if (names.length > limit) leaves.appendChild(el("span", "arch-card-leaf arch-card-more", "+" + (names.length - limit)));
    card.appendChild(leaves);
    card.addEventListener("click", () => selectBoard(board.id, true));
    card.addEventListener("mouseenter", () => setHover(board.id));
    card.addEventListener("mouseleave", () => clearHover(board.id));
    card.addEventListener("focus", () => setHover(board.id));
    card.addEventListener("blur", () => clearHover(board.id));
    return card;
}

function createLayerSection(layer) {
    const list = boards.filter((board) => board.layerId === layer.id);
    if (!list.length) return null;
    const section = el("section", "arch-layer arch-layer-" + layer.id);
    const head = el("div", "arch-layer-head");
    const heading = el("div", "arch-layer-heading");
    heading.append(el("h3", "arch-layer-title", layer.title), el("p", "arch-layer-sub", layer.subtitle));
    head.append(el("span", "arch-layer-step", layer.step), heading);
    section.appendChild(head);
    if (layer.chips && layer.chips.length) {
        const chips = el("div", "arch-layer-chips");
        for (const label of layer.chips) chips.appendChild(el("span", "arch-layer-chip", label));
        section.appendChild(chips);
    }
    const cards = el("div", "arch-layer-cards");
    for (const board of list) {
        const card = createBoardCard(board);
        cards.appendChild(card);
        cardEls.set(board.id, card);
    }
    section.appendChild(cards);
    if (layer.footnote) section.appendChild(el("p", "arch-layer-footnote", layer.footnote));
    return section;
}

function createArrow() {
    const arrow = el("div", "arch-layer-arrow", "↓");
    arrow.setAttribute("aria-hidden", "true");
    return arrow;
}

function renderBoard() {
    columnsEl.textContent = "";
    cardEls.clear();
    const layerById = new Map(LAYERS.map((layer) => [layer.id, layer]));
    const flow = el("div", "arch-flow");
    const access = createLayerSection(layerById.get("access"));
    if (access) flow.appendChild(access);
    flow.appendChild(createArrow());
    const pair = el("div", "arch-layer-pair");
    for (const id of ["business", "storage"]) {
        const section = createLayerSection(layerById.get(id));
        if (section) pair.appendChild(section);
    }
    if (pair.childNodes.length) flow.appendChild(pair);
    flow.appendChild(createArrow());
    for (const id of ["runtime", "engineering"]) {
        const section = createLayerSection(layerById.get(id));
        if (!section) continue;
        flow.appendChild(section);
        if (id === "runtime") flow.appendChild(createArrow());
    }
    columnsEl.appendChild(flow);
}

function setHover(id) {
    hoverId = id;
    updateEmphasis();
}

function clearHover(id) {
    if (hoverId !== id) return;
    hoverId = null;
    updateEmphasis();
}

function selectBoard(id, shouldScroll) {
    const board = boardById.get(id);
    if (!board) return;
    selectedId = id;
    hoverId = null;
    for (const [boardId, card] of cardEls) {
        const active = boardId === id;
        card.classList.toggle("is-selected", active);
        card.setAttribute("aria-pressed", active ? "true" : "false");
    }
    renderDetail(board);
    updateEmphasis();
    if (shouldScroll && cardEls.has(id)) cardEls.get(id).scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
}

function relationList(edgeList, direction) {
    if (!edgeList.length) {
        return el("p", "arch-detail-empty", direction === "out" ? "不依赖其他板块" : "没有其他板块依赖它");
    }
    const wrap = el("div", "arch-relation-list");
    for (const edge of edgeList) {
        const target = direction === "out" ? edge.to : edge.from;
        const button = el("button", "arch-relation");
        button.type = "button";
        button.title = direction === "out"
            ? "依赖 " + target.label + " · " + edge.count + " 条"
            : "被 " + target.label + " 依赖 · " + edge.count + " 条";
        button.append(el("span", "arch-relation-name", target.label), el("span", "arch-relation-count", String(edge.count)));
        button.addEventListener("click", () => selectBoard(target.id, true));
        wrap.appendChild(button);
    }
    return wrap;
}

function renderDetail(board) {
    detailEl.textContent = "";
    const layer = LAYERS[board.layerIndex];
    const eyebrow = el("div", "arch-detail-eyebrow");
    eyebrow.append(
        el("i", "arch-detail-dot arch-kind-" + board.kind),
        el("span", "", (KIND_TAGS[board.kind] || String(board.kind).toUpperCase()) + " · " + layer.title)
    );
    detailEl.appendChild(eyebrow);
    detailEl.appendChild(el("h2", "arch-detail-title", board.label));
    if (board.note) detailEl.appendChild(el("p", "arch-detail-desc", board.note));

    const outEdges = outgoing.get(board.id) || [];
    const inEdges = incoming.get(board.id) || [];
    const outSection = el("section", "arch-detail-section");
    outSection.append(el("h3", "arch-detail-sub", "依赖板块（" + outEdges.length + "）"), relationList(outEdges, "out"));
    detailEl.appendChild(outSection);

    const inSection = el("section", "arch-detail-section");
    inSection.append(el("h3", "arch-detail-sub", "被依赖（" + inEdges.length + "）"), relationList(inEdges, "in"));
    detailEl.appendChild(inSection);

    const modSection = el("section", "arch-detail-section");
    modSection.append(el("h3", "arch-detail-sub", "包含模块（" + board.leaves.length + "）"));
    const list = el("ul", "arch-detail-mods");
    for (const leaf of board.leaves) {
        const item = el("li", "arch-detail-mod");
        item.appendChild(el("span", "arch-detail-mod-name", leaf.label));
        if (leaf.note) item.appendChild(el("span", "arch-detail-mod-note", leaf.note));
        if (leaf.meta && leaf.meta.file) item.appendChild(el("code", "arch-detail-mod-file", leaf.meta.file));
        list.appendChild(item);
    }
    modSection.appendChild(list);
    detailEl.appendChild(modSection);
}

function buildPath(from, to, index) {
    if (to.x > from.x + from.w * 0.5) {
        const x1 = from.x + from.w;
        const y1 = from.y + from.h / 2;
        const x2 = to.x;
        const y2 = to.y + to.h / 2;
        const bend = Math.max(12, (x2 - x1) * 0.45);
        return "M" + x1 + "," + y1 + " C" + (x1 + bend) + "," + y1 + " " + (x2 - bend) + "," + y2 + " " + x2 + "," + y2;
    }
    if (Math.abs(to.x - from.x) < 2) {
        const x1 = from.x + from.w;
        const y1 = from.y + from.h / 2;
        const x2 = to.x + to.w;
        const y2 = to.y + to.h / 2;
        const bulge = 10 + (index % 3) * 5;
        return "M" + x1 + "," + y1 + " C" + (x1 + bulge) + "," + y1 + " " + (x2 + bulge) + "," + y2 + " " + x2 + "," + y2;
    }
    const x1 = from.x;
    const y1 = from.y + from.h / 2;
    const x2 = to.x + to.w;
    const y2 = to.y + to.h / 2;
    const bend = Math.max(12, (x1 - x2) * 0.45);
    return "M" + x1 + "," + y1 + " C" + (x1 - bend) + "," + y1 + " " + (x2 + bend) + "," + y2 + " " + x2 + "," + y2;
}

function cardRect(boardId) {
    const card = cardEls.get(boardId);
    if (!card) return null;
    const rect = card.getBoundingClientRect();
    const base = boardEl.getBoundingClientRect();
    return { x: rect.left - base.left, y: rect.top - base.top, w: rect.width, h: rect.height };
}

function updateEmphasis() {
    const focus = hoverId || selectedId;
    const linked = new Set();
    if (focus) {
        for (const edge of edges) {
            if (edge.from.id === focus) linked.add(edge.to.id);
            if (edge.to.id === focus) linked.add(edge.from.id);
        }
    }
    for (const [id, card] of cardEls) {
        const matchesQuery = !currentQuery || card.classList.contains("is-match");
        card.classList.toggle("is-focus", id === focus);
        card.classList.toggle("is-linked", Boolean(focus && linked.has(id) && matchesQuery));
    }
    for (const { el: path, edge } of edgeEls) {
        const matchesQuery = !currentQuery
            || (cardEls.get(edge.from.id).classList.contains("is-match") && cardEls.get(edge.to.id).classList.contains("is-match"));
        const active = Boolean(focus && (edge.from.id === focus || edge.to.id === focus));
        path.classList.toggle("is-active", Boolean(active && matchesQuery));
        path.classList.toggle("is-dim", Boolean((focus && !active) || (currentQuery && !matchesQuery)));
    }
}

function drawEdges() {
    edgesSvg.textContent = "";
    edgeEls = [];
    if (!edges.length) return;
    const rects = new Map();
    for (const board of boards) rects.set(board.id, cardRect(board.id));
    const width = Math.max(1, boardEl.scrollWidth);
    const height = Math.max(1, boardEl.scrollHeight);
    edgesSvg.setAttribute("width", String(width));
    edgesSvg.setAttribute("height", String(height));
    edgesSvg.setAttribute("viewBox", "0 0 " + width + " " + height);
    edges.forEach((edge, index) => {
        const from = rects.get(edge.from.id);
        const to = rects.get(edge.to.id);
        if (!from || !to) return;
        const path = svgNode("path", { d: buildPath(from, to, index), class: "arch-edge" });
        edgesSvg.appendChild(path);
        edgeEls.push({ el: path, edge });
    });
    updateEmphasis();
}

let drawFrame = 0;
function scheduleDrawEdges() {
    if (drawFrame) cancelAnimationFrame(drawFrame);
    drawFrame = requestAnimationFrame(() => {
        drawFrame = 0;
        drawEdges();
    });
}

function renderLegend() {
    legend.textContent = "";
    const sample = el("i", "arch-edge-sample");
    legend.append(sample, el("span", "", "连线 = 页面挂载 / 模块 import 依赖"));
}

function applySearch() {
    currentQuery = searchInput.value.trim().toLowerCase();
    let firstMatch = null;
    for (const board of boards) {
        const card = cardEls.get(board.id);
        const haystack = [
            board.label,
            board.note,
            ...board.leaves.map((leaf) => [leaf.label, leaf.note || "", leaf.meta && leaf.meta.file ? leaf.meta.file : ""].join(" ")),
        ].join(" ").toLowerCase();
        const match = !currentQuery || haystack.includes(currentQuery);
        card.classList.toggle("is-match", Boolean(currentQuery && match));
        card.classList.toggle("is-dim", Boolean(currentQuery && !match));
        if (currentQuery && match && !firstMatch) firstMatch = board;
    }
    updateEmphasis();
    return firstMatch;
}

// 视图切换
for (const tab of document.querySelectorAll(".arch-tab")) {
    tab.addEventListener("click", () => {
        for (const other of document.querySelectorAll(".arch-tab")) other.classList.remove("active");
        for (const viewEl of document.querySelectorAll(".arch-view")) viewEl.classList.remove("active");
        tab.classList.add("active");
        document.getElementById("arch-view-" + tab.dataset.view).classList.add("active");
        if (tab.dataset.view === "map") scheduleDrawEdges();
    });
}

// 统计：默认只显示笼统标签，点开看说明（说明不带具体文件名）
const stats = document.getElementById("archStats");
const statItems = [
    [DATA.meta.srcCount, "个前端模块", "计时、训练、公式等能力按模块拆开，页面只加载自己需要的部分。"],
    [(DATA.meta.srcLoc / 1000).toFixed(1) + "k", "行源码", "前端业务与引擎源码规模，不含第三方 CDN。"],
    [DATA.meta.testCount, "项自动化测试", "用 Node 内置测试跑纯逻辑与对账，不另装测试框架。"],
    [DATA.meta.guardCount, "项质量守卫", "自动核对文档、数据归属、能力索引等是否悄悄漂移。"],
    ["0", "个运行时依赖", "线上页面不装任何 npm 运行时包，无构建步骤，打开即可跑。"],
    [DATA.meta.generated, "更新日期", "架构快照最近一次从源码生成的日期。"],
];
for (const [value, label, detail] of statItems) {
    const card = el("details", "arch-stat");
    const summary = el("summary", "arch-stat-summary");
    summary.append(el("b", "", String(value)), el("span", "", label));
    card.append(summary, el("p", "arch-stat-detail", detail));
    stats.appendChild(card);
}
stats.addEventListener("toggle", (event) => {
    const opened = event.target;
    if (!(opened instanceof HTMLDetailsElement) || !opened.open) return;
    for (const other of stats.querySelectorAll("details.arch-stat")) {
        if (other !== opened) other.open = false;
    }
}, true);

// 搜索
searchInput.addEventListener("input", applySearch);
searchInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const first = applySearch();
    if (first) selectBoard(first.id, true);
});

document.getElementById("archReset").addEventListener("click", () => {
    searchInput.value = "";
    currentQuery = "";
    applySearch();
    selectBoard(DEFAULT_BOARD_ID, false);
    canvasEl.scrollTo({ top: 0, left: 0, behavior: "smooth" });
});
document.getElementById("archFullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().then(() => setTimeout(drawEdges, 120)).catch(() => {});
});
document.addEventListener("fullscreenchange", () => setTimeout(drawEdges, 60));
window.addEventListener("resize", scheduleDrawEdges);
if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(scheduleDrawEdges);
    observer.observe(boardEl);
    observer.observe(canvasEl);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleDrawEdges);

// 模块依赖
const depList = document.getElementById("archDepList");
const depSearch = document.getElementById("archDepSearch");
const depCount = document.getElementById("archDepCount");
const groups = new Map();
for (const mod of DATA.modules) {
    const parts = mod.file.split("/");
    let key = parts.length > 2 ? parts[0] + "/" + parts[1] : parts[0];
    if (mod.file.startsWith("src/scramble/wca/puzzles/")) key = "src/scramble/wca/puzzles";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mod);
}

function renderDeps() {
    const query = depSearch.value.trim().toLowerCase();
    depList.textContent = "";
    let shown = 0;
    for (const key of [...groups.keys()].sort()) {
        const items = groups.get(key).filter((mod) => !query || mod.file.toLowerCase().includes(query));
        if (!items.length) continue;
        depList.appendChild(el("div", "arch-group-title", key + " · " + items.length));
        for (const mod of items) {
            shown += 1;
            const card = el("div", "arch-mod");
            const head = el("div", "arch-mod-head");
            head.append(
                el("span", "arch-mod-path", mod.file),
                el("span", "arch-mod-count", "入 " + mod.inDegree + " · 出 " + mod.out.length + " · " + (mod.size / 1024).toFixed(1) + " KB")
            );
            card.appendChild(head);
            const chips = el("div", "arch-chips");
            if (mod.out.length === 0) chips.appendChild(el("span", "arch-chip arch-chip-muted", "无 src 内部依赖（可能仅用 CDN / 浏览器 API）"));
            for (const target of mod.out) {
                const chip = el("span", "arch-chip", target.replace("src/", ""));
                chip.title = target;
                chips.appendChild(chip);
            }
            card.appendChild(chips);
            depList.appendChild(card);
        }
    }
    depCount.textContent = "显示 " + shown + " / " + DATA.modules.length + " 个模块";
}
depSearch.addEventListener("input", renderDeps);

const topDep = document.getElementById("archTopDep");
const maxIn = DATA.topDepended.length ? DATA.topDepended[0][1] : 1;
for (const [file, count] of DATA.topDepended) {
    const row = el("div", "arch-bar-row");
    const name = el("span", "arch-bar-name", file.replace("src/", ""));
    name.title = file;
    const bar = el("span", "arch-bar");
    bar.style.width = Math.max(4, Math.round((count / maxIn) * 150)) + "px";
    row.append(name, bar, el("span", "arch-bar-num", String(count)));
    topDep.appendChild(row);
}

renderBoard();
renderLegend();
selectBoard(DEFAULT_BOARD_ID, false);
renderDeps();
drawEdges();
scheduleDrawEdges();
