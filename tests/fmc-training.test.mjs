import test from "node:test";
import assert from "node:assert/strict";

import {
    CubieCube,
    applyMoves,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import {
    DR_CONDITIONS,
    FMC_EDGES,
    FMC_STEPS,
    HTR_CHOICES,
    analyzeFmcCube,
    createFmcQuestionPicker,
} from "../src/fmc/stages.js";
import { FMC_DEFAULT_VIEW, renderFmcCube3D } from "../src/fmcTraining.js";

function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function cubeFromAlg(alg) {
    return applyMoves(new CubieCube(), stringToMoves(alg));
}

const UD_COLORS = new Set(["u", "d"]);
const FB_COLORS = new Set(["f", "b"]);
const SIDE_COLORS = new Set(["r", "l"]);

// 用面片颜色独立复核坏棱：每个棱的第一张贴纸都在当前位置的主面上
// （U/D 层位置在 U/D 面，中层位置在 F/B 面）。
function visualBadEdges(facelets) {
    const bad = [];
    FMC_EDGES.forEach((edge) => {
        const [faceColor, otherColor] = edge.stickers.map((index) => facelets[index]);
        const colors = [faceColor, otherColor];
        const hasUorD = colors.some((color) => UD_COLORS.has(color));
        const primary = hasUorD
            ? colors.find((color) => UD_COLORS.has(color))
            : colors.find((color) => FB_COLORS.has(color));
        const oriented = edge.index < 8
            ? (faceColor === primary
                || (FB_COLORS.has(faceColor) && SIDE_COLORS.has(otherColor)))
            : faceColor === primary;
        if (!oriented) bad.push(edge.index);
    });
    return bad;
}

test("FMC 三条训练步骤与选项定义完整", () => {
    assert.deepEqual(FMC_STEPS.map((step) => step.id), ["eo", "dr", "htr"]);
    assert.equal(DR_CONDITIONS.length, 3);
    assert.deepEqual(HTR_CHOICES.map((choice) => choice.id), ["htr", "fake-htr", "not-dr"]);
    assert.equal(FMC_EDGES.length, 12);
    assert.equal(new Set(FMC_EDGES.flatMap((edge) => edge.stickers)).size, 24);
    FMC_EDGES.forEach((edge, index) => {
        assert.equal(edge.index, index);
        assert.equal(edge.stickers.length, 2);
    });
});

test("EO 坏棱判定与面片颜色视觉规则一致", () => {
    const picker = createFmcQuestionPicker({ random: seededRandom(20261224) });
    for (let i = 0; i < 80; i += 1) {
        const question = picker.next("eo");
        const cube = cubeFromAlg(question.alg);
        const info = analyzeFmcCube(cube);
        assert.deepEqual(question.answer.badEdges, info.badEdges);
        assert.deepEqual(
            visualBadEdges(question.facelets),
            question.answer.badEdges,
            `第 ${i} 题视觉规则与模型不一致`
        );
    }
    assert.deepEqual(
        visualBadEdges("uuuuuuuuurrrrrrrrrfffffffffdddddddddlllllllllbbbbbbbbb"),
        []
    );
});

test("DR/HTR 判定：基本转动样例", () => {
    const solved = new CubieCube();
    const solvedInfo = analyzeFmcCube(solved);
    assert.equal(solvedInfo.dr, true);
    assert.equal(solvedInfo.htr, true);
    assert.equal(solvedInfo.stage, "htr");

    const u = cubeFromAlg("U");
    const uInfo = analyzeFmcCube(u);
    assert.equal(uInfo.dr, true);
    assert.equal(uInfo.htr, false);
    assert.equal(uInfo.stage, "fake-htr");

    const u2 = cubeFromAlg("U2");
    assert.equal(analyzeFmcCube(u2).htr, true);
    assert.equal(analyzeFmcCube(cubeFromAlg("R2")).htr, true);
    assert.equal(analyzeFmcCube(cubeFromAlg("U2 D2 R2 L2 F2 B2")).htr, true);

    const f = analyzeFmcCube(cubeFromAlg("F"));
    assert.equal(f.conditions.edgesOriented, false);
    assert.equal(f.dr, false);
    assert.equal(f.stage, "not-dr");

    const r = analyzeFmcCube(cubeFromAlg("R"));
    assert.equal(r.conditions.edgesOriented, true);
    assert.equal(r.conditions.cornersOriented, false);
    assert.equal(r.conditions.sliceSolved, false);
    assert.equal(r.dr, false);
    assert.equal(r.stage, "not-dr");
});

test("出题器：EO / DR / HTR 题面与答案自洽，类别均衡", () => {
    const picker = createFmcQuestionPicker({ random: seededRandom(20261224) });

    for (let i = 0; i < 12; i += 1) {
        const question = picker.next("eo");
        assert.equal(question.step, "eo");
        assert.equal(question.facelets.length, 54);
        assert.ok(question.alg.split(" ").length >= 18);
        const info = analyzeFmcCube(cubeFromAlg(question.alg));
        assert.deepEqual(question.answer.badEdges, info.badEdges);
    }

    const drSeen = { true: 0, false: 0 };
    for (let i = 0; i < 60; i += 1) {
        const question = picker.next("dr");
        assert.equal(question.step, "dr");
        assert.equal(question.facelets.length, 54);
        const info = analyzeFmcCube(cubeFromAlg(question.alg));
        assert.deepEqual(question.answer.conditions, info.conditions);
        assert.equal(question.answer.dr, info.dr);
        assert.equal(
            question.answer.dr,
            Object.values(question.answer.conditions).every(Boolean)
        );
        drSeen[String(question.answer.dr)] += 1;
    }
    assert.ok(drSeen.true >= 12, "DR 题中应有一定比例是 DR 状态");
    assert.ok(drSeen.false >= 24, "DR 题中应有一定比例是非 DR 状态");

    const htrSeen = new Map();
    for (let i = 0; i < 60; i += 1) {
        const question = picker.next("htr");
        assert.equal(question.step, "htr");
        const info = analyzeFmcCube(cubeFromAlg(question.alg));
        assert.equal(question.answer.stage, info.stage);
        assert.equal(question.answer.expectedStage, info.stage);
        assert.equal(question.answer.dr, info.dr);
        assert.equal(question.answer.htr, info.htr);
        htrSeen.set(info.stage, (htrSeen.get(info.stage) || 0) + 1);
    }
    assert.ok((htrSeen.get("htr") || 0) >= 12);
    assert.ok((htrSeen.get("fake-htr") || 0) >= 12);
    assert.ok((htrSeen.get("not-dr") || 0) >= 12);
});

test("3D 视图：默认显示三个面，切视角不改状态且能覆盖全部棱", () => {
    const facelets = "uuuuuuuuurrrrrrrrrfffffffffdddddddddlllllllllbbbbbbbbb";
    const plain = renderFmcCube3D(facelets);
    // 默认能看到 U / F / R 三个面，共 27 格；其中 12 格属于棱贴纸。
    assert.equal((plain.match(/<polygon /g) || []).length, 27);
    assert.equal((plain.match(/data-fmc-edge=/g) || []).length, 12);
    assert.equal((plain.match(/fmcEdgeStickerClickable/g) || []).length, 0);
    assert.equal((plain.match(/viewBox="-1.85 -1.85 3.7 3.7"/g) || []).length, 1);

    const seenEdges = new Set();
    const views = [
        [FMC_DEFAULT_VIEW.yaw, FMC_DEFAULT_VIEW.pitch],
        [FMC_DEFAULT_VIEW.yaw + Math.PI / 2, FMC_DEFAULT_VIEW.pitch],
        [FMC_DEFAULT_VIEW.yaw + Math.PI, FMC_DEFAULT_VIEW.pitch],
        [FMC_DEFAULT_VIEW.yaw - Math.PI / 2, FMC_DEFAULT_VIEW.pitch],
        [FMC_DEFAULT_VIEW.yaw, -FMC_DEFAULT_VIEW.pitch],
        [FMC_DEFAULT_VIEW.yaw + Math.PI, -FMC_DEFAULT_VIEW.pitch],
    ];
    for (const [yaw, pitch] of views) {
        const svg = renderFmcCube3D(facelets, { yaw, pitch });
        assert.equal((svg.match(/<polygon /g) || []).length, 27);
        for (const match of svg.matchAll(/data-fmc-edge="(\d+)"/g)) {
            seenEdges.add(Number(match[1]));
        }
    }
    assert.deepEqual([...seenEdges].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i));

    const interactive = renderFmcCube3D(facelets, {
        interactive: true,
        edgeMarks: { 0: "selected", 1: "correct", 8: "wrong", 6: "missed" },
    });
    assert.equal((interactive.match(/fmcEdgeStickerClickable/g) || []).length, 12);
    // 默认视角 U/F/R 下，UR(0) / UF(1) / FR(8) 各在两个可见面上有两张贴纸；
    // DL(6) 在不可见的 D/L 面，不应出现标记。
    assert.equal((interactive.match(/fmcEdge-selected/g) || []).length, 2);
    assert.equal((interactive.match(/fmcEdge-correct/g) || []).length, 2);
    assert.equal((interactive.match(/fmcEdge-wrong/g) || []).length, 2);
    assert.equal((interactive.match(/fmcEdge-missed/g) || []).length, 0);

    const rotated = renderFmcCube3D(facelets, {
        yaw: FMC_DEFAULT_VIEW.yaw + Math.PI,
        edgeMarks: { 6: "missed" },
    });
    assert.equal((rotated.match(/fmcEdge-missed/g) || []).length, 1);
    // 切视角只是重新投影同一份 facelets，棱贴纸仍可继续点击标记。
    assert.equal((rotated.match(/data-fmc-edge=/g) || []).length, 12);
});
