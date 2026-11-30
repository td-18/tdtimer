// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 独立验证模型。
//
// 只做记法解析、贴纸级转动和状态检查，不依赖 puzzles/444/solver.js，
// 避免“用求解器验证求解器”。
//
// 坐标约定：x 向右，y 向上，z 向前。贴纸位置用 -1.5 / -0.5 / 0.5 / 1.5
// 表示 4x4 的四层；每个面按从外看去的 4x4 网格存放。

export const FACES = Object.freeze(["U", "R", "F", "D", "L", "B"]);
export const FACE_SIZE = 4;
export const STICKERS_PER_FACE = FACE_SIZE * FACE_SIZE;
export const STICKER_COUNT = FACES.length * STICKERS_PER_FACE;
export const MIN_MOVES = 2;

const FACE_INDEX = Object.freeze(
    Object.fromEntries(FACES.map((face, index) => [face, index]))
);

const FACE_AXIS = Object.freeze({
    U: 1,
    D: 1,
    R: 0,
    L: 0,
    F: 2,
    B: 2,
});

// U/R/F 是正方向层，D/L/B 是负方向层。
const FACE_SIGN = Object.freeze({
    U: 1,
    D: -1,
    R: 1,
    L: -1,
    F: 1,
    B: -1,
});

function faceletTo3D(face, row, column) {
    switch (face) {
        case "U":
            return {
                position: [-1.5 + column, 1.5, -1.5 + row],
                normal: [0, 1, 0],
            };
        case "R":
            return {
                position: [1.5, 1.5 - row, 1.5 - column],
                normal: [1, 0, 0],
            };
        case "F":
            return {
                position: [-1.5 + column, 1.5 - row, 1.5],
                normal: [0, 0, 1],
            };
        case "D":
            return {
                position: [-1.5 + column, -1.5, 1.5 - row],
                normal: [0, -1, 0],
            };
        case "L":
            return {
                position: [-1.5, 1.5 - row, -1.5 + column],
                normal: [-1, 0, 0],
            };
        case "B":
            return {
                position: [1.5 - column, 1.5 - row, -1.5],
                normal: [0, 0, -1],
            };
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
    if (
        !Number.isInteger(row) ||
        !Number.isInteger(column) ||
        row < 0 ||
        row >= FACE_SIZE ||
        column < 0 ||
        column >= FACE_SIZE
    ) {
        throw new Error(`非法贴纸坐标: ${face} ${row},${column}`);
    }
    return FACE_INDEX[face] * STICKERS_PER_FACE + row * FACE_SIZE + column;
}

function faceletFrom3D(position, normal) {
    const face = normalToFace(normal);
    const { row, column } = positionToRowColumn(face, position);
    return faceletIndex(face, row, column);
}

// 预计算 96 个贴纸的几何信息。
export const FACE_GEOMETRY = Object.freeze(
    FACES.flatMap((face) =>
        Array.from({ length: FACE_SIZE }, (_, row) =>
            Array.from({ length: FACE_SIZE }, (_, column) => {
                const { position, normal } = faceletTo3D(face, row, column);
                return Object.freeze({
                    face,
                    row,
                    column,
                    position: Object.freeze(position),
                    normal: Object.freeze(normal),
                    index: faceletIndex(face, row, column),
                });
            })
        ).flat()
    )
);

function groupPieces() {
    const groups = new Map();

    for (const geometry of FACE_GEOMETRY) {
        const key = geometry.position.join(",");
        let group = groups.get(key);
        if (!group) {
            group = {
                position: geometry.position,
                stickers: [],
                expectedColors: null,
                type: null,
            };
            groups.set(key, group);
        }
        group.stickers.push({
            index: geometry.index,
            normal: geometry.normal,
        });
    }

    for (const group of groups.values()) {
        if (group.stickers.length === 3) {
            group.type = "corner";
        } else if (group.stickers.length === 2) {
            group.type = "wing";
        } else if (group.stickers.length === 1) {
            group.type = "center";
        } else {
            throw new Error(`未知块类型: ${group.position.join(",")}`);
        }

        if (group.type !== "center") {
            group.expectedColors = group.stickers
                .map((sticker) => normalToFace(sticker.normal))
                .sort();
        }
    }

    return [...groups.values()];
}

export const PIECE_GROUPS = Object.freeze(groupPieces());

function countPieceKeys(type) {
    const counts = new Map();
    for (const group of PIECE_GROUPS) {
        if (group.type !== type) continue;
        const key = group.expectedColors.join("");
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
}

// 角块 8 种三色组合各 1 个，棱翼 12 种双色组合各 2 个。
const CANONICAL_CORNER_COUNTS = countPieceKeys("corner");
const CANONICAL_WING_COUNTS = countPieceKeys("wing");

export function createSolvedState() {
    const state = new Uint8Array(STICKER_COUNT);
    for (let face = 0; face < FACES.length; face++) {
        state.fill(face, face * STICKERS_PER_FACE, (face + 1) * STICKERS_PER_FACE);
    }
    return state;
}

function parseMove(token) {
    const match = /^([URFDLB])(w?)(2'?|')?$/.exec(String(token ?? "").trim());
    if (!match) return null;

    const mod = match[3] || "";
    return {
        token: String(token).trim(),
        face: match[1],
        wide: match[2] === "w",
        turns: mod === "2" || mod === "2'" ? 2 : mod === "'" ? 3 : 1,
    };
}

export function parseAlg(alg) {
    const tokens = String(alg ?? "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    const moves = [];
    const errors = [];

    tokens.forEach((token, index) => {
        const move = parseMove(token);
        if (!move) {
            errors.push({
                code: "BAD_TOKEN",
                message: `不是合法的 4x4 面转: ${token}`,
                token,
                index,
            });
            return;
        }
        moves.push(move);
    });

    return { tokens, moves, errors };
}

export function formatMove(move) {
    const suffix = move.turns === 2 ? "2" : move.turns === 3 ? "'" : "";
    return `${move.face}${move.wide ? "w" : ""}${suffix}`;
}

export function invertMoves(moves) {
    return moves
        .slice()
        .reverse()
        .map((move) => ({ ...move, turns: 4 - move.turns }));
}

function rotateVector(vector, axis, quarterTurns) {
    const [x, y, z] = vector;
    const turns = ((quarterTurns % 4) + 4) % 4;

    if (turns === 0) return [x, y, z];
    if (turns === 2) {
        if (axis === 0) return [x, -y, -z];
        if (axis === 1) return [-x, y, -z];
        return [-x, -y, z];
    }

    if (axis === 0) {
        return turns === 1 ? [x, -z, y] : [x, z, -y];
    }
    if (axis === 1) {
        return turns === 1 ? [z, y, -x] : [-z, y, x];
    }
    return turns === 1 ? [-y, x, z] : [y, -x, z];
}

function isInLayer(position, face, wide) {
    const axis = FACE_AXIS[face];
    const value = position[axis] * FACE_SIGN[face];
    return wide ? value >= 0.5 : value === 1.5;
}

// 顺时针转动一层（从该面外侧看）。
function rotateLayer(state, face, wide) {
    const axis = FACE_AXIS[face];
    // 顺时针 = 绕外法向量转 -90°。
    const quarterTurns = FACE_SIGN[face] * -1;
    const next = new Uint8Array(STICKER_COUNT);

    for (const geometry of FACE_GEOMETRY) {
        if (!isInLayer(geometry.position, face, wide)) {
            next[geometry.index] = state[geometry.index];
            continue;
        }

        const position = rotateVector(geometry.position, axis, quarterTurns);
        const normal = rotateVector(geometry.normal, axis, quarterTurns);
        next[faceletFrom3D(position, normal)] = state[geometry.index];
    }

    return next;
}

export function applyMoves(state, moves) {
    let current = state;
    for (const move of moves) {
        if (!move || FACE_INDEX[move.face] === undefined) {
            throw new Error(`非法动作: ${move && move.face}`);
        }
        for (let turn = 0; turn < move.turns; turn++) {
            current = rotateLayer(current, move.face, move.wide);
        }
    }
    return current;
}

export function applyAlg(state, alg) {
    const parsed = parseAlg(alg);
    if (parsed.errors.length) {
        throw new Error(parsed.errors.map((error) => error.message).join("; "));
    }
    return applyMoves(state, parsed.moves);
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

function uniformFaceCount(state) {
    let count = 0;
    for (let face = 0; face < FACES.length; face++) {
        const start = face * STICKERS_PER_FACE;
        const color = state[start];
        let uniform = true;
        for (let offset = 1; offset < STICKERS_PER_FACE; offset++) {
            if (state[start + offset] !== color) {
                uniform = false;
                break;
            }
        }
        if (uniform) count++;
    }
    return count;
}

export function summarizeState(state) {
    const colorCounts = new Array(FACES.length).fill(0);
    for (const value of state) {
        if (value < FACES.length) colorCounts[value]++;
    }

    const centerCounts = new Array(FACES.length).fill(0);
    const cornerKeys = [];
    const wingKeys = [];

    for (const group of PIECE_GROUPS) {
        if (group.type === "center") {
            const color = state[group.stickers[0].index];
            if (color < FACES.length) centerCounts[color]++;
            continue;
        }

        const colors = group.stickers
            .map((sticker) => FACES[state[sticker.index]])
            .sort()
            .join("");
        if (group.type === "corner") {
            cornerKeys.push(colors);
        } else {
            wingKeys.push(colors);
        }
    }

    return {
        colorCounts,
        centerCounts,
        cornerKeys,
        wingKeys,
        uniformFaceCount: uniformFaceCount(state),
        solved: isSolved(state),
    };
}

export function validateState(state) {
    const errors = [];

    if (!(state instanceof Uint8Array) || state.length !== STICKER_COUNT) {
        return {
            ok: false,
            errors: [
                {
                    code: "BAD_STATE",
                    message: `状态必须是长度 ${STICKER_COUNT} 的 Uint8Array`,
                },
            ],
            summary: null,
        };
    }

    const colorCounts = new Array(FACES.length).fill(0);
    for (let index = 0; index < state.length; index++) {
        const value = state[index];
        if (!Number.isInteger(value) || value < 0 || value >= FACES.length) {
            errors.push({
                code: "BAD_COLOR",
                message: `贴纸 ${index} 的颜色非法: ${value}`,
                index,
            });
            continue;
        }
        colorCounts[value]++;
    }

    colorCounts.forEach((count, color) => {
        if (count !== 16) {
            errors.push({
                code: "COLOR_COUNT",
                message: `${FACES[color]} 色数量是 ${count}，应为 16`,
                color: FACES[color],
                count,
            });
        }
    });

    const cornerCounts = new Map();
    const wingCounts = new Map();

    for (const group of PIECE_GROUPS) {
        if (group.type === "center") continue;

        const key = group.stickers
            .map((sticker) => FACES[state[sticker.index]])
            .sort()
            .join("");
        const target = group.type === "corner" ? cornerCounts : wingCounts;
        target.set(key, (target.get(key) || 0) + 1);
    }

    for (const [type, actual, canonical] of [
        ["corner", cornerCounts, CANONICAL_CORNER_COUNTS],
        ["wing", wingCounts, CANONICAL_WING_COUNTS],
    ]) {
        for (const [key, expectedCount] of canonical) {
            const actualCount = actual.get(key) || 0;
            if (actualCount !== expectedCount) {
                errors.push({
                    code: "PIECE_MISMATCH",
                    message: `${type} ${key} 出现 ${actualCount} 次，应为 ${expectedCount} 次`,
                    type,
                    colorSet: key,
                    expected: expectedCount,
                    actual: actualCount,
                });
            }
        }

        for (const [key, actualCount] of actual) {
            if (!canonical.has(key)) {
                errors.push({
                    code: "UNKNOWN_PIECE",
                    message: `${type} ${key} 不在合法块集合中`,
                    type,
                    colorSet: key,
                    actual: actualCount,
                });
            }
        }
    }

    return {
        ok: errors.length === 0,
        errors,
        summary: summarizeState(state),
    };
}

export function verifyScramble(alg) {
    const parsed = parseAlg(alg);
    const errors = parsed.errors.slice();

    if (!parsed.tokens.length) {
        errors.push({ code: "EMPTY", message: "打乱为空" });
    } else if (parsed.moves.length < MIN_MOVES) {
        errors.push({
            code: "TOO_SHORT",
            message: `打乱只有 ${parsed.moves.length} 步，至少需要 ${MIN_MOVES} 步`,
            moveCount: parsed.moves.length,
        });
    }

    const solved = createSolvedState();
    const state = applyMoves(solved, parsed.moves);
    const validation = validateState(state);

    for (const error of validation.errors) errors.push(error);

    if (isSolved(state)) {
        errors.push({
            code: "SOLVED_STATE",
            message: "打乱后的状态仍是复原态",
        });
    }

    const inverse = invertMoves(parsed.moves);
    if (!isSolved(applyMoves(state, inverse))) {
        errors.push({
            code: "INVERSE_NOT_SOLVED",
            message: "打乱的逆不能回到复原态",
        });
    }

    return {
        ok: errors.length === 0,
        errors,
        tokens: parsed.tokens,
        moveCount: parsed.moves.length,
        state,
        summary: validation.summary,
        checks: {
            notation: parsed.errors.length === 0,
            length: parsed.moves.length >= MIN_MOVES,
            legalState: validation.ok,
            notSolved: !isSolved(state),
            inverseSolved: !errors.some((error) => error.code === "INVERSE_NOT_SOLVED"),
        },
    };
}

export function verifyScrambles(scrambles) {
    return scrambles.map((scramble, index) => ({
        index,
        scramble,
        ...verifyScramble(scramble),
    }));
}

export function statesEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (let index = 0; index < a.length; index++) {
        if (a[index] !== b[index]) return false;
    }
    return true;
}

// 自研求解器直接给出“随机状态 + 打乱”时，用它确认打乱确实还原到该状态。
export function verifyScrambleAgainstState(alg, targetState) {
    const result = verifyScramble(alg);
    const errors = result.errors.slice();
    const matches = statesEqual(result.state, targetState);

    if (!matches) {
        errors.push({
            code: "STATE_MISMATCH",
            message: "打乱作用在复原态后与目标随机状态不一致",
        });
    }

    return {
        ...result,
        ok: errors.length === 0,
        errors,
        checks: {
            ...result.checks,
            targetState: matches,
        },
    };
}

// 自检：几何映射必须往返一致，任意单层动作转 4 次必须回到复原态。
export function selfCheckModel() {
    const errors = [];

    for (const geometry of FACE_GEOMETRY) {
        const index = faceletFrom3D(geometry.position, geometry.normal);
        if (index !== geometry.index) {
            errors.push({
                code: "GEOMETRY_ROUNDTRIP",
                message: `贴纸 ${geometry.index} 映射到 ${index}`,
            });
        }
    }

    const solved = createSolvedState();
    for (const face of FACES) {
        for (const wide of [false, true]) {
            let state = solved;
            for (let turn = 0; turn < 4; turn++) {
                state = rotateLayer(state, face, wide);
            }
            if (!isSolved(state)) {
                errors.push({
                    code: "MOVE_NOT_PERIODIC",
                    message: `${face}${wide ? "w" : ""} 转 4 次没有回到复原态`,
                });
            }
        }
    }

    return { ok: errors.length === 0, errors };
}
