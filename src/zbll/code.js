// ZBLL 编码：把 54 个贴纸压成 3 个字符
//
// ─────────────────────────────────────────────────────────────
// 一、先看结论：一条码长什么样
//
//     H-B-P
//     │ │ └─ 棱码：四个棱块的排列（12 种，O–Z）
//     │ └─── 角码：四个角块的排列（24 种，A–X）
//     └───── 类：顶层四角的朝向（7 类）
//
// 例：H-B-P 表示
//   H：四角全拧，1/2 两种拧法交替（原文的 H 类）
//   B：角排列序号 1 → [URF, UFL, ULB, UBR] = [0,1,3,2]，最后两块互换
//   P：棱排列序号 1 → 角排列定下后，12 种合法棱排列里的第 2 个
//
// 方向（0 / U / U2 / U'）不写进图案码：同一个图案转一下 U 还是同一个 case，
// 方向是复原时现场读的，表示“还要转几下 U 才能摆正”。
//
// ─────────────────────────────────────────────────────────────
// 二、为什么要拆成“类 + 角码 + 棱码”
//
// ZBLL 的顶层只剩 8 个块：4 个角、4 个棱。
// 一个状态 = 这 8 个块“谁在哪个位置” + 角块“往哪边拧”。
// 所以只要记住三件事，状态就唯一确定了：
//   1. 角块朝向（类）
//   2. 角块排列（角码）
//   3. 棱块排列（棱码）
//
// 原文用“6 个视觉子形”压缩角块、用“两棱一角”读棱块；那套子形要靠图片，
// 纯文字复现不了。这里改成直接数角块/棱块排列，条条唯一，不会撞码。
//
// ─────────────────────────────────────────────────────────────
// 三、贴纸怎么编号（读代码前先看这个）
//
// 一个状态用 54 个字母表示，顺序固定：u r f d l b，每面 3×3，从左上到右下。
//
//   u 面：0–8      r 面：9–17     f 面：18–26
//   d 面：27–35    l 面：36–44    b 面：45–53
//
// 行/列方向以“拿着魔方看这个面”为准：
//   U 面第 0 行靠后，D 面第 0 行靠前，R 面第 0 行在上、第 0 列靠前。
// 例：u 面右下角是 8，r 面左上角是 9，d 面左上角是 27。
//
// 想看真实数据：data/zbll-codes.js 里每条都有 state 字段，就是这 54 个字母。

import { applyAlgToFacelets, SOLVED_FACELETS } from "../cubeThumb.js";
import { invertAlg } from "../algInverse.js";
// 排列奇偶复用打乱引擎的排列工具，不另写一份。
import { permutationParity } from "../scramble/wca/puzzles/lib/perm.js";

// 每个面在 54 个位置里的起点
const FACE_BASE = { u: 0, r: 9, f: 18, d: 27, l: 36, b: 45 };

// 面 + 第几行 + 第几列 → 54 个位置里的下标
const idx = (face, row, col) => FACE_BASE[face] + row * 3 + col;

// 每个角块位置上，3 张贴纸是哪 3 张。
// 顺序沿用 Kociemba 的约定，第 1 张是“u/d 面那张”，所以朝向 co 直接就是
// “u/d 颜色出现在第几张”：0 = 朝上/朝下，1 或 2 = 拧了。
const CORNER_STICKERS = [
    [idx("u", 2, 2), idx("r", 0, 0), idx("f", 0, 2)], // URF：右上前
    [idx("u", 2, 0), idx("f", 0, 0), idx("l", 0, 2)], // UFL：左上前
    [idx("u", 0, 0), idx("l", 0, 0), idx("b", 0, 2)], // ULB：左上后
    [idx("u", 0, 2), idx("b", 0, 0), idx("r", 0, 2)], // UBR：右上后
    [idx("d", 0, 2), idx("f", 2, 2), idx("r", 2, 0)], // DFR
    [idx("d", 0, 0), idx("l", 2, 2), idx("f", 2, 0)], // DLF
    [idx("d", 2, 0), idx("b", 2, 2), idx("l", 2, 0)], // DBL
    [idx("d", 2, 2), idx("r", 2, 2), idx("b", 2, 0)], // DRB
];

// 每个角块的“标准颜色组合”。比如 URF 块就是 u+r+f 三色。
// 读状态时，看某个位置上出现了哪三种颜色，就知道是哪一块。
const CORNER_COLORS = [
    ["u", "r", "f"], ["u", "f", "l"], ["u", "l", "b"], ["u", "b", "r"],
    ["d", "f", "r"], ["d", "l", "f"], ["d", "b", "l"], ["d", "r", "b"],
];

// 每个棱块位置上的 2 张贴纸。
// 第 1 张是 u/d 面那张，所以“u 色在 u 面”就是朝向正确（eo = 0）。
const EDGE_STICKERS = [
    [idx("u", 1, 2), idx("r", 0, 1)], // UR
    [idx("u", 2, 1), idx("f", 0, 1)], // UF
    [idx("u", 1, 0), idx("l", 0, 1)], // UL
    [idx("u", 0, 1), idx("b", 0, 1)], // UB
    [idx("d", 1, 2), idx("r", 2, 1)], // DR
    [idx("d", 0, 1), idx("f", 2, 1)], // DF
    [idx("d", 1, 0), idx("l", 2, 1)], // DL
    [idx("d", 2, 1), idx("b", 2, 1)], // DB
    [idx("f", 1, 2), idx("r", 1, 0)], // FR
    [idx("f", 1, 0), idx("l", 1, 2)], // FL
    [idx("b", 1, 2), idx("l", 1, 0)], // BL
    [idx("b", 1, 0), idx("r", 1, 2)], // BR
];

const EDGE_COLORS = [
    ["u", "r"], ["u", "f"], ["u", "l"], ["u", "b"],
    ["d", "r"], ["d", "f"], ["d", "l"], ["d", "b"],
    ["f", "r"], ["f", "l"], ["b", "l"], ["b", "r"],
];

// 对外显示用的字母：Pi 缩成 P，AS 缩成 A，避免和角码/棱码混淆
export const CLASS_LETTER = { H: "H", Pi: "P", U: "U", T: "T", L: "L", S: "S", AS: "A" };
export const CLASS_NAME = { H: "H", P: "Pi", U: "U", T: "T", L: "L", S: "S", A: "AS" };
export const CLASS_ORDER = ["H", "P", "U", "T", "L", "S", "A"];

// 显示字母 → 类名。Pi / AS 的显示字母和内部类名不同，页面拿到码里的首字母后查这里。
export function classOfLetter(letter) {
    return Object.keys(CLASS_LETTER).find((name) => CLASS_LETTER[name] === letter) || null;
}

// 24 种角排列用 A–X；12 种棱排列用 O–Z（沿用原文的 12 个字母）
export const CORNER_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWX";
export const EDGE_LETTERS = "OPQRSTUVWXYZ";

// 7 个 CO 类各取一个“代表朝向”，写成 4 个数字：
//   0 = 顶色朝上，1 / 2 = 两种不同的拧法
// 例如 T 类“0012”读作：URF、UFL 两个角朝上，ULB 拧 1，UBR 拧 2。
// 同一个类的图案转一下 U 会变成另一串数字，所以下面把 4 种旋转都登记进去。
export const CLASS_REPS = {
    H: "1212",   // 四角全拧，1/2 交替
    Pi: "1122",  // 四角全拧，两个 1 挨着
    U: "0021",   // 两个 0 相邻
    T: "0012",   // 两个 0 相邻
    L: "0102",   // 两个 0 对角
    S: "0222",   // 一个 0，其余全 2
    AS: "0111",  // 一个 0，其余全 1
};

// 把 "0012" 左移 1/2/3 位，得到同一图案转 U 后的写法
function shifts(text) {
    return [text, text.slice(-1) + text.slice(0, -1), text.slice(-2) + text.slice(0, -2), text.slice(-3) + text.slice(0, -3)];
}

// 朝向导串 → 类名。读状态时直接查这张表。
const CLASS_BY_CO = new Map();
for (const [name, rep] of Object.entries(CLASS_REPS)) {
    for (const co of shifts(rep)) CLASS_BY_CO.set(co, name);
}

// 读 3×3 状态：从 54 个颜色还原出
//   cp[i] = 第 i 个角位上放的是哪一块（0–7）
//   co[i] = 这块的 u/d 色出现在第 1/2/3 张（0/1/2）
//   ep[i] = 第 i 个棱位上放的是哪一块（0–11）
//   eo[i] = 棱块朝向（顶层棱：u 色在 u 面就是 0）
//
// 例子：URF 位置上读到颜色 [f, u, r]（u 面=f、r 面=u、f 面=r），
// 三种颜色是 u/r/f → 说明这里是 URF 块；u 色出现在第 2 张 → co = 1。
export function readState(facelets) {
    const fd = String(facelets || "").trim().toLowerCase();
    if (fd.length !== 54 || /[^urfdlb]/.test(fd)) return null;
    const cp = [];
    const co = [];
    for (let i = 0; i < 8; i++) {
        const cs = CORNER_STICKERS[i].map((k) => fd[k]);
        let piece = -1;
        for (let j = 0; j < 8; j++) {
            if (cs[0] === CORNER_COLORS[j][0] || cs[0] === CORNER_COLORS[j][1] || cs[0] === CORNER_COLORS[j][2]) {
                const set = new Set(CORNER_COLORS[j]);
                if (cs.every((c) => set.has(c)) && new Set(cs).size === 3) { piece = j; break; }
            }
        }
        if (piece < 0) return null;
        const ori = cs.findIndex((c) => c === "u" || c === "d");
        if (ori < 0) return null;
        cp.push(piece);
        co.push(ori);
    }
    const ep = [];
    const eo = [];
    for (let i = 0; i < 12; i++) {
        const cs = EDGE_STICKERS[i].map((k) => fd[k]);
        const set = new Set(cs);
        let piece = -1;
        for (let j = 0; j < 12; j++) {
            if (set.size === 2 && EDGE_COLORS[j].every((c) => set.has(c))) { piece = j; break; }
        }
        if (piece < 0) return null;
        ep.push(piece);
        // 顶层棱：u 色在 u 面即朝向正确
        eo.push(cs[0] === "u" ? 0 : 1);
    }
    return { cp, co, ep, eo };
}

// 排列必须完整：0–7 / 0–11 各出现一次，不能两个位置放同一块
function isPermutation(list, size) {
    if (list.length !== size) return false;
    const seen = new Uint8Array(size);
    for (const value of list) {
        if (value < 0 || value >= size || seen[value]) return false;
        seen[value] = 1;
    }
    return true;
}

// 是不是一个合法 ZBLL 状态：
//   - 前两层原封不动（角 4–7、棱 4–11 都在原位）
//   - 顶层四角四棱都在顶层
//   - 顶层棱朝向全部正确
//   - 角块拧的总和是 3 的倍数（魔方本身的限制）
export function isZbllState(state) {
    if (!state) return false;
    const { cp, co, ep, eo } = state;
    if (!isPermutation(cp, 8) || !isPermutation(ep, 12)) return false;
    for (let i = 4; i < 8; i++) if (cp[i] !== i) return false;
    for (let i = 4; i < 12; i++) if (ep[i] !== i) return false;
    for (let i = 0; i < 4; i++) {
        if (cp[i] > 3 || ep[i] > 3 || eo[i] !== 0) return false;
    }
    return co.reduce((a, b) => a + b, 0) % 3 === 0;
}

// 4 个元素的全排列（24 种），按 Lehmer 序号从小到大排好
const PERMS4 = [];
(function buildPerms() {
    const arr = [0, 1, 2, 3];
    const walk = (prefix, rest) => {
        if (!rest.length) { PERMS4.push(prefix); return; }
        for (let i = 0; i < rest.length; i++) {
            walk(prefix.concat(rest[i]), rest.slice(0, i).concat(rest.slice(i + 1)));
        }
    };
    walk([], arr);
    PERMS4.sort((a, b) => lehmer(a) - lehmer(b));
})();

// Lehmer 序号：把一个排列压成 0–23 的一个整数。
//
// 做法：从左到右，数“右边还有几个比当前小的数”，再把结果当成一个
// 变进制数累加。例：[1,3,0,2]
//   1 右边比它小的有 0 个
//   3 右边比它小的有 0、2 两个
//   0 右边比它小的有 0 个
//   2 右边 0 个
//   序号 = 0×6 + 2×2 + 0×1 = 4 → 字母 E
//
// 我们只用前 4 位（顶层四角），所以序号范围正好 0–23，对应 A–X。
function lehmer(p) {
    let rank = 0;
    for (let i = 0; i < p.length; i++) {
        let smaller = 0;
        for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) smaller++;
        rank = rank * (p.length - i) + smaller;
    }
    return rank;
}

// 排列的奇偶（数“逆序对”的个数，偶数 0、奇数 1）用 perm.js 的 permutationParity。
// 魔方的限制是：角块排列和棱块排列的奇偶必须一致。

// 每个角排列只允许 12 种棱排列（同奇偶），而不是 24 种。
// 这 12 种按 Lehmer 序号排好，棱码就是“在这 12 种里排第几”：
//   第 1 个 → O，第 2 个 → P，…… 第 12 个 → Z。
const EDGE_BY_CORNER = new Map();
for (const cp of PERMS4) {
    const list = PERMS4.filter((ep) => permutationParity(ep) === permutationParity(cp));
    EDGE_BY_CORNER.set(cp.join(""), list);
}

// 角码字母 → 顶层四角排列（A–X 对应 Lehmer 序号 0–23）；字母不认识时返回 null。
export function cornerPermOf(letter) {
    const rank = CORNER_LETTERS.indexOf(letter);
    return rank < 0 ? null : PERMS4[rank];
}

// 固定角排列后合法的 12 种棱排列，按 Lehmer 序号排好，对应棱码 O–Z。
export function edgePermsFor(cp) {
    return EDGE_BY_CORNER.get(cp.join("")) || [];
}

// 由“角朝向 + 角排列 + 棱排列”拼出 54 个贴纸：前两层不动，顶层棱朝向正确。
// co[i] / cp[i] / ep[i] 是第 i 个顶层位置上那块的状态；角块第 1 张贴纸是 u/d 面那张，
// 所以 co = 0 表示顶色朝上，1 / 2 表示顶色在第 2 / 3 张。
export function buildFacelets(co, cp, ep) {
    const f = SOLVED_FACELETS.split("");
    for (let i = 0; i < 4; i++) {
        const slots = CORNER_STICKERS[i];
        const colors = CORNER_COLORS[cp[i]];
        for (let j = 0; j < 3; j++) f[slots[j]] = colors[(j - co[i] + 3) % 3];
        const edgeSlots = EDGE_STICKERS[i];
        const edgeColors = EDGE_COLORS[ep[i]];
        f[edgeSlots[0]] = edgeColors[0];
        f[edgeSlots[1]] = edgeColors[1];
    }
    return f.join("");
}

// 三位码 → 标准朝向的贴纸状态（角朝向取该类代表朝向）。
// 字母不认识、或棱码和角码奇偶对不上时返回 null。
export function stateOfCode(clsLetter, cornerLetter, edgeLetter) {
    const cls = classOfLetter(clsLetter);
    const cp = cornerPermOf(cornerLetter);
    if (!cls || !cp) return null;
    const ep = edgePermsFor(cp)[EDGE_LETTERS.indexOf(edgeLetter)];
    if (!ep) return null;
    return buildFacelets(CLASS_REPS[cls].split("").map(Number), cp, ep);
}

// 某类标准朝向、没有任何排列的贴纸状态（只有四个角拧了），用来画“摆正图”。
export function classRepFacelets(clsLetter) {
    const cls = classOfLetter(clsLetter);
    if (!cls) return null;
    return buildFacelets(CLASS_REPS[cls].split("").map(Number), [0, 1, 2, 3], [0, 1, 2, 3]);
}

// 单次编码：给定已经摆正的朝向，直接出类 + 角码 + 棱码。
export function encodeOnce(state) {
    const cp = state.cp.slice(0, 4);
    const ep = state.ep.slice(0, 4);
    const co = state.co.slice(0, 4).join("");
    const cls = CLASS_BY_CO.get(co);
    if (!cls) return null;
    const cornerRank = lehmer(cp);
    const edgeList = EDGE_BY_CORNER.get(cp.join(""));
    const edgeRank = edgeList.findIndex((p) => p.join("") === ep.join(""));
    if (edgeRank < 0) return null;
    return {
        cls,
        clsName: cls,
        cornerRank,
        edgeRank,
        corner: CORNER_LETTERS[cornerRank],
        edge: EDGE_LETTERS[edgeRank],
        pattern: `${CLASS_LETTER[cls]}-${CORNER_LETTERS[cornerRank]}-${EDGE_LETTERS[edgeRank]}`,
    };
}

// 把状态转 U（0–3 次）再编码。
// turns = 为了把这个状态转到“标准朝向”，需要转几下 U。
export function encodeWithDirection(facelets, turns) {
    const moved = turns ? applyAlgToFacelets(`U${turns === 2 ? "2" : turns === 3 ? "'" : ""}`, facelets) : facelets;
    const state = readState(moved);
    if (!isZbllState(state)) return null;
    const info = encodeOnce(state);
    if (!info) return null;
    return { ...info, turns, facelets: moved };
}

// 归一化：同一个 case 转 U 后有 4 种写法，我们统一到“该类 CO 代表朝向”，
// 再在 4 种里挑角码/棱码最小的那个，保证同一 case 永远出同一串码。
// 返回里的 turns 就是方向：0 / 1 / 2 / 3 → 0 / U / U2 / U'。
export function canonicalize(facelets) {
    let best = null;
    for (let t = 0; t < 4; t++) {
        const info = encodeWithDirection(facelets, t);
        if (!info) continue;
        const state = readState(info.facelets);
        if (state.co.slice(0, 4).join("") !== CLASS_REPS[info.cls]) continue;
        const key = info.cornerRank * 100 + info.edgeRank;
        if (!best || key < best.key) best = { ...info, key };
    }
    return best;
}

// 把一条编码翻回可读的判定依据，供页面显示“为什么是这个码”。
// 读数统一取归一化后的状态，避免观察方向不同导致角 / 棱排列的展示不一致。
export function describeEncoding(info) {
    if (!info) return null;
    const state = readState(info.facelets);
    if (!state) return null;
    const cp = state.cp.slice(0, 4);
    const ep = state.ep.slice(0, 4);
    const edgeList = EDGE_BY_CORNER.get(cp.join("")) || [];
    return {
        cls: info.cls,
        clsName: CLASS_NAME[info.cls] || info.cls,
        co: state.co.slice(0, 4).join(""),
        rep: CLASS_REPS[info.cls],
        cp,
        ep,
        cornerRank: info.cornerRank,
        edgeRank: info.edgeRank,
        edgeTotal: edgeList.length,
        corner: info.corner,
        edge: info.edge,
        turns: info.turns,
    };
}

// 由公式还原它要解决的初始状态：
// 公式是“把状态还原”，所以对复原魔方做逆公式，就得到初始状态。
export function caseFacelets(alg) {
    return applyAlgToFacelets(invertAlg(alg));
}

// 方向的中文说明，页面直接拿来显示
export const DIRECTION_LABEL = ["正方向", "U 方向", "U2 方向", "U' 方向"];
export const DIRECTION_ROWS = ["A–G", "H–N", "O–T", "U–Z"];
export const DIRECTION_MOVES = ["0", "U", "U2", "U'"];
