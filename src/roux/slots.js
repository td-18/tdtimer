// 桥式双桥逐槽公式求解（P1：只到双桥搭完）
//
// 四个槽位的公式来自预计算表 data/roux-slot-formulas.js：
// - 左桥每个槽的状态只由当前槽自身的块决定（上一槽已完成的部分作为固定前提）；
// - 右桥只用 <R, U, M>，天然保持左桥。
// 运行时只做「状态码 -> 查表 -> 解码公式 -> 块模型复核」，不再现场搜索。
//
// 后续补充或替换公式：按 `${slot.id}:${caseKey}` 通过 options.formulas 传入公式文本，
// 命中且复核通过时优先于默认公式表；未命中则回落到默认表。

import { CubieCube } from "../scramble/wca/puzzles/333/cubie.js";
import { ROUX_SLOT_FORMULA_DATA } from "../../data/roux-slot-formulas.js";
import { ROUX_SLOT_FAST_FORMULA_DATA } from "../../data/roux-slot-fast-formulas.js";
import {
    applyRouxMoves,
    decodeRouxCompactMoves,
    formatRouxMoves,
    parseRouxAlg,
} from "./moves.js";
import { ROUX_SLOTS } from "./slotDefs.js";
import { solveRouxSlotWithSet } from "./algSets.js";
import { analyzeRouxCube, isRouxCornerSolved, isRouxEdgeSolved, isRouxLeftBlockSolved } from "./stages.js";

export { ROUX_SLOTS };

const decodedTables = new Map();
const decodedFastTables = new Map();

function decodedSlotTable(cache, data, slotId) {
    let table = cache.get(slotId);
    if (!table) {
        const raw = data[slotId];
        table = typeof raw === "string" ? raw.split("|") : [];
        cache.set(slotId, table);
    }
    return table;
}

function pieceCode(cube, target) {
    if (target.type === "corner") {
        for (let position = 0; position < 8; position += 1) {
            if (cube.cp[position] === target.id) return position * 3 + cube.co[position];
        }
    } else {
        for (let position = 0; position < 12; position += 1) {
            if (cube.ep[position] === target.id) return position * 2 + cube.eo[position];
        }
    }
    throw new Error(`块模型中找不到块: ${target.name}`);
}

function encodePieces(cube, pieces) {
    let code = 0;
    for (const target of pieces) code = code * 24 + pieceCode(cube, target);
    return code;
}

function slotSatisfied(cube, slot) {
    for (const target of slot.pieces) {
        const solved = target.type === "corner"
            ? isRouxCornerSolved(cube, target.id)
            : isRouxEdgeSolved(cube, target.id);
        if (!solved) return false;
    }
    if (slot.preserveLeft && !isRouxLeftBlockSolved(cube)) return false;
    return true;
}

function tableFormula(slot, stateCode) {
    const table = decodedSlotTable(decodedTables, ROUX_SLOT_FORMULA_DATA, slot.id);
    return table[stateCode] || "";
}

// 列出某槽位最短公式表的全部非空逐状态公式（已就位态为空公式，自动跳过）。
export function listRouxSlotTableCases(slotId) {
    const table = decodedSlotTable(decodedTables, ROUX_SLOT_FORMULA_DATA, slotId);
    const cases = [];
    table.forEach((compact, stateIndex) => {
        if (!compact) return;
        const moves = decodeRouxCompactMoves(compact);
        if (!moves.length) return;
        cases.push({
            slotId,
            stateIndex,
            caseKey: `${slotId}:${stateIndex.toString(36)}`,
            formula: formatRouxMoves(moves),
            stm: moves.length,
        });
    });
    return cases;
}

// 列出某槽位高 TPS 多备选表的全部非空逐状态公式（每状态最多 5 条，首字符为档位）。
export function listRouxSlotFastCases(slotId) {
    const table = decodedSlotTable(decodedFastTables, ROUX_SLOT_FAST_FORMULA_DATA, slotId);
    const cases = [];
    table.forEach((entry, stateIndex) => {
        if (!entry) return;
        const algs = entry.split(",")
            .map((item) => {
                const moves = decodeRouxCompactMoves(item.slice(1));
                return { tier: item[0], formula: formatRouxMoves(moves), stm: moves.length };
            })
            .filter((alg) => alg.stm > 0);
        if (!algs.length) return;
        cases.push({
            slotId,
            stateIndex,
            caseKey: `${slotId}:${stateIndex.toString(36)}`,
            algs,
            primaryStm: algs[0].stm,
        });
    });
    return cases;
}

// LS 状态：槽内一块已在槽位（可扭转 / 翻转），另一块在顶层。
// edge（E）= 棱在槽内 + 角在顶层；corner（C）= 角在槽内 + 棱在顶层。
export const ROUX_LS_KINDS = Object.freeze(["edge", "corner"]);

export function classifyRouxLsSlot(slot, stateIndex) {
    if (!slot || slot.ownPieces.length !== 2) return null;
    const corner = slot.ownPieces.find((item) => item.type === "corner");
    const edge = slot.ownPieces.find((item) => item.type === "edge");
    if (!corner || !edge) return null;
    const cornerFirst = slot.ownPieces[0] === corner;
    const cornerValue = cornerFirst ? Math.floor(stateIndex / 24) : stateIndex % 24;
    const edgeValue = cornerFirst ? stateIndex % 24 : Math.floor(stateIndex / 24);
    const cornerPosition = Math.floor(cornerValue / 3);
    const cornerOrientation = cornerValue % 3;
    const edgePosition = Math.floor(edgeValue / 2);
    const edgeOrientation = edgeValue % 2;
    // 名称码与非标一致：位置类型（角 + 棱，T=顶层 / H=本位）+ 朝向字母 a–f。
    if (edgePosition === edge.id && cornerPosition < 4) {
        return {
            kind: "edge",
            fullyPositioned: edgeOrientation === 0,
            cornerPosition,
            edgePosition,
            cornerOrientation,
            edgeOrientation,
            location: "TH",
            orientation: "abcdef"[cornerOrientation * 2 + edgeOrientation],
        };
    }
    if (cornerPosition === corner.id && edgePosition < 4) {
        return {
            kind: "corner",
            fullyPositioned: cornerOrientation === 0,
            cornerPosition,
            edgePosition,
            cornerOrientation,
            edgeOrientation,
            location: "HT",
            orientation: "abcdef"[cornerOrientation * 2 + edgeOrientation],
        };
    }
    return null;
}

// 四个双桥槽的 LS 逐状态案例；kind = "edge" / "corner"，slotIds 可选限定槽位。
export function listRouxLsFastCases(kind, slotIds) {
    const allowed = Array.isArray(slotIds) && slotIds.length ? new Set(slotIds) : null;
    const cases = [];
    for (const slot of ROUX_SLOTS) {
        if (!slot.ownPieces.some((item) => item.type === "corner")) continue;
        if (allowed && !allowed.has(slot.id)) continue;
        for (const item of listRouxSlotFastCases(slot.id)) {
            const info = classifyRouxLsSlot(slot, item.stateIndex);
            if (!info || info.kind !== kind) continue;
            cases.push({
                ...item,
                kind,
                fullyPositioned: info.fullyPositioned,
                location: info.location,
                orientation: info.orientation,
                cornerOrientation: info.cornerOrientation,
                edgeOrientation: info.edgeOrientation,
            });
        }
    }
    return cases;
}

// 非标状态：既不是标准态（角棱都在顶层），也不是 E/C-LS（槽内一块 + 顶层另一块），
// 且未还原。包含块落在错误槽位 / 底层，以及块在本位但被扭转或翻转的状态。
export function classifyRouxNonStandardSlot(slot, stateIndex) {
    if (!slot || slot.ownPieces.length !== 2) return null;
    const corner = slot.ownPieces.find((item) => item.type === "corner");
    const edge = slot.ownPieces.find((item) => item.type === "edge");
    if (!corner || !edge) return null;
    const cornerFirst = slot.ownPieces[0] === corner;
    const cornerValue = cornerFirst ? Math.floor(stateIndex / 24) : stateIndex % 24;
    const edgeValue = cornerFirst ? stateIndex % 24 : Math.floor(stateIndex / 24);
    const cornerPosition = Math.floor(cornerValue / 3);
    const cornerOrientation = cornerValue % 3;
    const edgePosition = Math.floor(edgeValue / 2);
    const edgeOrientation = edgeValue % 2;
    const bothTop = cornerPosition < 4 && edgePosition < 4;
    const edgeLs = edgePosition === edge.id && cornerPosition < 4;
    const cornerLs = cornerPosition === corner.id && edgePosition < 4;
    const solved = cornerPosition === corner.id && cornerOrientation === 0
        && edgePosition === edge.id && edgeOrientation === 0;
    if (bothTop || edgeLs || cornerLs || solved) return null;
    // 名称码：两位位置类型（角 + 棱，T=顶层 / H=本位 / S=错误槽）+ 朝向字母
    // （a–f 依次对应角朝向 0/1/2 × 棱翻转 0/1）。
    const cornerClass = cornerPosition < 4 ? "T" : cornerPosition === corner.id ? "H" : "S";
    const edgeClass = edgePosition < 4 ? "T" : edgePosition === edge.id ? "H" : "S";
    const orientation = "abcdef"[cornerOrientation * 2 + edgeOrientation];
    return {
        cornerPosition,
        edgePosition,
        cornerOrientation,
        edgeOrientation,
        location: cornerClass + edgeClass,
        orientation,
    };
}

// 四个双桥槽的非标逐状态案例；slotIds 可选限定槽位。
export function listRouxNonStandardFastCases(slotIds) {
    const allowed = Array.isArray(slotIds) && slotIds.length ? new Set(slotIds) : null;
    const cases = [];
    for (const slot of ROUX_SLOTS) {
        if (!slot.ownPieces.some((item) => item.type === "corner")) continue;
        if (allowed && !allowed.has(slot.id)) continue;
        for (const item of listRouxSlotFastCases(slot.id)) {
            const info = classifyRouxNonStandardSlot(slot, item.stateIndex);
            if (!info) continue;
            cases.push({ ...item, ...info });
        }
    }
    return cases;
}

export function solveRouxSlot(cube, slot, options = {}) {
    const startedAt = Date.now();
    const stateCode = encodePieces(cube, slot.ownPieces);
    const caseKey = `${slot.id}:${stateCode.toString(36)}`;

    if (slotSatisfied(cube, slot)) {
        return {
            solved: true,
            slotId: slot.id,
            stage: slot.stage,
            title: slot.title,
            hint: slot.hint,
            caseKey,
            source: "solved",
            formula: "",
            moves: [],
            stm: 0,
            expandedMoves: 0,
            elapsedMs: Date.now() - startedAt,
            verified: true,
        };
    }

    const formulas = options.formulas;
    const override = formulas && typeof formulas[caseKey] === "string" ? formulas[caseKey].trim() : "";
    if (override) {
        try {
            const parsed = parseRouxAlg(override);
            const after = applyRouxMoves(cube, parsed.moves);
            if (slotSatisfied(after, slot)) {
                return {
                    solved: true,
                    slotId: slot.id,
                    stage: slot.stage,
                    title: slot.title,
                    hint: slot.hint,
                    caseKey,
                    source: "formula",
                    formula: override,
                    moves: parsed.moves,
                    stm: parsed.stm,
                    expandedMoves: parsed.moves.length,
                    elapsedMs: Date.now() - startedAt,
                    verified: true,
                };
            }
        } catch {
            // 补充公式写错时继续查默认公式表。
        }
    }

    const compact = tableFormula(slot, stateCode);
    if (!compact) {
        return {
            solved: false,
            slotId: slot.id,
            stage: slot.stage,
            title: slot.title,
            caseKey,
            reason: "公式表缺少该槽状态",
            elapsedMs: Date.now() - startedAt,
        };
    }
    const moves = decodeRouxCompactMoves(compact);
    const after = applyRouxMoves(cube, moves);
    if (!slotSatisfied(after, slot)) {
        return {
            solved: false,
            slotId: slot.id,
            stage: slot.stage,
            title: slot.title,
            caseKey,
            reason: "公式表公式复核失败",
            elapsedMs: Date.now() - startedAt,
        };
    }
    return {
        solved: true,
        slotId: slot.id,
        stage: slot.stage,
        title: slot.title,
        hint: slot.hint,
        caseKey,
        source: "table",
        formula: formatRouxMoves(moves),
        moves,
        stm: moves.length,
        expandedMoves: moves.length,
        elapsedMs: Date.now() - startedAt,
        verified: true,
    };
}

function normalizeCubeInput(input) {
    if (input instanceof CubieCube) return input.clone();
    if (input && typeof input === "object"
        && Array.isArray(input.cp) && Array.isArray(input.co)
        && Array.isArray(input.ep) && Array.isArray(input.eo)) {
        const cube = new CubieCube();
        cube.copyFrom(input);
        return cube;
    }
    throw new Error("桥式求解需要 CubieCube 或打乱公式");
}

export function solveRouxBlocks(input, options = {}) {
    const startedAt = Date.now();
    let startCube;
    let scrambleText = "";
    if (typeof input === "string") {
        const parsed = parseRouxAlg(input);
        scrambleText = parsed.source;
        startCube = applyRouxMoves(new CubieCube(), parsed.moves);
    } else {
        startCube = normalizeCubeInput(input);
    }

    const strategy = options.strategy ?? "set";
    let current = startCube;
    const stages = [];
    const allMoves = [];
    let complete = true;
    let failedSlot = null;

    for (const slot of ROUX_SLOTS) {
        const result = strategy === "set"
            ? (solveRouxSlotWithSet(current, slot, options) || solveRouxSlot(current, slot, options))
            : solveRouxSlot(current, slot, options);
        if (!result.solved) {
            complete = false;
            failedSlot = { id: slot.id, reason: result.reason || "未找到槽公式" };
            break;
        }
        current = applyRouxMoves(current, result.moves);
        for (const move of result.moves) allMoves.push(move);
        stages.push({
            id: result.slotId,
            stage: result.stage,
            title: result.title,
            hint: result.hint,
            formula: result.formula,
            stm: result.stm,
            expandedMoves: result.expandedMoves,
            caseKey: result.caseKey,
            source: result.source,
            steps: result.steps || [],
            elapsedMs: result.elapsedMs,
            verified: result.verified,
            analysis: analyzeRouxCube(current),
        });
    }

    const final = analyzeRouxCube(current);
    const text = stages.map((stage) => stage.formula).filter(Boolean).join(" ");
    return {
        complete: complete && final.blocks,
        failedSlot,
        scramble: scrambleText,
        stages,
        moves: allMoves,
        text,
        totalStm: stages.reduce((sum, stage) => sum + stage.stm, 0),
        totalExpandedMoves: allMoves.length,
        elapsedMs: Date.now() - startedAt,
        start: analyzeRouxCube(startCube),
        final,
    };
}
