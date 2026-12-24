// 生成桥式双桥四槽的预计算公式表 data/roux-slot-formulas.js
//
// 用法：node tools/build-roux-slot-formulas.mjs
// - 三块槽（fb-back / sb-back）：对槽内三块的全部合法状态做反向 BFS，直接得到每个状态到完成的公式。
// - 两块槽（fb-front / sb-front）：对当前槽自身 24^2 个状态逐个做双向 BFS；搜索时同时跟踪
//   前面已完成槽位的块，保证公式不破坏已搭好的部分。
// 输出是确定性的：同一份源码重复生成应得到逐字节相同的文件。

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ROUX_SLOTS } from "../src/roux/slotDefs.js";
import {
    decodeRouxCompactMoves,
    encodeRouxCompactMoves,
    getRouxMoveCubes,
} from "../src/roux/moves.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(ROOT, "data/roux-slot-formulas.js");
const CUBES = getRouxMoveCubes();

const EXTRA_FORBIDDEN = Object.freeze({
    "sb-front": Object.freeze({ corner: Object.freeze([5, 6]), edge: Object.freeze([6, 9, 10]) }),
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

function reconstructFromReverse(startCode, nextState, firstMove) {
    const moves = [];
    let cursor = startCode;
    let guard = 0;
    while (nextState[cursor] !== -2) {
        moves.push(firstMove[cursor]);
        cursor = nextState[cursor];
        guard += 1;
        if (guard > 64) throw new Error("反向 BFS 重建路径出现循环");
    }
    return moves;
}

function generateThreePieceTable(slot) {
    const types = typesOf(slot.ownPieces);
    const goal = targetCode(slot.ownPieces);
    const total = 24 ** types.length;
    const inverseOps = slot.moveSet.map((moveId) => buildOps([invertMove(moveId)])[0]);
    const forwardOps = buildOps(slot.moveSet);
    const dist = new Int8Array(total).fill(-1);
    const nextState = new Int32Array(total).fill(-1);
    const firstMove = new Int8Array(total).fill(-1);
    const queue = [goal];
    dist[goal] = 0;
    nextState[goal] = -2;
    let head = 0;
    while (head < queue.length) {
        const current = queue[head];
        head += 1;
        for (let index = 0; index < slot.moveSet.length; index += 1) {
            const next = stepState(current, inverseOps[index], types);
            if (dist[next] !== -1) continue;
            dist[next] = dist[current] + 1;
            nextState[next] = current;
            firstMove[next] = slot.moveSet[index];
            queue.push(next);
        }
    }

    const table = new Array(total).fill("");
    let filled = 0;
    let maxLen = 0;
    let totalLen = 0;
    for (let code = 0; code < total; code += 1) {
        if (dist[code] < 0) continue;
        const moves = reconstructFromReverse(code, nextState, firstMove);
        if (applyOps(code, forwardOpsByMoves(forwardOps, moves), types) !== goal) {
            throw new Error(`${slot.id} 状态 ${code} 的公式复核失败`);
        }
        table[code] = moves.length ? encodeRouxCompactMoves(moves) : "";
        filled += 1;
        maxLen = Math.max(maxLen, moves.length);
        totalLen += moves.length;
    }
    return { table, total, filled, maxLen, avg: filled ? totalLen / filled : 0 };
}

function forwardOpsByMoves(ops, moves) {
    const byId = new Map(ops.map((op) => [op.moveId, op]));
    return moves.map((moveId) => byId.get(moveId));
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

function positionOf(target, value) {
    return target.type === "corner" ? Math.floor(value / 3) : Math.floor(value / 2);
}

function generateTwoPieceTable(slot) {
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
        }
        if (!valid) continue;

        const startValues = fixedValues.slice();
        for (let index = 0; index < ownPieces.length; index += 1) {
            startValues[ownIndex[index]] = ownValues[index];
        }
        const startCode = encodeVals(startValues);
        const moves = bidirectionalFormula(full, slot.moveSet, startCode);
        if (!moves) throw new Error(`${slot.id} 状态 ${code} 在深度上限内没有找到公式`);
        const ops = buildOps(slot.moveSet);
        const byId = new Map(ops.map((op) => [op.moveId, op]));
        if (applyOps(startCode, moves.map((moveId) => byId.get(moveId)), types) !== targetCode(full)) {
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
        const result = slot.ownPieces.length === 3
            ? generateThreePieceTable(slot)
            : generateTwoPieceTable(slot);
        data[slot.id] = result.table.join("|");
        // 确认紧凑编码可被运行时解码。
        for (let code = 0; code < result.total; code += 1) {
            const compact = result.table[code];
            if (compact.length && decodeRouxCompactMoves(compact).length === 0) {
                throw new Error(`${slot.id} 状态 ${code} 的紧凑编码无法解码`);
            }
        }
        stats.push({
            slot: slot.id,
            states: result.total,
            filled: result.filled,
            maxStm: result.maxLen,
            avgStm: Number(result.avg.toFixed(2)),
            chars: data[slot.id].length,
        });
    }

    const header = [
        "// 由 tools/build-roux-slot-formulas.mjs 生成，请勿手改。",
        "// 键为槽位 id；每个值是 ownPieces 状态码（base24）按 | 分隔的公式表。",
        "// 空字段表示该状态不在可达集；公式为单字符紧凑编码，见 src/roux/moves.js。",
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
