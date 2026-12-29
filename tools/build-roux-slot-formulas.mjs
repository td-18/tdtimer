// 生成桥式双桥五槽的预计算公式表 data/roux-slot-formulas.js
//
// 用法：node tools/build-roux-slot-formulas.mjs
// 拆分顺序：base-edges（底棱）→ fb-fl（左桥 FL 槽）→ fb-lb（左桥 BL 槽）
//          → sb-fr（右桥 FR 槽）→ sb-rb（右桥 BR 槽）。
// 每个槽按 ownPieces 的 24^2 状态空间建表；对每个合法状态，用跟踪
// slot.pieces（含前面槽位必须保留的块）的双向 BFS 求一条公式并复核。
// 输出是确定性的：同一份源码重复生成应得到逐字节相同的文件。

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ROUX_SLOTS } from "../src/roux/slotDefs.js";
import {
    encodeRouxCompactMoves,
    getRouxMoveCubes,
} from "../src/roux/moves.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(ROOT, "data/roux-slot-formulas.js");
const CUBES = getRouxMoveCubes();

// 右桥只使用 <R, U, M>，天然保持左桥；左桥占用的位置在建表时排除。
const EXTRA_FORBIDDEN = Object.freeze({
    "sb-fr": Object.freeze({ corner: Object.freeze([5, 6]), edge: Object.freeze([6, 9, 10]) }),
    "sb-rb": Object.freeze({ corner: Object.freeze([5, 6]), edge: Object.freeze([6, 9, 10]) }),
});

function invertMove(moveId) {
    const group = Math.floor(moveId / 3);
    const power = moveId % 3;
    return group * 3 + (power === 0 ? 2 : power === 2 ? 0 : 1);
}

function buildOps(moveIds) {
    return moveIds.map((moveId) => {
        const cube = CUBES[moveId];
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

function typesOf(pieces) {
    return pieces.map((item) => (item.type === "corner" ? "c" : "e"));
}

function stepState(code, op, types) {
    const values = new Array(types.length);
    let rest = code;
    for (let index = types.length - 1; index >= 0; index -= 1) {
        values[index] = rest % 24;
        rest = Math.floor(rest / 24);
    }
    let out = 0;
    for (let index = 0; index < types.length; index += 1) {
        const next = types[index] === "c"
            ? op.cornerTransition[values[index]]
            : op.edgeTransition[values[index]];
        out = out * 24 + next;
    }
    return out;
}

function applyOps(code, ops, types) {
    let current = code;
    for (const op of ops) current = stepState(current, op, types);
    return current;
}

function encodeVals(values) {
    let code = 0;
    for (const value of values) code = code * 24 + value;
    return code;
}

function decodeVals(code, length) {
    const values = new Array(length);
    let rest = code;
    for (let index = length - 1; index >= 0; index -= 1) {
        values[index] = rest % 24;
        rest = Math.floor(rest / 24);
    }
    return values;
}

function targetCode(pieces) {
    let code = 0;
    for (const item of pieces) {
        code = code * 24 + (item.type === "corner" ? item.id * 3 : item.id * 2);
    }
    return code;
}

function positionOf(target, value) {
    return target.type === "corner" ? Math.floor(value / 3) : Math.floor(value / 2);
}

function bidirectionalFormula(pieces, moveSet, startCode) {
    const types = typesOf(pieces);
    const goal = targetCode(pieces);
    if (startCode === goal) return [];
    const forwardOps = buildOps(moveSet);
    const backwardOps = moveSet.map((moveId) => ({ ...buildOps([invertMove(moveId)])[0], trueMove: moveId }));
    const parentForward = new Map([[startCode, null]]);
    const parentBackward = new Map([[goal, null]]);
    let forwardFront = [startCode];
    let backwardFront = [goal];
    const maxDepth = 20;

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
            suffix.push(parent.trueMove);
            cursor = parent.state;
        }
        return prefix.concat(suffix);
    };

    for (let depth = 1; depth <= maxDepth; depth += 1) {
        const expandForward = forwardFront.length <= backwardFront.length;
        const front = expandForward ? forwardFront : backwardFront;
        const ops = expandForward ? forwardOps : backwardOps;
        const ownParents = expandForward ? parentForward : parentBackward;
        const otherParents = expandForward ? parentBackward : parentForward;
        const nextFront = [];
        for (const state of front) {
            for (const op of ops) {
                const next = stepState(state, op, types);
                if (ownParents.has(next)) continue;
                ownParents.set(next, { state, moveId: op.moveId, trueMove: op.trueMove });
                if (otherParents.has(next)) return rebuild(next);
                nextFront.push(next);
            }
        }
        if (expandForward) forwardFront = nextFront;
        else backwardFront = nextFront;
    }
    return null;
}

function generateSlotTable(slot) {
    const ownPieces = slot.ownPieces;
    const total = 24 ** ownPieces.length;
    const full = slot.pieces;
    const ownIndex = ownPieces.map((item) => full.findIndex((entry) => entry.type === item.type && entry.id === item.id));
    const fixedPieces = full.filter((_, index) => !ownIndex.includes(index));
    const fixedValues = full.map((item, index) => {
        if (ownIndex.includes(index)) return null;
        return item.type === "corner" ? item.id * 3 : item.id * 2;
    });
    const forbidden = EXTRA_FORBIDDEN[slot.id] || {};
    const types = typesOf(full);
    const ops = buildOps(slot.moveSet);
    const opById = new Map(ops.map((op) => [op.moveId, op]));

    const table = new Array(total).fill("");
    let filled = 0;
    let maxLen = 0;
    let totalLen = 0;
    for (let code = 0; code < total; code += 1) {
        const ownValues = decodeVals(code, ownPieces.length);
        let valid = true;
        for (let index = 0; index < ownPieces.length; index += 1) {
            const item = ownPieces[index];
            const position = positionOf(item, ownValues[index]);
            if (Array.isArray(forbidden[item.type]) && forbidden[item.type].includes(position)) {
                valid = false;
                break;
            }
            for (let fixedIndex = 0; fixedIndex < fixedPieces.length; fixedIndex += 1) {
                const fixed = fixedPieces[fixedIndex];
                if (fixed.type !== item.type) continue;
                const fullIndex = full.indexOf(fixed);
                if (position === positionOf(fixed, fixedValues[fullIndex])) {
                    valid = false;
                    break;
                }
            }
            if (!valid) break;
            for (let earlier = 0; earlier < index; earlier += 1) {
                const other = ownPieces[earlier];
                if (other.type !== item.type) continue;
                if (position === positionOf(other, ownValues[earlier])) {
                    valid = false;
                    break;
                }
            }
            if (!valid) break;
        }
        if (!valid) continue;

        const startValues = fixedValues.slice();
        for (let index = 0; index < ownPieces.length; index += 1) {
            startValues[ownIndex[index]] = ownValues[index];
        }
        const startCode = encodeVals(startValues);
        const moves = bidirectionalFormula(full, slot.moveSet, startCode);
        if (!moves) throw new Error(`${slot.id} 状态 ${code} 在深度上限内没有找到公式`);
        if (applyOps(startCode, moves.map((moveId) => opById.get(moveId)), types) !== targetCode(full)) {
            throw new Error(`${slot.id} 状态 ${code} 的公式复核失败`);
        }
        table[code] = moves.length ? encodeRouxCompactMoves(moves) : "";
        filled += 1;
        maxLen = Math.max(maxLen, moves.length);
        totalLen += moves.length;
    }
    return { table, total, filled, maxLen, avg: filled ? totalLen / filled : 0 };
}

function main() {
    const data = {};
    const stats = [];
    for (const slot of ROUX_SLOTS) {
        const result = generateSlotTable(slot);
        data[slot.id] = result.table.join("|");
        stats.push({
            slot: slot.id,
            states: result.total,
            valid: result.filled,
            nonEmpty: result.filled - 1,
            maxStm: result.maxLen,
            avgStm: Number(result.avg.toFixed(2)),
            chars: data[slot.id].length,
        });
    }

    const header = [
        "// 由 tools/build-roux-slot-formulas.mjs 生成，请勿手改。",
        "// 键为槽位 id；每个值是 ownPieces 状态码（base24）按 | 分隔的公式表。",
        "// 空字段表示该状态不是合法槽状态或已就位；公式为单字符紧凑编码，见 src/roux/moves.js。",
        "export const ROUX_SLOT_FORMULA_DATA = Object.freeze(",
    ].join("\n");
    const body = JSON.stringify(data, null, 2).split("\n").map((line) => `    ${line}`).join("\n");
    const source = `${header}${body}\n);\n`;
    fs.writeFileSync(OUTPUT, source, "utf8");
    const digest = createHash("sha256").update(source).digest("hex");
    const bytes = fs.statSync(OUTPUT).size;
    console.log(JSON.stringify({ file: path.relative(ROOT, OUTPUT).replaceAll("\\", "/"), bytes, sha256: digest, stats }, null, 2));
}

const invoked = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invoked) main();
