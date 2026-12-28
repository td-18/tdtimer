// 生成桥式双桥五槽的「高 TPS 多备选」公式表 data/roux-slot-fast-formulas.js
//
// 用法：node tools/build-roux-slot-fast-formulas.mjs [--limit <每槽状态数>]
//
// 口径：
// - 状态集合与 data/roux-slot-formulas.js 完全一致（1,879 个非已就位状态），
//   表按 ownPieces 状态码（base24）索引，字段数与状态空间一致。
// - 动作集沿用 src/roux/slotDefs.js 的 slot.moveSet，只用基础动作：不用转体、不用宽层。
// - 规范化：无同面相邻；可交换层对相邻时固定顺序；剔除对跟踪块无变化的动作；
//   剔除可删掉一段连续子序列的冗余公式。
// - 可高 TPS 判定：每条公式里 D / L / B 这类别扭动作不超过 FAST_FORMULA_META.slowLimit。
// - 每状态最多 FAST_FORMULA_META.maxPerState 条，排序：步数升序 → 别扭动作数升序 → 紧凑编码字典序。
// - 档位：1 = ≤10 STM 且别扭动作 ≤3；2 = ≤12 STM 且别扭动作 ≤3；3 = ≤12 STM 且不限别扭动作。
// - 输出是确定性的：同一份源码重复生成应得到逐字节相同的文件。

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ROUX_SLOTS } from "../src/roux/slotDefs.js";
import { ROUX_SLOT_FORMULA_DATA } from "../data/roux-slot-formulas.js";
import { encodeRouxCompactMoves, getRouxMoveCubes } from "../src/roux/moves.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(ROOT, "data/roux-slot-fast-formulas.js");
const CUBES = getRouxMoveCubes();

export const FAST_FORMULA_META = Object.freeze({
    maxPerState: 5,
    slowLimit: 3,
    primaryMaxStm: 10,
    fallbackMaxStm: 12,
    slowGroups: Object.freeze(["D", "L", "B"]),
});

// D / L / B 三个面的动作下标（ROUX_MOVE_NAMES 顺序：U R F D L B M E S）
const SLOW_GROUP_IDS = new Set([3, 4, 5]);
// 可交换的层对：U/D、R/L、F/B、R/M、L/M、U/E、D/E、F/S、B/S
const COMMUTING_PAIRS = new Set(["0-3", "1-4", "2-5", "1-6", "4-6", "0-7", "3-7", "2-8", "5-8"]);
const commutes = (a, b) => COMMUTING_PAIRS.has(`${a}-${b}`) || COMMUTING_PAIRS.has(`${b}-${a}`);

const PROJECTION_MAX_PIECES = 4;
const NODE_BUDGET_PER_STATE = 400_000;
const CANDIDATE_CAP = 200;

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
        return {
            moveId,
            group: Math.floor(moveId / 3),
            slow: SLOW_GROUP_IDS.has(Math.floor(moveId / 3)),
            cornerTransition,
            edgeTransition,
        };
    });
}

const typesOf = (pieces) => pieces.map((item) => (item.type === "corner" ? "c" : "e"));

function decodeValues(code, length) {
    const values = new Array(length);
    let rest = code;
    for (let index = length - 1; index >= 0; index -= 1) {
        values[index] = rest % 24;
        rest = Math.floor(rest / 24);
    }
    return values;
}

function encodeValues(values) {
    let code = 0;
    for (const value of values) code = code * 24 + value;
    return code;
}

function stepState(code, op, types) {
    const values = decodeValues(code, types.length);
    let out = 0;
    for (let index = 0; index < types.length; index += 1) {
        const next = types[index] === "c" ? op.cornerTransition[values[index]] : op.edgeTransition[values[index]];
        out = out * 24 + next;
    }
    return out;
}

function targetCode(pieces) {
    let code = 0;
    for (const item of pieces) code = code * 24 + (item.type === "corner" ? item.id * 3 : item.id * 2);
    return code;
}

function combinations(count, size) {
    const out = [];
    const current = [];
    const walk = (start) => {
        if (current.length === size) {
            out.push(current.slice());
            return;
        }
        for (let index = start; index < count; index += 1) {
            current.push(index);
            walk(index + 1);
            current.pop();
        }
    };
    walk(0);
    return out;
}

// 投影距离表：只跟踪部分块（最多 4 块，状态空间 ≤ 24^4），用作可采纳下界
function buildProjectionDistance(types, goalValues, ops, indices, maxDepth) {
    const size = 24 ** indices.length;
    const dist = new Int8Array(size).fill(99);
    const goalCode = encodeValues(indices.map((index) => goalValues[index]));
    dist[goalCode] = 0;
    let front = [goalCode];
    for (let depth = 1; depth <= maxDepth && front.length; depth += 1) {
        const next = [];
        for (const code of front) {
            const values = decodeValues(code, indices.length);
            for (const op of ops) {
                let out = 0;
                for (let position = 0; position < indices.length; position += 1) {
                    const nextValue = types[indices[position]] === "c"
                        ? op.cornerTransition[values[position]]
                        : op.edgeTransition[values[position]];
                    out = out * 24 + nextValue;
                }
                if (dist[out] !== 99) continue;
                dist[out] = depth;
                next.push(out);
            }
        }
        front = next;
    }
    return dist;
}

function prepareSlot(slot) {
    const types = typesOf(slot.pieces);
    const goal = targetCode(slot.pieces);
    const ops = buildOps([...slot.moveSet]);
    const opById = new Map(ops.map((op) => [op.moveId, op]));
    const goalValues = slot.pieces.map((item) => (item.type === "corner" ? item.id * 3 : item.id * 2));
    const projectionSize = Math.min(PROJECTION_MAX_PIECES, slot.pieces.length);
    const projections = combinations(slot.pieces.length, projectionSize).map((indices) => ({
        indices,
        dist: buildProjectionDistance(types, goalValues, ops, indices, FAST_FORMULA_META.fallbackMaxStm),
    }));

    const lowerBound = (state) => {
        const values = decodeValues(state, types.length);
        let best = 0;
        for (const projection of projections) {
            let code = 0;
            for (const index of projection.indices) code = code * 24 + values[index];
            const value = projection.dist[code];
            if (value > best) best = value;
        }
        return best;
    };

    return { slot, types, goal, ops, opById, projections, lowerBound };
}

// 删掉任意连续子序列后仍是解 → 冗余
function isIrreducible(ctx, start, moves) {
    const { types, opById, goal } = ctx;
    const length = moves.length;
    const prefix = new Array(length + 1);
    prefix[0] = start;
    for (let index = 0; index < length; index += 1) {
        prefix[index + 1] = stepState(prefix[index], opById.get(moves[index]), types);
    }
    if (prefix[length] !== goal) return false;
    const suffix = new Array(length + 1);
    suffix[length] = goal;
    for (let index = length - 1; index >= 0; index -= 1) {
        suffix[index] = stepState(suffix[index + 1], opById.get(invertMove(moves[index])), types);
    }
    for (let i = 0; i < length; i += 1) {
        for (let j = i; j < length; j += 1) {
            if (prefix[i] === suffix[j + 1]) return false;
        }
    }
    return true;
}

function enumerateExact(ctx, start, length, slowBudget, budget) {
    const { types, ops, goal, lowerBound } = ctx;
    const found = [];
    const path = [];
    let nodes = 0;
    let truncated = false;

    const walk = (state, depth, prevGroup, slowUsed) => {
        if (found.length >= CANDIDATE_CAP) return;
        if (nodes >= budget.nodes) {
            truncated = true;
            return;
        }
        nodes += 1;
        const remaining = length - depth;
        if (remaining === 0) {
            if (state === goal) found.push({ moves: path.slice(), slow: slowUsed });
            return;
        }
        if (lowerBound(state) > remaining) return;
        for (const op of ops) {
            if (op.group === prevGroup) continue;
            if (prevGroup >= 0 && commutes(prevGroup, op.group) && prevGroup > op.group) continue;
            if (op.slow && slowUsed + 1 > slowBudget) continue;
            const next = stepState(state, op, types);
            if (next === state) continue;
            path.push(op.moveId);
            walk(next, depth + 1, op.group, slowUsed + (op.slow ? 1 : 0));
            path.pop();
            if (found.length >= CANDIDATE_CAP || truncated) return;
        }
    };

    walk(start, 0, -1, 0);
    budget.nodes -= nodes;
    return { found, truncated };
}

function searchState(ctx, start, maxStm, slowLimit) {
    const budget = { nodes: NODE_BUDGET_PER_STATE };
    const collected = new Map();
    let truncated = false;
    const startBound = ctx.lowerBound(start);
    const slowBudget = slowLimit < 0 ? Number.POSITIVE_INFINITY : slowLimit;

    for (let length = startBound; length <= maxStm; length += 1) {
        const result = enumerateExact(ctx, start, length, slowBudget, budget);
        if (result.truncated) truncated = true;
        for (const item of result.found) {
            const key = item.moves.join(",");
            if (collected.has(key)) continue;
            if (!isIrreducible(ctx, start, item.moves)) continue;
            collected.set(key, item);
        }
        if (collected.size >= FAST_FORMULA_META.maxPerState) break;
        if (budget.nodes <= 0) {
            truncated = true;
            break;
        }
    }

    const sorted = [...collected.values()].sort((a, b) => {
        if (a.moves.length !== b.moves.length) return a.moves.length - b.moves.length;
        if (a.slow !== b.slow) return a.slow - b.slow;
        return encodeRouxCompactMoves(a.moves) < encodeRouxCompactMoves(b.moves) ? -1 : 1;
    });

    return { formulas: sorted.slice(0, FAST_FORMULA_META.maxPerState), truncated };
}

function solveState(ctx, start) {
    const tiers = [
        { tier: 1, maxStm: FAST_FORMULA_META.primaryMaxStm, slowLimit: FAST_FORMULA_META.slowLimit },
        { tier: 2, maxStm: FAST_FORMULA_META.fallbackMaxStm, slowLimit: FAST_FORMULA_META.slowLimit },
        { tier: 3, maxStm: FAST_FORMULA_META.fallbackMaxStm, slowLimit: -1 },
    ];
    let truncated = false;
    for (const option of tiers) {
        const result = searchState(ctx, start, option.maxStm, option.slowLimit);
        if (result.truncated) truncated = true;
        if (result.formulas.length) {
            return { tier: option.tier, formulas: result.formulas, truncated };
        }
    }
    return { tier: 0, formulas: [], truncated };
}

function slotStates(slot) {
    const table = ROUX_SLOT_FORMULA_DATA[slot.id].split("|");
    const full = slot.pieces;
    const ownIndex = slot.ownPieces.map((item) => full.findIndex((entry) => entry.type === item.type && entry.id === item.id));
    const fixedValues = full.map((item, index) => {
        if (ownIndex.includes(index)) return null;
        return item.type === "corner" ? item.id * 3 : item.id * 2;
    });
    const states = [];
    for (let code = 0; code < table.length; code += 1) {
        if (!table[code]) continue;
        const ownValues = decodeValues(code, slot.ownPieces.length);
        const startValues = fixedValues.slice();
        for (let index = 0; index < slot.ownPieces.length; index += 1) startValues[ownIndex[index]] = ownValues[index];
        states.push({ code, start: encodeValues(startValues) });
    }
    return { table, states };
}

function generateSlot(slot, limit) {
    const ctx = prepareSlot(slot);
    const { table, states } = slotStates(slot);
    const target = limit ? states.slice(0, limit) : states;
    const fields = new Array(table.length).fill("");
    const stats = {
        slot: slot.id,
        states: states.length,
        processed: target.length,
        tier1: 0,
        tier2: 0,
        tier3: 0,
        missing: 0,
        truncated: 0,
        formulas: 0,
        maxStm: 0,
        avgStm: 0,
        maxSlow: 0,
    };
    let totalStm = 0;

    for (const state of target) {
        const result = solveState(ctx, state.start);
        if (result.truncated) stats.truncated += 1;
        if (!result.formulas.length) {
            stats.missing += 1;
            continue;
        }
        stats[`tier${result.tier}`] += 1;
        fields[state.code] = result.formulas
            .map((item) => `${result.tier}${encodeRouxCompactMoves(item.moves)}`)
            .join(",");
        for (const item of result.formulas) {
            stats.formulas += 1;
            totalStm += item.moves.length;
            stats.maxStm = Math.max(stats.maxStm, item.moves.length);
            stats.maxSlow = Math.max(stats.maxSlow, item.slow);
        }
    }

    stats.avgStm = stats.formulas ? Number((totalStm / stats.formulas).toFixed(2)) : 0;
    return { fields: fields.join("|"), stats, projections: ctx.projections.length };
}

function parseLimit(argv) {
    const index = argv.indexOf("--limit");
    if (index < 0) return 0;
    const value = Number(argv[index + 1]);
    return Number.isInteger(value) && value > 0 ? value : 0;
}

function main() {
    const limit = parseLimit(process.argv.slice(2));
    const data = {};
    const stats = [];
    for (const slot of ROUX_SLOTS) {
        const result = generateSlot(slot, limit);
        data[slot.id] = result.fields;
        stats.push({ ...result.stats, projections: result.projections });
        console.log(`[fast] ${slot.id} ${JSON.stringify(result.stats)}`);
    }

    const header = [
        "// 由 tools/build-roux-slot-fast-formulas.mjs 生成，请勿手改。",
        "// 键为槽位 id；每个值是 ownPieces 状态码（base24）按 | 分隔的公式表。",
        "// 每个状态最多 5 条公式，用 , 分隔；每条公式首字符是档位",
        "// （1 = ≤10 STM 且 D/L/B 别扭动作 ≤3；2 = ≤12 STM 且别扭动作 ≤3；3 = ≤12 STM 且不限别扭动作），",
        "// 其后是单字符紧凑动作编码，见 src/roux/moves.js。",
        "// 空字段表示该状态不是合法槽状态或已就位。",
        `export const ROUX_SLOT_FAST_FORMULA_META = Object.freeze(${JSON.stringify(FAST_FORMULA_META, null, 4).replace(/\n/g, "\n")});`,
        "export const ROUX_SLOT_FAST_FORMULA_DATA = Object.freeze(",
    ].join("\n");
    const body = JSON.stringify(data, null, 2).split("\n").map((line) => `    ${line}`).join("\n");
    const source = `${header}${body}\n);\n`;

    if (limit) {
        console.log("--limit 模式不写文件");
        return;
    }

    fs.writeFileSync(OUTPUT, source, "utf8");
    const digest = createHash("sha256").update(source).digest("hex");
    const bytes = fs.statSync(OUTPUT).size;
    console.log(JSON.stringify({ file: path.relative(ROOT, OUTPUT).replaceAll("\\", "/"), bytes, sha256: digest, stats }, null, 2));
}

const invoked = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invoked) main();
