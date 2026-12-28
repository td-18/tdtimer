// 桥式生成器公式表 → 通用公式库 / 训练页的正式分类。
//
// 把 data/roux-slot-fast-formulas.js（tools/build-roux-slot-fast-formulas.mjs 生成）的
// 五个槽注册进 window.FormulaDB["3x3"]，归到 formulaSets.js 的「桥式」组：
// 与伪槽 / 非标同一套分类下拉、状态卡视图与训练入口。
// 一个状态一条公式（高 TPS 表的主解）；全部备选公式在桥式板块页（bridge.html）逐条展示。

import { decodeRouxCompactMoves, formatRouxMoves } from "./roux/moves.js";
import { ROUX_SLOT_FAST_FORMULA_DATA } from "../data/roux-slot-fast-formulas.js";

export const ROUX_GENERATED_CATS = Object.freeze([
    Object.freeze({ key: "桥式底棱", slotIds: ["base-edges"] }),
    Object.freeze({ key: "桥式FL槽", slotIds: ["fb-fl"] }),
    Object.freeze({ key: "桥式LB槽", slotIds: ["fb-lb"] }),
    Object.freeze({ key: "桥式FR槽", slotIds: ["sb-fr"] }),
    Object.freeze({ key: "桥式RB槽", slotIds: ["sb-rb"] }),
    Object.freeze({ key: "桥式第一桥", slotIds: ["fb-fl", "fb-lb"] }),
    Object.freeze({ key: "桥式第二桥", slotIds: ["sb-fr", "sb-rb"] }),
]);

const SLOT_LABELS = {
    "base-edges": "底棱",
    "fb-fl": "FL槽",
    "fb-lb": "LB槽",
    "sb-fr": "FR槽",
    "sb-rb": "RB槽",
};

// 某个槽的逐状态公式行：[名称, 主解公式]，按公式文本排序，槽内连续编号保证唯一。
export function rouxGeneratedRows(slotId) {
    const table = typeof ROUX_SLOT_FAST_FORMULA_DATA[slotId] === "string"
        ? ROUX_SLOT_FAST_FORMULA_DATA[slotId].split("|")
        : [];
    const rows = [];
    table.forEach((entry) => {
        if (!entry) return;
        const first = entry.split(",")[0];
        const moves = decodeRouxCompactMoves(first.slice(1));
        if (moves.length) rows.push(formatRouxMoves(moves));
    });
    rows.sort();
    const label = SLOT_LABELS[slotId] || slotId;
    return rows.map((alg, index) => [`${label} ${String(index + 1).padStart(3, "0")}`, alg]);
}

// 幂等注册：公式库 / 训练页装配时调用一次，把三个分类并入 FormulaDB。
export function registerRouxGeneratedCategories() {
    const db = window.FormulaDB && window.FormulaDB["3x3"];
    if (!db) return false;
    for (const cat of ROUX_GENERATED_CATS) {
        const rows = cat.slotIds.flatMap((slotId) => rouxGeneratedRows(slotId));
        if (rows.length) db[cat.key] = rows;
    }
    return true;
}
