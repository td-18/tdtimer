// 模拟比赛打乱：按项目一次生成一整轮 WCA 打乱。
// 正常走本地 worker；本地失败才回退 cubing.js，不使用非 WCA 的短打乱兜底。
import { loadLegacyScrambleModule } from "./scramble/wca/legacy.js";
import { getScrambleService } from "./scramble/wca/index.js";
import { getEvent } from "./scramble/wca/events.js";
import {
    clampCompetitionMbfCubes,
    competitionAttemptCount,
    competitionFormatFor,
    competitionUnitFor,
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
