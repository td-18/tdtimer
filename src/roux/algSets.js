// 桥式四槽可背诵成套公式（F2L 41 条 + 抽块触发 + AUF）
//
// 数据 data/roux-slot-alg-sets.js 由 tools/build-roux-slot-alg-sets.mjs 生成：
// - 41 条标准公式按绕 y 转体映射到 FL / LB / FR / RB 四个槽位；
// - 底层或异槽的块先用触发公式抽到顶层；
// - 顶层或本槽的标准形态用 AUF + 41 条公式入槽。
// 本模块负责把这条背诵流程变成可复核的解法，并给页面提供公式清单。

import { CubieCube, invertMoves } from "../scramble/wca/puzzles/333/cubie.js";
import { ROUX_SLOT_ALG_SETS } from "../../data/roux-slot-alg-sets.js";
import { applyRouxMoves, parseRouxAlg } from "./moves.js";
import { ROUX_SLOTS } from "./slotDefs.js";
import { isRouxCornerSolved, isRouxEdgeSolved, isRouxLeftBlockSolved } from "./stages.js";

const CORNER_NAMES = Object.freeze(["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"]);
const EDGE_NAMES = Object.freeze(["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"]);
const AUF_MOVES = Object.freeze([Object.freeze([]), Object.freeze([0]), Object.freeze([1]), Object.freeze([2])]);
const AUF_LABELS = Object.freeze(["", "U", "U2", "U'"]);

const slotById = new Map(ROUX_SLOTS.map((slot) => [slot.id, slot]));
const cache = new Map();

function pieceState(cube, target) {
    if (target.type === "corner") {
        for (let position = 0; position < 8; position += 1) {
            if (cube.cp[position] === target.id) {
                return { position, orientation: cube.co[position], value: position * 3 + cube.co[position] };
            }
        }
    } else {
        for (let position = 0; position < 12; position += 1) {
            if (cube.ep[position] === target.id) {
                return { position, orientation: cube.eo[position], value: position * 2 + cube.eo[position] };
            }
        }
    }
    throw new Error(`块模型中找不到块: ${target.name}`);
}

function ownPair(slot, cube) {
    const corner = slot.ownPieces.find((item) => item.type === "corner");
    const edge = slot.ownPieces.find((item) => item.type === "edge");
    return {
        corner: pieceState(cube, corner),
        edge: pieceState(cube, edge),
        cornerHome: corner,
        edgeHome: edge,
    };
}

function ownCode(cube, slot) {
    const pair = ownPair(slot, cube);
    return pair.corner.value * 24 + pair.edge.value;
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

function parseTriggerTable(source) {
    const out = { corner: new Map(), edge: new Map() };
    for (const type of ["corner", "edge"]) {
        const table = (source && source[type]) || {};
        for (const [position, alg] of Object.entries(table)) {
            const parsed = parseRouxAlg(alg);
            out[type].set(Number(position), { alg, moves: parsed.moves, stm: parsed.stm });
        }
    }
    return out;
}

function getCache(slotId) {
    if (cache.has(slotId)) return cache.get(slotId);
    const raw = ROUX_SLOT_ALG_SETS.slots[slotId];
    const slot = slotById.get(slotId);
    if (!raw || !slot) {
        cache.set(slotId, null);
        return null;
    }
    const formulas = raw.formulas.map((row) => {
        const parsed = parseRouxAlg(row.alg);
        const caseCube = applyRouxMoves(new CubieCube(), invertMoves(parsed.moves));
        return {
            name: row.name,
            alg: row.alg,
            moves: parsed.moves,
            stm: parsed.stm,
            ownCode: ownCode(caseCube, slot),
        };
    });
    const byOwn = new Map();
    for (const formula of formulas) {
        if (byOwn.has(formula.ownCode)) throw new Error(`${slotId} 公式表存在重复 case`);
        byOwn.set(formula.ownCode, formula);
    }
    const entry = {
        slot,
        formulas,
        byOwn,
        triggers: parseTriggerTable(ROUX_SLOT_ALG_SETS.triggers?.[slotId]),
    };
    cache.set(slotId, entry);
    return entry;
}

export function getRouxSlotAlgSet(slotId) {
    const entry = getCache(slotId);
    if (!entry) return null;
    const triggers = [];
    for (const [type, table] of Object.entries(entry.triggers)) {
        for (const [position, item] of table) {
            triggers.push({
                piece: type,
                position,
                positionName: (type === "corner" ? CORNER_NAMES : EDGE_NAMES)[position],
                alg: item.alg,
            });
        }
    }
    triggers.sort((a, b) => a.piece.localeCompare(b.piece) || a.position - b.position);
    return {
        id: entry.slot.id,
        title: entry.slot.title,
        hint: entry.slot.hint,
        formulas: entry.formulas.map((formula) => ({ name: formula.name, alg: formula.alg })),
        triggers,
    };
}

export function solveRouxSlotWithSet(cube, slot, options = {}) {
    const entry = getCache(slot.id);
    if (!entry) return null;
    const startedAt = Date.now();
    const initialStateCode = ownCode(cube, slot);
    const caseKey = `${slot.id}:${initialStateCode.toString(36)}`;
    let current = cube.clone();
    const steps = [];
    const allMoves = [];
    let totalStm = 0;
    const maxSteps = options.maxSteps ?? 10;

    for (let guard = 0; guard <= maxSteps; guard += 1) {
        if (slotSatisfied(current, slot)) {
            return {
                solved: true,
                slotId: slot.id,
                stage: slot.stage,
                title: slot.title,
                hint: slot.hint,
                caseKey,
                source: steps.length ? "suite" : "solved",
                formula: steps.map((step) => step.text).filter(Boolean).join(" "),
                moves: allMoves,
                stm: totalStm,
                expandedMoves: allMoves.length,
                steps,
                elapsedMs: Date.now() - startedAt,
                verified: true,
            };
        }

        const pair = ownPair(slot, current);
        const cornerNormal = pair.corner.position < 4 || pair.corner.position === pair.cornerHome.id;
        const edgeNormal = pair.edge.position < 4 || pair.edge.position === pair.edgeHome.id;
        if (cornerNormal && edgeNormal) {
            let matched = null;
            for (let index = 0; index < AUF_MOVES.length; index += 1) {
                const preMoves = AUF_MOVES[index];
                const afterAuf = preMoves.length ? applyRouxMoves(current, preMoves) : current;
                const formula = entry.byOwn.get(ownCode(afterAuf, slot));
                if (!formula) continue;
                const after = applyRouxMoves(afterAuf, formula.moves);
                if (!slotSatisfied(after, slot)) continue;
                matched = { index, preMoves, formula, after };
                break;
            }
            if (!matched) {
                return {
                    solved: false,
                    slotId: slot.id,
                    stage: slot.stage,
                    title: slot.title,
                    caseKey,
                    reason: "顶层或本槽状态未匹配到 41 条标准公式",
                    elapsedMs: Date.now() - startedAt,
                };
            }
            if (matched.preMoves.length) {
                steps.push({
                    kind: "auf",
                    name: "AUF",
                    label: AUF_LABELS[matched.index],
                    text: AUF_LABELS[matched.index],
                    moves: [...matched.preMoves],
                    stm: 1,
                });
                allMoves.push(...matched.preMoves);
                totalStm += 1;
            }
            steps.push({
                kind: "alg",
                name: matched.formula.name,
                label: matched.formula.name,
                text: matched.formula.alg,
                moves: matched.formula.moves,
                stm: matched.formula.stm,
            });
            allMoves.push(...matched.formula.moves);
            totalStm += matched.formula.stm;
            return {
                solved: true,
                slotId: slot.id,
                stage: slot.stage,
                title: slot.title,
                hint: slot.hint,
                caseKey,
                source: "suite",
                formula: steps.map((step) => step.text).filter(Boolean).join(" "),
                moves: allMoves,
                stm: totalStm,
                expandedMoves: allMoves.length,
                steps,
                elapsedMs: Date.now() - startedAt,
                verified: true,
            };
        }

        const cornerTrigger = !cornerNormal ? entry.triggers.corner.get(pair.corner.position) : null;
        const edgeTrigger = !edgeNormal ? entry.triggers.edge.get(pair.edge.position) : null;
        const trigger = cornerTrigger || edgeTrigger;
        if (!trigger) {
            return {
                solved: false,
                slotId: slot.id,
                stage: slot.stage,
                title: slot.title,
                caseKey,
                reason: "底层或异槽块没有对应的抽块触发公式",
                elapsedMs: Date.now() - startedAt,
            };
        }
        current = applyRouxMoves(current, trigger.moves);
        steps.push({
            kind: "extract",
            name: "抽取",
            label: trigger.alg,
            text: trigger.alg,
            moves: trigger.moves,
            stm: trigger.stm,
        });
        allMoves.push(...trigger.moves);
        totalStm += trigger.stm;
    }

    return {
        solved: false,
        slotId: slot.id,
        stage: slot.stage,
        title: slot.title,
        caseKey,
        reason: "成套公式步骤超过上限",
        elapsedMs: Date.now() - startedAt,
    };
}
