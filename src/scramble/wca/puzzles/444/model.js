// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 小型化求解器的贴纸模型（第一步）。
//
// 目标：
// - 不依赖 puzzles/444/solver.js 的第三方打包代码；
// - 36 个动作（18 外层 + 18 宽层）在模块加载时生成置换表；
// - 提供降阶后的 4x4 -> 3x3 面片转换，供现有 333 求解器复用。
//
// 当前只做贴纸层，不做块坐标和搜索；后续求解器在此基础上加中心/棱翼模型。

import { MOVE_NAMES } from "./alphabet.js";

export { MOVE_NAMES };

export const FACES = Object.freeze(["U", "R", "F", "D", "L", "B"]);
export const FACE_SIZE = 4;
export const STICKERS_PER_FACE = FACE_SIZE * FACE_SIZE;
export const STICKER_COUNT = FACES.length * STICKERS_PER_FACE;
export const MOVE_COUNT = 36;

const FACE_INDEX = Object.freeze(
    Object.fromEntries(FACES.map((face, index) => [face, index]))
);
const FACE_AXIS = Object.freeze({ U: 1, D: 1, R: 0, L: 0, F: 2, B: 2 });
const FACE_SIGN = Object.freeze({ U: 1, D: -1, R: 1, L: -1, F: 1, B: -1 });

function faceletTo3D(face, row, column) {
    switch (face) {
        case "U":
            return { position: [-1.5 + column, 1.5, -1.5 + row], normal: [0, 1, 0] };
        case "R":
            return { position: [1.5, 1.5 - row, 1.5 - column], normal: [1, 0, 0] };
        case "F":
            return { position: [-1.5 + column, 1.5 - row, 1.5], normal: [0, 0, 1] };
        case "D":
            return { position: [-1.5 + column, -1.5, 1.5 - row], normal: [0, -1, 0] };
        case "L":
            return { position: [-1.5, 1.5 - row, -1.5 + column], normal: [-1, 0, 0] };
        case "B":
            return { position: [1.5 - column, 1.5 - row, -1.5], normal: [0, 0, -1] };
        default:
            throw new Error(`未知面: ${face}`);
    }
}

function normalToFace(normal) {
    if (normal[0] === 1) return "R";
    if (normal[0] === -1) return "L";
    if (normal[1] === 1) return "U";
    if (normal[1] === -1) return "D";
    if (normal[2] === 1) return "F";
    if (normal[2] === -1) return "B";
    throw new Error(`非法法向量: ${normal.join(",")}`);
}

function positionToRowColumn(face, position) {
    const [x, y, z] = position;
    switch (face) {
        case "U":
            return { row: z + 1.5, column: x + 1.5 };
        case "R":
            return { row: 1.5 - y, column: 1.5 - z };
        case "F":
            return { row: 1.5 - y, column: x + 1.5 };
        case "D":
            return { row: 1.5 - z, column: x + 1.5 };
        case "L":
            return { row: 1.5 - y, column: z + 1.5 };
        case "B":
            return { row: 1.5 - y, column: 1.5 - x };
        default:
            throw new Error(`未知面: ${face}`);
    }
}

function faceletIndex(face, row, column) {
    if (row < 0 || row >= FACE_SIZE || column < 0 || column >= FACE_SIZE) {
        throw new Error(`非法贴纸坐标: ${face} ${row},${column}`);
    }
    return FACE_INDEX[face] * STICKERS_PER_FACE + row * FACE_SIZE + column;
}

function faceletFrom3D(position, normal) {
    const face = normalToFace(normal);
    const { row, column } = positionToRowColumn(face, position);
    return faceletIndex(face, row, column);
}

const GEOMETRY = [];
for (const face of FACES) {
    for (let row = 0; row < FACE_SIZE; row++) {
        for (let column = 0; column < FACE_SIZE; column++) {
            const { position, normal } = faceletTo3D(face, row, column);
            GEOMETRY[faceletIndex(face, row, column)] = { position, normal };
        }
    }
}

export const FACE_GEOMETRY = Object.freeze(GEOMETRY);

function rotateVector(vector, axis, quarterTurns) {
    const [x, y, z] = vector;
    const turns = ((quarterTurns % 4) + 4) % 4;
    if (turns === 0) return [x, y, z];
    if (turns === 2) {
        if (axis === 0) return [x, -y, -z];
        if (axis === 1) return [-x, y, -z];
        return [-x, -y, z];
    }
    if (axis === 0) return turns === 1 ? [x, -z, y] : [x, z, -y];
    if (axis === 1) return turns === 1 ? [z, y, -x] : [-z, y, x];
    return turns === 1 ? [-y, x, z] : [y, -x, z];
}

function isInLayer(position, face, wide) {
    const axis = FACE_AXIS[face];
    const value = position[axis] * FACE_SIGN[face];
    return wide ? value >= 0.5 : value === 1.5;
}

function rotateLabels(labels, face, wide) {
    const axis = FACE_AXIS[face];
    const quarterTurns = FACE_SIGN[face] * -1;
    const next = new Uint8Array(STICKER_COUNT);

    for (let index = 0; index < STICKER_COUNT; index++) {
        const geometry = GEOMETRY[index];
        if (!isInLayer(geometry.position, face, wide)) {
            next[index] = labels[index];
            continue;
        }
        const position = rotateVector(geometry.position, axis, quarterTurns);
        const normal = rotateVector(geometry.normal, axis, quarterTurns);
        next[faceletFrom3D(position, normal)] = labels[index];
    }

    return next;
}

function composePermutation(outer, inner) {
    // 先执行 inner，再执行 outer：combined[dest] = outer[inner[dest]]。
    const result = new Uint8Array(STICKER_COUNT);
    for (let dest = 0; dest < STICKER_COUNT; dest++) {
        result[dest] = outer[inner[dest]];
    }
    return result;
}

function buildMoves() {
    const identity = new Uint8Array(STICKER_COUNT);
    for (let index = 0; index < STICKER_COUNT; index++) identity[index] = index;

    const permutations = new Uint8Array(MOVE_COUNT * STICKER_COUNT);
    let moveIndex = 0;

    for (const wide of [false, true]) {
        for (const face of FACES) {
            const base = rotateLabels(identity, face, wide);
            let current = identity;

            for (let power = 1; power <= 3; power++) {
                current = composePermutation(current, base);
                const expectedName =
                    `${face}${wide ? "w" : ""}${power === 1 ? "" : power === 2 ? "2" : "'"}`;
                if (MOVE_NAMES[moveIndex] !== expectedName) {
                    throw new Error(
                        `动作字母表顺序不一致: ${moveIndex} 应为 ${expectedName}`
                    );
                }
                permutations.set(current, moveIndex * STICKER_COUNT);
                moveIndex++;
            }
        }
    }

    return { permutations };
}

const MOVES = buildMoves();
const MOVE_PERMUTATIONS = MOVES.permutations;

export function createSolvedState() {
    const state = new Uint8Array(STICKER_COUNT);
    for (let face = 0; face < FACES.length; face++) {
        state.fill(face, face * STICKERS_PER_FACE, (face + 1) * STICKERS_PER_FACE);
    }
    return state;
}

export function applyMove(state, moveIndex) {
    if (!Number.isInteger(moveIndex) || moveIndex < 0 || moveIndex >= MOVE_COUNT) {
        throw new RangeError(`非法动作下标: ${moveIndex}`);
    }
    const offset = moveIndex * STICKER_COUNT;
    const next = new Uint8Array(STICKER_COUNT);
    for (let dest = 0; dest < STICKER_COUNT; dest++) {
        next[dest] = state[MOVE_PERMUTATIONS[offset + dest]];
    }
    return next;
}

export function applyMoves(state, moveIndices) {
    let current = state;
    for (const moveIndex of moveIndices) {
        current = applyMove(current, moveIndex);
    }
    return current;
}

export function isSolved(state) {
    for (let face = 0; face < FACES.length; face++) {
        const start = face * STICKERS_PER_FACE;
        for (let offset = 0; offset < STICKERS_PER_FACE; offset++) {
            if (state[start + offset] !== face) return false;
        }
    }
    return true;
}

// 降阶检查：每个面的中心 2x2 和四条内棱都同色时，抽出 3x3 的 54 个面片。
// 返回 Uint8Array(54)；没有降阶完成时返回 null。
const REDUCTION_CHUNKS = Object.freeze([
    [1, 2],
    [4, 8],
    [7, 11],
    [13, 14],
    [5, 6, 9, 10],
]);
const FACE_4_TO_3 = Object.freeze([0, 1, 3, 4, 5, 7, 12, 13, 15]);

export function to333Facelets(state) {
    const result = new Uint8Array(FACES.length * 9);

    for (let face = 0; face < FACES.length; face++) {
        const offset = face * STICKERS_PER_FACE;
        for (const chunk of REDUCTION_CHUNKS) {
            const expected = state[offset + chunk[0]];
            for (let index = 1; index < chunk.length; index++) {
                if (state[offset + chunk[index]] !== expected) return null;
            }
        }
        for (let index = 0; index < FACE_4_TO_3.length; index++) {
            result[face * 9 + index] = state[offset + FACE_4_TO_3[index]];
        }
    }

    return result;
}

export function selfCheck() {
    const errors = [];
    const solved = createSolvedState();

    if (MOVE_NAMES.length !== MOVE_COUNT) {
        errors.push({ code: "MOVE_COUNT", message: `动作数量是 ${MOVE_NAMES.length}` });
    }
    if (new Set(MOVE_NAMES).size !== MOVE_COUNT) {
        errors.push({ code: "DUPLICATE_MOVE", message: "动作名称有重复" });
    }

    for (let moveIndex = 0; moveIndex < MOVE_COUNT; moveIndex++) {
        let state = solved;
        for (let turn = 0; turn < 4; turn++) state = applyMove(state, moveIndex);
        if (!isSolved(state)) {
            errors.push({
                code: "MOVE_NOT_PERIODIC",
                message: `${MOVE_NAMES[moveIndex]} 转 4 次没有回到复原态`,
            });
        }
    }

    const reduced = to333Facelets(solved);
    if (!reduced) {
        errors.push({ code: "SOLVED_NOT_REDUCED", message: "复原态无法转换成 3x3" });
    } else {
        for (let face = 0; face < FACES.length; face++) {
            for (let index = 0; index < 9; index++) {
                if (reduced[face * 9 + index] !== face) {
                    errors.push({
                        code: "BAD_333_FACE",
                        message: `${FACES[face]} 面第 ${index} 个面片不是 ${face}`,
                    });
                    break;
                }
            }
        }
    }

    return { ok: errors.length === 0, errors };
}
