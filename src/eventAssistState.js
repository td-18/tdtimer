// 赛事辅助：对已有本地状态模型的项目做打乱还原核对。
// 复用检索关键词：深度校验 / 展开图 → 命中魔方视图与各项目 cubie 模型，不另写模拟器。

import { applyAlgToFaceletsForPuzzle } from "./cubeThumb.js";
import { normalizeEventId } from "./scramble/wca/events.js";
import {
    applyMoves as applyPyra,
    isSolvedState as isSolvedPyra,
    solvedState as solvedPyra,
    stringToMoves as pyraMoves,
} from "./scramble/wca/puzzles/pyra/cubie.js";
import {
    applyMoves as applySkewb,
    isSolvedState as isSolvedSkewb,
    solvedState as solvedSkewb,
    stringToMoves as skewbMoves,
} from "./scramble/wca/puzzles/skewb/cubie.js";
import { verifyScramble as verify444 } from "./scramble/wca/puzzles/444/verify.js";
import {
    applyScramble as applyClock,
    isSolvedState as isSolvedClock,
    solvedState as solvedClock,
} from "./scramble/wca/puzzles/clock/clock.js";
import {
    applyScramble as applySq1,
    isSolvedCube as isSolvedSq1,
    newCube as solvedSq1,
} from "./scramble/wca/puzzles/sq1/sq1.js";
import {
    applyFtoScramble,
    isSolvedFtoState,
} from "./scramble/wca/puzzles/fto/fto.js";

const CUBE_PUZZLE = Object.freeze({
    "222": "2x2",
    "333": "3x3",
    "333oh": "3x3",
    "333fm": "3x3",
    "333bf": "3x3",
    "333mbf": "3x3",
    "444": "4x4",
    "444bf": "4x4",
    "555": "5x5",
    "555bf": "5x5",
    "666": "6x6",
    "777": "7x7",
});

/**
 * @param {string} eventId
 * @param {string} scramble
 * @returns {{ status: "passed" | "failed" | "unsupported", message: string }}
 */
export function checkScrambleState(eventId, scramble) {
    const id = normalizeEventId(eventId);
    const text = stripFmcWrapper(id, scramble);
    try {
        if (id === "444" || id === "444bf") {
            const result = verify444(text);
            return result.ok
                ? { status: "passed", message: "四阶状态模型核对通过" }
                : { status: "failed", message: result.errors[0]?.message || "四阶状态不合法" };
        }
        if (CUBE_PUZZLE[id]) {
            const puzzle = CUBE_PUZZLE[id];
            const facelets = applyAlgToFaceletsForPuzzle(puzzle, text);
            if (!facelets) return { status: "failed", message: "无法还原该打乱状态" };
            const solved = solvedFaceletsFor(puzzle);
            if (facelets === solved) return { status: "failed", message: "打乱后仍是复原态" };
            return { status: "passed", message: "状态模型核对通过" };
        }
        if (id === "pyra") {
            const state = applyPyra(solvedPyra(), pyraMoves(text));
            if (isSolvedPyra(state)) return { status: "failed", message: "打乱后仍是复原态" };
            return { status: "passed", message: "金字塔状态模型核对通过" };
        }
        if (id === "skewb") {
            const state = applySkewb(solvedSkewb(), skewbMoves(text));
            if (isSolvedSkewb(state)) return { status: "failed", message: "打乱后仍是复原态" };
            return { status: "passed", message: "斜转状态模型核对通过" };
        }
        if (id === "clock") {
            const state = applyClock(solvedClock(), text);
            if (isSolvedClock(state)) return { status: "failed", message: "打乱后仍是复原态" };
            return { status: "passed", message: "魔表状态模型核对通过" };
        }
        if (id === "sq1") {
            const state = applySq1(solvedSq1(), text);
            if (isSolvedSq1(state)) return { status: "failed", message: "打乱后仍是复原态" };
            return { status: "passed", message: "SQ1 状态模型核对通过" };
        }
        if (id === "fto") {
            const state = applyFtoScramble(text);
            if (isSolvedFtoState(state)) return { status: "failed", message: "打乱后仍是复原态" };
            return { status: "passed", message: "FTO 状态模型核对通过" };
        }
        return { status: "unsupported", message: "该项目暂无本地状态模型" };
    } catch (error) {
        return { status: "failed", message: error.message || "状态还原失败" };
    }
}

function stripFmcWrapper(eventId, scramble) {
    const text = String(scramble || "").trim();
    if (eventId !== "333fm") return text;
    const wrap = "R' U' F";
    if (text.startsWith(`${wrap} `) && text.endsWith(` ${wrap}`)) {
        return text.slice(wrap.length, text.length - wrap.length).trim();
    }
    return text;
}

function solvedFaceletsFor(puzzle) {
    const order = { "2x2": 2, "3x3": 3, "4x4": 4, "5x5": 5, "6x6": 6, "7x7": 7 }[puzzle];
    if (!order) return "";
    return ["u", "r", "f", "d", "l", "b"].map((face) => face.repeat(order * order)).join("");
}
