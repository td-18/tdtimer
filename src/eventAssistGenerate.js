// 赛事辅助：近官方打乱包生成（只读复用 scramble/wca，不改计时主路径）。

import { generateScrambleGroup } from "./scramble/wca/index.js";
import { getEvent, normalizeEventId } from "./scramble/wca/events.js";
import { buildNearOfficialInterchange, NEAR_OFFICIAL_DISCLAIMER } from "./eventAssistModel.js";

/**
 * 首版近官方可生成的项目。
 * 排除：盲拧随机朝向、未上线 FTO、444（公开池 / personalUseOnly，不适近官方包）。
 */
export const NEAR_OFFICIAL_EVENT_IDS = Object.freeze([
    "333",
    "222",
    "555",
    "666",
    "777",
    "333oh",
    "333fm",
    "clock",
    "minx",
    "pyra",
    "skewb",
    "sq1",
]);

/** WCIF 赛制 → 每组打乱条数。 */
export const NEAR_OFFICIAL_FORMATS = Object.freeze({
    "1": 1,
    "2": 2,
    "3": 3,
    m: 3,
    a: 5,
});

const FMC_WRAPPER = "R' U' F";

export function listNearOfficialEvents() {
    return NEAR_OFFICIAL_EVENT_IDS.map((id) => getEvent(id)).filter(Boolean);
}

/** FMC 官方打乱前后各包一层 R' U' F。 */
export function wrapFmcScramble(scramble) {
    const body = String(scramble || "").trim();
    if (!body) return `${FMC_WRAPPER}  ${FMC_WRAPPER}`;
    if (body.startsWith(`${FMC_WRAPPER} `) && body.endsWith(` ${FMC_WRAPPER}`)) {
        return body;
    }
    return `${FMC_WRAPPER} ${body} ${FMC_WRAPPER}`;
}

function formatGeneratedScramble(eventId, scramble) {
    if (eventId === "333fm") return wrapFmcScramble(scramble);
    return String(scramble);
}

/**
 * @param {{
 *   competitionName?: string,
 *   eventId: string,
 *   roundNumber?: number,
 *   groupCount?: number,
 *   format?: string,
 *   attemptCount?: number,
 *   extraCount?: number,
 *   timeoutMs?: number,
 *   signal?: AbortSignal,
 *   onProgress?: (info: object) => void,
 * }} options
 */
export async function generateNearOfficialPack(options) {
    const eventId = normalizeEventId(options.eventId);
    if (!NEAR_OFFICIAL_EVENT_IDS.includes(eventId)) {
        throw new Error(`首版近官方生成不支持项目 ${options.eventId}`);
    }
    const event = getEvent(eventId);
    if (!event) throw new Error(`未知项目: ${options.eventId}`);

    const groupCount = clampInt(options.groupCount, 1, 16, 1);
    const format = normalizeRoundFormat(options.format, options.attemptCount);
    const attemptCount = NEAR_OFFICIAL_FORMATS[format];
    const extraCount = clampInt(options.extraCount, 0, 5, 2);
    const roundNumber = clampInt(options.roundNumber, 1, 9, 1);
    const timeoutMs = options.timeoutMs ?? 60000;
    const onProgress = typeof options.onProgress === "function" ? options.onProgress : null;

    const scrambleSets = [];
    const extraScrambles = [];

    for (let group = 0; group < groupCount; group += 1) {
        const main = await generateScrambleGroup(eventId, attemptCount, {
            timeoutMs,
            signal: options.signal,
            onProgress,
        });
        scrambleSets.push(main.scrambles.map((text) => formatGeneratedScramble(eventId, text)));

        if (extraCount > 0) {
            const extras = await generateScrambleGroup(eventId, extraCount, {
                timeoutMs,
                signal: options.signal,
                onProgress,
            });
            extraScrambles.push(extras.scrambles.map((text) => formatGeneratedScramble(eventId, text)));
        } else {
            extraScrambles.push([]);
        }
    }

    const interchange = buildNearOfficialInterchange({
        competitionName: options.competitionName,
        eventId,
        roundNumber,
        scrambleSets,
        extraScrambles,
        format,
    });

    return {
        interchange,
        disclaimer: NEAR_OFFICIAL_DISCLAIMER,
        meta: {
            eventId: event.id,
            groupCount,
            attemptCount,
            extraCount,
            format,
            sources: "worker/local-no-444-pool",
        },
    };
}

export function normalizeRoundFormat(format, attemptCount) {
    const key = String(format || "").trim();
    if (Object.prototype.hasOwnProperty.call(NEAR_OFFICIAL_FORMATS, key)) return key;
    const attempts = Number(attemptCount);
    if (attempts === 1) return "1";
    if (attempts === 2) return "2";
    if (attempts === 3) return "m";
    if (attempts === 5) return "a";
    return "a";
}

export function interchangeToPrettyJson(interchange) {
    return `${JSON.stringify(interchange, null, 2)}\n`;
}

function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number)));
}
