// 公式数据分两层：
//   1. data/cuberoot/cuberoot.js —— 从 CubeRoot API 导入的全量数据（每个 case 取热度最高的公式）
//   2. 本文件 —— 手工校对过的套，同名套会整体覆盖导入数据
window.FormulaDB = window.CubeRootDB || {};
window.FormulaDB["2x2"] = window.FormulaDB["2x2"] || {};
window.FormulaDB["4x4"] = window.FormulaDB["4x4"] || {};
window.FormulaDB["5x5"] = window.FormulaDB["5x5"] || {};

// LSLL：两步（ZBLS + ZBLL/PLL 第二眼）与一步（全量 579,368 条最优解）。
// 一步公式按 41 个大类拆到 data/cuberoot/lsll-one-step/，打开公式库时按需加载。
if (window.LSLLDB) {
    window.FormulaDB["3x3"] = window.FormulaDB["3x3"] || {};
    window.FormulaDB["3x3"]["LSLL 两步"] = window.LSLLDB["两步"] || [];
    window.FormulaDB["3x3"]["LSLL 一步"] = window.LSLLDB["一步"] || [];
}

// EG1：手工校对版（2026-11 由作者逐条核对）
window.FormulaDB["2x2"]["EG1"] = [
    ["EG1 H 1", "R' F R2 U' R2 U' F U R"], ["EG1 H 2", "F' U R U' R2 F2 R U' F"], ["EG1 H 3", "R' U' R' F2 U F' R F'"], ["EG1 H 4", "R U R' F' R U R' U' R U R'"], ["EG1 H 5", "R U R' F' R U R' U' R U R'"], ["EG1 H 6", "R' F R2 U' R2 F' U' R"], ["EG1 Pi 1", "U2 F2 R U R' U2 R U R' U' F"], ["EG1 Pi 2", "U' R U' R2 F R2 U' R'"], ["EG1 Pi 3", "U' F R' F U' F2 R U R"], ["EG1 Pi 4", "R U R' U' R' F R2 U' R' U' R U R' F'"], ["EG1 Pi 5", "U F U' R U2 R' F' R U R' F'"], ["EG1 Pi 6", "F R U' R' F R U2 R' U F'"], ["EG1 U 1", "R U R' U R U' R2 F' R2 U R'"], ["EG1 U 2", "R U R' U R U' R' U R U2 R'"], ["EG1 U 3", "U F' U2 R U2 R' U2 F"], ["EG1 U 4", "R U2 R' U' R U R' U' R U' R'"], ["EG1 U 5", "U2 R' F R F' U R U' R' F R U' R'"], ["EG1 U 6", "R U R' U R U2 R'"], ["EG1 T 1", "U F R U' R2 F' R U R' F' R"], ["EG1 T 2", "U F' R' F R2 U R' U' R U R'"], ["EG1 T 3", "U2 R U' R2 F R U R U2 R'"], ["EG1 T 4", "R U R' U' R' F R F'"], ["EG1 T 5", "R U R' U' R' F R F'"], ["EG1 T 6", "U' R U' R' U2 F R U2 R' F"], ["EG1 L 1", "R U' R' U R U' R2 F' R F"], ["EG1 L 2", "U R' F R U' R' F R2 U R' F'"], ["EG1 L 3", "R' U R2 U' R2 U' F R2 U' R'"], ["EG1 L 4", "R' F R2 U R' F' R U2 R'"], ["EG1 L 5", "U R U R' F' R U R' U' F R' F' R"], ["EG1 L 6", "F' R U R' U' R' F R"], ["EG1 S 1", "U2 F' L U2 F2 R U' x'"], ["EG1 S 2", "R U R' U R U2 R'"], ["EG1 S 3", "R' U' R U' R' U2 R"], ["EG1 S 4", "R' U2 R U R' U R"], ["EG1 S 5", "U2 R U R' U R U2 R'"], ["EG1 S 6", "U2 R' U' R U' R' U2 R"], ["EG1 AS 1", "U' B U' R2 F2 U' F z2"], ["EG1 AS 2", "U R U' R' F' U' F2 R U' R'"], ["EG1 AS 3", "F' R U R' U' R U R2 F' R"], ["EG1 AS 4", "R U' R' F' U' R U R' U' F"]
];

// 4x4 Yau：最后两中心 / 最后两棱 / 3-2-3 特殊 / PLL 与奇偶组合
window.FormulaDB["4x4"]["L2C"] = [
    ["单点换 U/F", "Lw F2 Lw2 U2 Lw"],
    ["单点换 U/F 反向", "Lw' U2 Lw2 F2 Lw'"],
    ["对角换 正", "Rw U2 Rw2 F' Rw"],
    ["对角换 逆", "Rw' F' Rw2 U2 Rw'"],
    ["条换 U/F", "Rw F U2 F' Rw'"],
    ["L 形三循环", "F Rw' F Rw F' Rw U2 Rw'"],
    ["T 形换位", "Rw U' Rw2 F' Rw"],
    ["棋盘换", "Rw U2 Rw' U2 Rw' F2 Rw"],
    ["相邻双对换 正", "U2 F Rw' F2 Rw"],
    ["相邻双对换 逆", "Rw' F2 Rw F' U2"],
];

window.FormulaDB["4x4"]["L2E"] = [
    ["同向对换 同侧", "Rw' U' R' U R' F R F' Rw"],
    ["翻转对换 异侧", "Rw U2 Rw U2' x U2 Rw U2' x' Lw' U2 Lw U2' Rw2"],
    ["上下对棱换 一", "Lw U2 Rw D2 Rw U2 Rw' D2 Rw2"],
    ["上下对棱换 二", "Rw2 D2 Rw' U2 Rw D2 Rw' U2 Lw'"],
    ["异侧翻棱 带 Uw", "x' U x' Uw' R U R' F R' F' R Uw U' x"],
    ["同侧翻棱 带 x", "Lw U' R' U x R' U R U' Rw' R x'"],
    ["2-2 同侧交换 一", "Rw U2 Rw D Rw' U2 Rw D' Rw2"],
    ["2-2 异侧交换 二", "Rw2 D Rw' U2 Rw D' Rw' U2 Rw'"],
    ["带奇偶翻转 前", "R' Uw' R U R' F R' F' R Uw R"],
    ["带奇偶翻转 后", "R Uw R U R' F R' F' R Uw' R'"],
    ["对棱 2-2 交换", "Rw2 U2 Rw2 Uw2 Rw2 Uw2"],
    ["同向对换 内层版", "2R' U' R' U R' F R F' 2R"],
];

window.FormulaDB["4x4"]["3-2-3 特殊"] = [
    ["原地翻转 正", "R U R' F R' F' R"],
    ["原地翻转 逆", "R' F R F' R U' R'"],
    ["底槽卡棱 R 侧", "R U R' F R' F' R U' R'"],
    ["底槽卡棱 L 侧", "L' U' L F' L F L' U L"],
    ["顶槽卡棱 U 层调整", "U R U R' F R' F' R U'"],
    ["最后两棱 Uw 收尾", "Uw' R U R' F R' F' R Uw"],
    ["最后三棱循环 顺时针", "R U' R U R U R U' R' U' R2"],
    ["最后三棱循环 逆时针", "R2 U R U R' U' R' U' R' U R'"],
];

window.FormulaDB["4x4"]["PLL + Parity"] = [
    ["Adj Parity", "R' U R U' 2R2 U2' 2R2 Uw2' 2R2 Uw2' U' R' U' R"],
    ["Opp Parity", "2R2 U2 2R2 Uw2 2R2 Uw2"],
    ["纯邻棱换", "U 2R2 U2 2R2 Uw2 2R2 Uw2 U'"],
    ["纯对棱换", "Uw2 2R2 Uw2 2R2 U2 2R2"],
    ["W + Parity", "R' U R' U' R' U' R' U R U 2R2 U2 2R2 Uw2 2R2 Uw2"],
    ["O + Parity", "R U' R' U' R U R D R' U' R D' R' U2 R' 2R2 U2 2R2 Uw2 2R2 Uw2"],
    ["Z + Parity", "R' U' R U' R U R U' R' U R U R2 U' R' 2R2 U2 2R2 Uw2 2R2 Uw2"],
    ["T + Parity", "R U R' U' R' F R2 U' R' U' R U R' F' 2R2 U2 2R2 Uw2 2R2 Uw2"],
    ["Y + Parity", "F R U' R' U' R U R' F' R U R' U' R' F R F' 2R2 U2 2R2 Uw2 2R2 Uw2"],
    ["保角翻棱", "Rw U2 Rw U2 Rw' F2 Rw' F2 Lw' U2 Lw U2 Rw U2 Rw' U2 Rw'"],
];

// 5x5 Redux / Freeslice：保留 CubeRoot 的 L2C / L2E，补充中心、组棱与奇偶技巧。
window.FormulaDB["5x5"]["中心技巧"] = [
    ["右中心单点换", "Rw U2 Rw' U2 Rw' F2 Rw"],
    ["左中心单点换", "Lw' U2 Lw U2 Lw F2 Lw'"],
    ["换条 上右", "Rw U Rw' U' Rw U2 Rw'"],
    ["换条 上左", "Lw' U' Lw U Lw' U2 Lw"],
    ["对角换 正", "Rw U2 Rw2 F' Rw"],
    ["对角换 逆", "Rw' F Rw2 U2 Rw'"],
    ["L 形三循环", "F Rw' F Rw F' Rw U2 Rw'"],
    ["T 形换位", "Rw U' Rw2 F' Rw"],
    ["中心避让 白黄", "Rw U Rw' U' Rw' F2 Rw"],
    ["中心避让 绿蓝", "Lw' U' Lw U Lw F2 Lw'"],
];

window.FormulaDB["5x5"]["Freeslice / L4E"] = [
    ["原地翻棱 正", "R U R' F R' F' R"],
    ["原地翻棱 逆", "R' F R F' R U' R'"],
    ["底槽组棱 R 侧", "R U R' F R' F' R U' R'"],
    ["底槽组棱 L 侧", "L' U' L F' L F L' U L"],
    ["顶槽组棱 U 调整", "U R U R' F R' F' R U'"],
    ["Freeslice 换翼 正", "Rw U R' U' Rw'"],
    ["Freeslice 换翼 逆", "Rw U R U' Rw'"],
    ["L4E 翼棱对换", "Rw2 F2 U2 Rw2 U2 F2 Rw2"],
    ["L4E 最后两棱收尾", "Uw' R U R' F R' F' R Uw"],
    ["L4E 双翼归位", "Rw' U2 Rw2 U2 Rw U2 Rw' U2 Rw U2 Rw2 U2 Rw'"],
];

window.FormulaDB["5x5"]["五阶奇偶"] = [
    ["单棱翻棱 Edge Parity", "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 3Rw' U2 Rw U2 Rw' U2 Rw'"],
    ["单棱翻棱 顺手变体", "Rw U2 Rw2 U2 Rw' U2 Rw U2 Rw' U2 Rw2 U2 Rw"],
    ["单棱翻棱 反向", "Rw' U2 Rw2 U2 Rw U2 Rw' U2 Rw U2 Rw2 U2 Rw'"],
    ["单棱翻棱 保棱版", "Rw U2 Rw U2 Rw' F2 Rw' F2 Lw' U2 Lw U2 Rw U2 Rw' U2 Rw'"],
    ["翼棱对换 Wing Swap", "Rw2 F2 U2 Rw2 U2 F2 Rw2"],
    ["翼棱对换 反向", "Rw2 B2 U2 Rw2 U2 B2 Rw2"],
    ["复合末棱 Flip + Swap", "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 3Rw' U2 Rw U2 Rw' U2 Rw' Rw2 F2 U2 Rw2 U2 F2 Rw2"],
    ["复合末棱 顺手版", "Rw U2 Rw2 U2 Rw' U2 Rw U2 Rw' U2 Rw2 U2 Rw Rw2 F2 U2 Rw2 U2 F2 Rw2"],
];
