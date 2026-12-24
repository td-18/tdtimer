// ZBLL 编码的「动作」读法：把顶层 4 元排列说成人话、画成箭头图。
//
// 约定：perm[home] = 这块现在所在的位置。循环分解后就是「哪块去了哪」，
// 例：角排列 [0,1,3,2] → 左后 ↔ 右后；棱排列 [0,2,1,3] → 前 ↔ 左。
// 这里只管显示，不改状态、不改编码；状态读取与拼装都在 code.js。

import { readState } from "./code.js";

// 位置名与俯视图坐标。俯视：前在下、右在右。
export const CORNER_NAMES = ["右前", "左前", "左后", "右后"]; // URF UFL ULB UBR
export const EDGE_NAMES = ["右", "前", "左", "后"];           // UR UF UL UB
// 官方位置字母，和 code.js 的贴纸表一致。
export const CORNER_OFFICIAL = ["URF", "UFL", "ULB", "UBR"];
export const EDGE_OFFICIAL = ["UR", "UF", "UL", "UB"];
// 动作类型按认图顺序排：先看有没有动，再看动了几块、怎么动。
export const TYPE_ORDER = ["不动", "邻换", "对换", "三换", "四换", "双换"];

const CORNER_SLOTS = [[80, 80], [20, 80], [20, 20], [80, 20]];
const EDGE_SLOTS = [[80, 50], [50, 80], [20, 50], [50, 20]];

// code.js 的 cp / ep 是「第 i 个位置上放的是哪一块」；动作读法用「原位 → 现在在哪」。
// 两者互为逆排列，在边界上换算一次，之后一律按「原位 → 现在在哪」解释。
export function toMoves(perm) {
    const moves = new Array(perm.length);
    for (let position = 0; position < perm.length; position++) moves[perm[position]] = position;
    return moves;
}

// 循环分解：只返回长度 ≥ 2 的循环，顺序是「原位 → 现在在哪」。
export function cycles(perm) {
    const seen = new Set();
    const out = [];
    for (let i = 0; i < perm.length; i++) {
        if (seen.has(i)) continue;
        const cycle = [];
        let j = i;
        while (!seen.has(j)) {
            seen.add(j);
            cycle.push(j);
            j = perm[j];
        }
        if (cycle.length > 1) out.push(cycle);
    }
    return out;
}

function isAdjacent(a, b) {
    return (a + 1) % 4 === b || (b + 1) % 4 === a;
}

// 动作类型：不动 / 邻换 / 对换 / 三换 / 四换 / 双换。
export function actionType(perm) {
    const list = cycles(perm);
    if (!list.length) return "不动";
    if (list.length === 2) return "双换";
    const cycle = list[0];
    if (cycle.length === 2) return isAdjacent(cycle[0], cycle[1]) ? "邻换" : "对换";
    return cycle.length === 3 ? "三换" : "四换";
}

// 轮换方向：位置按 0→1→2→3 顺时针排（俯视、前在下）。
// 三换顺时针的步长是 1/1/2，逆时针是 3/3/2；四换全是 1 或全是 3 才算纯方向，
// 混合的（两个位置顺移、两个位置跨到对角）返回空串。
export function direction(perm) {
    const list = cycles(perm);
    if (list.length !== 1 || list[0].length < 3) return "";
    const cycle = list[0];
    let forward = 0;
    let backward = 0;
    for (let i = 0; i < cycle.length; i++) {
        const step = (cycle[(i + 1) % cycle.length] - cycle[i] + 4) % 4;
        if (step === 1) forward++;
        else if (step === 3) backward++;
    }
    if (backward === 0) return "顺";
    if (forward === 0) return "逆";
    return "";
}

// 白话：两两互换写「A ↔ B」，三换 / 四换写箭头路径；names 传中文名或官方字母。
export function actionText(perm, names) {
    const list = cycles(perm);
    if (!list.length) return "不动";
    return list.map((cycle) => (cycle.length === 2
        ? `${names[cycle[0]]} ↔ ${names[cycle[1]]}`
        : `${cycle.map((i) => names[i]).join(" → ")} → ${names[cycle[0]]}`)).join("；");
}

// 读一个状态的角 / 棱动作：类型、白话（中文与官方字母两套）和排列本身（原位 → 现在在哪）。
export function describeActions(facelets) {
    const state = readState(facelets);
    if (!state) return null;
    const cp = toMoves(state.cp.slice(0, 4));
    const ep = toMoves(state.ep.slice(0, 4));
    return {
        cp,
        ep,
        cornerType: actionType(cp),
        edgeType: actionType(ep),
        cornerText: actionText(cp, CORNER_NAMES),
        edgeText: actionText(ep, EDGE_NAMES),
        cornerOfficial: actionText(cp, CORNER_OFFICIAL),
        edgeOfficial: actionText(ep, EDGE_OFFICIAL),
    };
}

// 一条箭头：both 为真时两端都有箭头（两两互换）。kind 决定角块 / 棱块的配色与线型。
function arrow(a, b, both, kind) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const margin = 12;
    const head = 5.5;
    const half = 3.2;
    const start = [a[0] + ux * margin, a[1] + uy * margin];
    const end = [b[0] - ux * margin, b[1] - uy * margin];
    const tip = (point, dir) => {
        const bx = point[0] - dir[0] * head;
        const by = point[1] - dir[1] * head;
        const nx = -dir[1] * half;
        const ny = dir[0] * half;
        return `<polygon class="zbll-act-head is-${kind}" points="${point[0].toFixed(1)},${point[1].toFixed(1)} ${(bx + nx).toFixed(1)},${(by + ny).toFixed(1)} ${(bx - nx).toFixed(1)},${(by - ny).toFixed(1)}"/>`;
    };
    const cut = both ? head * 0.8 : 0;
    const x1 = start[0] + ux * cut;
    const y1 = start[1] + uy * cut;
    const x2 = end[0] - ux * head * 0.8;
    const y2 = end[1] - uy * head * 0.8;
    let out = `<line class="zbll-act-line is-${kind}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    out += tip(end, [ux, uy]);
    if (both) out += tip(start, [-ux, -uy]);
    return out;
}

// 相邻两角的连线会压住中间的棱位，往中心挪一点。
function shifted(a, b, amount) {
    const dx = 50 - (a[0] + b[0]) / 2;
    const dy = 50 - (a[1] + b[1]) / 2;
    const len = Math.hypot(dx, dy);
    if (len < 1) return [a, b];
    const ox = (dx / len) * amount;
    const oy = (dy / len) * amount;
    return [[a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy]];
}

// 动作箭头图：四角四棱的俯视示意，箭头从「原位」指向「现在在哪」。
// cornerPerm / edgePerm 可以只给一个，另一个的格子留白。
// 角块和棱块用不同颜色与线型区分（角块 is-corner，棱块 is-edge，样式在 styles.css）。
// 每个格子同时放中文名和官方字母两套标签，由页面上的「位置显示」开关决定显示哪套。
export function actionSVG(cornerPerm, edgePerm, size) {
    const moved = { corner: new Set(), edge: new Set() };
    const arrows = [];
    const collect = (perm, slots, key) => {
        if (!perm) return;
        for (const cycle of cycles(perm)) {
            cycle.forEach((p) => moved[key].add(p));
            if (cycle.length === 2) {
                // 两两互换只画一条双向箭头
                let a = slots[cycle[0]];
                let b = slots[cycle[1]];
                if (key === "corner" && isAdjacent(cycle[0], cycle[1])) {
                    [a, b] = shifted(a, b, 13);
                }
                arrows.push(arrow(a, b, true, key));
                continue;
            }
            for (let i = 0; i < cycle.length; i++) {
                const from = cycle[i];
                const to = cycle[(i + 1) % cycle.length];
                let a = slots[from];
                let b = slots[to];
                if (key === "corner" && isAdjacent(from, to)) {
                    [a, b] = shifted(a, b, 13);
                }
                arrows.push(arrow(a, b, false, key));
            }
        }
    };
    collect(cornerPerm, CORNER_SLOTS, "corner");
    collect(edgePerm, EDGE_SLOTS, "edge");

    const slotParts = (points, names, official, set, box, kind) => points.map((p, i) => {
        const on = set.has(i);
        const label = (cls, text, fontSize) => `<text class="zbll-act-label ${cls}" x="${p[0]}" y="${p[1]}" text-anchor="middle" dominant-baseline="central" font-size="${fontSize}">${text}</text>`;
        return `<rect class="zbll-act-slot is-${kind}${on ? " on" : ""}" x="${p[0] - box / 2}" y="${p[1] - box / 2}" width="${box}" height="${box}" rx="3"/>`
            + label("zbll-pos-zh", names[i], names[i].length > 1 ? 6.4 : 8)
            + label("zbll-pos-en", official[i], 5.6);
    }).join("");

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="顶层动作箭头图">`
        + `<rect class="zbll-act-face" x="20" y="20" width="60" height="60" rx="4"/>`
        + `<rect class="zbll-act-center" x="42" y="42" width="16" height="16" rx="2"/>`
        + slotParts(CORNER_SLOTS, CORNER_NAMES, CORNER_OFFICIAL, moved.corner, 18, "corner")
        + slotParts(EDGE_SLOTS, EDGE_NAMES, EDGE_OFFICIAL, moved.edge, 14, "edge")
        + arrows.join("")
        + `</svg>`;
}
