// 任意起止的完整解
//
// 候选生成（bidirectional.js）只在“某个动作族 + 某个长度”内找短解，
// 两个相距较远的状态（例如两条 20 步打乱）在那个范围里本来就不相交。
// 这里负责兜底：任意合法状态 A → 任意合法状态 B 一定能给出一条完整解。
//
// 做法是复用 333 的二阶段求解器：
//   1. 求相对状态 R = B⁻¹·A；
//   2. 解 R 到复原态，得到 S = R⁻¹ = A⁻¹·B；
//   3. 把 S 作用在 A 上，必然得到 B，最后用块模型复核。
//
// 二阶段表约 10 MB，首次构建 1–2 秒，所以只在调用完整解时加载。

import {
    CubieCube,
    applyMoves,
    cubesEqual,
    movesToString,
    multiply,
} from "../scramble/wca/puzzles/333/cubie.js";
import { solveCube } from "../scramble/wca/puzzles/333/search.js";
import { getTables } from "../scramble/wca/puzzles/333/tables.js";
import { cubeFromValue } from "./cases.js";
import { htmLowerBound } from "./optimal/lowerBound.js";
import { searchHtmOptimal } from "./optimal/search.js";
import { simplifyToFixed } from "./moveset.js";

// 完整解的复核最多搜到这一层：再深就只剩很弱的下界，不值得为它多等。
const REFINE_MAX_DEPTH = 13;

// 状态求逆：排列反向，角朝向取补，棱朝向自身就是逆。
export function invertCube(cube) {
    const out = new CubieCube();
    for (let i = 0; i < 8; i++) {
        const slot = cube.cp[i];
        out.cp[slot] = i;
        out.co[slot] = (3 - cube.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
        const slot = cube.ep[i];
        out.ep[slot] = i;
        out.eo[slot] = cube.eo[i];
    }
    return out;
}

// 状态乘法：a·b 表示先做 a 再做 b，和 applyMoves 的顺序一致。
export function multiplyCubes(a, b) {
    return multiply(a, b, new CubieCube());
}

export function relativeCube(fromCube, toCube) {
    // 要求 A·S = B，所以 S = A⁻¹·B；解 B⁻¹·A 得到的正是它。
    return multiplyCubes(invertCube(toCube), fromCube);
}

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function searchOptions(options) {
    return {
        maxTotal: options.maxTotal ?? 21,
        maxPhase1Depth: options.maxPhase1Depth ?? 13,
        maxPhase1Solutions: options.maxPhase1Solutions ?? 64,
        nodeLimit: options.nodeLimit ?? 6000000,
        timeLimitMs: options.timeLimitMs ?? 1500,
    };
}

function emptyRefine(reason) {
    return {
        status: "skipped",
        reason,
        nodes: 0,
        elapsedMs: 0,
        provenLowerBound: null,
        provenOptimal: false,
        improved: false,
        moves: null,
    };
}

/**
 * 用全局 HTM 最优搜索复核二阶段解：
 * - 搜到更短解 -> 采用它，并证明最优；
 * - 把「比原解更浅的深度」全部搜完仍无解 -> 原解就是最优；
 * - 预算用尽 / 只搜到封顶深度 -> 返回已证明下界，让页面标注「超出下界多少步」。
 * 搜索深度封顶在 REFINE_MAX_DEPTH，避免为 20 步解跑一次注定失败的深层搜索。
 */
function refineSolution(relative, baselineTotal, tables, options) {
    if (baselineTotal <= 0) return emptyRefine("already-solved");

    const maxDepth = Math.min(baselineTotal - 1, REFINE_MAX_DEPTH);
    // 封顶后即使搜完，也只能证明「不存在 ≤maxDepth 的解」，不能证明原解最优。
    const capped = maxDepth < baselineTotal - 1;
    const startedAt = now();
    const answer = searchHtmOptimal(relative, {
        tables,
        lowerBound: (cube) => htmLowerBound(cube, tables),
        maxDepth,
        nodeLimit: options.refineNodeLimit ?? 4000000,
        timeLimitMs: options.refineTimeLimitMs ?? 1500,
        signal: options.signal,
        onProgress: options.onRefineProgress,
    });
    const elapsedMs = now() - startedAt;

    if (answer.status === "optimal") {
        const moves = simplifyToFixed(answer.moves);
        return {
            status: answer.status,
            reason: null,
            nodes: answer.nodes,
            elapsedMs,
            provenLowerBound: moves.length,
            provenOptimal: true,
            improved: moves.length < baselineTotal,
            moves,
        };
    }

    if (answer.status === "no-solution-within-limit") {
        // 0..maxDepth 全部搜完且没有解，所以真最优至少是 maxDepth + 1。
        return {
            status: answer.status,
            reason: answer.reason,
            nodes: answer.nodes,
            elapsedMs,
            provenLowerBound: maxDepth + 1,
            provenOptimal: !capped,
            improved: false,
            moves: null,
        };
    }

    return {
        status: answer.status,
        reason: answer.reason,
        nodes: answer.nodes,
        elapsedMs,
        provenLowerBound: Math.min(baselineTotal, Math.max(0, answer.completedDepth + 1)),
        provenOptimal: false,
        improved: false,
        moves: null,
    };
}

// 返回结构固定：失败时 moves 为 null、verified 为 false，调用方只判断 verified。
export async function solveBetween(from, to, options = {}) {
    const startedAt = now();
    const fromCube = cubeFromValue(from);
    const toCube = cubeFromValue(to);

    if (cubesEqual(fromCube, toCube)) {
        return {
            fromCube,
            toCube,
            moves: [],
            text: "",
            total: 0,
            baselineTotal: 0,
            verified: true,
            reason: null,
            elapsedMs: now() - startedAt,
            refine: null,
        };
    }

    const tables = options.tables || await getTables(options.onProgress);
    const relative = relativeCube(fromCube, toCube);
    const solved = solveCube(relative, tables, searchOptions(options));
    const elapsedMs = now() - startedAt;

    if (!solved) {
        return {
            fromCube,
            toCube,
            moves: null,
            text: "",
            total: null,
            baselineTotal: null,
            verified: false,
            reason: "二阶段求解在时间预算内没有返回结果",
            nodes: null,
            elapsedMs,
            refine: null,
        };
    }

    let moves = simplifyToFixed(solved.moves);
    const baselineTotal = moves.length;
    // 复核是可选项：默认不改变 solveBetween 的既有行为与耗时。
    const refine = options.refine ? refineSolution(relative, baselineTotal, tables, options) : null;
    if (refine?.moves) moves = refine.moves;

    const endCube = applyMoves(fromCube, moves);
    const verified = cubesEqual(endCube, toCube);

    return {
        fromCube,
        toCube,
        moves,
        text: movesToString(moves),
        total: moves.length,
        baselineTotal,
        verified,
        reason: verified ? null : "复核失败：解作用到起点后没有到达目标",
        phase1Length: solved.phase1Length,
        phase2Length: solved.phase2Length,
        nodes: solved.nodes,
        elapsedMs,
        refine: refine && {
            status: refine.status,
            reason: refine.reason,
            nodes: refine.nodes,
            elapsedMs: refine.elapsedMs,
            provenLowerBound: refine.provenLowerBound,
            provenOptimal: refine.provenOptimal,
            improved: refine.improved,
            improvedTo: refine.moves ? refine.moves.length : null,
            limit: REFINE_MAX_DEPTH,
        },
    };
}
