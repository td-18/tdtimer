// 桥式生成器公式表 → 通用公式库 / 训练页的正式分类。
//
// 把 data/roux-slot-fast-formulas.js（tools/build-roux-slot-fast-formulas.mjs 生成）的
// 五个槽注册进 window.FormulaDB["3x3"]，归到 formulaSets.js 的「桥式」组：
// 与伪槽 / 非标同一套分类下拉、状态卡视图与训练入口。
// 一个状态一条公式（高 TPS 表的主解）；全部备选公式在桥式板块页（bridge.html）逐条展示。

import { decodeRouxCompactMoves, formatRouxMoves } from "./roux/moves.js";
import { ROUX_SLOT_FAST_FORMULA_DATA } from "../data/roux-slot-fast-formulas.js";

export const ROUX_GENERATED_CATS = Object.freeze([
    Object.freeze({ key: "桥式底棱", slotId: "base-edges", label: "底棱" }),
    Object.freeze({ key: "桥式FL槽", slotId: "fb-fl", label: "FL槽" }),
    Object.freeze({ key: "桥式LB槽", slotId: "fb-lb", label: "LB槽" }),
    Object.freeze({ key: "桥式FR槽", slotId: "sb-fr", label: "FR槽" }),
    Object.freeze({ key: "桥式RB槽", slotId: "sb-rb", label: "RB槽" }),
]);

// 某个槽的逐状态公式行：[名称, 主解公式]，按状态码排序，名称连续编号保证唯一。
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
    return rows.map((alg, index) => {
        const cat = ROUX_GENERATED_CATS.find((item) => item.slotId === slotId);
        return [`${cat ? cat.label : slotId} ${String(index + 1).padStart(3, "0")}`, alg];
    });
}

// 幂等注册：公式库 / 训练页装配时调用一次，把五个分类并入 FormulaDB。
export function registerRouxGeneratedCategories() {
    const db = window.FormulaDB && window.FormulaDB["3x3"];
    if (!db) return false;
    for (const cat of ROUX_GENERATED_CATS) {
        const rows = rouxGeneratedRows(cat.slotId);
        if (rows.length) db[cat.key] = rows;
    }
    return true;
}
