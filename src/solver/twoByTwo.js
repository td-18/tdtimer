// 二阶魔方多解求解器与手感/公式特征筛选
//
// 特性：
// - 直接在 8 角块世界坐标系上做 IDA*，避免固定 URF 导致的受限动作集（如 <R, U>）漂移
// - 使用预计算全表距离（tables.distance）作为精确/可采纳下界
// - 支持枚举全部最短解与次优解（extraDepth = 0 / 1 / 2...）
// - 支持动作集限定（允许面与转幅）与手感/公式特征评分、过滤、排序

import {
    MOVE_VARIANTS,
    applyMoves,
    composeCorners,
    encodeCube,
    isSolvedCube,
    movesToString,
    solvedCube,
    stringToMoves,
} from "../scramble/wca/puzzles/222/cubie.js";
import { getTables } from "../scramble/wca/puzzles/222/tables.js";

export const TWO_BY_TWO_FACES = Object.freeze(["U", "R", "F", "D", "L", "B"]);

export const TWO_BY_TWO_MOVESET_PRESETS = Object.freeze({
    URF: Object.freeze(["U", "R", "F"]),
    RU: Object.freeze(["R", "U"]),
    RUL: Object.freeze(["R", "U", "L"]),
    RUD: Object.freeze(["R", "U", "D"]),
    RUFL: Object.freeze(["R", "U", "F", "L"]),
    ALL: Object.freeze(["U", "R", "F", "D", "L", "B"]),
});

const FACE_INDEX = Object.freeze({ U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 });
const FACE_AXIS = Object.freeze({ U: 0, R: 1, F: 2, D: 0, L: 1, B: 2 });

// 预计算 24 个整体旋转，按「角块 0 所在槽位 * 3 + 角块 0 朝向」直接 O(1) 定位
const BASE_ROTATIONS = [
    { cp: [3, 0, 1, 2, 7, 4, 5, 6], co: [0, 0, 0, 0, 0, 0, 0, 0] },
    { cp: [5, 4, 7, 6, 1, 0, 3, 2], co: [0, 0, 0, 0, 0, 0, 0, 0] },
    { cp: [0, 4, 5, 1, 3, 7, 6, 2], co: [1, 2, 1, 2, 2, 1, 2, 1] },
];

function buildRotationsByCorner0() {
    const list = [{ cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0] }];
    const seen = new Set(["0,1,2,3,4,5,6,7|0,0,0,0,0,0,0,0"]);
    for (let i = 0; i < list.length; i++) {
        for (const base of BASE_ROTATIONS) {
            const next = composeCorners(base, list[i]);
            const key = `${next.cp.join(",")}|${next.co.join(",")}`;
            if (!seen.has(key)) {
                seen.add(key);
                list.push(next);
            }
        }
    }
    const table = new Array(24);
    for (const rot of list) {
        // 需要把位于 pos 的角块 0（朝向 ori）旋回槽位 0 且朝向 0：
        // 旋转后槽位 0 的内容是 state.cp[rot.cp[0]]，朝向是 (state.co[rot.cp[0]] + rot.co[0]) % 3 === 0
        const pos = rot.cp[0];
        const ori = (3 - (rot.co[0] % 3)) % 3;
        table[pos * 3 + ori] = {
            cp: Uint8Array.from(rot.cp),
            co: Uint8Array.from(rot.co),
        };
    }
    return table;
}

const ROT_BY_CORNER0 = buildRotationsByCorner0();

const FACTORIALS_7 = [720, 120, 24, 6, 2, 1, 1];
const SCRATCH_POS = new Uint8Array(7);
const SCRATCH_ORI = new Uint8Array(7);

// 零分配快速编码：把 8 角块状态编码为 0..3,674,159 的规范索引
export function encodeCubeFast(cp, co) {
    let pos0 = 0;
    for (let i = 0; i < 8; i++) {
        if (cp[i] === 0) {
            pos0 = i;
            break;
        }
    }
    const rot = ROT_BY_CORNER0[pos0 * 3 + co[pos0]];
    const rcp = rot.cp;
    const rco = rot.co;

    for (let slot = 1; slot < 8; slot++) {
        const src = rcp[slot];
        const corner = cp[src];
        const idx = corner - 1;
        SCRATCH_POS[idx] = slot - 1;
        SCRATCH_ORI[idx] = (co[src] + rco[slot]) % 3;
    }

    // 7 元排列 Lehmer 编码
    let permIndex = 0;
    for (let i = 0; i < 6; i++) {
        const v = SCRATCH_POS[i];
        let smaller = 0;
        for (let j = i + 1; j < 7; j++) {
            if (SCRATCH_POS[j] < v) smaller++;
        }
        permIndex += smaller * FACTORIALS_7[i];
    }

    const oriIndex =
        (((((SCRATCH_ORI[0] * 3 + SCRATCH_ORI[1]) * 3 + SCRATCH_ORI[2]) * 3 +
            SCRATCH_ORI[3]) * 3 + SCRATCH_ORI[4]) * 3 + SCRATCH_ORI[5]);

    return permIndex * 729 + oriIndex;
}

export function isSolvedUpToRotation(state) {
    return encodeCubeFast(state.cp, state.co) === 0;
}

export function parseTwoByTwoState(stateOrAlg) {
    if (!stateOrAlg) return solvedCube();
    if (typeof stateOrAlg === "string") {
        const trimmed = stateOrAlg.trim();
        if (!trimmed) return solvedCube();
        return applyMoves(solvedCube(), stringToMoves(trimmed));
    }
    if (Array.isArray(stateOrAlg.cp) && Array.isArray(stateOrAlg.co)) {
        return { cp: stateOrAlg.cp.slice(), co: stateOrAlg.co.slice() };
    }
    throw new TypeError("无法识别的二阶状态输入");
}

// ---- 手感 / 公式特征评估 ----

const FACE_PENALTY = Object.freeze({
    U: 0.0,
    R: 0.0,
    F: 0.7,
    L: 0.85,
    D: 1.4,
    B: 2.8,
});

function transitionPenalty(prevFace, nextFace) {
    if (!prevFace) return 0;
    if (FACE_AXIS[prevFace] === FACE_AXIS[nextFace]) return 1.1; // 同轴对面切换（如 U->D, R->L, F->B）
    if ((prevFace === "R" || prevFace === "U") && (nextFace === "R" || nextFace === "U")) return 0;
    if (nextFace === "B" || prevFace === "B") return 1.4;
    if ((prevFace === "F" && nextFace === "D") || (prevFace === "D" && nextFace === "F")) return 1.0;
    if ((prevFace === "R" && nextFace === "F") || (prevFace === "F" && nextFace === "R")) return 0.35;
    if ((prevFace === "U" && nextFace === "F") || (prevFace === "F" && nextFace === "U")) return 0.3;
    return 0.5;
}

const TRIGGER_PATTERNS = [
    "R U R' U'",
    "R' F R F'",
    "R U' R' U'",
    "R U R' U",
    "U R U' R'",
    "F R U R' U' F'",
];

export function evaluateErgonomics(movesOrText) {
    const moves = typeof movesOrText === "string" ? stringToMoves(movesOrText) : movesOrText;
    const text = movesToString(moves);
    const htm = moves.length;
    let qtm = 0;
    let doubleTurns = 0;
    let regripScore = 0;
    let ruCount = 0;
    const faceSet = new Set();

    let prevFace = null;
    for (const move of moves) {
        const face = move.face;
        faceSet.add(face);
        if (move.power === 2) {
            qtm += 2;
            doubleTurns++;
        } else {
            qtm += 1;
        }
        if (face === "R" || face === "U") ruCount++;
        regripScore += FACE_PENALTY[face] ?? 1.0;
        regripScore += transitionPenalty(prevFace, face);
        prevFace = face;
    }

    const faces = [...faceSet];
    const faceCount = faces.length;
    const ruRatio = htm ? Number((ruCount / htm).toFixed(3)) : 1;
    const hasTrigger = TRIGGER_PATTERNS.some((pat) => text.includes(pat));
    const triggerBonus = hasTrigger ? 0.35 : 0;

    // 综合手感分（越低越顺手）
    const score = Number(
        Math.max(
            0,
            htm * 1.0 +
                (qtm - htm) * 0.22 +
                regripScore * 0.55 +
                Math.max(0, faceCount - 2) * 0.55 -
                triggerBonus
        ).toFixed(2)
    );

    return {
        htm,
        qtm,
        faceCount,
        faces,
        doubleTurns,
        regripScore: Number(regripScore.toFixed(2)),
        ruRatio,
        hasTrigger,
        score,
    };
}

export function filterTwoByTwoSolutions(solutions, filter = {}) {
    const allowedFaces = filter.allowedFaces
        ? new Set(filter.allowedFaces.map((f) => String(f).toUpperCase()))
        : null;
    const bannedFaces = filter.bannedFaces
        ? new Set(filter.bannedFaces.map((f) => String(f).toUpperCase()))
        : null;
    const minHtm = filter.minHtm ?? 0;
    const maxHtm = filter.maxHtm ?? Infinity;
    const maxQtm = filter.maxQtm ?? Infinity;
    const maxDoubleTurns = filter.maxDoubleTurns ?? Infinity;
    const maxFaceCount = filter.maxFaceCount ?? Infinity;
    const maxRegripScore = filter.maxRegripScore ?? Infinity;
    const sortBy = filter.sortBy || "htm";

    const kept = [];
    const rejected = [];

    for (const row of solutions) {
        let reason = null;
        if (row.verified === false) {
            reason = "未通过复核";
        } else if (allowedFaces && row.faces.some((f) => !allowedFaces.has(f))) {
            const extra = row.faces.filter((f) => !allowedFaces.has(f)).join("");
            reason = `含未允许面 ${extra}`;
        } else if (bannedFaces && row.faces.some((f) => bannedFaces.has(f))) {
            const hit = row.faces.filter((f) => bannedFaces.has(f)).join("");
            reason = `含禁用面 ${hit}`;
        } else if (row.htm < minHtm || row.htm > maxHtm) {
            reason = `步数 ${row.htm}`;
        } else if (row.qtm > maxQtm) {
            reason = `QTM ${row.qtm}`;
        } else if (row.doubleTurns > maxDoubleTurns) {
            reason = `双转 ${row.doubleTurns}`;
        } else if (row.faceCount > maxFaceCount) {
            reason = `面数 ${row.faceCount}`;
        } else if (row.regripScore > maxRegripScore) {
            reason = `换手分 ${row.regripScore}`;
        }

        if (reason) {
            rejected.push({ ...row, reason });
        } else {
            kept.push(row);
        }
    }

    kept.sort((a, b) => {
        if (sortBy === "ergonomics") {
            return a.score - b.score || a.htm - b.htm || a.qtm - b.qtm || a.movesText.localeCompare(b.movesText);
        }
        if (sortBy === "qtm") {
            return a.qtm - b.qtm || a.htm - b.htm || a.score - b.score || a.movesText.localeCompare(b.movesText);
        }
        return a.htm - b.htm || a.score - b.score || a.qtm - b.qtm || a.movesText.localeCompare(b.movesText);
    });

    return { kept, rejected };
}

// ---- IDA* 多解搜索 ----

function resolveSearchMoves(allowedFaces, allowedPowers) {
    const faceSet = new Set(
        (allowedFaces && allowedFaces.length ? allowedFaces : TWO_BY_TWO_MOVESET_PRESETS.URF)
            .map((f) => String(f).toUpperCase())
    );
    const powerSet = new Set(
        allowedPowers && allowedPowers.length ? allowedPowers : [1, 2, 3]
    );

    const list = [];
    for (const variant of MOVE_VARIANTS) {
        if (!faceSet.has(variant.face) || !powerSet.has(variant.power)) continue;
        list.push({
            variant,
            face: variant.face,
            faceIdx: FACE_INDEX[variant.face],
            axis: FACE_AXIS[variant.face],
            power: variant.power,
            cp: Uint8Array.from(variant.state.cp),
            co: Uint8Array.from(variant.state.co),
        });
    }
    if (!list.length) {
        throw new Error("二阶求解动作集为空");
    }
    return list;
}

export async function solveTwoByTwo(stateOrAlg, options = {}) {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const startCube = parseTwoByTwoState(stateOrAlg);
    const tables = await getTables();
    const distance = tables.distance;

    const allowedFaces = options.allowedFaces ?? TWO_BY_TWO_MOVESET_PRESETS.URF;
    const allowedPowers = options.allowedPowers ?? [1, 2, 3];
    const hasHalfTurns = allowedPowers.includes(2);
    const searchMoves = resolveSearchMoves(allowedFaces, allowedPowers);
    const extraDepth = Math.max(0, Math.min(4, Math.floor(options.extraDepth ?? 0)));
    const maxDepthCap = Math.max(0, Math.min(18, Math.floor(options.maxDepth ?? 14)));
    const limit = Math.max(1, Math.min(500, Math.floor(options.limit ?? 50)));
    const maxNodes = Math.max(1000, Math.floor(options.maxNodes ?? 2000000));
    const timeBudgetMs = Math.max(50, Math.floor(options.timeBudgetMs ?? 3000));
    const matchOrientation = Boolean(options.matchOrientation);

    const startCanonical = encodeCubeFast(startCube.cp, startCube.co);
    const lowerBound = distance[startCanonical];

    const isGoal = (cp, co) => {
        if (matchOrientation) {
            for (let i = 0; i < 8; i++) {
                if (cp[i] !== i || co[i] !== 0) return false;
            }
            return true;
        }
        return encodeCubeFast(cp, co) === 0;
    };

    const rawSolutions = [];
    const seenTexts = new Set();
    let nodes = 0;
    let optimalLength = null;
    let truncated = false;
    let truncatedReason = null;
    let searchedMaxDepth = -1;

    // 预分配每层状态栈
    const cpStack = Array.from({ length: maxDepthCap + 1 }, () => new Uint8Array(8));
    const coStack = Array.from({ length: maxDepthCap + 1 }, () => new Uint8Array(8));
    const pathMoves = new Array(maxDepthCap);

    cpStack[0].set(startCube.cp);
    coStack[0].set(startCube.co);

    const deadline = startedAt + timeBudgetMs;

    function dfs(depth, remaining, lastFaceIdx, lastAxis, lastPower, sameFaceRun) {
        if (truncated) return;
        nodes++;
        if ((nodes & 4095) === 0) {
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (now >= deadline) {
                truncated = true;
                truncatedReason = "time-limit";
                return;
            }
            if (nodes >= maxNodes) {
                truncated = true;
                truncatedReason = "node-limit";
                return;
            }
        }

        const cp = cpStack[depth];
        const co = coStack[depth];
        const h = distance[encodeCubeFast(cp, co)];

        if (h > remaining) return;

        if (remaining === 0) {
            if (h === 0 && isGoal(cp, co)) {
                const moves = pathMoves.slice(0, depth);
                const movesText = movesToString(moves);
                if (!seenTexts.has(movesText)) {
                    seenTexts.add(movesText);
                    const verifiedCube = applyMoves(startCube, moves);
                    const verified = matchOrientation
                        ? isSolvedCube(verifiedCube)
                        : encodeCube(verifiedCube) === 0;
                    const metrics = evaluateErgonomics(moves);
                    rawSolutions.push({
                        moves,
                        movesText,
                        verified,
                        ...metrics,
                    });
                    if (optimalLength === null) optimalLength = depth;
                    if (rawSolutions.length >= limit) {
                        truncated = true;
                        truncatedReason = "limit";
                    }
                }
            }
            return;
        }

        const nextCp = cpStack[depth + 1];
        const nextCo = coStack[depth + 1];

        for (let i = 0; i < searchMoves.length; i++) {
            const move = searchMoves[i];
            let nextSameFaceRun = 1;
            if (move.faceIdx === lastFaceIdx) {
                if (hasHalfTurns) continue;
                // 禁用双转时，允许连续两步同向 90°（如 R R 等价 R2），禁止互逆或三连同面
                if (sameFaceRun >= 2 || move.power !== lastPower) continue;
                nextSameFaceRun = sameFaceRun + 1;
            }
            // 同轴对面可交换，强制按面序展开以去重
            if (move.axis === lastAxis && move.faceIdx < lastFaceIdx) continue;

            const mcp = move.cp;
            const mco = move.co;
            for (let c = 0; c < 8; c++) {
                const src = mcp[c];
                nextCp[c] = cp[src];
                const sum = co[src] + mco[c];
                nextCo[c] = sum >= 3 ? sum - 3 : sum;
            }

            pathMoves[depth] = move.variant;
            dfs(depth + 1, remaining - 1, move.faceIdx, move.axis, move.power, nextSameFaceRun);
            if (truncated) return;
        }
    }

    const startDepth = Math.max(0, lowerBound);
    for (let depth = startDepth; depth <= maxDepthCap; depth++) {
        if (optimalLength !== null && depth > optimalLength + extraDepth) break;
        searchedMaxDepth = depth;
        dfs(0, depth, -1, -1, 0, 0);
        if (truncated) break;
    }

    const filterConfig = {
        ...(options.filter || {}),
        sortBy: options.sortBy || (options.filter && options.filter.sortBy) || "htm",
    };
    const { kept, rejected } = filterTwoByTwoSolutions(rawSolutions, filterConfig);
    const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();

    return {
        optimalLength,
        lowerBound,
        searchedMaxDepth,
        truncated,
        truncatedReason,
        nodes,
        elapsedMs: Number((finishedAt - startedAt).toFixed(2)),
        tableSource: tables.source,
        tableLoadMs: Number((tables.buildMs || 0).toFixed(2)),
        solutions: kept,
        allSolutionsCount: rawSolutions.length,
        rejectedCount: rejected.length,
    };
}
