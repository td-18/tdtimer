// 赛事辅助：近官方打乱包生成（只读复用 scramble/wca，不改计时主路径）。

import { generateScrambleGroup } from "./scramble/wca/index.js";
import { getEvent, normalizeEventId } from "./scramble/wca/events.js";
import { buildNearOfficialInterchange, NEAR_OFFICIAL_DISCLAIMER } from "./eventAssistModel.js";

/** 首版近官方可生成的项目（排除盲拧随机朝向与未上线 FTO）。 */
export const NEAR_OFFICIAL_EVENT_IDS = Object.freeze([
    "333",
    "222",
    "444",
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

export function listNearOfficialEvents() {
    return NEAR_OFFICIAL_EVENT_IDS.map((id) => getEvent(id)).filter(Boolean);
}

/**
 * @param {{
 *   competitionName?: string,
 *   eventId: string,
 *   roundNumber?: number,
 *   groupCount?: number,
 *   attemptCount?: number,
 *   extraCount?: number,
 *   timeoutMs?: number,
 *   signal?: AbortSignal,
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
    const attemptCount = clampInt(options.attemptCount, 1, 7, 5);
    const extraCount = clampInt(options.extraCount, 0, 7, 2);
    const roundNumber = clampInt(options.roundNumber, 1, 9, 1);
    const timeoutMs = options.timeoutMs ?? 60000;

    const scrambleSets = [];
    const extraScrambles = [];

    for (let group = 0; group < groupCount; group += 1) {
        const main = await generateScrambleGroup(eventId, attemptCount, {
            timeoutMs,
            signal: options.signal,
        });
        scrambleSets.push(main.scrambles.map(String));

        if (extraCount > 0) {
            const extras = await generateScrambleGroup(eventId, extraCount, {
                timeoutMs,
                signal: options.signal,
            });
            extraScrambles.push(extras.scrambles.map(String));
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
    });

    return {
        interchange,
        disclaimer: NEAR_OFFICIAL_DISCLAIMER,
        meta: {
            eventId: event.id,
            groupCount,
            attemptCount,
            extraCount,
            sources: "worker/local-or-legacy-fallback",
        },
    };
}

export function interchangeToPrettyJson(interchange) {
    return `${JSON.stringify(interchange, null, 2)}\n`;
}

function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number)));
}
