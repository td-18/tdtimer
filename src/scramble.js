// 打乱：cubing.js 动态加载 + 本地降级 + 训练模式打乱
import { state, fData, getRandomAUF } from "./state.js";

let Alg = null;
let randomScrambleForEvent = null;
let libFailed = false;
let preloaded = null;
let preloadedPuzzle = null;
let loading = null;
// 打乱请求序号：切换魔方/连点 next 时丢弃过期结果
let genToken = 0;

const $ = (id) => document.getElementById(id);

export function hasCubingLib() {
    return !!randomScrambleForEvent && !libFailed;
}

// 加载 cubing.js 的打乱器；失败则走本地兜底打乱
export function loadCubing() {
    if (loading) return loading;
    loading = (async () => {
        try {
            const [algMod, scrambleMod] = await Promise.all([
                import("https://cdn.cubing.net/v0/js/cubing/alg"),
                import("https://cdn.cubing.net/v0/js/cubing/scramble"),
            ]);
            Alg = algMod.Alg;
            randomScrambleForEvent = scrambleMod.randomScrambleForEvent;
            if (!randomScrambleForEvent) libFailed = true;
        } catch (e) {
            console.log("cubing.js 加载失败，使用本地打乱", e);
            libFailed = true;
        }
        await genScr();
    })();
    return loading;
}

export function resetScrambleCache() {
    preloaded = null;
    preloadedPuzzle = null;
}

export function invertAlg(alg) {
    try {
        return Alg ? new Alg(alg).invert().toString() : alg;
    } catch (e) {
        return alg;
    }
}

function setScramble(text, fallback) {
    const cube = $("scrambleCube");
    const warn = $("warnMsg");
    state.scramble = text;
    $("scrambleText").textContent = text;
    if (cube) cube.setAttribute("alg", text);
    warn.style.display = fallback ? "block" : "none";
    if (fallback) warn.textContent = "⚠️ 降级：本地打乱";
}

async function prefetch() {
    if (!hasCubingLib() || state.trainMode) return;
    const puzzle = state.puzzle;
    const token = genToken;
    try {
        const a = await randomScrambleForEvent(puzzle.eventId);
        if (token !== genToken || state.trainMode) return;
        preloaded = a.toString();
        preloadedPuzzle = puzzle.key;
    } catch (e) {
        console.log("预取失败", e);
    }
}

export async function genScr() {
    const token = ++genToken;
    if (state.trainMode) return genTrainScramble();

    const puzzle = state.puzzle;
    const cube = $("scrambleCube");
    const puzzleKey = puzzle.puzzle || puzzle.key;
    const fallbackList = fData[puzzle.eventId] || fData.default;

    if (!hasCubingLib()) {
        setScramble(fallbackList[Math.floor(Math.random() * fallbackList.length)], true);
        if (cube) cube.setAttribute("puzzle", puzzleKey);
        return;
    }

    if (preloaded && preloadedPuzzle === puzzle.key) {
        const s = preloaded;
        preloaded = null;
        setScramble(s, false);
        if (cube) cube.setAttribute("puzzle", puzzleKey);
        prefetch();
        return;
    }

    $("scrambleText").textContent = "生成中...";
    $("warnMsg").style.display = "none";
    try {
        const a = await randomScrambleForEvent(puzzle.eventId);
        if (token !== genToken) return; // 已被更新的请求取代
        setScramble(a.toString(), false);
        if (cube) cube.setAttribute("puzzle", puzzleKey);
        prefetch();
    } catch (e) {
        if (token !== genToken) return;
        setScramble(fallbackList[Math.floor(Math.random() * fallbackList.length)], true);
        if (cube) cube.setAttribute("puzzle", puzzleKey);
    }
}

// 训练模式：把公式倒过来做打乱，做原公式即可复原
async function genTrainScramble() {
    const db = window.FormulaDB;
    const pool = db ? db[state.trainMode[0]] && db[state.trainMode[0]][state.trainMode[1]] : null;
    if (!pool || !pool.length) return;

    const [name, alg] = pool[Math.floor(Math.random() * pool.length)];
    state.trainCase = name;

    const setup = invertAlg(alg);
    const aufPre = state.trainMode[0] === "3x3" ? getRandomAUF() : "";
    const aufPost = state.trainMode[0] === "3x3" ? getRandomAUF() : "";
    const full = (aufPre + setup + " " + aufPost).trim();

    state.scramble = full;
    $("scrambleText").textContent = `[${name}] 打乱: ${full}`;

    const warn = $("warnMsg");
    warn.style.display = "block";
    warn.textContent = "提示: 做原公式即可复原";

    const cube = $("scrambleCube");
    if (cube) {
        cube.setAttribute("puzzle", state.trainMode[0] === "2x2" ? "2x2x2" : "3x3x3");
        cube.setAttribute("alg", full);
    }
}
