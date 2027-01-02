import test from "node:test";
import assert from "node:assert/strict";

import {
    applyMoves,
    encodeCube,
    stringToMoves,
} from "../src/scramble/wca/puzzles/222/cubie.js";
import {
    getTables,
    packDistanceTable,
    unpackDistanceTable,
} from "../src/scramble/wca/puzzles/222/tables.js";
import {
    evaluateErgonomics,
    filterTwoByTwoSolutions,
    parseTwoByTwoState,
    solveTwoByTwo,
} from "../src/solver/twoByTwo.js";
import {
    classifyBottomFace,
    isBottomFaceSolved,
    isBottomLayerSolved,
    reframeCubeToBottom,
    solveTwoByTwoMethod,
} from "../src/solver/twoByTwoMethods.js";

test("二阶预计算表：加载走 precomputed、编解码往返、缺失时自动降级 BFS", async () => {
    const tables = await getTables();
    assert.equal(tables.source, "precomputed");
    assert.equal(tables.maxDepth, 11);
    assert.equal(tables.distance[0], 0);

    const packed = packDistanceTable(tables.distance);
    assert.equal(packed.byteLength, 1837080);
    const unpacked = unpackDistanceTable(packed);
    assert.equal(unpacked.length, tables.distance.length);
    for (const idx of [0, 1, 729, 123456, 3674159]) {
        assert.equal(unpacked[idx], tables.distance[idx]);
    }

    // 传入不存在的预计算地址时应自动降级到运行时 BFS（不抛错）
    const fallback = await getTables(null, {
        precomputedUrl: new URL("../data/222-distance-table/not-found.bin.gz", import.meta.url),
    });
    assert.equal(fallback.source, "bfs");
    assert.equal(fallback.distance[123456], tables.distance[123456]);
});

test("二阶多解求解器：枚举全部最短解、次优解与动作集限定", async () => {
    const scramble = "F R U R' U' F' R U2 R'";
    const startCube = parseTwoByTwoState(scramble);

    const opt = await solveTwoByTwo(scramble, {
        allowedFaces: ["U", "R", "F"],
        extraDepth: 0,
        limit: 50,
    });
    assert.equal(opt.optimalLength, opt.lowerBound);
    assert.ok(opt.solutions.length >= 1);
    for (const sol of opt.solutions) {
        assert.equal(sol.verified, true);
        assert.equal(sol.htm, opt.optimalLength);
        assert.equal(encodeCube(applyMoves(startCube, sol.moves)), 0);
        for (const f of sol.faces) {
            assert.ok(["U", "R", "F"].includes(f), `越界动作面: ${f}`);
        }
    }

    const sub = await solveTwoByTwo(scramble, {
        allowedFaces: ["U", "R", "F"],
        extraDepth: 1,
        limit: 50,
    });
    assert.ok(sub.solutions.length >= opt.solutions.length);
    assert.ok(sub.solutions.some((s) => s.htm === opt.optimalLength + 1));

    // <R, U> 二面子群求解
    const sune = await solveTwoByTwo("R U2 R' U' R U' R'", {
        allowedFaces: ["R", "U"],
        extraDepth: 0,
        limit: 10,
    });
    assert.equal(sune.optimalLength, 7);
    assert.ok(sune.solutions.length >= 1);
    assert.equal(sune.solutions[0].verified, true);
    assert.ok(sune.solutions[0].faces.every((f) => f === "R" || f === "U"));

    // 禁用 180° 双转
    const qtmOnly = await solveTwoByTwo("R2 U2", {
        allowedFaces: ["U", "R"],
        allowedPowers: [1, 3],
        extraDepth: 0,
        limit: 10,
    });
    assert.equal(qtmOnly.optimalLength, 4);
    assert.ok(qtmOnly.solutions.every((s) => s.doubleTurns === 0));
});

test("二阶手感评分与公式特征筛选", () => {
    const ru = evaluateErgonomics("R U R' U'");
    const fb = evaluateErgonomics("B D B' D'");
    assert.equal(ru.htm, 4);
    assert.equal(ru.hasTrigger, true);
    assert.ok(ru.score < fb.score, "R/U 顺手公式评分应优于 B/D 公式");

    const { kept, rejected } = filterTwoByTwoSolutions(
        [
            { movesText: "R U R' U'", verified: true, ...ru },
            { movesText: "B D B' D'", verified: true, ...fb },
        ],
        { bannedFaces: ["B"], sortBy: "ergonomics" }
    );
    assert.equal(kept.length, 1);
    assert.equal(kept[0].movesText, "R U R' U'");
    assert.equal(rejected.length, 1);
});

test("二阶分阶段 / 方法向求解：一面、一层、Ortega、CLL、EG 均独立复核", async () => {
    const scramble = "R U2 F' R' U F2 U' R2 F";
    const startCube = parseTwoByTwoState(scramble);

    // 一面
    const faceRes = await solveTwoByTwoMethod(scramble, "face", { colorNeutral: true, limit: 5 });
    assert.ok(faceRes.solutions.length >= 1);
    for (const sol of faceRes.solutions) {
        assert.equal(sol.verified, true);
        const reframed = reframeCubeToBottom(startCube, sol.bottomFace);
        const end = applyMoves(reframed, stringToMoves(sol.movesText));
        assert.equal(isBottomFaceSolved(end), true);
        assert.ok(["EG-0", "EG-1", "EG-2"].includes(classifyBottomFace(end)));
    }

    // 一层
    const layerRes = await solveTwoByTwoMethod(scramble, "layer", { colorNeutral: true, limit: 5 });
    assert.ok(layerRes.solutions.length >= 1);
    for (const sol of layerRes.solutions) {
        assert.equal(sol.verified, true);
        const reframed = reframeCubeToBottom(startCube, sol.bottomFace);
        const end = applyMoves(reframed, stringToMoves(sol.movesText));
        assert.equal(isBottomLayerSolved(end), true);
    }

    // Ortega / CLL / EG
    for (const method of ["ortega", "cll", "eg"]) {
        const res = await solveTwoByTwoMethod(scramble, method, {
            colorNeutral: true,
            limit: 4,
        });
        assert.ok(res.plans.length >= 1, `${method} 应返回至少一条方案`);
        for (const plan of res.plans) {
            assert.equal(plan.verified, true, `${method} 方案应通过复核`);
            const reframed = reframeCubeToBottom(startCube, plan.bottomFace);
            const end = applyMoves(reframed, stringToMoves(plan.movesText));
            assert.equal(encodeCube(end), 0, `${method} 组合解法应复原二阶`);
        }
    }
});
