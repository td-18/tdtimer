// 模拟比赛打乱：近官方可生成的项目走赛事辅助同一套；其余（多盲 / 盲拧 / 444 等）
// 仍走本地 worker，失败再回退 cubing.js。不改计时主路径 scramble.js。
import { loadLegacyScrambleModule } from "./scramble/wca/legacy.js";
import { getScrambleService } from "./scramble/wca/index.js";
import { getEvent } from "./scramble/wca/events.js";
import {
    generateNearOfficialPack,
    NEAR_OFFICIAL_EVENT_IDS,
} from "./eventAssistGenerate.js";
import { NEAR_OFFICIAL_DISCLAIMER } from "./eventAssistModel.js";
import {
    clampCompetitionMbfCubes,
    competitionAttemptCount,
    competitionFormatFor,
    competitionUnitFor,
    FORMAT_AO5,
    FORMAT_BO1,
    FORMAT_BO3,
    FORMAT_MO3,
    getCompetitionPuzzle,
    UNIT_MBF,
} from "./competitionModel.js";

function resolveEvent(puzzleOrEventId) {
    const puzzle = typeof puzzleOrEventId === "object" && puzzleOrEventId
        ? puzzleOrEventId
        : getCompetitionPuzzle(puzzleOrEventId);
    const eventId = puzzle.eventId || "333";
    const event = getEvent(eventId);
    if (!event || !event.official) {
        throw new Error(`模拟比赛不支持项目: ${eventId}`);
    }
    return { puzzle, eventId, event };
}

function resolveScrambleCount(puzzle, options = {}) {
    if (competitionUnitFor(puzzle) === UNIT_MBF) {
        return clampCompetitionMbfCubes(options.cubeCount);
    }
    return competitionAttemptCount(competitionFormatFor(puzzle));
}

function nearOfficialFormat(puzzle) {
    if (competitionUnitFor(puzzle) === UNIT_MBF) return null;
    if (!NEAR_OFFICIAL_EVENT_IDS.includes(puzzle.eventId || "333")) return null;
    const format = competitionFormatFor(puzzle);
    if (format === FORMAT_AO5) return "a";
    if (format === FORMAT_MO3) return "m";
    if (format === FORMAT_BO3) return "3";
    if (format === FORMAT_BO1) return "1";
    return null;
}

export function preloadCompetitionScrambler(puzzleOrEventId = "333") {
    const { eventId, puzzle } = resolveEvent(puzzleOrEventId);
    return getScrambleService()
        .init(eventId, { timeoutMs: 30000 })
        .then(() => true)
        .catch((error) => {
            console.log(`模拟比赛：${puzzle.name}打乱引擎预热失败`, error);
            return false;
        });
}

async function generateWithCubing(eventId, count, onProgress) {
    const { randomScrambleForEvent } = await loadLegacyScrambleModule();
    const event = getEvent(eventId);
    const legacyId = event?.legacyEventId || eventId;
    const scrambles = [];
    const seen = new Set();
    const maxAttempts = count * 8;
    for (let attempt = 0; attempt < maxAttempts && scrambles.length < count; attempt += 1) {
        const scramble = (await randomScrambleForEvent(legacyId)).toString();
        if (seen.has(scramble)) continue;
        seen.add(scramble);
        scrambles.push(scramble);
        if (onProgress) onProgress({ phase: "legacy", current: scrambles.length, total: count });
    }
    if (scrambles.length !== count) {
        throw new Error(`无法生成 ${count} 条不重复的 ${eventId} 打乱`);
    }
    return scrambles;
}

async function generateWithNearOfficial(puzzle, eventId, count, onProgress) {
    const format = nearOfficialFormat(puzzle);
    if (!format) return null;
    const pack = await generateNearOfficialPack({
        competitionName: "TDtimer 模拟比赛",
        eventId,
        format,
        groupCount: 1,
        extraCount: 0,
        timeoutMs: 60000,
        onProgress,
    });
    const scrambles = pack.interchange?.wcif?.events?.[0]?.rounds?.[0]?.scrambleSets?.[0]?.scrambles;
    if (!Array.isArray(scrambles) || scrambles.length !== count) {
        throw new Error(`近官方 ${eventId} 打乱数量不足`);
    }
    return {
        scrambles: scrambles.map(String),
        fallback: false,
        nearOfficial: true,
        disclaimer: pack.disclaimer || NEAR_OFFICIAL_DISCLAIMER,
        interchange: pack.interchange,
        eventId,
        count,
    };
}

export async function generateCompetitionScrambles(puzzleOrEventId = "333", onProgress, options = {}) {
    // 兼容：generateCompetitionScrambles(onProgress)
    // 或 generateCompetitionScrambles(puzzle, { cubeCount, onProgress })
    if (typeof puzzleOrEventId === "function") {
        onProgress = puzzleOrEventId;
        puzzleOrEventId = "333";
    } else if (onProgress && typeof onProgress === "object") {
        options = onProgress;
        onProgress = options.onProgress;
    }

    const { eventId, event, puzzle } = resolveEvent(puzzleOrEventId);
    const count = resolveScrambleCount(puzzle, options);

    if (nearOfficialFormat(puzzle)) {
        try {
            return await generateWithNearOfficial(puzzle, eventId, count, onProgress);
        } catch (error) {
            console.log(`模拟比赛：近官方 ${eventId} 打乱失败，回退本地/cubing.js`, error);
        }
    }

    const generateOptions = {
        timeoutMs: 30000,
        count,
        onProgress,
    };
    if (Number.isInteger(event.targetMaxMoves) && event.targetMaxMoves > 0) {
        generateOptions.maxTotal = event.targetMaxMoves;
        generateOptions.timeLimitMs = 1200;
    }

    try {
        const result = await getScrambleService().generate(eventId, generateOptions);
        if (Array.isArray(result.scrambles) && result.scrambles.length === count) {
            return { scrambles: result.scrambles, fallback: result.source === "legacy", eventId, count };
        }
        throw new Error(`本地 ${eventId} 打乱数量不足`);
    } catch (error) {
        console.log(`模拟比赛：本地 ${eventId} 打乱失败，回退 cubing.js`, error);
    }

    const scrambles = await generateWithCubing(eventId, count, onProgress);
    return { scrambles, fallback: true, eventId, count };
}
