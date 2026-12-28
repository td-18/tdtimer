import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube, invertMoves } from "../src/scramble/wca/puzzles/333/cubie.js";
import {
    ROUX_SLOT_FAST_FORMULA_DATA,
    ROUX_SLOT_FAST_FORMULA_META,
} from "../data/roux-slot-fast-formulas.js";
import { ROUX_SLOT_FORMULA_DATA } from "../data/roux-slot-formulas.js";
import {
    ROUX_MOVE_NAMES,
    applyRouxMoves,
    decodeRouxCompactMoves,
} from "../src/roux/moves.js";
import { ROUX_SLOTS } from "../src/roux/slotDefs.js";
import { isRouxCornerSolved, isRouxEdgeSolved, isRouxLeftBlockSolved } from "../src/roux/stages.js";

const SLOW_GROUPS = new Set(ROUX_SLOT_FAST_FORMULA_META.slowGroups);

function groupName(move) {
    return ROUX_MOVE_NAMES[move].replace(/[2']$/, "");
}

function isSlow(move) {
    return SLOW_GROUPS.has(groupName(move));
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

function trackedCode(cube, pieces) {
    let code = 0;
    for (const item of pieces) code = code * 24 + pieceCode(cube, item);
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

function parseField(field) {
    return field.split(",").map((entry) => {
        const tier = Number(entry[0]);
        const moves = decodeRouxCompactMoves(entry.slice(1));
        return { tier, moves, slow: moves.filter(isSlow).length };
    });
}

// 删掉任意连续子序列后仍是解 → 冗余公式
function isReducible(state, slot, moves) {
    const length = moves.length;
    const prefix = new Array(length + 1);
    prefix[0] = state;
    for (let index = 0; index < length; index += 1) {
        prefix[index + 1] = applyRouxMoves(prefix[index], [moves[index]]);
    }
    const suffix = new Array(length + 1);
    suffix[length] = new CubieCube();
    for (let index = length - 1; index >= 0; index -= 1) {
        suffix[index] = applyRouxMoves(suffix[index + 1], invertMoves([moves[index]]));
    }
    const prefixCodes = prefix.map((cube) => trackedCode(cube, slot.pieces));
    const suffixCodes = suffix.map((cube) => trackedCode(cube, slot.pieces));
    for (let i = 0; i < length; i += 1) {
        for (let j = i; j < length; j += 1) {
            if (prefixCodes[i] === suffixCodes[j + 1]) return true;
        }
    }
    return false;
}

test("元数据固定：每状态 5 条、别扭动作上限 3、先 10 步再 12 步", () => {
    assert.equal(ROUX_SLOT_FAST_FORMULA_META.maxPerState, 5);
    assert.equal(ROUX_SLOT_FAST_FORMULA_META.slowLimit, 3);
    assert.equal(ROUX_SLOT_FAST_FORMULA_META.primaryMaxStm, 10);
    assert.equal(ROUX_SLOT_FAST_FORMULA_META.fallbackMaxStm, 12);
    assert.deepEqual([...ROUX_SLOT_FAST_FORMULA_META.slowGroups], ["D", "L", "B"]);
});

test("覆盖状态与最短公式表完全一致，字段数与状态空间一致", () => {
    for (const slot of ROUX_SLOTS) {
        const fast = ROUX_SLOT_FAST_FORMULA_DATA[slot.id];
        const shortest = ROUX_SLOT_FORMULA_DATA[slot.id];
        assert.equal(typeof fast, "string", `${slot.id} 缺少高 TPS 公式表`);
        const fastFields = fast.split("|");
        const shortestFields = shortest.split("|");
        assert.equal(fastFields.length, 24 ** slot.ownPieces.length, `${slot.id} 字段数应与 ownPieces 状态空间一致`);
        assert.equal(fastFields.length, shortestFields.length);
        for (let index = 0; index < shortestFields.length; index += 1) {
            assert.equal(
                Boolean(fastFields[index]),
                Boolean(shortestFields[index]),
                `${slot.id} 状态 ${index} 的覆盖与最短表不一致`,
            );
        }
    }
});

test("每条公式满足档位步数、别扭动作上限与规范顺序", () => {
    let checked = 0;
    for (const slot of ROUX_SLOTS) {
        const fields = ROUX_SLOT_FAST_FORMULA_DATA[slot.id].split("|");
        for (let index = 0; index < fields.length; index += 1) {
            const field = fields[index];
            if (!field) continue;
            const formulas = parseField(field);
            assert.ok(formulas.length >= 1 && formulas.length <= ROUX_SLOT_FAST_FORMULA_META.maxPerState, `${slot.id}:${index} 条数越界`);

            const seen = new Set();
            let previous = null;
            for (const formula of formulas) {
                checked += 1;
                assert.ok([1, 2, 3].includes(formula.tier), `${slot.id}:${index} 档位非法`);
                const limit = formula.tier === 1
                    ? ROUX_SLOT_FAST_FORMULA_META.primaryMaxStm
                    : ROUX_SLOT_FAST_FORMULA_META.fallbackMaxStm;
                assert.ok(formula.moves.length >= 1 && formula.moves.length <= limit, `${slot.id}:${index} 步数越界`);
                if (formula.tier <= 2) {
                    assert.ok(formula.slow <= ROUX_SLOT_FAST_FORMULA_META.slowLimit, `${slot.id}:${index} 别扭动作超上限`);
                }
                for (const move of formula.moves) {
                    assert.ok(slot.moveSet.includes(move), `${slot.id}:${index} 出现动作范围外的 ${ROUX_MOVE_NAMES[move]}`);
                }
                for (let position = 1; position < formula.moves.length; position += 1) {
                    assert.notEqual(
                        groupName(formula.moves[position - 1]),
                        groupName(formula.moves[position]),
                        `${slot.id}:${index} 出现相邻同面动作`,
                    );
                }
                const key = formula.moves.join(",");
                assert.ok(!seen.has(key), `${slot.id}:${index} 出现重复公式`);
                seen.add(key);

                if (previous) {
                    const ordered = previous.moves.length < formula.moves.length
                        || (previous.moves.length === formula.moves.length && previous.slow <= formula.slow);
                    assert.ok(ordered, `${slot.id}:${index} 未按步数 → 别扭动作数排序`);
                }
                previous = formula;
            }
        }
    }
    assert.ok(checked > 0);
});

test("逐条复核：公式能解出本状态、无空转、无可删冗余", () => {
    let states = 0;
    let formulas = 0;
    for (const slot of ROUX_SLOTS) {
        const fields = ROUX_SLOT_FAST_FORMULA_DATA[slot.id].split("|");
        for (let index = 0; index < fields.length; index += 1) {
            const field = fields[index];
            if (!field) continue;
            states += 1;
            const parsed = parseField(field);
            const state = applyRouxMoves(new CubieCube(), invertMoves(parsed[0].moves));
            assert.equal(trackedCode(state, slot.ownPieces), index, `${slot.id}:${index} 状态码与字段下标不一致`);

            for (const formula of parsed) {
                formulas += 1;
                const after = applyRouxMoves(state, formula.moves);
                assert.ok(slotSatisfied(after, slot), `${slot.id}:${index} 公式复核失败`);

                let current = state;
                for (const move of formula.moves) {
                    const next = applyRouxMoves(current, [move]);
                    assert.notEqual(
                        trackedCode(next, slot.pieces),
                        trackedCode(current, slot.pieces),
                        `${slot.id}:${index} 出现对跟踪块无变化的动作`,
                    );
                    current = next;
                }

                assert.ok(!isReducible(state, slot, formula.moves), `${slot.id}:${index} 存在可删掉的冗余子序列`);
            }
        }
    }
    // 五个槽位 1,879 个非已就位状态，每状态最多 5 条。
    assert.equal(states, 1879);
    assert.ok(formulas >= states && formulas <= states * ROUX_SLOT_FAST_FORMULA_META.maxPerState);
});
