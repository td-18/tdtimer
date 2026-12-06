# TDtimer WCA M0 - 全量代码

生成时间：2026-11-20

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
        local: LOCAL_STATUS.PLANNED,
        note: "M1 接入 min2phase 二阶段",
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

## src/scramble/wca/puzzles/index.js

```js
// 本地 solver 注册入口（M0 为空）
//
// M1 开始在这里接入具体项目，例如：
//   import { registerProvider } from "../providers.js";
//   import { createThreeByThreeProvider } from "./333/provider.js";
//   registerProvider("333", createThreeByThreeProvider());
//
// 4x4 继续标记为 delegated，不在 M0/M1 注册。
// FTO 等 2027 WCA 更新后再注册。

import { registerProvider } from "../providers.js";

export function registerBuiltinProviders() {
    // 占位：保持 registerProvider 的引用，避免 M1 忘记导入。
    void registerProvider;

    // M1:
    // registerProvider("333", createThreeByThreeProvider());
    // registerProvider("222", createTwoByTwoProvider());
    // registerProvider("pyra", createPyraminxProvider());
    // registerProvider("skewb", createSkewbProvider());
    //
    // M2:
    // registerProvider("sq1", createSquareOneProvider());
    // registerProvider("clock", createClockProvider());
    //
    // M3:
    // registerProvider("555", createRandomMoveProvider({ moves: 60 }));
    // registerProvider("666", createRandomMoveProvider({ moves: 80 }));
    // registerProvider("777", createRandomMoveProvider({ moves: 100 }));
    //
    // M4:
    // registerProvider("minx", createMegaminxProvider());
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
# WCA 打乱工程 · M0 骨架

M0 只搭“可扩展的骨架”，不实现具体求解算法。目标是先把事件注册、规则、worker 协议、主线程客户端和 legacy 兜底跑通，M1 再逐个接入本地 provider。

## 当前状态

| 打乱器 | 状态 | M0 行为 |
|---|---|---|
| 3x3 / 2x2 / Pyraminx / Skewb | planned | worker 返回 `NOT_IMPLEMENTED`，客户端回退到 cubing.js |
| 4x4 | **delegated** | 不接管，worker 返回 `DELEGATE_LEGACY`，继续走现有实现 |
| 5x5 / 6x6 / 7x7 / Megaminx | planned | 回退到 cubing.js |
| Clock / Square-1 | planned | 回退到 cubing.js |
| FTO | **reserved** | 默认拒绝，等 2027 WCA 更新后再启用 |

`src/scramble.js` 没有改动，计时器现有行为不受影响。M0 是一套并行的新管线，等 M1 验证通过后再切换。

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

## M1 接入方式

在 `puzzles/` 下实现项目，然后在 `puzzles/index.js` 注册：

```js
import { registerProvider } from "../providers.js";
import { createThreeByThreeProvider } from "./333/provider.js";

export function registerBuiltinProviders() {
    registerProvider("333", createThreeByThreeProvider());
}
```

provider 契约：

```js
{
    init?({ event, onProgress }) { /* 建表 */ },
    async generate({ event, count, options, onProgress }) {
        return ["R U R' U'", "..."]; // 必须返回 count 条
    },
    meta: { algorithm: "min2phase" },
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
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8765
# 打开 http://127.0.0.1:8765/tools/wca-m0-check.html
```

也可以用 `python -m http.server 8765`，只要能从项目根目录提供静态文件即可。

## M1 之前的已知限制

- 所有非 4x4 项目在 M0 都依赖 cubing.js，离线时仍会失败。
- `rules.js` 只能验证记法结构；`minMoves`（2x2 ≥4、Pyraminx ≥6、Skewb ≥7、Square-1 ≥11）需要 solver 提供 `distance` 才能真正校验。
- 盲拧的“随机朝向”目前只标记为警告，M1 由 provider 在生成时处理。
- 4x4 不接管；如果以后要换成随机状态求解器，需要单独立项并改 `events.js` 的 `local` 状态。

## 许可提醒

- TNoodle：GPLv3。
- min2phase：GPLv3 + MIT 双许可。
- cubing.js：以仓库 LICENSE 为准。

如果项目要闭源分发，接入 4x4/FTO 的第三方求解器前先确认许可证，或做 clean-room 实现。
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

