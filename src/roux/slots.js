// 桥式双桥逐槽公式求解（P1：只到双桥搭完）
//
// 第一桥拆成左后 1×2×2 槽 + 左前槽，第二桥拆成右后 1×2×2 槽 + 右前槽。
// 每个槽在当前块模型上求出一条公式（动作由槽定义指定），校验后再交给下一槽。
// 第一桥使用 18 个面转动作；第二桥使用 <R, U, M>，天然保持第一桥。
//
// 后续增加公式体量时，可把「槽 id:状态码 -> 公式文本」表通过 options.formulas 传入；
// 命中且复核通过的公式优先使用，未命中或复核失败再走槽内双向 BFS。

import { CubieCube } from "../scramble/wca/puzzles/333/cubie.js";
import {
    ROUX_FACE_MOVES,
    applyRouxMoves,
    formatRouxMoves,
    getRouxMoveCubes,
    parseRouxAlg,
    simplifyRouxMoves,
} from "./moves.js";
import { analyzeRouxCube, isRouxCornerSolved, isRouxEdgeSolved, isRouxLeftBlockSolved } from "./stages.js";

const SB_MOVES = Object.freeze([0, 1, 2, 3, 4, 5, 18, 19, 20]); // U, R, M

function piece(type, id, name) {
    return Object.freeze({ type, id, name });
}

export const ROUX_SLOTS = Object.freeze([
    Object.freeze({
        id: "fb-back",
        stage: "fb",
        title: "第一桥 · 左后槽",
        hint: "DBL 角 + BL / DL 棱",
        pieces: Object.freeze([
            piece("corner", 6, "DBL"),
            piece("edge", 10, "BL"),
            piece("edge", 6, "DL"),
        ]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "fb-front",
        stage: "fb",
        title: "第一桥 · 左前槽",
        hint: "DLF 角 + FL 棱，保持左后槽",
        pieces: Object.freeze([
            piece("corner", 6, "DBL"),
            piece("corner", 5, "DLF"),
            piece("edge", 10, "BL"),
            piece("edge", 6, "DL"),
            piece("edge", 9, "FL"),
        ]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "sb-back",
        stage: "sb",
        title: "第二桥 · 右后槽",
        hint: "DRB 角 + BR / DR 棱，保持第一桥",
        pieces: Object.freeze([
            piece("corner", 7, "DRB"),
            piece("edge", 11, "BR"),
            piece("edge", 4, "DR"),
        ]),
        moveSet: SB_MOVES,
        preserveLeft: true,
    }),
    Object.freeze({
        id: "sb-front",
        stage: "sb",
        title: "第二桥 · 右前槽",
        hint: "DFR 角 + FR 棱，保持第一桥与右后槽",
        pieces: Object.freeze([
            piece("corner", 7, "DRB"),
            piece("corner", 4, "DFR"),
            piece("edge", 11, "BR"),
            piece("edge", 4, "DR"),
            piece("edge", 8, "FR"),
        ]),
        moveSet: SB_MOVES,
        preserveLeft: true,
    }),
]);

// 预留的公式表入口；以后按 `${slot.id}:${caseKey}` 逐步补条目。
export const ROUX_SLOT_FORMULAS = Object.freeze({});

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

function targetCodeOf(target) {
    return target.type === "corner" ? target.id * 3 : target.id * 2;
}

function encodePieces(cube, pieces) {
    let code = 0;
    for (const target of pieces) code = code * 24 + pieceCode(cube, target);
    return code;
}

function targetCode(pieces) {
    let code = 0;
    for (const target of pieces) code = code * 24 + targetCodeOf(target);
    return code;
}

function buildMoveOps(moveIds) {
    const cubes = getRouxMoveCubes();
    return moveIds.map((moveId) => {
        const cube = cubes[moveId];
        const inverseCornerPos = new Int8Array(8);
        const inverseEdgePos = new Int8Array(12);
        for (let position = 0; position < 8; position += 1) inverseCornerPos[cube.cp[position]] = position;
        for (let position = 0; position < 12; position += 1) inverseEdgePos[cube.ep[position]] = position;

        const cornerTransition = new Int8Array(24);
        for (let value = 0; value < 24; value += 1) {
            const position = Math.floor(value / 3);
            const orientation = value % 3;
            const nextPosition = inverseCornerPos[position];
            cornerTransition[value] = nextPosition * 3 + ((orientation + cube.co[nextPosition]) % 3);
        }
        const edgeTransition = new Int8Array(24);
        for (let value = 0; value < 24; value += 1) {
            const position = Math.floor(value / 2);
            const orientation = value % 2;
            const nextPosition = inverseEdgePos[position];
            edgeTransition[value] = nextPosition * 2 + (orientation ^ cube.eo[nextPosition]);
        }
        return { moveId, cornerTransition, edgeTransition };
    });
}

function stepState(code, ops, pieces) {
    const values = new Array(pieces.length);
    let rest = code;
    for (let index = pieces.length - 1; index >= 0; index -= 1) {
        values[index] = rest % 24;
        rest = Math.floor(rest / 24);
    }
    let out = 0;
    for (let index = 0; index < pieces.length; index += 1) {
        const target = pieces[index];
        const value = values[index];
        const next = target.type === "corner"
            ? ops.cornerTransition[value]
            : ops.edgeTransition[value];
        out = out * 24 + next;
    }
    return out;
}

function searchSlotMoves(cube, slot, options) {
    const pieces = slot.pieces;
    const start = encodePieces(cube, pieces);
    const goal = targetCode(pieces);
    if (start === goal) return { moves: [], nodes: 0 };

    const ops = buildMoveOps(slot.moveSet);
    const maxDepth = options.maxDepth ?? 14;
    const maxNodes = options.maxNodes ?? 2_000_000;
    const parentForward = new Map([[start, null]]);
    const parentBackward = new Map([[goal, null]]);
    let forwardFront = [start];
    let backwardFront = [goal];

    const rebuild = (meet) => {
        const prefix = [];
        let cursor = meet;
        while (parentForward.get(cursor)) {
            const parent = parentForward.get(cursor);
            prefix.push(parent.moveId);
            cursor = parent.state;
        }
        prefix.reverse();
        const suffix = [];
        cursor = meet;
        while (parentBackward.get(cursor)) {
            const parent = parentBackward.get(cursor);
            suffix.push(Math.floor(parent.moveId / 3) * 3
                + (parent.moveId % 3 === 0 ? 2 : parent.moveId % 3 === 2 ? 0 : 1));
            cursor = parent.state;
        }
        return prefix.concat(suffix);
    };

    for (let depth = 1; depth <= maxDepth; depth += 1) {
        const expandForward = forwardFront.length <= backwardFront.length;
        const front = expandForward ? forwardFront : backwardFront;
        const ownParents = expandForward ? parentForward : parentBackward;
        const otherParents = expandForward ? parentBackward : parentForward;
        const nextFront = [];
        for (const state of front) {
            for (const op of ops) {
                const next = stepState(state, op, pieces);
                if (ownParents.has(next)) continue;
                ownParents.set(next, { state, moveId: op.moveId });
                if (otherParents.has(next)) {
                    const moves = simplifyRouxMoves(rebuild(next));
                    return {
                        moves,
                        nodes: parentForward.size + parentBackward.size,
                    };
                }
                nextFront.push(next);
            }
        }
        if (parentForward.size + parentBackward.size > maxNodes) {
            return { moves: null, nodes: parentForward.size + parentBackward.size };
        }
        if (expandForward) forwardFront = nextFront;
        else backwardFront = nextFront;
        if (nextFront.length === 0) break;
    }
    return { moves: null, nodes: parentForward.size + parentBackward.size };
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

export function solveRouxSlot(cube, slot, options = {}) {
    const startedAt = Date.now();
    const stateCode = encodePieces(cube, slot.pieces);
    const caseKey = `${slot.id}:${stateCode.toString(36)}`;
    const formulas = options.formulas ?? ROUX_SLOT_FORMULAS;
    const formulaText = formulas && typeof formulas[caseKey] === "string" ? formulas[caseKey].trim() : "";

    if (formulaText) {
        try {
            const parsed = parseRouxAlg(formulaText);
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
                    formula: formulaText,
                    moves: parsed.moves,
                    stm: parsed.stm,
                    expandedMoves: parsed.moves.length,
                    nodes: 0,
                    elapsedMs: Date.now() - startedAt,
                    verified: true,
                };
            }
        } catch {
            // 公式表条目写错时退回搜索，不让整次求解失败。
        }
    }

    if (stateCode === targetCode(slot.pieces)) {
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
            nodes: 0,
            elapsedMs: Date.now() - startedAt,
            verified: true,
        };
    }

    const result = searchSlotMoves(cube, slot, options);
    if (!result.moves) {
        return {
            solved: false,
            slotId: slot.id,
            stage: slot.stage,
            title: slot.title,
            caseKey,
            reason: `在 ${options.maxDepth ?? 14} 步 / ${options.maxNodes ?? 2_000_000} 节点内未找到公式`,
            nodes: result.nodes,
            elapsedMs: Date.now() - startedAt,
        };
    }
    const after = applyRouxMoves(cube, result.moves);
    if (!slotSatisfied(after, slot)) {
        return {
            solved: false,
            slotId: slot.id,
            stage: slot.stage,
            title: slot.title,
            caseKey,
            reason: "槽内搜索解复核失败",
            nodes: result.nodes,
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
        source: "search",
        formula: formatRouxMoves(result.moves),
        moves: result.moves,
        stm: result.moves.length,
        expandedMoves: result.moves.length,
        nodes: result.nodes,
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

    let current = startCube;
    const stages = [];
    const allMoves = [];
    let complete = true;
    let failedSlot = null;

    for (const slot of ROUX_SLOTS) {
        const result = solveRouxSlot(current, slot, options);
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
            nodes: result.nodes,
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
