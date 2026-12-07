# TDtimer WCA M1 - 全量代码

包含 M0 骨架 + M1 3x3 本地二阶段求解器 + 计时器接入。

## src/scramble.js

```js
// 打乱：cubing.js 动态加载 + 本地降级 + 训练模式打乱
import { state, fData, getRandomAUF } from "./state.js";
import { getGroupCategories } from "./formulaSets.js";
import { getScrambleService } from "./scramble/wca/index.js";

let Alg = null;
let randomScrambleForEvent = null;
let libFailed = false;
let preloaded = null;
let preloadedPuzzle = null;
let loading = null;
// 打乱请求序号：切换魔方/连点 next 时丢弃过期结果
let genToken = 0;

// M1：3x3 走本地二阶段 worker；4x4 仍走原有 cubing.js 路径。
let local333Prefetch = null;
let local333PrefetchPuzzle = null;
let local333PrefetchPromise = null;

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
        // 3x3 已由本地 worker 生成，不需要因为 cubing.js 加载完再重生成一次。
        if (!isLocal333(state.puzzle)) await genScr();
    })();
    return loading;
}

export function resetScrambleCache() {
    preloaded = null;
    preloadedPuzzle = null;
    local333Prefetch = null;
    local333PrefetchPuzzle = null;
}

function isLocal333(puzzle) {
    return !!puzzle && (puzzle.key === "3x3x3" || puzzle.eventId === "333");
}

async function requestLocal333() {
    const result = await getScrambleService().generate("333", {
        timeoutMs: 30000,
        maxTotal: 21,
        timeLimitMs: 1200,
    });
    return result.scrambles[0];
}

// 生成完当前打乱后预取下一把，避免连点 next 时重复建表/重复求解。
function prefetchLocal333() {
    if (state.trainMode || !isLocal333(state.puzzle) || local333Prefetch || local333PrefetchPromise) {
        return;
    }

    const puzzleKey = state.puzzle.key;
    local333PrefetchPromise = (async () => {
        try {
            const text = await requestLocal333();
            if (!state.trainMode && isLocal333(state.puzzle) && state.puzzle.key === puzzleKey) {
                local333Prefetch = text;
                local333PrefetchPuzzle = puzzleKey;
            }
        } catch (e) {
            console.log("本地三阶预取失败", e);
        } finally {
            local333PrefetchPromise = null;
        }
    })();
}

async function takeLocal333(token) {
    if (local333Prefetch && local333PrefetchPuzzle === state.puzzle.key) {
        const text = local333Prefetch;
        local333Prefetch = null;
        local333PrefetchPuzzle = null;
        return text;
    }

    if (local333PrefetchPromise) {
        await local333PrefetchPromise;
        if (token !== genToken) return null;
        if (local333Prefetch && local333PrefetchPuzzle === state.puzzle.key) {
            const text = local333Prefetch;
            local333Prefetch = null;
            local333PrefetchPuzzle = null;
            return text;
        }
    }

    try {
        return await requestLocal333();
    } catch (e) {
        console.log("本地三阶生成失败，回退旧路径", e);
        return null;
    }
}

export function invertAlg(alg) {
    try {
        // cubing.js 偶尔输出 U2'，和 U2 等价，统一成 U2
        return Alg ? new Alg(alg).invert().toString().replace(/2'/g, "2") : alg;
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
    if (!hasCubingLib() || state.trainMode || isLocal333(state.puzzle)) return;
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

    // M1：3x3 优先用本地 worker；失败再落到原有 cubing.js / 本地兜底。
    if (isLocal333(puzzle)) {
        $("scrambleText").textContent = "生成中...";
        $("warnMsg").style.display = "none";
        const local = await takeLocal333(token);
        if (token !== genToken) return;
        if (local) {
            setScramble(local, false);
            if (cube) cube.setAttribute("puzzle", puzzleKey);
            prefetchLocal333();
            return;
        }
    }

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

function randomOf(list) {
    return list[Math.floor(Math.random() * list.length)];
}

// 训练模式：从所选分组里随机分类、随机公式，打乱状态也随机（随机 AUF）
async function genTrainScramble() {
    const [puzzleKey, groupName, catName] = state.trainMode;
    let categories = getGroupCategories(puzzleKey, groupName).filter((c) => c.cases && c.cases.length);
    if (catName) categories = categories.filter((c) => c.key === catName);
    if (!categories.length) {
        setScramble("该分组暂无公式", true);
        return;
    }

    // 先随机分类，再从该分类里随机公式；避免连着出现同一题
    const cat = randomOf(categories);
    let picked = null;
    for (let attempt = 0; attempt < 8; attempt++) {
        picked = randomOf(cat.cases);
        if (cat.cases.length < 2 || cat.key + "|" + picked[0] !== state.trainCase) break;
    }

    const [name, alg] = picked;
    state.trainCase = cat.key + "|" + name;

    const setup = invertAlg(alg);
    const aufPre = getRandomAUF();
    const aufPost = getRandomAUF();
    const full = (aufPre + setup + " " + aufPost).trim();

    state.scramble = full;
    $("scrambleText").textContent = `[${cat.key} · ${name}] 打乱: ${full}`;

    const warn = $("warnMsg");
    warn.style.display = "block";
    warn.textContent = "提示: 做原公式（注意 AUF）即可复原";

    const cube = $("scrambleCube");
    if (cube) {
        cube.setAttribute("puzzle", puzzleKey === "2x2" ? "2x2x2" : "3x3x3");
        cube.setAttribute("alg", full);
    }
}
```

## src/scramble/wca/events.js

```js
// WCA 打乱事件注册表（M0 骨架）
//
// 规则基线：WCA Regulations 2026-04-01，17 个官方项目。
// 说明：
// - 盲拧/单拧/多盲复用 3x3 打乱，FMC 不设专职打乱员（但仍需要 3x3 打乱）。
// - 4x4 在 M0 明确标记为 delegated：继续走现有实现，不接管。
// - FTO 当前不在官方项目列表，预留在 2027 WCA 更新后启用。

export const RULES_VERSION = "2026-04-01";

export const LOCAL_STATUS = Object.freeze({
    PLANNED: "planned",       // 本地算法尚未实现，M0 交给 legacy 兜底
    READY: "ready",           // 本地 provider 可用
    DELEGATED: "delegated",   // 明确交给现有实现（4x4）
    RESERVED: "reserved",     // 暂不启用（FTO）
});

export const SCRAMBLERS = Object.freeze({
    "333": Object.freeze({
        id: "333",
        label: "3x3x3",
        legacyEventId: "333",
        local: LOCAL_STATUS.READY,
        note: "M1 已接入本地二阶段求解器；盲拧/多盲仍走 legacy 随机朝向",
    }),
    "222": Object.freeze({
        id: "222",
        label: "2x2x2",
        legacyEventId: "222",
        local: LOCAL_STATUS.PLANNED,
        note: "M1 接入全状态 BFS/IDA*",
    }),
    "444": Object.freeze({
        id: "444",
        label: "4x4x4",
        legacyEventId: "444",
        local: LOCAL_STATUS.DELEGATED,
        note: "按现有实现，M0 不改动 4x4",
    }),
    "555": Object.freeze({
        id: "555",
        label: "5x5x5",
        legacyEventId: "555",
        local: LOCAL_STATUS.PLANNED,
        note: "M3 随机转动 + 过滤",
    }),
    "666": Object.freeze({
        id: "666",
        label: "6x6x6",
        legacyEventId: "666",
        local: LOCAL_STATUS.PLANNED,
        note: "M3 随机转动 + 过滤",
    }),
    "777": Object.freeze({
        id: "777",
        label: "7x7x7",
        legacyEventId: "777",
        local: LOCAL_STATUS.PLANNED,
        note: "M3 随机转动 + 过滤",
    }),
    "clock": Object.freeze({
        id: "clock",
        label: "Clock",
        legacyEventId: "clock",
        local: LOCAL_STATUS.PLANNED,
        note: "M2 专用状态模型 + 求解器",
    }),
    "minx": Object.freeze({
        id: "minx",
        label: "Megaminx",
        legacyEventId: "minx",
        local: LOCAL_STATUS.PLANNED,
        note: "M4 随机转动（Pochmann 记法）",
    }),
    "pyra": Object.freeze({
        id: "pyra",
        label: "Pyraminx",
        legacyEventId: "pyram",
        local: LOCAL_STATUS.PLANNED,
        note: "M1 全状态 BFS/最优解；cubing.js 的 event id 是 pyram",
    }),
    "skewb": Object.freeze({
        id: "skewb",
        label: "Skewb",
        legacyEventId: "skewb",
        local: LOCAL_STATUS.PLANNED,
        note: "M1 全状态 BFS/最优解",
    }),
    "sq1": Object.freeze({
        id: "sq1",
        label: "Square-1",
        legacyEventId: "sq1",
        local: LOCAL_STATUS.PLANNED,
        note: "M2 两阶段求解器",
    }),
    "fto": Object.freeze({
        id: "fto",
        label: "FTO",
        legacyEventId: "fto",
        local: LOCAL_STATUS.RESERVED,
        availableFrom: "2027",
        note: "等 WCA 正式更新项目后启用，M0 不生成",
    }),
});

function defineEvent(id, data) {
    return Object.freeze({
        id,
        official: true,
        scrambler: id,
        legacyEventId: id,
        minMoves: 2,
        targetMaxMoves: null,
        randomOrientation: false,
        randomMoves: false,
        dedupe: false,
        requireSlash: false,
        needsScrambler: true,
        note: "",
        ...data,
    });
}

export const EVENTS = Object.freeze([
    defineEvent("333", {
        name: "3x3x3 Cube",
        nameZh: "三阶",
        scrambler: "333",
        legacyEventId: "333",
        targetMaxMoves: 21,
    }),
    defineEvent("222", {
        name: "2x2x2 Cube",
        nameZh: "二阶",
        scrambler: "222",
        legacyEventId: "222",
        minMoves: 4,
        targetMaxMoves: 11,
    }),
    defineEvent("444", {
        name: "4x4x4 Cube",
        nameZh: "四阶",
        scrambler: "444",
        legacyEventId: "444",
        note: "M0 沿用现有实现",
    }),
    defineEvent("555", {
        name: "5x5x5 Cube",
        nameZh: "五阶",
        scrambler: "555",
        legacyEventId: "555",
        randomMoves: true,
    }),
    defineEvent("666", {
        name: "6x6x6 Cube",
        nameZh: "六阶",
        scrambler: "666",
        legacyEventId: "666",
        randomMoves: true,
    }),
    defineEvent("777", {
        name: "7x7x7 Cube",
        nameZh: "七阶",
        scrambler: "777",
        legacyEventId: "777",
        randomMoves: true,
    }),
    defineEvent("333oh", {
        name: "3x3x3 One-Handed",
        nameZh: "三阶单拧",
        scrambler: "333",
        legacyEventId: "333oh",
        targetMaxMoves: 21,
    }),
    defineEvent("333bf", {
        name: "3x3x3 Blindfolded",
        nameZh: "三阶盲拧",
        scrambler: "333",
        legacyEventId: "333bf",
        targetMaxMoves: 21,
        randomOrientation: true,
    }),
    defineEvent("333fm", {
        name: "3x3x3 Fewest Moves",
        nameZh: "三阶最少步",
        scrambler: "333",
        legacyEventId: "333fm",
        targetMaxMoves: 21,
        needsScrambler: false,
        note: "FMC 不设专职打乱员，但仍使用 3x3 打乱",
    }),
    defineEvent("333mbf", {
        name: "3x3x3 Multi-Blind",
        nameZh: "三阶多盲",
        scrambler: "333",
        legacyEventId: "333mbf",
        targetMaxMoves: 21,
        randomOrientation: true,
        dedupe: true,
        note: "同组内不得出现重复打乱",
    }),
    defineEvent("444bf", {
        name: "4x4x4 Blindfolded",
        nameZh: "四阶盲拧",
        scrambler: "444",
        legacyEventId: "444bf",
        randomOrientation: true,
    }),
    defineEvent("555bf", {
        name: "5x5x5 Blindfolded",
        nameZh: "五阶盲拧",
        scrambler: "555",
        legacyEventId: "555bf",
        minMoves: 2,
        randomOrientation: true,
    }),
    defineEvent("clock", {
        name: "Clock",
        nameZh: "魔表",
        scrambler: "clock",
        legacyEventId: "clock",
    }),
    defineEvent("minx", {
        name: "Megaminx",
        nameZh: "五魔方",
        scrambler: "minx",
        legacyEventId: "minx",
        randomMoves: true,
    }),
    defineEvent("pyra", {
        name: "Pyraminx",
        nameZh: "金字塔",
        scrambler: "pyra",
        legacyEventId: "pyram",
        minMoves: 6,
        targetMaxMoves: 11,
    }),
    defineEvent("skewb", {
        name: "Skewb",
        nameZh: "斜转",
        scrambler: "skewb",
        legacyEventId: "skewb",
        minMoves: 7,
        targetMaxMoves: 11,
    }),
    defineEvent("sq1", {
        name: "Square-1",
        nameZh: "SQ1",
        scrambler: "sq1",
        legacyEventId: "sq1",
        minMoves: 11,
        requireSlash: true,
        note: "打乱状态必须允许不先做 (x,y) 直接 /",
    }),
    defineEvent("fto", {
        name: "Face-Turning Octahedron",
        nameZh: "FTO",
        official: false,
        scrambler: "fto",
        legacyEventId: "fto",
        availableFrom: "2027",
        note: "等待 WCA 2027 更新后启用",
    }),
]);

const ALIASES = Object.freeze({
    "3x3": "333",
    "3x3x3": "333",
    "三阶": "333",
    "2x2": "222",
    "2x2x2": "222",
    "二阶": "222",
    "4x4": "444",
    "4x4x4": "444",
    "四阶": "444",
    "5x5": "555",
    "5x5x5": "555",
    "五阶": "555",
    "6x6": "666",
    "6x6x6": "666",
    "六阶": "666",
    "7x7": "777",
    "7x7x7": "777",
    "七阶": "777",
    "3oh": "333oh",
    "oh": "333oh",
    "单拧": "333oh",
    "3bld": "333bf",
    "blind": "333bf",
    "盲拧": "333bf",
    "fmc": "333fm",
    "3fm": "333fm",
    "最少步": "333fm",
    "multi": "333mbf",
    "mbf": "333mbf",
    "多盲": "333mbf",
    "4bld": "444bf",
    "5bld": "555bf",
    "megaminx": "minx",
    "mega": "minx",
    "五魔": "minx",
    "pyraminx": "pyra",
    "pyram": "pyra",
    "pyramid": "pyra",
    "金字塔": "pyra",
    "square1": "sq1",
    "square-1": "sq1",
    "sq-1": "sq1",
    "斜转": "skewb",
    "魔表": "clock",
    "fto": "fto",
});

export function normalizeEventId(id) {
    if (id === null || id === undefined) return "";
    const key = String(id).trim().toLowerCase();
    return ALIASES[key] || key;
}

export function getEvent(id) {
    const key = normalizeEventId(id);
    return EVENTS.find((event) => event.id === key) || null;
}

export function getScrambler(idOrEvent) {
    if (idOrEvent && typeof idOrEvent === "object") {
        return SCRAMBLERS[idOrEvent.scrambler] || null;
    }
    const event = getEvent(idOrEvent);
    const key = event ? event.scrambler : normalizeEventId(idOrEvent);
    return SCRAMBLERS[key] || null;
}

export function listOfficialEvents() {
    return EVENTS.filter((event) => event.official);
}

export function listScramblers() {
    return Object.values(SCRAMBLERS);
}

export function assertRegistry() {
    const ids = new Set();
    for (const event of EVENTS) {
        if (!event.id) throw new Error("事件缺少 id");
        if (ids.has(event.id)) throw new Error(`重复事件 id: ${event.id}`);
        ids.add(event.id);
        const scrambler = SCRAMBLERS[event.scrambler];
        if (!scrambler) throw new Error(`事件 ${event.id} 引用了未知 scrambler: ${event.scrambler}`);
        if (!Number.isInteger(event.minMoves) || event.minMoves < 1) {
            throw new Error(`事件 ${event.id} 的 minMoves 非法`);
        }
    }
    for (const scrambler of Object.values(SCRAMBLERS)) {
        if (!scrambler.legacyEventId) throw new Error(`scrambler ${scrambler.id} 缺少 legacyEventId`);
    }
    return true;
}
```

## src/scramble/wca/notation.js

```js
// WCA 记法工具（M0）
//
// 只做“解析 / 求逆 / 基础校验 / 同面合并”，不负责求解。
// 不同项目记法差异很大，这里按 scrambler id 分派：
//   333/444/555/666/777 -> 面转 + 宽转 + 整体旋转
//   pyra/skewb/fto     -> 面转（FTO 为 8 面）
//   sq1                -> (x,y) 与 /
//   clock              -> UR1+ 形式 + y2
//   minx               -> R++ / D-- / U'

const FACE_MOVE_RE = /^(?:(\d+)?)([UDLRFBudlrfb])(w?)(2'?|')?$/;
const ROTATION_RE = /^([xyz])(2'?|')?$/;
const PYRA_RE = /^[ULRBulrb]'?$/;
const SKEWB_RE = /^[ULRB]'?$/;
const FTO_RE = /^(?:U|F|R|L|B|D|BR|BL)'?$/;
const CLOCK_RE = /^(?:UR|DR|DL|UL|U|R|D|L|ALL)\d+[+-]$/;
const CLOCK_ROTATION_RE = /^y2$/;
const SQ1_RE = /^\((-?\d+),\s*(-?\d+)\)$/;
const MINX_RE = /^(?:(?:R|D)(?:\+\+|--)|U'?)$/;

export function tokenize(alg) {
    return String(alg ?? "")
        .trim()
        // Square-1 常见写法是 "(0, -1)"，先把括号内空格去掉再切分
        .replace(/\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g, "($1,$2)")
        .replace(/\//g, " / ")
        .split(/\s+/)
        .filter(Boolean);
}

export function parseFaceMove(token) {
    const match = FACE_MOVE_RE.exec(token);
    if (!match) return null;
    const prefix = match[1] || "";
    const face = match[2];
    const wide = match[3] || "";
    const mod = match[4] || "";
    return { prefix, face, wide, mod, base: `${prefix}${face}${wide}` };
}

export function parseRotation(token) {
    const match = ROTATION_RE.exec(token);
    if (!match) return null;
    return { prefix: "", face: match[1], wide: "", mod: match[2] || "", base: match[1] };
}

export function isFaceMoveToken(token) {
    return FACE_MOVE_RE.test(token);
}

export function isRotationToken(token) {
    return ROTATION_RE.test(token);
}

function invertMod(mod) {
    if (mod === "2" || mod === "2'") return "2";
    if (mod === "'") return "";
    return "'";
}

function movePower(mod) {
    if (mod === "2" || mod === "2'") return 2;
    if (mod === "'") return 3;
    return 1;
}

function formatFaceMove(move, power) {
    const suffix = power === 1 ? "" : power === 2 ? "2" : "'";
    return `${move.base}${suffix}`;
}

export function invertToken(token, scramblerId = "333") {
    if (scramblerId === "sq1") {
        if (token === "/") return "/";
        const match = SQ1_RE.exec(token);
        if (match) return `(${-Number(match[1])},${-Number(match[2])})`;
        return token;
    }

    if (scramblerId === "clock") {
        if (CLOCK_ROTATION_RE.test(token)) return token;
        if (!CLOCK_RE.test(token)) return token;
        const sign = token.endsWith("+") ? "-" : "+";
        return token.slice(0, -1) + sign;
    }

    if (scramblerId === "minx") {
        if (token === "R++") return "R--";
        if (token === "R--") return "R++";
        if (token === "D++") return "D--";
        if (token === "D--") return "D++";
        if (token === "U") return "U'";
        if (token === "U'") return "U";
        return token;
    }

    if (scramblerId === "pyra" || scramblerId === "skewb" || scramblerId === "fto") {
        return token.endsWith("'") ? token.slice(0, -1) : token + "'";
    }

    const move = parseFaceMove(token) || parseRotation(token);
    if (move) {
        return `${move.prefix}${move.face}${move.wide}${invertMod(move.mod)}`;
    }

    return token.endsWith("'") ? token.slice(0, -1) : token + "'";
}

export function invertAlg(alg, scramblerId = "333") {
    return tokenize(alg)
        .slice()
        .reverse()
        .map((token) => invertToken(token, scramblerId))
        .join(" ");
}

// 只合并相邻的同面转动；遇到不认识的 token 会原样保留并清空待合并项。
export function simplifyFaceAlg(alg) {
    const output = [];
    let pending = null;

    const flush = () => {
        if (!pending) return;
        const power = pending.power % 4;
        if (power !== 0) output.push(formatFaceMove(pending.move, power));
        pending = null;
    };

    for (const token of tokenize(alg)) {
        const move = parseFaceMove(token) || parseRotation(token);
        if (!move) {
            flush();
            output.push(token);
            continue;
        }

        const power = movePower(move.mod);
        if (pending && pending.move.base === move.base) {
            pending.power = (pending.power + power) % 4;
            if (pending.power === 0) pending = null;
        } else {
            flush();
            pending = { move, power };
        }
    }

    flush();
    return output.join(" ");
}

export function validateToken(token, scramblerId) {
    if (!token) return { ok: false, reason: "空 token" };

    switch (scramblerId) {
        case "222":
        case "333":
        case "444":
        case "555":
        case "666":
        case "777":
            if (isFaceMoveToken(token) || isRotationToken(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 NxN 面转" };
        case "pyra":
            if (PYRA_RE.test(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 Pyraminx 记法" };
        case "skewb":
            if (SKEWB_RE.test(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 Skewb 记法" };
        case "fto":
            if (FTO_RE.test(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 FTO 记法" };
        case "sq1":
            if (token === "/" || SQ1_RE.test(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 Square-1 记法" };
        case "clock":
            if (CLOCK_RE.test(token) || CLOCK_ROTATION_RE.test(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 Clock 记法" };
        case "minx":
            if (MINX_RE.test(token)) return { ok: true };
            return { ok: false, reason: "不是合法的 Megaminx 记法" };
        default:
            return { ok: false, reason: `未知 scrambler: ${scramblerId}` };
    }
}

export function validateAlg(alg, scramblerId) {
    const tokens = tokenize(alg);
    if (!tokens.length) {
        return {
            ok: false,
            tokens,
            moveCount: 0,
            errors: [{ code: "EMPTY", message: "打乱为空" }],
        };
    }

    const errors = [];
    tokens.forEach((token, index) => {
        const result = validateToken(token, scramblerId);
        if (!result.ok) {
            errors.push({
                code: "BAD_TOKEN",
                message: result.reason,
                token,
                index,
            });
        }
    });

    return {
        ok: errors.length === 0,
        tokens,
        moveCount: tokens.length,
        errors,
    };
}
```

## src/scramble/wca/rng.js

```js
// 随机源（M0）
//
// 正式打乱使用 crypto.getRandomValues；只有测试/调试才使用可复现的种子 PRNG。
// randomInt 使用拒绝采样，避免 2^32 取模带来的偏差。

const CRYPTO = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;

export function randomUint32() {
    if (CRYPTO && typeof CRYPTO.getRandomValues === "function") {
        const buffer = new Uint32Array(1);
        CRYPTO.getRandomValues(buffer);
        return buffer[0];
    }
    // 没有 Web Crypto 的环境（例如部分测试环境）才走这里。
    return (Math.random() * 0x100000000) >>> 0;
}

export function randomInt(maxExclusive) {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new RangeError("maxExclusive 必须是正整数");
    }
    if (maxExclusive > 0x100000000) {
        throw new RangeError("maxExclusive 不能超过 2^32");
    }

    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let value;
    do {
        value = randomUint32();
    } while (value >= limit);
    return value % maxExclusive;
}

export function randomPick(list) {
    if (!Array.isArray(list) || list.length === 0) {
        throw new RangeError("randomPick 需要非空数组");
    }
    return list[randomInt(list.length)];
}

export function shuffleInPlace(list, intFn = randomInt) {
    if (!Array.isArray(list)) throw new TypeError("shuffleInPlace 需要数组");
    for (let i = list.length - 1; i > 0; i--) {
        const j = intFn(i + 1);
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
    }
    return list;
}

// mulberry32：仅用于测试、复现和统计脚本，不用于正式打乱。
export function createSeededRng(seed) {
    let state = (Number(seed) || 0) >>> 0;

    const nextUint32 = () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0);
    };

    const nextInt = (maxExclusive) => {
        if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x100000000) {
            throw new RangeError("maxExclusive 必须是 1..2^32 的整数");
        }
        const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
        let value;
        do {
            value = nextUint32();
        } while (value >= limit);
        return value % maxExclusive;
    };

    const shuffle = (list) => {
        for (let i = list.length - 1; i > 0; i--) {
            const j = nextInt(i + 1);
            const tmp = list[i];
            list[i] = list[j];
            list[j] = tmp;
        }
        return list;
    };

    const pick = (list) => list[nextInt(list.length)];

    return { nextUint32, nextInt, shuffle, pick };
}
```

## src/scramble/wca/protocol.js

```js
// 主线程 <-> scramble worker 协议（M0）
//
// 请求：{ protocol, kind: "request", id, type, payload }
// 成功：{ protocol, kind: "response", id, ok: true, result }
// 失败：{ protocol, kind: "response", id, ok: false, error: { code, message, details } }
// 进度：{ protocol, kind: "event", id, event: "progress", data }

export const PROTOCOL_VERSION = 1;

export const MESSAGE_TYPES = Object.freeze({
    PING: "ping",
    INIT: "init",
    GENERATE: "generate",
    CANCEL: "cancel",
});

export const ERROR_CODES = Object.freeze({
    BAD_REQUEST: "BAD_REQUEST",
    UNKNOWN_EVENT: "UNKNOWN_EVENT",
    EVENT_UNAVAILABLE: "EVENT_UNAVAILABLE",
    NOT_IMPLEMENTED: "NOT_IMPLEMENTED",
    DELEGATE_LEGACY: "DELEGATE_LEGACY",
    TIMEOUT: "TIMEOUT",
    CANCELLED: "CANCELLED",
    WORKER_UNAVAILABLE: "WORKER_UNAVAILABLE",
    LEGACY_UNAVAILABLE: "LEGACY_UNAVAILABLE",
    INVALID_SCRAMBLE: "INVALID_SCRAMBLE",
    ALL_SOURCES_FAILED: "ALL_SOURCES_FAILED",
    INTERNAL: "INTERNAL",
});

let requestCounter = 0;

export function createRequest(type, payload = {}, id) {
    return {
        protocol: PROTOCOL_VERSION,
        kind: "request",
        id: id || `req-${++requestCounter}`,
        type,
        payload,
    };
}

export function createResponse(id, result) {
    return {
        protocol: PROTOCOL_VERSION,
        kind: "response",
        id,
        ok: true,
        result,
    };
}

export function createError(id, code, message, details) {
    return {
        protocol: PROTOCOL_VERSION,
        kind: "response",
        id,
        ok: false,
        error: {
            code: code || ERROR_CODES.INTERNAL,
            message: message || "未知错误",
            ...(details === undefined ? {} : { details }),
        },
    };
}

export function createEvent(id, event, data) {
    return {
        protocol: PROTOCOL_VERSION,
        kind: "event",
        id,
        event,
        data,
    };
}

export function createCodedError(code, message, details) {
    const error = new Error(message || code || "未知错误");
    error.code = code || ERROR_CODES.INTERNAL;
    if (details !== undefined) error.details = details;
    return error;
}

export function isRequest(message) {
    return !!message && message.protocol === PROTOCOL_VERSION && message.kind === "request";
}

export function isResponse(message) {
    return !!message && message.protocol === PROTOCOL_VERSION && message.kind === "response";
}

export function isEvent(message) {
    return !!message && message.protocol === PROTOCOL_VERSION && message.kind === "event";
}
```

## src/scramble/wca/providers.js

```js
// 本地打乱 provider 注册表（M0）
//
// M1 之后每个项目实现成一个 provider：
//   {
//     init?({ event, onProgress }) => Promise<void> | void,
//     generate({ event, count, options, onProgress }) => Promise<string[]> | string[],
//     meta?: object,
//   }
// 目前这里为空，worker 会按 events.js 的 local 状态回退到 legacy。

const providers = new Map();

export function registerProvider(scramblerId, provider) {
    if (typeof scramblerId !== "string" || !scramblerId) {
        throw new TypeError("registerProvider 需要一个非空 scrambler id");
    }
    if (!provider || typeof provider.generate !== "function") {
        throw new TypeError(`provider ${scramblerId} 缺少 generate()`);
    }
    providers.set(scramblerId, provider);
    return provider;
}

export function unregisterProvider(scramblerId) {
    return providers.delete(scramblerId);
}

export function getProvider(scramblerId) {
    return providers.get(scramblerId) || null;
}

export function listProviders() {
    return [...providers.keys()];
}

export function clearProviders() {
    providers.clear();
}
```

## src/scramble/wca/rules.js

```js
// WCA 4b3 规则与基础校验（M0）
//
// M0 只做结构校验；真正的最小步数（distance）需要各项目 solver 提供。
// 调用方可以传 { distance }，否则对 minMoves > 2 的项目会返回
// MIN_MOVES_NOT_VERIFIED 警告，而不是假装通过。

import { getEvent, RULES_VERSION } from "./events.js";
import { validateAlg } from "./notation.js";

export function getRule(eventId) {
    const event = getEvent(eventId);
    if (!event) return null;
    return Object.freeze({
        event: event.id,
        official: event.official,
        minMoves: event.minMoves,
        targetMaxMoves: event.targetMaxMoves,
        randomOrientation: event.randomOrientation,
        randomMoves: event.randomMoves,
        dedupe: event.dedupe,
        requireSlash: event.requireSlash,
        availableFrom: event.availableFrom || null,
    });
}

export function validateScramble(eventId, scramble, options = {}) {
    const event = getEvent(eventId);
    if (!event) {
        return {
            ok: false,
            event: null,
            errors: [{ code: "UNKNOWN_EVENT", message: `未知项目: ${eventId}` }],
            warnings: [],
            meta: null,
        };
    }

    const notation = validateAlg(scramble, event.scrambler);
    const errors = notation.errors.map((error) => ({ ...error }));
    const warnings = [];

    if (event.requireSlash && !notation.tokens.includes("/")) {
        errors.push({
            code: "MISSING_SLASH",
            message: "Square-1 打乱中没有 /，不满足 4b3d",
        });
    }

    if (options.distance !== undefined && options.distance !== null) {
        if (!Number.isFinite(options.distance)) {
            errors.push({
                code: "INVALID_DISTANCE",
                message: "distance 必须是有限数字",
            });
        } else if (options.distance < event.minMoves) {
            errors.push({
                code: "TOO_SHORT",
                message: `状态距离 ${options.distance} 小于项目下限 ${event.minMoves}`,
                minMoves: event.minMoves,
                distance: options.distance,
            });
        }
    } else if (event.minMoves > 2) {
        warnings.push({
            code: "MIN_MOVES_NOT_VERIFIED",
            message: `未提供 distance，无法验证最少 ${event.minMoves} 步的限制`,
            minMoves: event.minMoves,
        });
    }

    if (event.randomOrientation) {
        warnings.push({
            code: "ORIENTATION_NOT_VERIFIED",
            message: "盲拧项目要求随机朝向，M0 结构校验无法验证",
        });
    }

    if (event.randomMoves) {
        warnings.push({
            code: "RANDOM_MOVE_SCRAMBLE",
            message: "该项目按 WCA 4b3e 使用随机转动，状态距离由生成器保证",
        });
    }

    return {
        ok: errors.length === 0,
        event: event.id,
        errors,
        warnings,
        meta: {
            rulesVersion: RULES_VERSION,
            moveCount: notation.moveCount,
            minMoves: event.minMoves,
            targetMaxMoves: event.targetMaxMoves,
            randomMoves: event.randomMoves,
            randomOrientation: event.randomOrientation,
            dedupe: event.dedupe,
            requireSlash: event.requireSlash,
        },
    };
}

export function assertScramble(eventId, scramble, options = {}) {
    const result = validateScramble(eventId, scramble, options);
    if (!result.ok) {
        const error = new Error(`打乱不合法: ${eventId}`);
        error.code = "INVALID_SCRAMBLE";
        error.details = result;
        throw error;
    }
    return result;
}
```

## src/scramble/wca/legacy.js

```js
// legacy 适配器（M0）
//
// 复用现有 cubing.js randomScrambleForEvent，作为本地 provider 尚未实现时的兜底。
// 4x4 在 M0 明确走这里：不改变现有 4x4 实现。

import { ERROR_CODES, createCodedError } from "./protocol.js";

let modulePromise = null;

export function loadLegacyScrambleModule() {
    if (!modulePromise) {
        modulePromise = import("https://cdn.cubing.net/v0/js/cubing/scramble").catch((error) => {
            modulePromise = null;
            throw error;
        });
    }
    return modulePromise;
}

export async function generateLegacy(legacyEventId) {
    let module;
    try {
        module = await loadLegacyScrambleModule();
    } catch (error) {
        throw createCodedError(
            ERROR_CODES.LEGACY_UNAVAILABLE,
            "cubing.js 加载失败，legacy 兜底不可用",
            { cause: String(error) }
        );
    }

    if (!module || typeof module.randomScrambleForEvent !== "function") {
        throw createCodedError(
            ERROR_CODES.LEGACY_UNAVAILABLE,
            "cubing.js 没有 randomScrambleForEvent"
        );
    }

    try {
        const alg = await module.randomScrambleForEvent(legacyEventId);
        return typeof alg === "string" ? alg : alg.toString();
    } catch (error) {
        throw createCodedError(
            ERROR_CODES.LEGACY_UNAVAILABLE,
            `cubing.js 无法生成 ${legacyEventId} 打乱`,
            { cause: String(error) }
        );
    }
}
```

## src/scramble/wca/worker.js

```js
// scramble worker（M0）
//
// 只负责：能力查询、事件初始化、调用已注册的 provider、结构校验、取消。
// M0 没有本地 provider，因此 3x3 等返回 NOT_IMPLEMENTED，4x4 返回
// DELEGATE_LEGACY，由主线程 client 走 legacy 兜底。

import {
    ERROR_CODES,
    MESSAGE_TYPES,
    PROTOCOL_VERSION,
    createError,
    createEvent,
    createResponse,
    isRequest,
} from "./protocol.js";
import {
    LOCAL_STATUS,
    RULES_VERSION,
    getEvent,
    getScrambler,
    listOfficialEvents,
    listScramblers,
} from "./events.js";
import { getProvider } from "./providers.js";
import { validateScramble } from "./rules.js";
import { registerBuiltinProviders } from "./puzzles/index.js";

registerBuiltinProviders();

const cancelled = new Set();

function postProgress(id, data) {
    self.postMessage(createEvent(id, "progress", data));
}

function buildCapabilities() {
    return {
        protocol: PROTOCOL_VERSION,
        rulesVersion: RULES_VERSION,
        events: listOfficialEvents().map((event) => ({
            id: event.id,
            name: event.name,
            nameZh: event.nameZh,
            scrambler: event.scrambler,
            minMoves: event.minMoves,
            targetMaxMoves: event.targetMaxMoves,
            randomOrientation: event.randomOrientation,
            randomMoves: event.randomMoves,
            dedupe: event.dedupe,
        })),
        scramblers: listScramblers().map((scrambler) => ({
            id: scrambler.id,
            label: scrambler.label,
            local: scrambler.local,
            legacyEventId: scrambler.legacyEventId,
            availableFrom: scrambler.availableFrom || null,
            note: scrambler.note || "",
        })),
    };
}

function resolveTarget(eventId) {
    const event = getEvent(eventId);
    if (!event) {
        return { error: createError(null, ERROR_CODES.UNKNOWN_EVENT, `未知项目: ${eventId}`) };
    }
    const scrambler = getScrambler(event);
    if (!scrambler) {
        return { error: createError(null, ERROR_CODES.INTERNAL, `项目 ${event.id} 没有 scrambler`) };
    }
    return { event, scrambler };
}

async function handleInit(request) {
    const eventId = request.payload && request.payload.event;
    if (!eventId) {
        return createResponse(request.id, buildCapabilities());
    }

    const target = resolveTarget(eventId);
    if (target.error) {
        target.error.id = request.id;
        return target.error;
    }

    const { event, scrambler } = target;
    if (scrambler.local === LOCAL_STATUS.RESERVED) {
        return createError(
            request.id,
            ERROR_CODES.EVENT_UNAVAILABLE,
            `${event.id} 尚未启用`,
            { availableFrom: scrambler.availableFrom || null, note: scrambler.note || "" }
        );
    }

    const provider = getProvider(scrambler.id);
    if (!provider) {
        return createResponse(request.id, {
            event: event.id,
            status: scrambler.local,
            available: false,
            note: scrambler.note || "",
        });
    }

    try {
        if (typeof provider.init === "function") {
            await provider.init({
                event,
                onProgress: (data) => postProgress(request.id, data),
            });
        }
        return createResponse(request.id, {
            event: event.id,
            status: LOCAL_STATUS.READY,
            available: true,
            meta: provider.meta || null,
        });
    } catch (error) {
        return createError(
            request.id,
            error && error.code ? error.code : ERROR_CODES.INTERNAL,
            error && error.message ? error.message : String(error),
            error && error.details
        );
    }
}

async function handleGenerate(request) {
    const payload = request.payload || {};
    const count = payload.count === undefined ? 1 : payload.count;

    if (!Number.isInteger(count) || count < 1 || count > 100) {
        return createError(request.id, ERROR_CODES.BAD_REQUEST, "count 必须是 1..100 的整数");
    }

    const target = resolveTarget(payload.event);
    if (target.error) {
        target.error.id = request.id;
        return target.error;
    }

    const { event, scrambler } = target;

    if (scrambler.local === LOCAL_STATUS.RESERVED) {
        return createError(
            request.id,
            ERROR_CODES.EVENT_UNAVAILABLE,
            `${event.id} 尚未启用`,
            { availableFrom: scrambler.availableFrom || null, note: scrambler.note || "" }
        );
    }

    const provider = getProvider(scrambler.id);
    if (!provider) {
        if (scrambler.local === LOCAL_STATUS.DELEGATED) {
            return createError(
                request.id,
                ERROR_CODES.DELEGATE_LEGACY,
                `${event.id} 由现有实现负责`,
                { scrambler: scrambler.id, legacyEventId: event.legacyEventId }
            );
        }
        return createError(
            request.id,
            ERROR_CODES.NOT_IMPLEMENTED,
            `${event.id} 的本地 provider 尚未实现`,
            { scrambler: scrambler.id, local: scrambler.local }
        );
    }

    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    let scrambles;

    try {
        scrambles = await provider.generate({
            event,
            count,
            options: payload.options || {},
            onProgress: (data) => postProgress(request.id, data),
        });
    } catch (error) {
        return createError(
            request.id,
            error && error.code ? error.code : ERROR_CODES.INTERNAL,
            error && error.message ? error.message : String(error),
            error && error.details
        );
    }

    if (!Array.isArray(scrambles) || scrambles.length !== count) {
        return createError(
            request.id,
            ERROR_CODES.INTERNAL,
            `provider 返回了 ${Array.isArray(scrambles) ? scrambles.length : "非数组"} 条打乱，期望 ${count} 条`
        );
    }

    if (event.dedupe && new Set(scrambles).size !== scrambles.length) {
        return createError(
            request.id,
            ERROR_CODES.INVALID_SCRAMBLE,
            `${event.id} 要求去重，但 provider 返回了重复打乱`
        );
    }

    const validations = scrambles.map((scramble) => validateScramble(event.id, scramble));
    const invalid = validations.filter((result) => !result.ok);
    if (invalid.length) {
        return createError(
            request.id,
            ERROR_CODES.INVALID_SCRAMBLE,
            `provider 生成了 ${invalid.length} 条不合法打乱`,
            { validation: invalid }
        );
    }

    if (cancelled.has(request.id)) {
        cancelled.delete(request.id);
        return null;
    }

    const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();

    return createResponse(request.id, {
        event: event.id,
        scrambler: scrambler.id,
        scrambles,
        meta: {
            source: "worker",
            rulesVersion: RULES_VERSION,
            count,
            durationMs: finishedAt - startedAt,
            warnings: validations.flatMap((result) => result.warnings),
            ...(provider.meta || {}),
        },
    });
}

function handleCancel(request) {
    cancelled.add(request.id);
    return createResponse(request.id, { cancelled: true });
}

function handleRequest(request) {
    switch (request.type) {
        case MESSAGE_TYPES.PING:
            return createResponse(request.id, { pong: true, now: Date.now() });
        case MESSAGE_TYPES.INIT:
            return handleInit(request);
        case MESSAGE_TYPES.GENERATE:
            return handleGenerate(request);
        case MESSAGE_TYPES.CANCEL:
            return handleCancel(request);
        default:
            return createError(
                request.id,
                ERROR_CODES.BAD_REQUEST,
                `未知消息类型: ${request.type}`
            );
    }
}

const isWorkerScope =
    typeof self !== "undefined" &&
    typeof self.postMessage === "function" &&
    typeof document === "undefined";

if (isWorkerScope) {
    self.addEventListener("message", (event) => {
        const request = event.data;

        if (!isRequest(request)) {
            if (request && request.id) {
                self.postMessage(
                    createError(request.id, ERROR_CODES.BAD_REQUEST, "不是有效的协议请求")
                );
            }
            return;
        }

        Promise.resolve()
            .then(() => handleRequest(request))
            .then((response) => {
                if (response) self.postMessage(response);
            })
            .catch((error) => {
                self.postMessage(
                    createError(
                        request.id,
                        error && error.code ? error.code : ERROR_CODES.INTERNAL,
                        error && error.message ? error.message : String(error),
                        error && error.details
                    )
                );
            });
    });
}
```

## src/scramble/wca/client.js

```js
// 主线程侧的 scramble 服务（M0）
//
// 职责：
// - 懒创建 module worker
// - 请求/响应配对、超时、取消
// - 本地 provider 不可用时回退到 legacy（cubing.js）
// - 4x4 的 DELEGATE_LEGACY 也走这里，保持现有实现不变

import {
    ERROR_CODES,
    MESSAGE_TYPES,
    createCodedError,
    createRequest,
    isEvent,
    isResponse,
} from "./protocol.js";
import { RULES_VERSION, getEvent } from "./events.js";
import { generateLegacy } from "./legacy.js";

const DEFAULT_TIMEOUT_MS = 10000;

function defaultWorkerFactory() {
    if (typeof Worker === "undefined") {
        throw createCodedError(ERROR_CODES.WORKER_UNAVAILABLE, "当前环境不支持 Web Worker");
    }
    return new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
}

function abortError() {
    const error = createCodedError(ERROR_CODES.CANCELLED, "打乱请求已取消");
    error.name = "AbortError";
    return error;
}

export class ScrambleService {
    constructor(options = {}) {
        this.workerFactory = options.workerFactory || defaultWorkerFactory;
        this.fallback = options.fallback || generateLegacy;
        this.timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
        this.logger = options.logger || console;

        this.worker = null;
        this.pending = new Map();
        this.seq = 0;
        this.capabilities = null;
        this.disposed = false;
    }

    _ensureWorker() {
        if (this.disposed) {
            throw createCodedError(ERROR_CODES.CANCELLED, "ScrambleService 已销毁");
        }
        if (this.worker) return this.worker;

        const worker = this.workerFactory();
        worker.addEventListener("message", (event) => this._onMessage(event.data));
        worker.addEventListener("error", (event) => this._onWorkerError(event));
        this.worker = worker;
        return worker;
    }

    _onMessage(message) {
        if (!message || typeof message !== "object") return;

        if (isEvent(message)) {
            const pending = this.pending.get(message.id);
            if (pending && typeof pending.onProgress === "function") {
                pending.onProgress(message.data);
            }
            return;
        }

        if (!isResponse(message)) return;

        const pending = this.pending.get(message.id);
        if (!pending) return;

        if (message.ok) {
            pending.resolve(message.result);
        } else {
            pending.reject(
                createCodedError(
                    message.error && message.error.code,
                    message.error && message.error.message,
                    message.error && message.error.details
                )
            );
        }
    }

    _onWorkerError(event) {
        const error = createCodedError(
            ERROR_CODES.WORKER_UNAVAILABLE,
            (event && event.message) || "scramble worker 运行时错误"
        );

        const pending = [...this.pending.values()];
        this.pending.clear();
        for (const entry of pending) entry.reject(error);

        this.worker = null;
        if (this.logger && typeof this.logger.error === "function") {
            this.logger.error("scramble worker error", event);
        }
    }

    _sendCancel(id) {
        if (!this.worker) return;
        try {
            this.worker.postMessage(createRequest(MESSAGE_TYPES.CANCEL, {}, id));
        } catch (error) {
            // worker 已关闭时忽略
        }
    }

    _request(type, payload, options = {}) {
        let worker;
        try {
            worker = this._ensureWorker();
        } catch (error) {
            return Promise.reject(
                createCodedError(
                    ERROR_CODES.WORKER_UNAVAILABLE,
                    error && error.message ? error.message : String(error)
                )
            );
        }

        const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : this.timeoutMs;
        const id = `req-${++this.seq}`;

        return new Promise((resolve, reject) => {
            let timer = null;
            let onAbort = null;
            let settled = false;

            const finish = (fn, value) => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.pending.delete(id);
                if (onAbort && options.signal) {
                    options.signal.removeEventListener("abort", onAbort);
                }
                fn(value);
            };

            timer = setTimeout(() => {
                this._sendCancel(id);
                finish(
                    reject,
                    createCodedError(ERROR_CODES.TIMEOUT, `打乱 worker 超时 (${timeoutMs}ms)`)
                );
            }, timeoutMs);

            if (options.signal) {
                if (options.signal.aborted) {
                    finish(reject, abortError());
                    return;
                }
                onAbort = () => {
                    this._sendCancel(id);
                    finish(reject, abortError());
                };
                options.signal.addEventListener("abort", onAbort, { once: true });
            }

            this.pending.set(id, {
                onProgress: options.onProgress,
                resolve: (value) => finish(resolve, value),
                reject: (error) => finish(reject, error),
            });

            try {
                worker.postMessage(createRequest(type, payload, id));
            } catch (error) {
                finish(
                    reject,
                    createCodedError(
                        ERROR_CODES.WORKER_UNAVAILABLE,
                        error && error.message ? error.message : String(error)
                    )
                );
            }
        });
    }

    async getCapabilities() {
        if (this.capabilities) return this.capabilities;
        const result = await this._request(MESSAGE_TYPES.INIT, {});
        this.capabilities = result;
        return result;
    }

    async init(eventId, options = {}) {
        return this._request(
            MESSAGE_TYPES.INIT,
            { event: eventId },
            { timeoutMs: options.timeoutMs, signal: options.signal, onProgress: options.onProgress }
        );
    }

    async generate(eventId, options = {}) {
        const event = getEvent(eventId);
        if (!event) {
            throw createCodedError(ERROR_CODES.UNKNOWN_EVENT, `未知项目: ${eventId}`);
        }

        const count = options.count === undefined ? 1 : options.count;
        if (!Number.isInteger(count) || count < 1 || count > 100) {
            throw createCodedError(ERROR_CODES.BAD_REQUEST, "count 必须是 1..100 的整数");
        }

        const {
            signal,
            timeoutMs,
            fallback,
            allowReserved,
            onProgress,
            count: ignoredCount,
            ...solverOptions
        } = options;

        const allowFallback = fallback !== false;
        let workerError = null;

        try {
            const result = await this._request(
                MESSAGE_TYPES.GENERATE,
                { event: event.id, count, options: solverOptions },
                { timeoutMs, signal, onProgress }
            );

            if (event.dedupe && new Set(result.scrambles).size !== result.scrambles.length) {
                throw createCodedError(
                    ERROR_CODES.INVALID_SCRAMBLE,
                    `${event.id} 要求去重，但 worker 返回了重复打乱`
                );
            }

            return { ...result, source: "worker" };
        } catch (error) {
            if (error && (error.code === ERROR_CODES.CANCELLED || error.name === "AbortError")) {
                throw error;
            }
            workerError = error;
        }

        const canFallback =
            allowFallback &&
            event.legacyEventId &&
            (workerError.code === ERROR_CODES.NOT_IMPLEMENTED ||
                workerError.code === ERROR_CODES.DELEGATE_LEGACY ||
                workerError.code === ERROR_CODES.WORKER_UNAVAILABLE ||
                workerError.code === ERROR_CODES.TIMEOUT ||
                workerError.code === ERROR_CODES.INTERNAL ||
                (allowReserved && workerError.code === ERROR_CODES.EVENT_UNAVAILABLE));

        if (!canFallback) throw workerError;

        const scrambles = [];
        const seen = new Set();
        const maxAttempts = event.dedupe ? Math.max(count * 40, 200) : count;

        for (let attempt = 0; attempt < maxAttempts && scrambles.length < count; attempt++) {
            if (signal && signal.aborted) throw abortError();

            let scramble;
            try {
                scramble = await this.fallback(event.legacyEventId, { event });
            } catch (error) {
                throw createCodedError(
                    ERROR_CODES.ALL_SOURCES_FAILED,
                    `本地 provider 与 legacy 都无法生成 ${event.id} 打乱`,
                    {
                        workerCode: workerError && workerError.code,
                        fallbackCode: error && error.code,
                        cause: String(error),
                    }
                );
            }

            const text = String(scramble ?? "").trim();
            if (!text) continue;

            if (event.dedupe) {
                if (seen.has(text)) continue;
                seen.add(text);
            }
            scrambles.push(text);
        }

        if (scrambles.length !== count) {
            throw createCodedError(
                ERROR_CODES.ALL_SOURCES_FAILED,
                `无法生成 ${count} 条不重复的 ${event.id} 打乱`
            );
        }

        return {
            event: event.id,
            scrambler: event.scrambler,
            scrambles,
            source: "legacy",
            meta: {
                source: "legacy",
                rulesVersion: RULES_VERSION,
                fallbackReason: workerError && workerError.code ? workerError.code : null,
            },
        };
    }

    generateGroup(eventId, count, options = {}) {
        return this.generate(eventId, { ...options, count });
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;

        const error = createCodedError(ERROR_CODES.CANCELLED, "ScrambleService 已销毁");
        const pending = [...this.pending.values()];
        this.pending.clear();
        for (const entry of pending) entry.reject(error);

        if (this.worker) this.worker.terminate();
        this.worker = null;
        this.capabilities = null;
    }
}
```

## src/scramble/wca/index.js

```js
// WCA 打乱模块入口（M0）
//
// 用法：
//   import { generateScramble } from "./scramble/wca/index.js";
//   const { scrambles } = await generateScramble("333");
//
// M0 默认走 legacy（cubing.js）兜底；M1 接入本地 provider 后，
// 同一个 API 会自动优先使用 worker 内的算法。

export * from "./events.js";
export * from "./notation.js";
export * from "./rules.js";
export * from "./rng.js";
export * from "./protocol.js";
export { generateLegacy } from "./legacy.js";
export { ScrambleService } from "./client.js";

import { ScrambleService } from "./client.js";

let defaultService = null;

export function getScrambleService(options) {
    if (!defaultService) defaultService = new ScrambleService(options);
    return defaultService;
}

export function generateScramble(eventId, options = {}) {
    return getScrambleService().generate(eventId, options);
}

export function generateScrambleGroup(eventId, count, options = {}) {
    return getScrambleService().generateGroup(eventId, count, options);
}

export function getScrambleCapabilities(options) {
    return getScrambleService(options).getCapabilities();
}

export function disposeScrambleService() {
    if (defaultService) {
        defaultService.dispose();
        defaultService = null;
    }
}
```

## src/scramble/wca/README.md

```markdown
# WCA 打乱工程 · M0 骨架 + M1 三阶

M0 搭好了事件注册、规则、worker 协议、主线程客户端和 legacy 兜底；M1 已把 3x3 本地二阶段求解器接入 worker。

## 当前状态

| 打乱器 | 状态 | 当前行为 |
|---|---|---|
| 3x3 / 3OH / FMC | **ready（M1）** | worker 内本地二阶段求解器 |
| 3BLD / 3Multi | legacy | provider 返回 `DELEGATE_LEGACY`，复用 cubing.js 的随机朝向 |
| 2x2 / Pyraminx / Skewb | planned | 回退到 cubing.js |
| 4x4 | **delegated** | 不接管，worker 返回 `DELEGATE_LEGACY`，继续走现有实现 |
| 5x5 / 6x6 / 7x7 / Megaminx | planned | 回退到 cubing.js |
| Clock / Square-1 | planned | 回退到 cubing.js |
| FTO | **reserved** | 默认拒绝，等 2027 WCA 更新后再启用 |

`src/scramble.js` 已把 3x3 接到本地 worker；4x4、2x2、Pyraminx、Skewb 仍走原来的 cubing.js / 本地兜底路径。

实测计时器页面（`index.html`）：

- 首次 3x3 打乱：约 2171 ms（包含 worker 建表），显示 21 步。
- 之后连续点 next：约 57–249 ms，长度 21 步。
- 切到 4x4：仍走现有 cubing.js 路径，约 4629 ms，长度 46 步。
- 从 4x4 切回 3x3：约 105 ms，长度 20 步（表已缓存）。

cubing.js 的事件 id 和 WCA 记法不完全一致，适配层已经处理：

| 项目 | 本模块 event | cubing.js id |
|---|---|---|
| Pyraminx | `pyra` | `pyram` |
| 3x3 盲拧 | `333bf` | `333bf`（随机朝向） |
| 3x3 多盲 | `333mbf` | `333mbf`（随机朝向） |
| 4x4 盲拧 | `444bf` | `444bf`（随机朝向） |
| 5x5 盲拧 | `555bf` | `555bf`（随机朝向） |

> 现有 `src/scramble.js` 使用 `state.pList` 里的 `pyraminx` 作为 cubing.js event id，而该构建需要 `pyram`；旧的 Pyraminx 打乱会因此落到本地短公式。M0 新管线没有这个问题，旧管线未改动。

## 目录

```
src/scramble/wca/
  events.js       事件注册表 + 17 个官方项目 + FTO 预留
  rules.js        4b3 规则与基础校验
  notation.js     记法解析 / 求逆 / 同面合并 / token 校验
  rng.js          crypto 随机源 + 测试用种子 PRNG
  protocol.js     主线程 <-> worker 协议
  providers.js    本地 provider 注册表
  legacy.js       cubing.js 兜底适配器
  worker.js       module worker 入口
  client.js       ScrambleService（请求、超时、取消、回退）
  index.js        对外 API
  puzzles/        M1 之后放各项目 solver
```

## 用法

```js
import { generateScramble, getScrambleCapabilities } from "./scramble/wca/index.js";

const caps = await getScrambleCapabilities();
console.log(caps.scramblers.find((s) => s.id === "444"));

const result = await generateScramble("333", { count: 1 });
console.log(result.scrambles, result.source); // M0: source === "legacy"
```

指定超时/取消：

```js
const controller = new AbortController();
const promise = generateScramble("333", {
    signal: controller.signal,
    timeoutMs: 8000,
});
controller.abort();
```

多盲去重：

```js
const result = await generateScrambleGroup("333mbf", 20);
// event.dedupe = true，client 会在 legacy 路径重试直到拿到 20 条不重复打乱
```

FTO 默认不可用：

```js
await generateScramble("fto");
// Error code: EVENT_UNAVAILABLE, details.availableFrom === "2027"
```

如果 2027 更新后需要临时打开：

```js
await generateScramble("fto", { allowReserved: true });
// 仍会尝试 legacy；cubing.js 不支持时会返回 ALL_SOURCES_FAILED
```

## Worker 协议

请求：

```js
{ protocol: 1, kind: "request", id: "req-1", type: "generate", payload: { event: "333", count: 1, options: {} } }
```

成功：

```js
{ protocol: 1, kind: "response", id: "req-1", ok: true, result: { scrambles: ["..."], meta: {} } }
```

失败：

```js
{ protocol: 1, kind: "response", id: "req-1", ok: false, error: { code: "NOT_IMPLEMENTED", message: "..." } }
```

进度：

```js
{ protocol: 1, kind: "event", id: "req-1", event: "progress", data: { phase: "init", percent: 42 } }
```

错误码见 `protocol.js`：`NOT_IMPLEMENTED`、`DELEGATE_LEGACY`、`EVENT_UNAVAILABLE`、`TIMEOUT`、`INVALID_SCRAMBLE` 等。

## M1：3x3 本地求解器

`puzzles/333/` 已接入：

- `cubie.js`：块级模型、动作、坐标、随机合法状态
- `tables.js`：移动表 + 4 张 raw 剪枝表
- `search.js`：Phase 1 / Phase 2 IDA*，多 Phase 1 解取最短
- `provider.js`：随机状态 → 求解 → 取逆 → 双向校验

`puzzles/index.js` 注册：

```js
import { registerProvider } from "../providers.js";
import { createThreeByThreeProvider } from "./333/provider.js";

export function registerBuiltinProviders() {
    registerProvider("333", createThreeByThreeProvider());
}
```

M1 的最终一轮实测数据（`tools/wca-m1-check.html`，非理论值，运行间会波动）：

- 12 个随机状态全部通过解/打乱双向校验；长度 `[21,22,22,22,22,21,19,21,22,21,22,22]`，平均 21.42，最大 22。
- 单次求解平均约 891 ms，最大约 1503 ms。
- 连续 5 条 333 打乱：长度 `[20,21,21,21,22]`，平均 21.00，最大 22；平均约 803 ms。
- 表构建：worker 内约 1065 ms，主线程约 962 ms；首次 333 请求约 1961 ms。

这比 min2phase 慢很多，M2 再做对称压缩、Huge prune、6 视图和 4-bit 表。

provider 契约：

```js
{
    init?({ event, onProgress }) { /* 建表 */ },
    async generate({ event, count, options, onProgress }) {
        return ["R U R' U'", "..."]; // 必须返回 count 条
    },
    meta: { algorithm: "kociemba-two-phase-raw" },
}
```

worker 会对返回值做结构校验、去重校验和 4b3 基础规则校验。

## 测试

纯逻辑测试（Node 18+）：

```bash
node --test tests/wca-m0.test.mjs
```

浏览器冒烟页（需要 HTTP 服务，worker 不能走 file://）：

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903
# M0 骨架检查： http://127.0.0.1:8903/tools/wca-m0-check.html
# M1 3x3 检查： http://127.0.0.1:8903/tools/wca-m1-check.html
```

也可以用 `python -m http.server 8903`，只要能从项目根目录提供静态文件即可。

## 已知限制

- 3x3 本地求解器是 raw 坐标版本，平均步数和耗时都高于 min2phase；极少数状态会返回 23 步左右。
- 3BLD / 3Multi 仍走 legacy 的随机朝向；本地 provider 不处理 `randomOrientation`。
- 2x2 / Pyraminx / Skewb / Clock / Square-1 / 大魔方仍依赖 cubing.js，离线时仍会失败。
- `rules.js` 只能验证记法结构；`minMoves`（2x2 ≥4、Pyraminx ≥6、Skewb ≥7、Square-1 ≥11）需要 solver 提供 `distance` 才能真正校验。
- 4x4 不接管；如果以后要换成随机状态求解器，需要单独立项并改 `events.js` 的 `local` 状态。

## 许可提醒

- TNoodle：GPLv3。
- min2phase：GPLv3 + MIT 双许可。
- cubing.js：以仓库 LICENSE 为准。

如果项目要闭源分发，接入 4x4/FTO 的第三方求解器前先确认许可证，或做 clean-room 实现。
```

## src/scramble/wca/puzzles/index.js

```js
// 本地 solver 注册入口
//
// M1 已接入 3x3；4x4 继续 delegated，FTO 等 2027 WCA 更新后再启用。

import { registerProvider } from "../providers.js";
import { createThreeByThreeProvider } from "./333/provider.js";

export function registerBuiltinProviders() {
    registerProvider("333", createThreeByThreeProvider());
}
```

## src/scramble/wca/puzzles/333/cubie.js

```js
// 3x3 块级模型（M1）
//
// 坐标与块顺序沿用 Kociemba/min2phase 的约定：
//   corners: URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB
//   edges:   UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR
//
// 这里只实现块级乘法和坐标编解码；移动表/剪枝表见 tables.js，
// 搜索见 search.js。

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_PERM = 40320;
export const N_MPERM = 24;
export const N_MOVE = 18;
export const N_MOVE2 = 10;

// phase 2 允许的 10 个动作对应的全量动作下标
export const PHASE2_MOVES = Object.freeze([0, 1, 2, 9, 10, 11, 4, 7, 13, 16]);

export const MOVE_NAMES = Object.freeze([
    "U", "U2", "U'",
    "R", "R2", "R'",
    "F", "F2", "F'",
    "D", "D2", "D'",
    "L", "L2", "L'",
    "B", "B2", "B'",
]);

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];

// Cnk[n][k]
const CNK = Array.from({ length: 12 }, () => new Array(13).fill(0));
for (let i = 0; i < 12; i++) {
    CNK[i][0] = 1;
    CNK[i][i] = 1;
    CNK[i][i + 1] = 0;
    for (let j = 1; j < i; j++) {
        CNK[i][j] = CNK[i - 1][j - 1] + CNK[i - 1][j];
    }
}

function bitCount(value) {
    let x = value;
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (x + (x >>> 4) + (x >>> 8)) & 0x0f;
}

function bitOdd(value) {
    let x = value;
    x ^= x >>> 1;
    x ^= x >>> 2;
    x ^= x >>> 4;
    x ^= x >>> 8;
    return x & 1;
}

// 8 元排列的 Lehmer 编解码。与 min2phase 的 cperm/eperm 常量保持一致。
export function set8Perm(arr, index) {
    let idx = index;
    let val = 0x76543210;
    for (let i = 0; i < 7; i++) {
        const p = FACT[7 - i];
        const v = Math.floor(idx / p);
        idx %= p;
        const shift = v << 2;
        arr[i] = (val >> shift) & 7;
        const mask = (1 << shift) - 1;
        val = (val & mask) + ((val >> 4) & ~mask);
    }
    arr[7] = val;
}

export function get8Perm(arr) {
    let idx = 0;
    let val = 0x76543210;
    for (let i = 0; i < 7; i++) {
        const shift = arr[i] << 2;
        idx = (8 - i) * idx + ((val >> shift) & 7);
        val -= 0x11111110 << shift;
    }
    return idx;
}

// 12 元排列解码，只用于初始化六个基本动作。
function set12Perm(arr, index) {
    let idx = index;
    arr[11] = 0;
    for (let i = 10; i >= 0; i--) {
        const base = 12 - i;
        arr[i] = idx % base;
        idx = Math.floor(idx / base);
        for (let j = i + 1; j < 12; j++) {
            if (arr[j] >= arr[i]) arr[j]++;
        }
    }
}

export class CubieCube {
    constructor() {
        this.cp = [0, 1, 2, 3, 4, 5, 6, 7];
        this.co = [0, 0, 0, 0, 0, 0, 0, 0];
        this.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        this.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }

    clone() {
        const copy = new CubieCube();
        copy.copyFrom(this);
        return copy;
    }

    copyFrom(other) {
        for (let i = 0; i < 8; i++) {
            this.cp[i] = other.cp[i];
            this.co[i] = other.co[i];
        }
        for (let i = 0; i < 12; i++) {
            this.ep[i] = other.ep[i];
            this.eo[i] = other.eo[i];
        }
    }

    init(cperm, twist, eperm, flip) {
        this.cp = [0, 1, 2, 3, 4, 5, 6, 7];
        this.co = [0, 0, 0, 0, 0, 0, 0, 0];
        this.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        this.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        set8Perm(this.cp, cperm);
        setTwist(this, twist);
        set12Perm(this.ep, eperm);
        setFlip(this, flip);
    }
}

// 六个基本动作的坐标常量（来自 Kociemba/min2phase 的标准定义）。
const BASE_MOVES = [
    [15120, 0, 119750400, 0],       // U
    [21021, 1494, 323403417, 0],    // R
    [8064, 1236, 29441808, 802],    // F
    [9, 0, 5880, 0],                // D
    [1230, 412, 2949660, 0],        // L
    [224, 137, 328552, 1160],       // B
];

let MOVE_CUBES = null;

export function getMoveCubes() {
    if (MOVE_CUBES) return MOVE_CUBES;

    const base = BASE_MOVES.map((def) => {
        const cube = new CubieCube();
        cube.init(def[0], def[1], def[2], def[3]);
        return cube;
    });

    const moves = new Array(N_MOVE);
    const scratch = new CubieCube();

    for (let face = 0; face < 6; face++) {
        moves[face * 3] = base[face].clone();
        multiply(moves[face * 3], base[face], scratch);
        moves[face * 3 + 1] = scratch.clone();
        multiply(moves[face * 3 + 1], base[face], scratch);
        moves[face * 3 + 2] = scratch.clone();
    }

    MOVE_CUBES = moves;
    return MOVE_CUBES;
}

// out = a * b
export function multiply(a, b, out) {
    for (let i = 0; i < 8; i++) {
        const p = b.cp[i];
        out.cp[i] = a.cp[p];
        out.co[i] = (a.co[p] + b.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
        const p = b.ep[i];
        out.ep[i] = a.ep[p];
        out.eo[i] = a.eo[p] ^ b.eo[i];
    }
    return out;
}

export function moveInto(cube, move, out) {
    return multiply(cube, getMoveCubes()[move], out);
}

export function applyMove(cube, move) {
    return moveInto(cube, move, new CubieCube());
}

export function applyMoves(cube, moves) {
    let current = cube.clone();
    let next = new CubieCube();
    for (let i = 0; i < moves.length; i++) {
        moveInto(current, moves[i], next);
        const tmp = current;
        current = next;
        next = tmp;
    }
    return current;
}

// 逆动作：U <-> U'，U2 <-> U2
export function invertMove(move) {
    const face = Math.floor(move / 3);
    const power = move % 3;
    return face * 3 + (power === 0 ? 2 : power === 2 ? 0 : 1);
}

export function invertMoves(moves) {
    const result = new Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
        result[i] = invertMove(moves[moves.length - 1 - i]);
    }
    return result;
}

// 合并相邻同面动作，返回等价且尽量短的动作序列。
export function simplifyMoves(moves) {
    const out = [];
    let pendingFace = -1;
    let pendingPower = 0;

    const flush = () => {
        if (pendingFace < 0) return;
        const power = pendingPower % 4;
        if (power !== 0) out.push(pendingFace * 3 + (power === 1 ? 0 : power === 2 ? 1 : 2));
        pendingFace = -1;
        pendingPower = 0;
    };

    for (let i = 0; i < moves.length; i++) {
        const move = moves[i];
        const face = Math.floor(move / 3);
        const power = (move % 3) + 1; // 1,2,3
        if (pendingFace === face) {
            pendingPower = (pendingPower + power) % 4;
            if (pendingPower === 0) {
                pendingFace = -1;
                pendingPower = 0;
            }
        } else {
            flush();
            pendingFace = face;
            pendingPower = power;
        }
    }
    flush();
    return out;
}

export function movesToString(moves) {
    return moves.map((move) => MOVE_NAMES[move]).join(" ");
}

export function stringToMoves(text) {
    const map = new Map(MOVE_NAMES.map((name, index) => [name, index]));
    return text.trim().split(/\s+/).filter(Boolean).map((token) => {
        const move = map.get(token);
        if (move === undefined) throw new Error(`未知动作: ${token}`);
        return move;
    });
}

export function getTwist(cube) {
    let idx = 0;
    for (let i = 0; i < 7; i++) {
        idx = idx * 3 + cube.co[i];
    }
    return idx;
}

export function setTwist(cube, index) {
    let idx = index;
    let sum = 0;
    for (let i = 6; i >= 0; i--) {
        const value = idx % 3;
        cube.co[i] = value;
        sum += value;
        idx = Math.floor(idx / 3);
    }
    cube.co[7] = (15 - sum) % 3;
}

export function getFlip(cube) {
    let idx = 0;
    for (let i = 0; i < 11; i++) {
        idx |= cube.eo[i] << i;
    }
    return idx;
}

export function setFlip(cube, index) {
    let idx = index;
    for (let i = 0; i < 11; i++) {
        cube.eo[i] = idx & 1;
        idx >>>= 1;
    }
    cube.eo[11] = bitOdd(index);
}

export function getSlice(cube) {
    let idx = 0;
    let r = 4;
    for (let i = 0; i < 12; i++) {
        if (cube.ep[i] >= 8) {
            idx += CNK[11 - i][r];
            r--;
        }
    }
    return idx;
}

export function setSlice(cube, index) {
    let idx = index;
    let r = 4;
    for (let i = 0; i < 12; i++) {
        if (idx >= CNK[11 - i][r]) {
            idx -= CNK[11 - i][r];
            r--;
            cube.ep[i] = 11 - r;
        } else {
            cube.ep[i] = i + r - 4;
        }
    }
}

export function getCPerm(cube) {
    return get8Perm(cube.cp);
}

export function setCPerm(cube, index) {
    set8Perm(cube.cp, index);
}

export function getEPerm(cube) {
    return get8Perm(cube.ep);
}

export function setEPerm(cube, index) {
    set8Perm(cube.ep, index);
    for (let i = 8; i < 12; i++) cube.ep[i] = i;
}

export function getMPerm(cube) {
    let mask = 1 << cube.ep[11];
    let idx = 0;
    for (let i = 10; i >= 8; i--) {
        const bit = 1 << cube.ep[i];
        idx += bitCount(mask & (bit - 1)) * FACT[11 - i];
        mask |= bit;
    }
    return idx;
}

export function setMPerm(cube, index) {
    let idx = index;
    cube.ep[11] = 8;
    for (let i = 10; i >= 8; i--) {
        const base = 12 - i;
        cube.ep[i] = (idx % base) + 8;
        idx = Math.floor(idx / base);
        for (let j = i + 1; j < 12; j++) {
            if (cube.ep[j] >= cube.ep[i]) cube.ep[j]++;
        }
    }
}

export function cubeCoords(cube) {
    return {
        twist: getTwist(cube),
        flip: getFlip(cube),
        slice: getSlice(cube),
        cperm: getCPerm(cube),
        eperm: getEPerm(cube),
        sperm: getMPerm(cube),
    };
}

export function isSolved(cube) {
    for (let i = 0; i < 8; i++) {
        if (cube.cp[i] !== i || cube.co[i] !== 0) return false;
    }
    for (let i = 0; i < 12; i++) {
        if (cube.ep[i] !== i || cube.eo[i] !== 0) return false;
    }
    return true;
}

export function cubesEqual(a, b) {
    for (let i = 0; i < 8; i++) {
        if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false;
    }
    for (let i = 0; i < 12; i++) {
        if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false;
    }
    return true;
}

export function permutationParity(arr) {
    let parity = 0;
    for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
            if (arr[i] > arr[j]) parity ^= 1;
        }
    }
    return parity;
}

// 随机合法状态：角/棱排列各随机，朝向和修正，奇偶性不一致时交换两个棱。
export function randomCube(intFn) {
    const int = intFn || ((max) => Math.floor(Math.random() * max));
    const cube = new CubieCube();

    for (let i = cube.cp.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [cube.cp[i], cube.cp[j]] = [cube.cp[j], cube.cp[i]];
    }
    for (let i = cube.ep.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [cube.ep[i], cube.ep[j]] = [cube.ep[j], cube.ep[i]];
    }

    let cornerSum = 0;
    for (let i = 0; i < 7; i++) {
        const value = int(3);
        cube.co[i] = value;
        cornerSum += value;
    }
    cube.co[7] = (3 - (cornerSum % 3)) % 3;

    let edgeSum = 0;
    for (let i = 0; i < 11; i++) {
        const value = int(2);
        cube.eo[i] = value;
        edgeSum += value;
    }
    cube.eo[11] = edgeSum & 1;

    if (permutationParity(cube.cp) !== permutationParity(cube.ep)) {
        [cube.ep[0], cube.ep[1]] = [cube.ep[1], cube.ep[0]];
    }

    return cube;
}
```

## src/scramble/wca/puzzles/333/tables.js

```js
// 3x3 移动表与剪枝表（M1）
//
// 用 raw 坐标，不做对称压缩：
//   twistMove  2187 x 18
//   flipMove   2048 x 18
//   sliceMove   495 x 18
//   cpermMove 40320 x 10
//   epermMove 40320 x 10
//   spermMove    24 x 10
//
// 剪枝表用 Uint8Array（1 byte/条目），总内存约 4 MB + 队列表约 4 MB。
// M1 优先保证正确性；后续可换成 min2phase 的对称压缩 + 4 bit 存储。

import {
    CubieCube,
    N_FLIP,
    N_MOVE,
    N_MOVE2,
    N_MPERM,
    N_PERM,
    N_SLICE,
    N_TWIST,
    PHASE2_MOVES,
    getCPerm,
    getEPerm,
    getFlip,
    getMPerm,
    getSlice,
    getTwist,
    moveInto,
    setCPerm,
    setEPerm,
    setFlip,
    setMPerm,
    setSlice,
    setTwist,
} from "./cubie.js";

const INF = 255;

let tablesPromise = null;

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function yieldEventLoop() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

function report(onProgress, table, percent) {
    if (typeof onProgress === "function") {
        onProgress({ phase: "tables", table, percent });
    }
}

function buildTwistMove() {
    const table = new Uint16Array(N_TWIST * N_MOVE);
    const cube = new CubieCube();
    const scratch = new CubieCube();
    for (let twist = 0; twist < N_TWIST; twist++) {
        setTwist(cube, twist);
        const base = twist * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, scratch);
            table[base + move] = getTwist(scratch);
        }
    }
    return table;
}

function buildFlipMove() {
    const table = new Uint16Array(N_FLIP * N_MOVE);
    const cube = new CubieCube();
    const scratch = new CubieCube();
    for (let flip = 0; flip < N_FLIP; flip++) {
        setFlip(cube, flip);
        const base = flip * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, scratch);
            table[base + move] = getFlip(scratch);
        }
    }
    return table;
}

function buildSliceMove() {
    const table = new Uint16Array(N_SLICE * N_MOVE);
    const cube = new CubieCube();
    const scratch = new CubieCube();
    for (let slice = 0; slice < N_SLICE; slice++) {
        setSlice(cube, slice);
        const base = slice * N_MOVE;
        for (let move = 0; move < N_MOVE; move++) {
            moveInto(cube, move, scratch);
            table[base + move] = getSlice(scratch);
        }
    }
    return table;
}

function buildCPermMove() {
    const table = new Uint16Array(N_PERM * N_MOVE2);
    const cube = new CubieCube();
    const scratch = new CubieCube();
    for (let perm = 0; perm < N_PERM; perm++) {
        setCPerm(cube, perm);
        const base = perm * N_MOVE2;
        for (let move = 0; move < N_MOVE2; move++) {
            moveInto(cube, PHASE2_MOVES[move], scratch);
            table[base + move] = getCPerm(scratch);
        }
    }
    return table;
}

function buildEPermMove() {
    const table = new Uint16Array(N_PERM * N_MOVE2);
    const cube = new CubieCube();
    const scratch = new CubieCube();
    for (let perm = 0; perm < N_PERM; perm++) {
        setEPerm(cube, perm);
        const base = perm * N_MOVE2;
        for (let move = 0; move < N_MOVE2; move++) {
            moveInto(cube, PHASE2_MOVES[move], scratch);
            table[base + move] = getEPerm(scratch);
        }
    }
    return table;
}

function buildMPermMove() {
    const table = new Uint8Array(N_MPERM * N_MOVE2);
    const cube = new CubieCube();
    const scratch = new CubieCube();
    for (let perm = 0; perm < N_MPERM; perm++) {
        setMPerm(cube, perm);
        const base = perm * N_MOVE2;
        for (let move = 0; move < N_MOVE2; move++) {
            moveInto(cube, PHASE2_MOVES[move], scratch);
            table[base + move] = getMPerm(scratch);
        }
    }
    return table;
}

function buildPrune(size, queue, neighbor, name) {
    const prune = new Uint8Array(size);
    prune.fill(INF);
    prune[0] = 0;

    let head = 0;
    let tail = 1;
    let done = 1;
    queue[0] = 0;

    while (head < tail) {
        const index = queue[head++];
        const depth = prune[index] + 1;
        neighbor(index, depth, (nextIndex) => {
            if (prune[nextIndex] !== INF) return;
            prune[nextIndex] = depth;
            queue[tail++] = nextIndex;
            done++;
        });
    }

    if (done !== size) {
        throw new Error(`${name} 剪枝表未覆盖全部状态: ${done}/${size}`);
    }
    return prune;
}

function buildTwistSlicePrune(twistMove, sliceMove, queue) {
    const size = N_TWIST * N_SLICE;
    return buildPrune(
        size,
        queue,
        (index, depth, visit) => {
            const twist = Math.floor(index / N_SLICE);
            const slice = index - twist * N_SLICE;
            const twistBase = twist * N_MOVE;
            const sliceBase = slice * N_MOVE;
            for (let move = 0; move < N_MOVE; move++) {
                visit(twistMove[twistBase + move] * N_SLICE + sliceMove[sliceBase + move]);
            }
        },
        "twist x slice"
    );
}

function buildFlipSlicePrune(flipMove, sliceMove, queue) {
    const size = N_FLIP * N_SLICE;
    return buildPrune(
        size,
        queue,
        (index, depth, visit) => {
            const flip = Math.floor(index / N_SLICE);
            const slice = index - flip * N_SLICE;
            const flipBase = flip * N_MOVE;
            const sliceBase = slice * N_MOVE;
            for (let move = 0; move < N_MOVE; move++) {
                visit(flipMove[flipBase + move] * N_SLICE + sliceMove[sliceBase + move]);
            }
        },
        "flip x slice"
    );
}

function buildCPermSpermPrune(cpermMove, spermMove, queue) {
    const size = N_PERM * N_MPERM;
    return buildPrune(
        size,
        queue,
        (index, depth, visit) => {
            const cperm = Math.floor(index / N_MPERM);
            const sperm = index - cperm * N_MPERM;
            const cpermBase = cperm * N_MOVE2;
            const spermBase = sperm * N_MOVE2;
            for (let move = 0; move < N_MOVE2; move++) {
                visit(cpermMove[cpermBase + move] * N_MPERM + spermMove[spermBase + move]);
            }
        },
        "cperm x sperm"
    );
}

function buildEPermSpermPrune(epermMove, spermMove, queue) {
    const size = N_PERM * N_MPERM;
    return buildPrune(
        size,
        queue,
        (index, depth, visit) => {
            const eperm = Math.floor(index / N_MPERM);
            const sperm = index - eperm * N_MPERM;
            const epermBase = eperm * N_MOVE2;
            const spermBase = sperm * N_MOVE2;
            for (let move = 0; move < N_MOVE2; move++) {
                visit(epermMove[epermBase + move] * N_MPERM + spermMove[spermBase + move]);
            }
        },
        "eperm x sperm"
    );
}

async function buildTables(onProgress) {
    const startedAt = now();
    const maxQueue = Math.max(N_TWIST * N_SLICE, N_FLIP * N_SLICE, N_PERM * N_MPERM);
    const queue = new Int32Array(maxQueue);

    report(onProgress, "twistMove", 0);
    const twistMove = buildTwistMove();
    report(onProgress, "twistMove", 100);

    report(onProgress, "flipMove", 0);
    const flipMove = buildFlipMove();
    report(onProgress, "flipMove", 100);

    report(onProgress, "sliceMove", 0);
    const sliceMove = buildSliceMove();
    report(onProgress, "sliceMove", 100);

    report(onProgress, "cpermMove", 0);
    const cpermMove = buildCPermMove();
    report(onProgress, "cpermMove", 100);

    report(onProgress, "epermMove", 0);
    const epermMove = buildEPermMove();
    report(onProgress, "epermMove", 100);

    report(onProgress, "spermMove", 0);
    const spermMove = buildMPermMove();
    report(onProgress, "spermMove", 100);

    await yieldEventLoop();

    report(onProgress, "twistSlice", 0);
    const twistSlice = buildTwistSlicePrune(twistMove, sliceMove, queue);
    report(onProgress, "twistSlice", 100);

    await yieldEventLoop();

    report(onProgress, "flipSlice", 0);
    const flipSlice = buildFlipSlicePrune(flipMove, sliceMove, queue);
    report(onProgress, "flipSlice", 100);

    await yieldEventLoop();

    report(onProgress, "cpermSperm", 0);
    const cpermSperm = buildCPermSpermPrune(cpermMove, spermMove, queue);
    report(onProgress, "cpermSperm", 100);

    await yieldEventLoop();

    report(onProgress, "epermSperm", 0);
    const epermSperm = buildEPermSpermPrune(epermMove, spermMove, queue);
    report(onProgress, "epermSperm", 100);

    report(onProgress, "done", 100);

    return {
        twistMove,
        flipMove,
        sliceMove,
        cpermMove,
        epermMove,
        spermMove,
        twistSlice,
        flipSlice,
        cpermSperm,
        epermSperm,
        buildMs: now() - startedAt,
    };
}

export function getTables(onProgress) {
    if (!tablesPromise) {
        tablesPromise = buildTables(onProgress).catch((error) => {
            tablesPromise = null;
            throw error;
        });
    }
    return tablesPromise;
}

export function resetTables() {
    tablesPromise = null;
}
```

## src/scramble/wca/puzzles/333/search.js

```js
// 3x3 二阶段 IDA* 搜索（M1）
//
// 先枚举 phase 1 解（进入 G1），再对每个解求 phase 2 的最短归位；
// 取总长最短。M1 不做 min2phase 的 6 视图/对称压缩，先保证正确与可读。

import {
    CubieCube,
    PHASE2_MOVES,
    applyMoves,
    cubeCoords,
    cubesEqual,
    isSolved,
    simplifyMoves,
} from "./cubie.js";

function now() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function h1(twist, flip, slice, tables) {
    const a = tables.twistSlice[twist * 495 + slice];
    const b = tables.flipSlice[flip * 495 + slice];
    return a > b ? a : b;
}

function h2(cperm, eperm, sperm, tables) {
    const a = tables.cpermSperm[cperm * 24 + sperm];
    const b = tables.epermSperm[eperm * 24 + sperm];
    return a > b ? a : b;
}

// 同面连转 / 同轴顺序冗余过滤。face 顺序：U=0,R=1,F=2,D=3,L=4,B=5。
function redundant(lastMove, move) {
    if (lastMove < 0) return false;
    const lastFace = Math.floor(lastMove / 3);
    const face = Math.floor(move / 3);
    if (face === lastFace) return true;
    if (face % 3 === lastFace % 3 && lastFace >= face) return true;
    return false;
}

function findPhase1(start, targetDepth, tables, maxSolutions, ctx) {
    const solutions = [];
    const path = new Array(targetDepth);

    const dfs = (twist, flip, slice, depth, lastMove) => {
        if (ctx.aborted) return;
        if (ctx.nodes++ > ctx.limit) {
            ctx.aborted = true;
            return;
        }
        if ((ctx.nodes & 8191) === 0 && now() > ctx.deadline) {
            ctx.aborted = true;
            return;
        }

        const heuristic = h1(twist, flip, slice, tables);
        if (depth + heuristic > targetDepth) return;

        if (twist === 0 && flip === 0 && slice === 0) {
            if (depth === targetDepth) solutions.push(path.slice(0, depth));
            return;
        }
        if (depth === targetDepth) return;

        for (let move = 0; move < 18; move++) {
            if (redundant(lastMove, move)) continue;
            const nextTwist = tables.twistMove[twist * 18 + move];
            const nextFlip = tables.flipMove[flip * 18 + move];
            const nextSlice = tables.sliceMove[slice * 18 + move];
            if (depth + 1 + h1(nextTwist, nextFlip, nextSlice, tables) > targetDepth) continue;

            path[depth] = move;
            dfs(nextTwist, nextFlip, nextSlice, depth + 1, move);
            if (ctx.aborted || solutions.length >= maxSolutions) return;
        }
    };

    dfs(start.twist, start.flip, start.slice, 0, -1);
    return solutions;
}

function solvePhase2(coords, tables, maxDepth, ctx) {
    const startHeuristic = h2(coords.cperm, coords.eperm, coords.sperm, tables);
    if (startHeuristic > maxDepth) return null;

    for (let bound = startHeuristic; bound <= maxDepth; bound++) {
        const path = new Array(bound);
        let foundLength = -1;

        const dfs = (cperm, eperm, sperm, depth, lastMove) => {
            if (ctx.aborted) return false;
            if (ctx.nodes++ > ctx.limit) {
                ctx.aborted = true;
                return false;
            }
            if ((ctx.nodes & 8191) === 0 && now() > ctx.deadline) {
                ctx.aborted = true;
                return false;
            }

            const heuristic = h2(cperm, eperm, sperm, tables);
            if (depth + heuristic > bound) return false;
            if (cperm === 0 && eperm === 0 && sperm === 0) {
                foundLength = depth;
                return true;
            }
            if (depth === bound) return false;

            for (let move = 0; move < 10; move++) {
                const fullMove = PHASE2_MOVES[move];
                if (redundant(lastMove, fullMove)) continue;

                const nextCperm = tables.cpermMove[cperm * 10 + move];
                const nextEperm = tables.epermMove[eperm * 10 + move];
                const nextSperm = tables.spermMove[sperm * 10 + move];
                if (depth + 1 + h2(nextCperm, nextEperm, nextSperm, tables) > bound) continue;

                path[depth] = fullMove;
                if (dfs(nextCperm, nextEperm, nextSperm, depth + 1, fullMove)) return true;
                if (ctx.aborted) return false;
            }
            return false;
        };

        if (dfs(coords.cperm, coords.eperm, coords.sperm, 0, -1)) {
            return path.slice(0, foundLength);
        }
        if (ctx.aborted) return null;
    }

    return null;
}

export function solveCube(startCube, tables, options = {}) {
    const maxTotal = options.maxTotal === undefined ? 21 : options.maxTotal;
    const maxPhase1Depth = options.maxPhase1Depth === undefined ? 13 : options.maxPhase1Depth;
    const maxPhase1Solutions = options.maxPhase1Solutions === undefined ? 64 : options.maxPhase1Solutions;
    const nodeLimit = options.nodeLimit === undefined ? 6000000 : options.nodeLimit;
    const timeLimitMs = options.timeLimitMs === undefined ? 1200 : options.timeLimitMs;

    if (isSolved(startCube)) {
        return { moves: [], total: 0, phase1Length: 0, phase2Length: 0, nodes: 0 };
    }

    const ctx = {
        nodes: 0,
        limit: nodeLimit,
        deadline: timeLimitMs > 0 ? now() + timeLimitMs : Infinity,
        aborted: false,
    };
    const start = cubeCoords(startCube);
    let bestMoves = null;
    let bestTotal = Infinity;
    let bestPhase1 = 0;
    let bestPhase2 = 0;

    const firstDepth = h1(start.twist, start.flip, start.slice, tables);
    for (let depth1 = firstDepth; depth1 <= maxPhase1Depth; depth1++) {
        if (depth1 >= bestTotal) break;

        const solutions = findPhase1(start, depth1, tables, maxPhase1Solutions, ctx);
        for (const phase1 of solutions) {
            if (ctx.aborted) break;

            const after = applyMoves(startCube, phase1);
            const coords = cubeCoords(after);
            if (coords.twist !== 0 || coords.flip !== 0 || coords.slice !== 0) continue;

            const phase2Lower = h2(coords.cperm, coords.eperm, coords.sperm, tables);
            if (depth1 + phase2Lower >= bestTotal) continue;

            // maxTotal 是“目标长度”，不是硬上限：先按目标搜，找不到再接受
            // 稍长的总解，避免随机状态直接失败。
            const maxPhase2 = Math.min(18, Math.max(0, maxTotal + 6 - depth1));
            if (phase2Lower > maxPhase2) continue;

            const phase2 = solvePhase2(coords, tables, maxPhase2, ctx);
            if (!phase2) continue;

            const combined = simplifyMoves(phase1.concat(phase2));
            if (combined.length < bestTotal) {
                bestTotal = combined.length;
                bestMoves = combined;
                bestPhase1 = phase1.length;
                bestPhase2 = phase2.length;
            }

            // 已经达到目标长度，不必再枚举更长的 phase 1
            if (bestTotal <= maxTotal) {
                return {
                    moves: bestMoves,
                    total: bestTotal,
                    phase1Length: bestPhase1,
                    phase2Length: bestPhase2,
                    nodes: ctx.nodes,
                };
            }
        }

        if (ctx.aborted) break;
    }

    return bestMoves
        ? {
            moves: bestMoves,
            total: bestTotal,
            phase1Length: bestPhase1,
            phase2Length: bestPhase2,
            nodes: ctx.nodes,
        }
        : null;
}

export function verifySolution(cube, moves) {
    return isSolved(applyMoves(cube, moves));
}

export function verifyScramble(cube, scrambleMoves) {
    return cubesEqual(applyMoves(new CubieCube(), scrambleMoves), cube);
}
```

## src/scramble/wca/puzzles/333/provider.js

```js
// 3x3 本地 provider（M1）
//
// 生成流程：随机合法状态 -> 二阶段求解 -> 取逆得到打乱 -> 双向校验。
// 盲拧项目需要随机朝向，M1 暂不在这里处理（交给 legacy 的 oriented scramble），
// 因此收到 randomOrientation 事件时返回 DELEGATE_LEGACY。

import { createCodedError, ERROR_CODES } from "../../protocol.js";
import { randomInt } from "../../rng.js";
import {
    invertMoves,
    isSolved,
    movesToString,
    randomCube,
    simplifyMoves,
} from "./cubie.js";
import { getTables } from "./tables.js";
import { solveCube, verifyScramble, verifySolution } from "./search.js";

const TARGET_TOTAL = 21;
const MAX_ATTEMPTS = 16;
const DEFAULT_TIME_LIMIT_MS = 1200;

export function createThreeByThreeProvider() {
    let ready = null;

    const meta = {
        algorithm: "kociemba-two-phase-raw",
        targetTotal: TARGET_TOTAL,
        tableBuildMs: null,
        minLength: null,
        maxLength: null,
        avgLength: null,
        retries: 0,
    };

    async function ensureTables(onProgress) {
        if (!ready) {
            ready = getTables(onProgress);
        }
        return ready;
    }

    const provider = {
        meta,

        async init({ onProgress } = {}) {
            const tables = await ensureTables(onProgress);
            meta.tableBuildMs = tables.buildMs;
            return meta;
        },

        async generate({ event, count, options, onProgress }) {
            if (event && event.randomOrientation) {
                // 3BLD/3Multi 需要随机朝向；M1 先复用 cubing.js oriented scramble。
                throw createCodedError(
                    ERROR_CODES.DELEGATE_LEGACY,
                    `${event.id} 需要随机朝向，M1 交给 legacy`
                );
            }

            const tables = await ensureTables(onProgress);
            const maxTotal = options && options.maxTotal ? options.maxTotal : TARGET_TOTAL;
            const timeLimitMs = options && options.timeLimitMs ? options.timeLimitMs : DEFAULT_TIME_LIMIT_MS;
            const scrambles = [];
            let minLength = Infinity;
            let maxLength = 0;
            let totalLength = 0;
            let retries = 0;

            for (let i = 0; i < count; i++) {
                let text = null;

                for (let attempt = 0; attempt < MAX_ATTEMPTS && !text; attempt++) {
                    const cube = randomCube(randomInt);
                    if (isSolved(cube)) {
                        retries++;
                        continue;
                    }

                    const solution = solveCube(cube, tables, {
                        maxTotal,
                        maxPhase1Depth: 13,
                        maxPhase1Solutions: 64,
                        nodeLimit: 8000000,
                        timeLimitMs,
                    });

                    if (!solution || !solution.moves.length) {
                        retries++;
                        continue;
                    }

                    if (!verifySolution(cube, solution.moves)) {
                        throw createCodedError(
                            ERROR_CODES.INTERNAL,
                            "3x3 求解结果未回到复原态"
                        );
                    }

                    const scrambleMoves = simplifyMoves(invertMoves(solution.moves));
                    if (scrambleMoves.length < 2) {
                        retries++;
                        continue;
                    }

                    // 独立检查：把打乱作用到复原态，应得到同一个随机状态。
                    if (!verifyScramble(cube, scrambleMoves)) {
                        throw createCodedError(
                            ERROR_CODES.INTERNAL,
                            "3x3 打乱与随机状态不一致"
                        );
                    }

                    text = movesToString(scrambleMoves);
                    minLength = Math.min(minLength, scrambleMoves.length);
                    maxLength = Math.max(maxLength, scrambleMoves.length);
                    totalLength += scrambleMoves.length;
                }

                if (!text) {
                    throw createCodedError(
                        ERROR_CODES.INTERNAL,
                        `3x3 在 ${MAX_ATTEMPTS} 次尝试内没有生成合法打乱`
                    );
                }

                scrambles.push(text);
                if (typeof onProgress === "function") {
                    onProgress({ phase: "solve", current: i + 1, total: count });
                }
            }

            meta.tableBuildMs = tables.buildMs;
            meta.minLength = Number.isFinite(minLength) ? minLength : 0;
            meta.maxLength = maxLength;
            meta.avgLength = count ? totalLength / count : 0;
            meta.retries = retries;

            return scrambles;
        },
    };

    return provider;
}
```

## src/scramble/wca/puzzles/333/README.md

```markdown
# 3x3 本地二阶段求解器（M1）

## 文件

| 文件 | 作用 |
|---|---|
| `cubie.js` | 块级模型、六个基本动作、坐标编解码、随机合法状态 |
| `tables.js` | 移动表 + 4 张剪枝表（BFS 距离） |
| `search.js` | Phase 1 / Phase 2 IDA*，多 Phase 1 解取总长最短 |
| `provider.js` | 随机状态 → 求解 → 取逆 → 双向校验 → WCA 记法 |

## 算法

1. 生成随机合法状态：角/棱排列随机，朝向和修正，奇偶性不一致时交换两个棱。
2. Phase 1：用 18 个动作把 `twist / flip / slice` 同时降到 0，进入 G1。
3. Phase 2：用 10 个 G1 动作把 `cperm / eperm / sperm` 归位。
4. 对多条 Phase 1 解分别求 Phase 2，取总长最短。
5. 打乱 = 解的逆；生成后做两次校验：
   - 解作用在随机状态上必须复原；
   - 打乱的逆作用在复原态上必须等于随机状态。

## 表

| 表 | 条目数 | 类型 |
|---|---:|---|
| `twistMove` | 2187 × 18 | Uint16 |
| `flipMove` | 2048 × 18 | Uint16 |
| `sliceMove` | 495 × 18 | Uint16 |
| `cpermMove` | 40320 × 10 | Uint16 |
| `epermMove` | 40320 × 10 | Uint16 |
| `spermMove` | 24 × 10 | Uint8 |
| `twistSlice` | 2187 × 495 | Uint8 |
| `flipSlice` | 2048 × 495 | Uint8 |
| `cpermSperm` | 40320 × 24 | Uint8 |
| `epermSperm` | 40320 × 24 | Uint8 |

M1 使用 raw 坐标，没有对称压缩，也没有 4-bit 打包。表构建约 1.3 秒（worker 内实测），总内存约 10 MB。

## 实测结果

以下数据来自 `tools/wca-m1-check.html` 的最终一轮浏览器实测，不是理论值（每次运行会有波动）：

- 12 个随机状态：全部通过解/打乱双向校验；长度 `[21,22,22,22,22,21,19,21,22,21,22,22]`，平均 21.42，最大 22；单次求解平均约 891 ms，最大约 1503 ms。
- 连续 5 条 333 打乱：长度 `[20,21,21,21,22]`，平均 21.00，最大 22；平均约 803 ms，最大约 1256 ms。
- 表构建：浏览器主线程约 962 ms；worker 内约 1065 ms。
- 首次 333 请求（含 worker 建表）：约 1961 ms。

这些数字明显不如 min2phase（约 0.8 ms、平均 20.6 步）。M1 的目标是“本地、可验证、能接入”，M2 再做对称压缩、Huge prune、6 视图和更激进的剪枝。

## 计时器接入

`src/scramble.js` 已把 3x3 路由到本地 worker；4x4 仍走现有实现。实测：

- 首次 3x3（含建表）：约 2171 ms。
- 后续 next（预取命中）：约 57–249 ms。
- 切到 4x4 再切回 3x3：约 105 ms（表已缓存）。

## 限制

- 3BLD / 3Multi 需要随机朝向，M1 仍交给 legacy 的 oriented scramble；provider 收到 `randomOrientation` 会抛 `DELEGATE_LEGACY`。
- Phase 1 只用 `twist×slice` / `flip×slice` 两张 raw 表，启发式弱于 min2phase 的三表 max。
- 没有使用 3 个 G1 轴 × 正反向的 6 视图。
- 没有使用 pre-move / 对称类压缩 / 4-bit 剪枝表。
- 求解有时间预算，极少数状态会在预算内返回稍长解（目前实测最大 23 步）。

## 测试

```powershell
# 浏览器完整检查
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903
# 打开 http://127.0.0.1:8903/tools/wca-m1-check.html
```
```

## tests/wca-m0.test.mjs

```js
import test from "node:test";
import assert from "node:assert/strict";

import {
    EVENTS,
    LOCAL_STATUS,
    RULES_VERSION,
    assertRegistry,
    getEvent,
    getScrambler,
    listOfficialEvents,
    listScramblers,
    normalizeEventId,
} from "../src/scramble/wca/events.js";
import { getRule, validateScramble, assertScramble } from "../src/scramble/wca/rules.js";
import {
    invertAlg,
    simplifyFaceAlg,
    tokenize,
    validateAlg,
    validateToken,
} from "../src/scramble/wca/notation.js";
import { createSeededRng, randomInt, shuffleInPlace } from "../src/scramble/wca/rng.js";
import {
    ERROR_CODES,
    PROTOCOL_VERSION,
    createError,
    createEvent,
    createRequest,
    createResponse,
    isEvent,
    isRequest,
    isResponse,
} from "../src/scramble/wca/protocol.js";
import {
    clearProviders,
    getProvider,
    listProviders,
    registerProvider,
    unregisterProvider,
} from "../src/scramble/wca/providers.js";

test("事件注册表结构完整", () => {
    assert.equal(assertRegistry(), true);
    assert.equal(RULES_VERSION, "2026-04-01");
    assert.equal(listOfficialEvents().length, 17);
    assert.equal(listScramblers().length, 12);
});

test("17 个官方项目齐全，FTO 为预留", () => {
    const officialIds = listOfficialEvents().map((event) => event.id).sort();
    assert.deepEqual(officialIds, [
        "222",
        "333",
        "333bf",
        "333fm",
        "333mbf",
        "333oh",
        "444",
        "444bf",
        "555",
        "555bf",
        "666",
        "777",
        "clock",
        "minx",
        "pyra",
        "skewb",
        "sq1",
    ]);

    const fto = getEvent("fto");
    assert.equal(fto.official, false);
    assert.equal(fto.availableFrom, "2027");
    assert.equal(getScrambler("fto").local, LOCAL_STATUS.RESERVED);
});

test("4x4 在 M0 明确委托给现有实现", () => {
    const event = getEvent("444");
    assert.equal(event.legacyEventId, "444");
    assert.equal(getScrambler(event).local, LOCAL_STATUS.DELEGATED);
    assert.equal(getScrambler(event).local, "delegated");
});

test("legacy event id 映射到 cubing.js 的实际 id", () => {
    assert.equal(getEvent("pyra").legacyEventId, "pyram");
    assert.equal(getEvent("333bf").legacyEventId, "333bf");
    assert.equal(getEvent("333mbf").legacyEventId, "333mbf");
    assert.equal(getEvent("444bf").legacyEventId, "444bf");
    assert.equal(getEvent("555bf").legacyEventId, "555bf");
});

test("别名与中文名可以解析", () => {
    assert.equal(normalizeEventId("3x3"), "333");
    assert.equal(normalizeEventId("4x4"), "444");
    assert.equal(normalizeEventId("megaminx"), "minx");
    assert.equal(normalizeEventId("square-1"), "sq1");
    assert.equal(normalizeEventId("pyram"), "pyra");
    assert.equal(normalizeEventId("三阶"), "333");
    assert.equal(getEvent("五魔").id, "minx");
    assert.equal(getEvent("2x2x2").id, "222");
});

test("WCA 4b3 最小步数写入规则表", () => {
    assert.equal(getRule("222").minMoves, 4);
    assert.equal(getRule("pyra").minMoves, 6);
    assert.equal(getRule("skewb").minMoves, 7);
    assert.equal(getRule("sq1").minMoves, 11);
    assert.equal(getRule("sq1").requireSlash, true);
    assert.equal(getRule("555").randomMoves, true);
    assert.equal(getRule("minx").randomMoves, true);
    assert.equal(getRule("333bf").randomOrientation, true);
    assert.equal(getRule("333mbf").dedupe, true);
    assert.equal(getRule("333").minMoves, 2);
    assert.equal(getRule("444").randomMoves, false);
});

test("记法求逆：3x3", () => {
    assert.equal(invertAlg("R U R' U'", "333"), "U R U' R'");
    assert.equal(invertAlg("R2 U' F", "333"), "F' U R2");
    assert.equal(invertAlg("Rw 3Uw' x", "444"), "x' 3Uw Rw'");
});

test("同面合并", () => {
    assert.equal(simplifyFaceAlg("R R"), "R2");
    assert.equal(simplifyFaceAlg("R R R"), "R'");
    assert.equal(simplifyFaceAlg("R2 R2"), "");
    assert.equal(simplifyFaceAlg("R R' U U U U"), "");
    assert.equal(simplifyFaceAlg("R U R'"), "R U R'");
});

test("记法求逆：Clock / Square-1 / Megaminx", () => {
    assert.equal(invertAlg("UR5+ DR1- y2", "clock"), "y2 DR1+ UR5-");
    assert.equal(invertAlg("(1,0) / (0,-3)", "sq1"), "(0,3) / (-1,0)");
    assert.equal(invertAlg("(0, -1) / (-3, 0)", "sq1"), "(3,0) / (0,1)");
    assert.equal(invertAlg("R++ U'", "minx"), "U R--");
});

test("Square-1 括号内空格会被规范化", () => {
    assert.deepEqual(tokenize("(0, -1) / (-3, 0)"), ["(0,-1)", "/", "(-3,0)"]);
});

test("token 校验按项目分派", () => {
    assert.equal(validateToken("R2'", "333").ok, true);
    assert.equal(validateToken("F2", "222").ok, true);
    assert.equal(validateToken("Rw", "444").ok, true);
    assert.equal(validateToken("3Rw'", "555").ok, true);
    assert.equal(validateToken("u'", "pyra").ok, true);
    assert.equal(validateToken("U'", "skewb").ok, true);
    assert.equal(validateToken("BR'", "fto").ok, true);
    assert.equal(validateToken("/", "sq1").ok, true);
    assert.equal(validateToken("(1,0)", "sq1").ok, true);
    assert.equal(validateToken("(0, -1)", "sq1").ok, true);
    assert.equal(validateToken("UR5+", "clock").ok, true);
    assert.equal(validateToken("y2", "clock").ok, true);
    assert.equal(validateToken("R++", "minx").ok, true);
    assert.equal(validateToken("X", "333").ok, false);
    assert.equal(validateToken("R U", "sq1").ok, false);
});

test("3x3 结构校验与 distance 校验", () => {
    const ok = validateScramble("333", "R U R' U'");
    assert.equal(ok.ok, true);
    assert.equal(ok.meta.moveCount, 4);
    assert.equal(ok.warnings.length, 0);

    const tooShort = validateScramble("333", "R U", { distance: 1 });
    assert.equal(tooShort.ok, false);
    assert.equal(tooShort.errors[0].code, "TOO_SHORT");

    const enough = validateScramble("333", "R U", { distance: 2 });
    assert.equal(enough.ok, true);
});

test("2x2 / Pyraminx / Skewb 的 minMoves 在缺少 distance 时只给警告", () => {
    for (const eventId of ["222", "pyra", "skewb"]) {
        const result = validateScramble(eventId, "R U");
        assert.equal(result.ok, true);
        assert.ok(result.warnings.some((warning) => warning.code === "MIN_MOVES_NOT_VERIFIED"));
    }
});

test("Square-1 必须有 /", () => {
    const missing = validateScramble("sq1", "(1,0) (0,-3)");
    assert.equal(missing.ok, false);
    assert.ok(missing.errors.some((error) => error.code === "MISSING_SLASH"));

    const ok = validateScramble("sq1", "(1,0) / (0,-3)");
    assert.equal(ok.ok, true);
});

test("盲拧随机朝向与随机转动只做标记", () => {
    const bld = validateScramble("333bf", "R U");
    assert.ok(bld.warnings.some((warning) => warning.code === "ORIENTATION_NOT_VERIFIED"));

    const big = validateScramble("555", "R U");
    assert.ok(big.warnings.some((warning) => warning.code === "RANDOM_MOVE_SCRAMBLE"));
});

test("空打乱与未知项目", () => {
    assert.equal(validateAlg("", "333").ok, false);
    assert.equal(validateAlg("", "333").errors[0].code, "EMPTY");

    const unknown = validateScramble("nope", "R U");
    assert.equal(unknown.ok, false);
    assert.equal(unknown.errors[0].code, "UNKNOWN_EVENT");
});

test("assertScramble 失败时抛 INVALID_SCRAMBLE", () => {
    assert.throws(
        () => assertScramble("sq1", "(1,0) (0,-3)"),
        (error) => error.code === "INVALID_SCRAMBLE" && error.details.errors.length > 0
    );
});

test("随机源：范围、边界与种子复现", () => {
    assert.equal(randomInt(1), 0);
    for (let i = 0; i < 200; i++) {
        const value = randomInt(10);
        assert.ok(value >= 0 && value < 10);
    }
    assert.throws(() => randomInt(0), /正整数/);
    assert.throws(() => randomInt(0x100000001), /2\^32/);

    const a = createSeededRng(12345);
    const b = createSeededRng(12345);
    for (let i = 0; i < 20; i++) {
        assert.equal(a.nextUint32(), b.nextUint32());
    }

    const rng = createSeededRng(7);
    for (let i = 0; i < 200; i++) {
        const value = rng.nextInt(6);
        assert.ok(value >= 0 && value < 6);
    }
});

test("shuffleInPlace 不丢元素", () => {
    const list = [1, 2, 3, 4, 5];
    shuffleInPlace(list, () => 0);
    assert.deepEqual([...list].sort((x, y) => x - y), [1, 2, 3, 4, 5]);
});

test("协议消息形状", () => {
    const request = createRequest("generate", { event: "333" }, "r1");
    assert.equal(request.protocol, PROTOCOL_VERSION);
    assert.equal(request.kind, "request");
    assert.equal(request.id, "r1");
    assert.equal(isRequest(request), true);
    assert.equal(isResponse(request), false);

    const response = createResponse("r1", { scrambles: ["R U"] });
    assert.equal(isResponse(response), true);
    assert.equal(response.ok, true);

    const error = createError("r1", ERROR_CODES.INTERNAL, "boom", { a: 1 });
    assert.equal(error.ok, false);
    assert.equal(error.error.code, "INTERNAL");
    assert.deepEqual(error.error.details, { a: 1 });

    const progress = createEvent("r1", "progress", { percent: 50 });
    assert.equal(isEvent(progress), true);
    assert.equal(progress.data.percent, 50);

    assert.notEqual(createRequest("ping").id, createRequest("ping").id);
});

test("provider 注册表", () => {
    clearProviders();
    const provider = { generate: async () => ["R U"] };
    registerProvider("test", provider);
    assert.equal(getProvider("test"), provider);
    assert.deepEqual(listProviders(), ["test"]);
    assert.equal(unregisterProvider("test"), true);
    assert.equal(getProvider("test"), null);
    clearProviders();
    assert.throws(() => registerProvider("bad", {}), /generate/);
});
```

## tests/wca-m1-333.test.mjs

```js
import test from "node:test";
import assert from "node:assert/strict";

import {
    CubieCube,
    applyMoves,
    cubeCoords,
    invertMoves,
    isSolved,
    randomCube,
    simplifyMoves,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { solveCube, verifyScramble, verifySolution } from "../src/scramble/wca/puzzles/333/search.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";

test("3x3 基本动作：sexy x6、U x4、逆序列", () => {
    const identity = new CubieCube();

    let sexy = identity;
    const sexyMoves = stringToMoves("R U R' U'");
    for (let i = 0; i < 6; i++) sexy = applyMoves(sexy, sexyMoves);
    assert.equal(isSolved(sexy), true);

    let u4 = identity;
    for (let i = 0; i < 4; i++) u4 = applyMoves(u4, stringToMoves("U"));
    assert.equal(isSolved(u4), true);

    const moves = stringToMoves("R U2 F' L D B2");
    const scrambled = applyMoves(identity, moves);
    assert.equal(isSolved(applyMoves(scrambled, invertMoves(moves))), true);
});

test("3x3 坐标：复原态全零", () => {
    const coords = cubeCoords(new CubieCube());
    assert.deepEqual(coords, {
        twist: 0,
        flip: 0,
        slice: 0,
        cperm: 0,
        eperm: 0,
        sperm: 0,
    });
});

test("3x3 表构建 + 随机状态求解与打乱校验", async () => {
    const tables = await getTables();
    assert.ok(tables.buildMs > 0);
    assert.ok(tables.twistSlice.length === 2187 * 495);
    assert.ok(tables.flipSlice.length === 2048 * 495);
    assert.ok(tables.cpermSperm.length === 40320 * 24);
    assert.ok(tables.epermSperm.length === 40320 * 24);

    const rng = createSeededRng(20261120);
    for (let i = 0; i < 3; i++) {
        const cube = randomCube((max) => rng.nextInt(max));
        const solution = solveCube(cube, tables, {
            maxTotal: 21,
            maxPhase1Depth: 13,
            maxPhase1Solutions: 64,
            nodeLimit: 8000000,
            timeLimitMs: 5000,
        });

        assert.ok(solution && solution.moves.length > 0, `state ${i} 无解`);
        assert.equal(verifySolution(cube, solution.moves), true, `state ${i} 解校验失败`);

        const scrambleMoves = simplifyMoves(invertMoves(solution.moves));
        assert.ok(scrambleMoves.length >= 2, `state ${i} 打乱过短`);
        assert.equal(verifyScramble(cube, scrambleMoves), true, `state ${i} 打乱校验失败`);
    }
});
```

## tools/wca-m0-check.html

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>WCA M0 check</title>
<style>
    body { font-family: ui-monospace, Consolas, monospace; padding: 20px; background: #0f172a; color: #d1fae5; }
    h1 { font-size: 18px; color: #f8fafc; }
    pre { white-space: pre-wrap; line-height: 1.6; }
    .fail { color: #fca5a5; }
    .pass { color: #86efac; }
</style>
</head>
<body>
<h1>WCA scramble M0 check</h1>
<pre id="out">running...</pre>

<script type="module">
import {
    PROTOCOL_VERSION,
    ScrambleService,
    getEvent,
    getScrambler,
    listOfficialEvents,
    listScramblers,
    validateScramble,
    invertAlg,
    simplifyFaceAlg,
    createSeededRng,
} from "../src/scramble/wca/index.js";

const out = document.getElementById("out");
const lines = [];
window.__M0_RESULTS__ = lines;

function eq(actual, expected, label) {
    if (actual !== expected) {
        throw new Error(`${label || "eq"}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
}

function truthy(value, label) {
    if (!value) throw new Error(`${label || "expected truthy"}`);
}

async function check(name, fn) {
    try {
        await fn();
        lines.push(`PASS ${name}`);
    } catch (error) {
        lines.push(`FAIL ${name}: ${error && error.message ? error.message : error}`);
    }
}

await check("registry: 17 official + 12 scramblers", () => {
    eq(listOfficialEvents().length, 17, "official");
    eq(listScramblers().length, 12, "scramblers");
});

await check("policy: 4x4 delegated, FTO reserved", () => {
    eq(getScrambler("444").local, "delegated", "444");
    eq(getScrambler("fto").local, "reserved", "fto");
    eq(getEvent("fto").availableFrom, "2027", "fto year");
    eq(getEvent("pyra").legacyEventId, "pyram", "pyra legacy id");
});

await check("rules: 4b3 minMoves", () => {
    eq(getEvent("222").minMoves, 4, "222");
    eq(getEvent("pyra").minMoves, 6, "pyra");
    eq(getEvent("skewb").minMoves, 7, "skewb");
    eq(getEvent("sq1").minMoves, 11, "sq1");
});

await check("notation: invert + simplify", () => {
    eq(invertAlg("R U R' U'", "333"), "U R U' R'", "333 invert");
    eq(invertAlg("(1,0) / (0,-3)", "sq1"), "(0,3) / (-1,0)", "sq1 invert");
    eq(simplifyFaceAlg("R R' U U U U"), "", "simplify");
});

await check("rules: square-1 slash", () => {
    eq(validateScramble("sq1", "(1,0) (0,-3)").ok, false, "missing slash");
    eq(validateScramble("sq1", "(1,0) / (0,-3)").ok, true, "with slash");
});

await check("rng: seeded determinism", () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    for (let i = 0; i < 10; i++) eq(a.nextUint32(), b.nextUint32(), `rng ${i}`);
});

await check("worker: capabilities", async () => {
    const service = new ScrambleService({ timeoutMs: 5000 });
    try {
        const caps = await service.getCapabilities();
        eq(caps.protocol, PROTOCOL_VERSION, "protocol");
        eq(caps.events.length, 17, "worker events");
        eq(caps.scramblers.find((s) => s.id === "444")?.local, "delegated", "444");
        eq(caps.scramblers.find((s) => s.id === "fto")?.local, "reserved", "fto");
        truthy(caps.rulesVersion, "rulesVersion");
    } finally {
        service.dispose();
    }
});

await check("client: 4x4 routes to legacy", async () => {
    const service = new ScrambleService({ timeoutMs: 5000 });
    try {
        await service.generate("444", { fallback: false });
        throw new Error("expected DELEGATE_LEGACY");
    } catch (error) {
        eq(error.code, "DELEGATE_LEGACY", "444 code");
    } finally {
        service.dispose();
    }
});

await check("client: FTO is reserved", async () => {
    const service = new ScrambleService({ timeoutMs: 5000 });
    try {
        await service.generate("fto");
        throw new Error("expected EVENT_UNAVAILABLE");
    } catch (error) {
        eq(error.code, "EVENT_UNAVAILABLE", "fto code");
    } finally {
        service.dispose();
    }
});

const passed = lines.filter((line) => line.startsWith("PASS")).length;
const failed = lines.filter((line) => line.startsWith("FAIL")).length;

out.textContent = `${lines.join("\n")}\n\n${passed} passed, ${failed} failed`;
out.className = failed ? "fail" : "pass";
document.title = failed ? `FAIL (${failed})` : `PASS (${passed})`;
</script>
</body>
</html>
```

## tools/wca-m1-check.html

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>WCA M1 3x3 check</title>
<style>
    body { font-family: ui-monospace, Consolas, monospace; padding: 20px; background: #0f172a; color: #d1fae5; }
    h1 { font-size: 18px; color: #f8fafc; }
    pre { white-space: pre-wrap; line-height: 1.6; }
    .fail { color: #fca5a5; }
    .pass { color: #86efac; }
    .info { color: #93c5fd; }
</style>
</head>
<body>
<h1>WCA M1 · 3x3 solver check</h1>
<pre id="out">running...</pre>

<script type="module">
import {
    ScrambleService,
    validateScramble,
} from "../src/scramble/wca/index.js";
import {
    CubieCube,
    applyMoves,
    invertMoves,
    isSolved,
    movesToString,
    randomCube,
    simplifyMoves,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { solveCube, verifyScramble, verifySolution } from "../src/scramble/wca/puzzles/333/search.js";

const out = document.getElementById("out");
const lines = [];
window.__M1_RESULTS__ = lines;

function eq(actual, expected, label) {
    if (actual !== expected) {
        throw new Error(`${label || "eq"}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
}

function truthy(value, label) {
    if (!value) throw new Error(label || "expected truthy");
}

function info(text) {
    lines.push(`INFO ${text}`);
}

async function check(name, fn) {
    try {
        await fn();
        lines.push(`PASS ${name}`);
    } catch (error) {
        lines.push(`FAIL ${name}: ${error && error.message ? error.message : error}`);
    }
}

let tables = null;

await check("move model: sexy x6 / U x4 / inverse roundtrip", () => {
    const identity = new CubieCube();
    let sexy = identity;
    const sexyMoves = stringToMoves("R U R' U'");
    for (let i = 0; i < 6; i++) sexy = applyMoves(sexy, sexyMoves);
    truthy(isSolved(sexy), "sexy move x6 should be solved");

    let u4 = identity;
    for (let i = 0; i < 4; i++) u4 = applyMoves(u4, stringToMoves("U"));
    truthy(isSolved(u4), "U x4 should be solved");

    const moves = stringToMoves("R U2 F' L D B2");
    const scrambled = applyMoves(identity, moves);
    const roundtrip = applyMoves(scrambled, invertMoves(moves));
    truthy(isSolved(roundtrip), "inverse should solve");
});

await check("tables: build and full coverage", async () => {
    tables = await getTables();
    info(`tableBuildMs=${Math.round(tables.buildMs)}`);
});

await check("solver: 12 random states", async () => {
    truthy(tables, "tables not built");
    const lengths = [];
    const times = [];
    let verified = 0;
    for (let i = 0; i < 12; i++) {
        const cube = randomCube();
        const t0 = performance.now();
        const solution = solveCube(cube, tables, {
            maxTotal: 21,
            maxPhase1Depth: 13,
            maxPhase1Solutions: 64,
            nodeLimit: 8000000,
            timeLimitMs: 1500,
        });
        const ms = performance.now() - t0;
        times.push(ms);
        if (!solution) throw new Error(`state ${i}: no solution`);

        const scrambleMoves = simplifyMoves(invertMoves(solution.moves));
        const okSolution = verifySolution(cube, solution.moves);
        const okScramble = verifyScramble(cube, scrambleMoves);
        if (!okSolution || !okScramble) {
            throw new Error(`state ${i}: verification failed (solution=${okSolution}, scramble=${okScramble})`);
        }
        verified++;
        lengths.push(scrambleMoves.length);
    }
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    info(`solver lengths=[${lengths.join(",")}] avg=${avg.toFixed(2)} max=${Math.max(...lengths)}`);
    info(`solver time avg=${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(0)}ms max=${Math.max(...times).toFixed(0)}ms verified=${verified}/12`);
});

await check("worker: 333 uses local provider", async () => {
    const service = new ScrambleService({ timeoutMs: 30000 });
    try {
        const t0 = performance.now();
        const result = await service.generate("333");
        const ms = performance.now() - t0;
        eq(result.source, "worker", "333 source");
        const validation = validateScramble("333", result.scrambles[0]);
        truthy(validation.ok, "333 notation");
        const length = result.scrambles[0].split(/\s+/).length;
        truthy(length >= 2, "333 min length");
        info(`333 source=${result.source} len=${length} ms=${Math.round(ms)} tableBuildMs=${Math.round(result.meta.tableBuildMs || 0)}`);
    } finally {
        service.dispose();
    }
});

await check("worker: 333oh uses local provider", async () => {
    const service = new ScrambleService({ timeoutMs: 30000 });
    try {
        const result = await service.generate("333oh");
        eq(result.source, "worker", "333oh source");
        truthy(validateScramble("333oh", result.scrambles[0]).ok, "333oh notation");
        info(`333oh len=${result.scrambles[0].split(/\s+/).length}`);
    } finally {
        service.dispose();
    }
});

await check("worker: 333bf falls back to legacy orientation", async () => {
    const service = new ScrambleService({ timeoutMs: 30000 });
    try {
        const result = await service.generate("333bf");
        eq(result.source, "legacy", "333bf source");
        eq(result.meta.fallbackReason, "DELEGATE_LEGACY", "333bf reason");
        truthy(validateScramble("333bf", result.scrambles[0]).ok, "333bf notation");
        info(`333bf source=${result.source} reason=${result.meta.fallbackReason}`);
    } finally {
        service.dispose();
    }
});

await check("worker: 5x 333 stability", async () => {
    const service = new ScrambleService({ timeoutMs: 30000 });
    try {
        const lengths = [];
        const times = [];
        for (let i = 0; i < 5; i++) {
            const t0 = performance.now();
            const result = await service.generate("333");
            const ms = performance.now() - t0;
            eq(result.source, "worker", `333 #${i} source`);
            truthy(validateScramble("333", result.scrambles[0]).ok, `333 #${i} notation`);
            lengths.push(result.scrambles[0].split(/\s+/).length);
            times.push(ms);
        }
        info(`5x333 lengths=[${lengths.join(",")}] avg=${(lengths.reduce((a,b)=>a+b,0)/lengths.length).toFixed(2)} max=${Math.max(...lengths)}`);
        info(`5x333 time avg=${(times.reduce((a,b)=>a+b,0)/times.length).toFixed(0)}ms max=${Math.max(...times).toFixed(0)}ms`);
    } finally {
        service.dispose();
    }
});

const passed = lines.filter((line) => line.startsWith("PASS")).length;
const failed = lines.filter((line) => line.startsWith("FAIL")).length;

out.textContent = `${lines.join("\n")}\n\n${passed} passed, ${failed} failed`;
out.className = failed ? "fail" : "pass";
document.title = failed ? `FAIL (${failed})` : `PASS (${passed})`;
</script>
</body>
</html>
```

## tools/serve.ps1

```powershell
param(
    [int]$Port = 8765
)

# Dependency-free static HTTP server for local browser checks.
# Usage: powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8765
# Then open http://127.0.0.1:8765/tools/wca-m0-check.html

$ErrorActionPreference = "Continue"
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$rootFull = [IO.Path]::GetFullPath($root)
$listener = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
$listener.Start()
Write-Host "serving $root at http://127.0.0.1:$Port/"

while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
        $stream = $client.GetStream()
        $reader = New-Object System.IO.StreamReader($stream, [Text.Encoding]::ASCII, $false, 1024, $true)
        $requestLine = $reader.ReadLine()
        if (-not $requestLine) { $client.Close(); continue }
        while ($true) {
            $line = $reader.ReadLine()
            if ($line -eq $null -or $line -eq "") { break }
        }

        $parts = $requestLine -split " "
        $method = $parts[0]
        $rawUrl = $parts[1]
        $pathPart = ($rawUrl -split "\?")[0]
        $rel = [Uri]::UnescapeDataString($pathPart.TrimStart("/"))
        if ([string]::IsNullOrWhiteSpace($rel)) { $rel = "index.html" }
        $full = [IO.Path]::GetFullPath((Join-Path $root $rel))

        $status = "200 OK"
        $contentType = "application/octet-stream"
        $body = [byte[]]@()

        if ($method -ne "GET" -and $method -ne "HEAD") {
            $status = "405 Method Not Allowed"
            $body = [Text.Encoding]::UTF8.GetBytes("method not allowed")
        } elseif (-not $full.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase)) {
            $status = "403 Forbidden"
            $body = [Text.Encoding]::UTF8.GetBytes("forbidden")
        } elseif (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
            $status = "404 Not Found"
            $body = [Text.Encoding]::UTF8.GetBytes("not found")
        } else {
            $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
            $contentType = switch ($ext) {
                ".html" { "text/html; charset=utf-8" }
                ".js"   { "text/javascript; charset=utf-8" }
                ".mjs"  { "text/javascript; charset=utf-8" }
                ".css"  { "text/css; charset=utf-8" }
                ".json" { "application/json; charset=utf-8" }
                ".svg"  { "image/svg+xml" }
                ".png"  { "image/png" }
                default { "application/octet-stream" }
            }
            $body = [IO.File]::ReadAllBytes($full)
        }

        $header = "HTTP/1.1 $status`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nCache-Control: no-store`r`n`r`n"
        $headerBytes = [Text.Encoding]::ASCII.GetBytes($header)
        $stream.Write($headerBytes, 0, $headerBytes.Length)
        if ($method -ne "HEAD") { $stream.Write($body, 0, $body.Length) }
        $stream.Flush()
    } catch {
        try { $client.Close() } catch {}
    } finally {
        try { $client.Close() } catch {}
    }
}
```

