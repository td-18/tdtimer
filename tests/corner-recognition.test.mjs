import test from "node:test";
import assert from "node:assert/strict";

import {
    BLD_INDEX,
    CORNERS,
    URF_INDEX,
    buildCornerQuestion,
    cornerAccuracy,
    cornerLabel,
    cornerMask,
    cornerMaskIndex,
    cornerOptionSVG,
    createCornerQuestionPicker,
} from "../src/cornerRecognitionTraining.js";

function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function assertCooldowns(sequence, label) {
    let lastUrf = -1;
    for (let i = 0; i < sequence.length; i += 1) {
        if (sequence[i] !== URF_INDEX) continue;
        if (lastUrf >= 0) {
            assert.equal(i - lastUrf > 20, true, `${label} 的 URF 冷却未生效（第 ${i} 次）`);
        }
        lastUrf = i;
    }
    for (let i = 1; i < sequence.length; i += 1) {
        const value = sequence[i];
        if (value === URF_INDEX || value !== sequence[i - 1]) continue;
        const end = Math.min(i + 11, sequence.length);
        assert.equal(
            sequence.slice(i + 1, end).includes(value),
            false,
            `${label} 连续 2 次后未排除 ${CORNERS[value].key}`
        );
    }
}

test("三阶共有 8 个唯一角块，顺序与 cubing.js 角块轨道一致", () => {
    assert.equal(CORNERS.length, 8);
    assert.equal(new Set(CORNERS.map((corner) => corner.key)).size, 8);
    assert.deepEqual(
        CORNERS.map((corner) => corner.key),
        ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"]
    );
    CORNERS.forEach((corner, index) => {
        assert.equal(corner.index, index);
        assert.equal(corner.faces.length, 3);
        assert.equal(new Set(corner.colors).size, 3);
    });
});

test("只有显示角位应用冷却，答案角块随角位完全随机", () => {
    const picker = createCornerQuestionPicker({ random: seededRandom(20261205) });
    const picks = Array.from({ length: 80 }, () => picker.next());
    assertCooldowns(picks.map((pick) => pick.position), "显示角位");

    const questions = picks.map((pick) => buildCornerQuestion(pick));
    const positions = new Set(questions.map((question) => question.position));
    assert.equal(positions.size, 8);
    questions.forEach((question) => {
        assert.equal(question.pieceIndex, question.position);
        assert.equal(question.piece, CORNERS[question.position]);
    });
});

test("除 DBL 外保持默认顶前右视角，DBL 才转到顶前左", () => {
    for (let position = 0; position < 8; position += 1) {
        const question = buildCornerQuestion({ position });
        if (position === BLD_INDEX) {
            assert.deepEqual(question.view, { latitude: 35.264, longitude: -45 });
            assert.equal(
                ["x2", "x z", "x' y'"].includes(question.setupAlg),
                true
            );
        } else {
            assert.deepEqual(question.view, { latitude: 35.264, longitude: 45 });
            assert.equal(question.setupAlg, "");
        }
    }
});

test("题目答案是目标角位上的本位角块", () => {
    for (let position = 0; position < 8; position += 1) {
        const question = buildCornerQuestion({ position });
        assert.equal(question.position, position);
        assert.equal(question.positionKey, CORNERS[position].key);
        assert.equal(question.pieceIndex, position);
        assert.equal(question.piece.key, CORNERS[position].key);
        assert.equal(question.scramble, "");
        assert.equal(question.options.length, 8);
        assert.equal(new Set(question.options.map((option) => option.corner.key)).size, 8);
        assert.equal(
            question.options.some((option) => option.corner.key === question.piece.key),
            true
        );
        question.options.forEach((option) => {
            assert.equal([0, 1, 2].includes(option.orientation), true);
        });
    }
});

test("掩码角块顺序把 UFL / UBR 正确映射", () => {
    const mapping = Array.from({ length: 8 }, (_, index) => cornerMaskIndex(index));
    assert.deepEqual(mapping, [0, 3, 2, 1, 4, 5, 6, 7]);
    assert.deepEqual([...mapping].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
    // CORNERS[3] 是 UBR，cubing.js 掩码里 UBR 的索引是 1。
    assert.equal(cornerMaskIndex(3), 1);
    // CORNERS[1] 是 UFL，cubing.js 掩码里 UFL 的索引是 3。
    assert.equal(cornerMaskIndex(1), 3);
});

test("掩码只保留目标角块和可选中心块", () => {
    const mask = cornerMask(3, true);
    const corners = mask.orbits.CORNERS.pieces;
    assert.equal(corners.length, 8);
    const targetIndex = cornerMaskIndex(3);
    corners.forEach((piece, index) => {
        const expected = index === targetIndex ? "regular" : "ignored";
        assert.deepEqual(piece.facelets, Array(5).fill(expected));
    });
    assert.equal(mask.orbits.EDGES.pieces.length, 12);
    mask.orbits.EDGES.pieces.forEach((piece) => {
        assert.deepEqual(piece.facelets, Array(5).fill("ignored"));
    });
    assert.equal(mask.orbits.CENTERS.pieces.length, 6);
    mask.orbits.CENTERS.pieces.forEach((piece) => {
        assert.deepEqual(piece.facelets, Array(5).fill("regular"));
    });

    const hiddenCenters = cornerMask(0, false);
    hiddenCenters.orbits.CENTERS.pieces.forEach((piece) => {
        assert.deepEqual(piece.facelets, Array(5).fill("ignored"));
    });
});

test("选项图标展示三种颜色，方向不同时排布不同", () => {
    CORNERS.forEach((corner) => {
        const svg = cornerOptionSVG(corner, 0);
        assert.equal((svg.match(/class="cornerOptionSticker"/g) || []).length, 3);
        assert.equal(cornerLabel(corner).length, 3);
    });
    assert.notEqual(cornerOptionSVG(CORNERS[0], 0), cornerOptionSVG(CORNERS[0], 1));
});

test("正确率按答对数四舍五入", () => {
    assert.equal(cornerAccuracy(8, 8), 100);
    assert.equal(cornerAccuracy(2, 3), 67);
    assert.equal(cornerAccuracy(0, 0), 0);
});
