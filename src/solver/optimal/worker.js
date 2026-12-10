import { CubieCube, MOVE_NAMES, applyMoves, stringToMoves } from "../../scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../../scramble/wca/puzzles/333/tables.js";
import { searchHtmOptimal } from "./search.js";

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
    return {
        ...result,
        text: result.moves ? result.moves.map((move) => MOVE_NAMES[move]).join(" ") : "",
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
