// 赛事辅助：TNoodle Interchange JSON 解析、版本判定与校验（纯逻辑）。
// 复用检索关键词：event-assist / interchange / 赛事辅助 → 无命中，新建本能力。
// 不改计时主路径打乱；正式 WCA 比赛仍只能用官网 TNoodle JAR。

import { getEvent, normalizeEventId } from "./scramble/wca/events.js";
import { validateScramble } from "./scramble/wca/rules.js";

/** 官网当前官方 scramble program（人工对照 WCA Scrambles 页维护）。 */
export const OFFICIAL_TNOODLE_VERSION = "TNoodle-WCA-1.3.1";

/** 本页近官方导出打上的程序标记（非 WCA 官方）。 */
export const NEAR_OFFICIAL_PROGRAM = "TDtimer-near-1.0";

export const NEAR_OFFICIAL_DISCLAIMER =
    "非 WCA 官方 scramble program。正式 WCA 比赛必须使用官网当前 TNoodle JAR；本输出仅供非官方赛 / 练习站近官方用途。";

const STATE_CHECK_EVENTS = new Set(["333", "222", "444", "pyra", "skewb", "clock", "sq1"]);

/**
 * @param {unknown} input
 * @returns {{ ok: true, pack: object } | { ok: false, error: string }}
 */
export function parseInterchangeJson(input) {
    let raw = input;
    if (typeof input === "string") {
        const text = input.trim();
        if (!text) {
            return { ok: false, error: "内容为空" };
        }
        try {
            raw = JSON.parse(text);
        } catch (error) {
            return { ok: false, error: `JSON 解析失败：${error.message}` };
        }
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { ok: false, error: "根节点必须是对象" };
    }

    const version = pickString(raw.version) || "";
    const competitionName =
        pickString(raw.competitionName) ||
        pickString(raw.globalTitle) ||
        pickString(raw.wcif?.name) ||
        pickString(raw.wcif?.shortName) ||
        "";
    const generationDate = pickString(raw.generationDate) || null;
    const generationUrl = pickString(raw.generationUrl) || null;
    const nearMeta = raw.tdtimer && typeof raw.tdtimer === "object" ? raw.tdtimer : null;

    const rows = [];
    const warnings = [];

    if (raw.wcif && typeof raw.wcif === "object") {
        const fromWcif = flattenWcif(raw.wcif);
        rows.push(...fromWcif.rows);
        warnings.push(...fromWcif.warnings);
    } else if (Array.isArray(raw.sheets)) {
        const fromSheets = flattenLegacySheets(raw.sheets);
        rows.push(...fromSheets.rows);
        warnings.push(...fromSheets.warnings);
    } else {
        return {
            ok: false,
            error: "未找到 wcif 或 sheets；请导入 TNoodle Interchange JSON",
        };
    }

    if (rows.length === 0) {
        return { ok: false, error: "未解析到任何打乱字符串" };
    }

    const programKind = classifyProgram(version, nearMeta);
    const pack = {
        competitionName,
        version,
        generationDate,
        generationUrl,
        programKind,
        officialVersion: OFFICIAL_TNOODLE_VERSION,
        isCurrentOfficial: programKind === "official" && normalizeProgramTag(version) === normalizeProgramTag(OFFICIAL_TNOODLE_VERSION),
        nearOfficial: programKind === "near-official",
        disclaimer: programKind === "near-official" ? NEAR_OFFICIAL_DISCLAIMER : null,
        rows,
        warnings,
        raw,
    };
    return { ok: true, pack };
}

/**
 * @param {object} pack
 * @param {{ deepState?: boolean }} [options]
 */
export function validateInterchangePack(pack, options = {}) {
    const deepState = options.deepState === true;
    const results = pack.rows.map((row) => validateInterchangeRow(row, { deepState }));
    const packWarnings = Array.isArray(pack.warnings) ? [...pack.warnings] : [];
    const failed = results.filter((item) => !item.ok).length;
    const warned = results.filter((item) => item.ok && item.warnings.length > 0).length;
    return {
        ok: failed === 0,
        total: results.length,
        failed,
        warned,
        packWarnings,
        programKind: pack.programKind,
        isCurrentOfficial: pack.isCurrentOfficial,
        officialVersion: pack.officialVersion,
        version: pack.version,
        results,
    };
}

export function validateInterchangeRow(row, options = {}) {
    const eventId = normalizeEventId(row.eventId);
    const event = getEvent(eventId);
    const errors = [];
    const warnings = [...(row.warnings || [])];

    if (!event) {
        errors.push({ code: "UNKNOWN_EVENT", message: `未知项目: ${row.eventId}` });
    }

    const lines = row.lines?.length ? row.lines : [row.scramble];
    const lineResults = [];
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (!String(line || "").trim()) {
            const emptyError = { code: "EMPTY_SCRAMBLE", message: "打乱字符串为空" };
            errors.push(emptyError);
            lineResults.push({
                index,
                scramble: line,
                ok: false,
                errors: [emptyError],
                warnings: [],
                stateCheck: "skipped",
            });
            continue;
        }
        if (!event) {
            lineResults.push({
                index,
                scramble: line,
                ok: false,
                errors: [{ code: "SKIPPED", message: "项目未知，跳过记法校验" }],
                warnings: [],
                stateCheck: "skipped",
            });
            continue;
        }
        const structural = validateScramble(event.id, line);
        const stateCheck = describeStateCheck(event.id, options.deepState === true);
        lineResults.push({
            index,
            scramble: line,
            ok: structural.ok,
            errors: structural.errors,
            warnings: structural.warnings,
            stateCheck,
            moveCount: structural.meta?.moveCount ?? null,
        });
        if (!structural.ok) {
            for (const error of structural.errors) {
                errors.push({
                    ...error,
                    message: lines.length > 1 ? `第 ${index + 1} 行：${error.message}` : error.message,
                });
            }
        }
        for (const warning of structural.warnings) {
            warnings.push({
                ...warning,
                message: lines.length > 1 ? `第 ${index + 1} 行：${warning.message}` : warning.message,
            });
        }
    }

    return {
        ok: errors.length === 0,
        row,
        eventId: event?.id || eventId,
        errors,
        warnings,
        lineResults,
    };
}

/**
 * 把近官方生成结果打成可再导入的 Interchange 形态 JSON 对象。
 * @param {{
 *   competitionName: string,
 *   eventId: string,
 *   roundNumber?: number,
 *   scrambleSets: string[][],
 *   extraScrambles?: string[][],
 *   format?: string,
 * }} spec
 */
export function buildNearOfficialInterchange(spec) {
    const eventId = normalizeEventId(spec.eventId);
    const event = getEvent(eventId);
    if (!event || !event.official) {
        throw new Error(`不支持的项目: ${spec.eventId}`);
    }
    if (event.randomOrientation) {
        throw new Error("盲拧项目首版不提供近官方生成（需随机朝向）");
    }
    if (eventId === "444") {
        throw new Error("四阶近官方生成已禁用（公开池 / 仅供个人计时）");
    }

    const roundNumber = Number.isFinite(spec.roundNumber) ? spec.roundNumber : 1;
    const scrambleSets = Array.isArray(spec.scrambleSets) ? spec.scrambleSets : [];
    if (scrambleSets.length === 0) {
        throw new Error("至少需要一组打乱");
    }

    const name = String(spec.competitionName || "TDtimer 近官方练习").trim() || "TDtimer 近官方练习";
    const now = new Date();
    const generationDate = formatTnoodleDate(now);
    const format = spec.format || guessFormat(scrambleSets[0].length);

    return {
        competitionName: name,
        version: NEAR_OFFICIAL_PROGRAM,
        generationDate,
        generationUrl: null,
        tdtimer: {
            nearOfficial: true,
            disclaimer: NEAR_OFFICIAL_DISCLAIMER,
            engine: "src/scramble/wca",
        },
        wcif: {
            formatVersion: "1.0",
            id: "tdtimer-near-official",
            name,
            shortName: name.slice(0, 32),
            events: [
                {
                    id: event.id,
                    rounds: [
                        {
                            id: `${event.id}-r${roundNumber}`,
                            format,
                            scrambleSetCount: scrambleSets.length,
                            scrambleSets: scrambleSets.map((scrambles, index) => ({
                                id: index + 1,
                                scrambles: scrambles.map(String),
                                extraScrambles: (spec.extraScrambles?.[index] || []).map(String),
                            })),
                        },
                    ],
                },
            ],
        },
    };
}

/**
 * 从已解析打乱包收集项目 / 轮次 / 组别，供核对页筛选。
 * @param {{ rows?: Array<object> }} pack
 */
export function listPackFacets(pack) {
    const events = [];
    const eventSeen = new Set();
    const roundsByEvent = {};
    const setsByEventRound = {};

    for (const row of pack?.rows || []) {
        const eventId = String(row.eventId || "");
        const roundId = String(row.roundId || "");
        const setKey = String(row.setIndex ?? "");
        if (!eventSeen.has(eventId)) {
            eventSeen.add(eventId);
            events.push(eventId);
        }
        if (!roundsByEvent[eventId]) roundsByEvent[eventId] = [];
        if (roundId && !roundsByEvent[eventId].includes(roundId)) {
            roundsByEvent[eventId].push(roundId);
        }
        const setMapKey = `${eventId}\t${roundId}`;
        if (!setsByEventRound[setMapKey]) setsByEventRound[setMapKey] = [];
        if (setKey && !setsByEventRound[setMapKey].includes(setKey)) {
            setsByEventRound[setMapKey].push(setKey);
        }
    }

    return { events, roundsByEvent, setsByEventRound };
}

/**
 * @param {{ rows?: Array<object> }} pack
 * @param {{ eventId?: string, roundId?: string, setKey?: string }} [filter]
 * @returns {number[]}
 */
export function filterPackRowIndexes(pack, filter = {}) {
    const eventId = String(filter.eventId || "");
    const roundId = String(filter.roundId || "");
    const setKey = String(filter.setKey || "");
    const indexes = [];
    (pack?.rows || []).forEach((row, index) => {
        if (eventId && String(row.eventId || "") !== eventId) return;
        if (roundId && String(row.roundId || "") !== roundId) return;
        if (setKey && String(row.setIndex ?? "") !== setKey) return;
        indexes.push(index);
    });
    return indexes;
}

export function summarizeValidation(report) {
    const programLabel =
        report.programKind === "official"
            ? report.isCurrentOfficial
                ? `官方程序（当前 ${report.officialVersion}）`
                : `官方程序标记，但不是当前官网版（当前应为 ${report.officialVersion}）`
            : report.programKind === "near-official"
              ? "近官方（TDtimer，非 WCA 官方）"
              : report.programKind === "unknown"
                ? "未知程序版本"
                : "无版本信息";

    const packWarningCount = Array.isArray(report.packWarnings) ? report.packWarnings.length : 0;
    const parts = [
        `${report.total} 条：通过 ${report.total - report.failed}`,
        `失败 ${report.failed}`,
        `行警告 ${report.warned}`,
    ];
    if (packWarningCount > 0) parts.push(`包级警告 ${packWarningCount}`);
    return {
        programLabel,
        summary: parts.join("，"),
    };
}

function classifyProgram(version, nearMeta) {
    if (nearMeta?.nearOfficial || /^TDtimer-near/i.test(version || "")) {
        return "near-official";
    }
    if (/TNoodle/i.test(version || "")) {
        return "official";
    }
    if (!version) return "missing";
    return "unknown";
}

function normalizeProgramTag(version) {
    return String(version || "")
        .trim()
        .replace(/\s+/g, "")
        .toLowerCase();
}

function flattenWcif(wcif) {
    const rows = [];
    const warnings = [];
    const events = Array.isArray(wcif.events) ? wcif.events : [];
    for (const event of events) {
        const eventId = event?.id;
        const rounds = Array.isArray(event?.rounds) ? event.rounds : [];
        for (const round of rounds) {
            const roundId = round?.id || "";
            const sets = Array.isArray(round?.scrambleSets) ? round.scrambleSets : [];
            if (sets.length === 0) {
                warnings.push({
                    code: "EMPTY_ROUND",
                    message: `轮次 ${roundId || "(unknown)"} 没有 scrambleSets`,
                });
            }
            sets.forEach((set, setIndex) => {
                pushScrambleList(rows, {
                    eventId,
                    roundId,
                    setId: set?.id ?? setIndex + 1,
                    setIndex: setIndex + 1,
                    list: set?.scrambles,
                    extra: false,
                });
                pushScrambleList(rows, {
                    eventId,
                    roundId,
                    setId: set?.id ?? setIndex + 1,
                    setIndex: setIndex + 1,
                    list: set?.extraScrambles,
                    extra: true,
                });
            });
        }
    }
    return { rows, warnings };
}

function flattenLegacySheets(sheets) {
    const rows = [];
    const warnings = [];
    sheets.forEach((sheet, sheetIndex) => {
        const eventId = sheet?.event || sheet?.eventId || sheet?.puzzle || "";
        const title = sheet?.title || `sheet-${sheetIndex + 1}`;
        const list = sheet?.scrambles || sheet?.copies || [];
        if (!Array.isArray(list) || list.length === 0) {
            warnings.push({ code: "EMPTY_SHEET", message: `${title} 没有打乱` });
            return;
        }
        pushScrambleList(rows, {
            eventId,
            roundId: title,
            setId: sheetIndex + 1,
            setIndex: 1,
            list,
            extra: false,
        });
    });
    return { rows, warnings };
}

function pushScrambleList(rows, { eventId, roundId, setId, setIndex, list, extra }) {
    if (!Array.isArray(list)) return;
    list.forEach((item, attemptIndex) => {
        const scramble = typeof item === "string"
            ? item
            : (typeof item?.scrambleString === "string"
                ? item.scrambleString
                : (typeof item?.scramble === "string" ? item.scramble : ""));
        const trimmed = scramble.trim();
        const lines = trimmed
            ? trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
            : [""];
        rows.push({
            eventId: String(eventId || ""),
            roundId: String(roundId || ""),
            setId,
            setIndex,
            attemptIndex: attemptIndex + 1,
            extra: Boolean(extra),
            scramble: trimmed,
            lines: lines.length ? lines : [""],
            warnings: [],
        });
    });
}

function describeStateCheck(eventId, deepState) {
    if (!STATE_CHECK_EVENTS.has(eventId)) {
        return "unsupported";
    }
    if (!deepState) {
        return "notation-only";
    }
    return "pending";
}

function guessFormat(attemptCount) {
    if (attemptCount === 5) return "a";
    if (attemptCount === 3) return "m";
    if (attemptCount === 2) return "2";
    if (attemptCount === 1) return "1";
    throw new Error(`无法推断 WCIF format：每组 ${attemptCount} 次不是 1/2/3/5`);
}

function pickString(value) {
    if (typeof value === "string" && value.trim()) return value.trim();
    return "";
}

function formatTnoodleDate(date) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const month = months[date.getMonth()];
    const day = String(date.getDate()).padStart(2, " ");
    const year = date.getFullYear();
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    return `${month} ${day}, ${year} ${hours}:${minutes}:${seconds} ${ampm}`;
}
