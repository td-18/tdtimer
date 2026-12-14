// 「架构与依赖」板块：把 data/arch-map.js 的快照渲染成可折叠导图与依赖清单。
// 纯前端、无外部依赖；数据由 tools/build-arch-map.mjs 生成。

import { ARCH_MAP_DATA } from "../data/arch-map.js";

const DATA = ARCH_MAP_DATA;
const SVG_NS = "http://www.w3.org/2000/svg";
const KIND_LABELS = {
    root: "根",
    pages: "页面入口",
    timer: "计时·成绩",
    scramble: "打乱引擎",
    formula: "公式·训练",
    bld: "盲拧",
    zbll: "ZBLL",
    solver: "求解器",
    hardware: "蓝牙硬件",
    data: "数据",
    tests: "测试·守卫",
    tools: "工具链",
    external: "外部依赖",
};

const H_GAP = 300;
const V_GAP = 42;

function svgNode(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const key of Object.keys(attrs || {})) el.setAttribute(key, attrs[key]);
    return el;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

const measureCanvas = document.createElement("canvas");
const measureCtx = measureCanvas.getContext("2d");
measureCtx.font = '600 13px "Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
function measure(label) {
    return Math.max(64, Math.ceil(measureCtx.measureText(label).width) + 26);
}

let idSeq = 0;
const allTreeNodes = [];

function prepare(node, parent, depth) {
    node.id = "n" + (idSeq += 1);
    node.parent = parent;
    node.depth = depth;
    node.w = measure(node.label);
    node.h = 30;
    node.collapsed = Boolean(node.children && depth >= 1);
    allTreeNodes.push(node);
    if (node.children) for (const child of node.children) prepare(child, node, depth + 1);
}

prepare(DATA.tree, null, 0);

const scene = document.getElementById("archScene");
const svg = document.getElementById("archSvg");
const tip = document.getElementById("archTip");
const view = { k: 1, tx: 40, ty: 40 };
let nodeEls = [];

function walkVisible(node, fn) {
    fn(node);
    if (!node.collapsed && node.children) for (const child of node.children) walkVisible(child, fn);
}

function layout() {
    let cursor = 0;
    (function place(node) {
        if (node.collapsed || !node.children) {
            node.y = cursor;
            cursor += V_GAP;
        } else {
            for (const child of node.children) place(child);
            node.y = (node.children[0].y + node.children[node.children.length - 1].y) / 2;
        }
        node.x = node.depth * H_GAP + 20;
    })(DATA.tree);
    return cursor;
}

function applyTransform() {
    scene.setAttribute("transform", "translate(" + view.tx + "," + view.ty + ") scale(" + view.k + ")");
}

function fitView() {
    const width = svg.clientWidth || 1000;
    const height = svg.clientHeight || 600;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    walkVisible(DATA.tree, (node) => {
        minX = Math.min(minX, node.x);
        maxX = Math.max(maxX, node.x + node.w);
        minY = Math.min(minY, node.y);
        maxY = Math.max(maxY, node.y);
    });
    const cw = Math.max(1, maxX - minX);
    const ch = Math.max(1, maxY - minY + 30);
    view.k = Math.max(0.28, Math.min(1, (width - 90) / cw, (height - 70) / ch));
    view.tx = 30 - minX * view.k + Math.max(0, (width - 60 - cw * view.k) / 2);
    view.ty = (height - ch * view.k) / 2 - (minY - 15) * view.k;
    applyTransform();
}

function render() {
    layout();
    scene.textContent = "";
    nodeEls = [];
    const edges = svgNode("g");
    const nodes = svgNode("g");
    scene.append(edges, nodes);

    walkVisible(DATA.tree, (node) => {
        const parent = node.parent;
        if (parent) {
            const x1 = parent.x + parent.w;
            const y1 = parent.y;
            const x2 = node.x;
            const y2 = node.y;
            const mx = (x1 + x2) / 2;
            edges.appendChild(svgNode("path", {
                d: "M" + x1 + "," + y1 + " C" + mx + "," + y1 + " " + mx + "," + y2 + " " + x2 + "," + y2,
                class: "arch-edge",
            }));
        }

        const group = svgNode("g", {
            class: "arch-node arch-kind-" + node.kind,
            transform: "translate(" + node.x + "," + node.y + ")",
        });
        group.dataset.id = node.id;
        group.appendChild(svgNode("rect", {
            x: 0,
            y: -node.h / 2,
            width: node.w,
            height: node.h,
            rx: 9,
        }));
        const text = svgNode("text", { x: 13, y: 4.5 });
        text.textContent = node.label;
        group.appendChild(text);
        if (node.children) {
            const badge = svgNode("text", { x: node.w - 13, y: 4.5, "text-anchor": "end", class: "arch-badge" });
            badge.textContent = node.collapsed ? "+" : "−";
            group.appendChild(badge);
        }
        group.addEventListener("click", (event) => {
            event.stopPropagation();
            if (!node.children) return;
            const sx = node.x * view.k + view.tx;
            const sy = node.y * view.k + view.ty;
            node.collapsed = !node.collapsed;
            render();
            view.tx = sx - node.x * view.k;
            view.ty = sy - node.y * view.k;
            applyTransform();
        });
        group.addEventListener("mousemove", (event) => showTip(event, node));
        group.addEventListener("mouseleave", hideTip);
        nodes.appendChild(group);
        nodeEls.push(group);
    });

    applyTransform();
}

function showTip(event, node) {
    const note = node.note ? escapeHtml(node.note) : "<em>" + escapeHtml(KIND_LABELS[node.kind] || "") + "</em>";
    const file = node.meta && node.meta.file ? '<div class="arch-tip-file">' + escapeHtml(node.meta.file) + "</div>" : "";
    tip.innerHTML = "<b>" + escapeHtml(node.label) + "</b>" + note + file;
    const rect = svg.getBoundingClientRect();
    let x = event.clientX - rect.left + 14;
    let y = event.clientY - rect.top + 14;
    if (x + 330 > rect.width) x = Math.max(8, rect.width - 340);
    if (y + 90 > rect.height) y = Math.max(8, event.clientY - rect.top - 80);
    tip.style.left = x + "px";
    tip.style.top = y + "px";
    tip.style.opacity = "1";
}

function hideTip() {
    tip.style.opacity = "0";
}

// 视图切换
for (const tab of document.querySelectorAll(".arch-tab")) {
    tab.addEventListener("click", () => {
        for (const other of document.querySelectorAll(".arch-tab")) other.classList.remove("active");
        for (const viewEl of document.querySelectorAll(".arch-view")) viewEl.classList.remove("active");
        tab.classList.add("active");
        document.getElementById("arch-view-" + tab.dataset.view).classList.add("active");
        if (tab.dataset.view === "map") fitView();
    });
}

// 图例
const legend = document.getElementById("archLegend");
for (const kind of Object.keys(KIND_LABELS)) {
    if (kind === "root") continue;
    const item = el("span");
    const swatch = el("i", "arch-swatch arch-kind-" + kind);
    item.append(swatch, document.createTextNode(KIND_LABELS[kind]));
    legend.appendChild(item);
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
const search = document.getElementById("archSearch");
search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    for (const group of nodeEls) group.classList.remove("arch-match", "arch-dim");
    if (!query) {
        fitView();
        return;
    }
    const hits = allTreeNodes.filter((node) => {
        const file = node.meta && node.meta.file ? node.meta.file : "";
        return node.label.toLowerCase().includes(query) || (node.note || "").toLowerCase().includes(query) || file.toLowerCase().includes(query);
    });
    for (const hit of hits) {
        let parent = hit.parent;
        while (parent) {
            parent.collapsed = false;
            parent = parent.parent;
        }
    }
    render();
    const hitIds = new Set(hits.map((hit) => hit.id));
    for (const group of nodeEls) group.classList.add(hitIds.has(group.dataset.id) ? "arch-match" : "arch-dim");
    if (hits.length) {
        const first = hits[0];
        view.k = Math.max(0.75, Math.min(1.2, view.k));
        view.tx = 70 - first.x * view.k;
        view.ty = (svg.clientHeight || 400) / 2 - first.y * view.k;
        applyTransform();
    }
});

document.getElementById("archReset").addEventListener("click", fitView);
document.getElementById("archExpand").addEventListener("click", () => {
    for (const node of allTreeNodes) node.collapsed = false;
    render();
    fitView();
});
document.getElementById("archCollapse").addEventListener("click", () => {
    for (const node of allTreeNodes) if (node.children && node.depth >= 1) node.collapsed = true;
    render();
    fitView();
});
document.getElementById("archFullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().then(() => setTimeout(fitView, 120)).catch(() => {});
});

// 缩放与平移
svg.addEventListener("wheel", (event) => {
    event.preventDefault();
    const rect = svg.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    const next = Math.max(0.35, Math.min(2.2, view.k * factor));
    view.tx = mx - (mx - view.tx) * (next / view.k);
    view.ty = my - (my - view.ty) * (next / view.k);
    view.k = next;
    applyTransform();
}, { passive: false });

let drag = null;
svg.addEventListener("mousedown", (event) => {
    drag = { x: event.clientX, y: event.clientY, tx: view.tx, ty: view.ty };
    svg.classList.add("arch-drag");
});
window.addEventListener("mousemove", (event) => {
    if (!drag) return;
    view.tx = drag.tx + (event.clientX - drag.x);
    view.ty = drag.ty + (event.clientY - drag.y);
    applyTransform();
});
window.addEventListener("mouseup", () => {
    drag = null;
    svg.classList.remove("arch-drag");
});
window.addEventListener("resize", fitView);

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

render();
fitView();
renderDeps();
