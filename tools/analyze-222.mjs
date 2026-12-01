// 2x2x2 全空间精确分布（二阶，7!·3^6 = 3,674,160 态）
//
// 状态等价：⟨U,R,F⟩ 保持 DBL 角块不动，因此用「DBL 固定在原位」的坐标表示全空间。
//   perm = 其余 7 个角块的排列 (7! = 5040)
//   twist = 这 7 个角块的朝向，前 6 个即可确定 (3^6 = 729)
// 结果用于和非 3x3 分析器（cube48opt / puzzle_distribution）的坐标级分布对照。

import { CubieCube, multiply } from "../src/scramble/wca/puzzles/333/cubie.js";

const N_PERM = 5040;
const N_TWIST = 729;
const N_STATE = N_PERM * N_TWIST;
const FIXED = 6; // DBL，U/R/F 都不动它
const FREE = [0, 1, 2, 3, 4, 5, 7];

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040];

function permRank7(values) {
    let rank = 0;
    for (let i = 0; i < 7; i += 1) {
        let smaller = 0;
        for (let j = i + 1; j < 7; j += 1) if (values[j] < values[i]) smaller += 1;
        rank += smaller * FACT[6 - i];
    }
    return rank;
}

function permUnrank7(rank) {
    const pool = [0, 1, 2, 3, 4, 5, 6];
    const out = new Array(7);
    let rest = rank;
    for (let i = 0; i < 7; i += 1) {
        const fact = FACT[6 - i];
        const pick = Math.floor(rest / fact);
        rest -= pick * fact;
        out[i] = pool.splice(pick, 1)[0];
    }
    return out;
}

// FREE 位置上的角块编号 -> 0..6 的紧凑编号（DBL=6 -> 6）
function compact(id) {
    return id > FIXED ? id - 1 : id;
}

function moveTables() {
    const base = new CubieCube();
    const scratch = new CubieCube();
    const faces = [0, 3, 2]; // U, R, F
    const moves = [];
    for (const face of faces) {
        const cube = new CubieCube();
        const defs = [15120, 21021, 8064];
        const twists = [0, 1494, 1236];
        const eperms = [119750400, 323403417, 29441808];
        const flips = [0, 0, 802];
        const index = faces.indexOf(face);
        base.init(defs[index], twists[index], eperms[index], flips[index]);
        cube.copyFrom(base);
        moves.push({ cp: cube.cp.slice(), co: cube.co.slice() });
        multiply(cube, base, scratch);
        moves.push({ cp: scratch.cp.slice(), co: scratch.co.slice() });
        multiply(scratch, base, new CubieCube());
        const third = new CubieCube();
        multiply(scratch, base, third);
        moves.push({ cp: third.cp.slice(), co: third.co.slice() });
    }
    return moves;
}
export function analyze222(options = {}) {
    const qt = options.quarterTurn === true;
    const startedAt = Date.now();
    const moves = moveTables();
    // HTM: 9 个动作（90/180/270）；QTM: 只允许 90/270，半转按 2 步计。
    const tableMoves = qt ? moves.filter((_, index) => index % 3 !== 1) : moves;

    const dist = new Uint8Array(N_STATE).fill(255);
    const queue = new Int32Array(N_STATE);
    let head = 0;
    let tail = 0;
    const start = 0; // 复原态: perm 0 (恒等), twist 0
    dist[start] = 0;
    queue[tail++] = start;

    const cp = new Array(8);
    const co = new Array(8);
    const ncp = new Array(8);
    const nco = new Array(8);
    const perm = new Array(7);

    while (head < tail) {
        const state = queue[head++];
        const depth = dist[state];
        const permIdx = Math.floor(state / N_TWIST);
        const twistIdx = state % N_TWIST;

        const compactPerm = permUnrank7(permIdx);
        for (let i = 0; i < 8; i += 1) { cp[i] = i; co[i] = 0; }
        for (let i = 0; i < 7; i += 1) {
            cp[FREE[i]] = compactPerm[i] >= FIXED ? compactPerm[i] + 1 : compactPerm[i];
        }
        let rest = twistIdx;
        for (let i = 0; i < 6; i += 1) { co[FREE[i]] = rest % 3; rest = Math.floor(rest / 3); }

        for (let m = 0; m < tableMoves.length; m += 1) {
            const mc = tableMoves[m];
            for (let i = 0; i < 8; i += 1) {
                const p = mc.cp[i];
                ncp[i] = cp[p];
                nco[i] = (co[p] + mc.co[i]) % 3;
            }
            for (let i = 0; i < 7; i += 1) perm[i] = compact(ncp[FREE[i]]);
            const nextPerm = permRank7(perm);
            let nextTwist = 0;
            let mul = 1;
            for (let i = 0; i < 6; i += 1) { nextTwist += nco[FREE[i]] * mul; mul *= 3; }
            const nextState = nextPerm * N_TWIST + nextTwist;
            if (dist[nextState] !== 255) continue;
            dist[nextState] = depth + 1;
            queue[tail++] = nextState;
        }
    }

    let covered = 0;
    let max = 0;
    const histogram = new Map();
    for (let i = 0; i < N_STATE; i += 1) {
        const value = dist[i];
        if (value === 255) continue;
        covered += 1;
        if (value > max) max = value;
        histogram.set(value, (histogram.get(value) || 0) + 1);
    }

    const pairs = [...histogram.entries()].sort((a, b) => a[0] - b[0]);
    return {
        schema: "tdtimer.222.analyze.v1",
        engine: "exact-full-space-bfs",
        metric: qt ? "QTM" : "HTM",
        generatedAt: new Date().toISOString(),
        buildMs: Date.now() - startedAt,
        tables: [{
            key: "pocket222",
            name: "2x2x2 full space (" + (qt ? "QTM" : "HTM") + ")",
            label: "二阶整魔方",
            states: N_STATE,
            covered,
            coverage: (covered / N_STATE) * 100,
            max,
            histogram: pairs,
        }],
        summary: {
            tables: 1,
            totalStates: N_STATE,
            totalCovered: covered,
            coverage: (covered / N_STATE) * 100,
            maxDepth: max,
            statesPerSec: Math.round(N_STATE / Math.max(0.001, (Date.now() - startedAt) / 1000)),
        },
    };
}
