import {
    CubieCube,
    MOVE_NAMES,
    applyMoves,
    isSolved,
    stringToMoves,
} from "../../scramble/wca/puzzles/333/cubie.js";
import { solveCube } from "../../scramble/wca/puzzles/333/search.js";
import { getTables } from "../../scramble/wca/puzzles/333/tables.js";
import { searchHtmOptimal } from "./search.js";

// 最优搜索未完成时补一条上界解，让页面能显示「已证明至少 N 步，已知 M 步解」的区间。
// 上界只是可见信息，不参与最优性判定；二阶段本身不保证短，所以必须单独复核。
const UPPER_BOUND_TIME_MS = 2000;
const UPPER_BOUND_NODE_LIMIT = 6_000_000;

function withUpperBound(result, startCube, tables, signal) {
    if (result.status === "optimal") {
        // 已证明最优时长度就是真值，下界与上界重合。
        return { ...result, provenLowerBound: result.length, upperBound: null, upperBoundMs: null };
    }

    // completedDepth 是「已完整搜完、且没有更浅解」的最大深度，因此真最优至少是它加一。
    const provenLowerBound = Math.max(0, result.completedDepth + 1);
    if (signal?.aborted) {
        return { ...result, provenLowerBound, upperBound: null, upperBoundMs: null };
    }

    const startedAt = Date.now();
    const solved = solveCube(startCube, tables, {
        timeLimitMs: UPPER_BOUND_TIME_MS,
        nodeLimit: UPPER_BOUND_NODE_LIMIT,
    });
    const upperBoundMs = Date.now() - startedAt;
    if (!solved) {
        return { ...result, provenLowerBound, upperBound: null, upperBoundMs };
    }

    const endCube = applyMoves(startCube, solved.moves);
    if (!isSolved(endCube)) {
        return { ...result, provenLowerBound, upperBound: null, upperBoundMs };
    }

    return {
        ...result,
        provenLowerBound,
        upperBound: {
            length: solved.moves.length,
            text: solved.moves.map((move) => MOVE_NAMES[move]).join(" "),
        },
        upperBoundMs,
    };
}

function cubeFromData(data) {
    if (data?.cp && data.co && data.ep && data.eo) {
        const cube = new CubieCube();
        cube.cp = [...data.cp];
        cube.co = [...data.co];
        cube.ep = [...data.ep];
        cube.eo = [...data.eo];
        return cube;
    }
    return applyMoves(new CubieCube(), stringToMoves(data?.moves || ""));
}

export async function runOptimalSearch(request, signal, postProgress) {
    const tables = await getTables();
    const start = cubeFromData(request.start);
    const result = searchHtmOptimal(start, {
        tables,
        maxDepth: request.maxDepth,
        nodeLimit: request.nodeLimit,
        timeLimitMs: request.timeLimitMs,
        signal,
        onProgress: postProgress,
    });
    const settled = withUpperBound(result, start, tables, signal);
    return {
        ...settled,
        text: settled.moves ? settled.moves.map((move) => MOVE_NAMES[move]).join(" ") : "",
    };
}

if (typeof self !== "undefined") {
    const controllers = new Map();

    self.onmessage = async (event) => {
        const { id, type, ...request } = event.data || {};
        if (type === "cancel") {
            controllers.get(id)?.abort();
            return;
        }
        if (type !== "search") return;

        const controller = new AbortController();
        controllers.set(id, controller);
        try {
            self.postMessage({ id, type: "progress", data: { phase: "tables" } });
            const result = await runOptimalSearch(request, controller.signal, (data) => {
                self.postMessage({ id, type: "progress", data });
            });
            self.postMessage({ id, type: "result", data: result });
        } catch (error) {
            self.postMessage({ id, type: "error", error: error.message });
        } finally {
            controllers.delete(id);
        }
    };
}
