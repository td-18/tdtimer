import test from "node:test";
import assert from "node:assert/strict";

import { CubieCube } from "../src/scramble/wca/puzzles/333/cubie.js";
import {
    ROUX_MOVE_NAMES,
    applyRouxMoves,
    decodeRouxCompactMoves,
    encodeRouxCompactMoves,
    formatRouxMoves,
    parseRouxAlg,
    simplifyRouxMoves,
} from "../src/roux/moves.js";

function sameCube(a, b) {
    return JSON.stringify({ cp: a.cp, co: a.co, ep: a.ep, eo: a.eo })
        === JSON.stringify({ cp: b.cp, co: b.co, ep: b.ep, eo: b.eo });
}

test("M / E / S 只动中层棱，M2 与两次 M 等价", () => {
    const solved = new CubieCube();
    const m = applyRouxMoves(solved, parseRouxAlg("M").moves);
    assert.deepEqual(m.cp, [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(m.co, [0, 0, 0, 0, 0, 0, 0, 0]);
    assert.equal(m.ep[1], 3);
    assert.equal(m.ep[3], 7);
    assert.equal(m.eo[1], 1);
    assert.equal(m.eo[3], 1);

    const twice = applyRouxMoves(applyRouxMoves(solved, parseRouxAlg("M").moves), parseRouxAlg("M").moves);
    const m2 = applyRouxMoves(solved, parseRouxAlg("M2").moves);
    assert.ok(sameCube(twice, m2));

    const e = applyRouxMoves(solved, parseRouxAlg("E").moves);
    assert.equal(e.ep[8], 9);
    assert.equal(e.eo[8], 1);
    const s = applyRouxMoves(solved, parseRouxAlg("S").moves);
    assert.equal(s.ep[0], 2);
    assert.equal(s.eo[0], 1);
});

test("逆动作还原，宽层与转体按标准展开", () => {
    const solved = new CubieCube();
    assert.ok(sameCube(
        applyRouxMoves(solved, parseRouxAlg("M E S' M' E' S").moves),
        solved
    ));

    for (const [wide, expanded] of [
        ["r", "R M'"],
        ["r'", "R' M"],
        ["l", "L M"],
        ["l'", "L' M'"],
        ["u", "U E'"],
        ["u'", "U' E"],
        ["d", "D E"],
        ["d'", "D' E'"],
        ["f", "F S"],
        ["f'", "F' S'"],
        ["b", "B S'"],
        ["b'", "B' S"],
        ["x", "R M' L'"],
        ["y", "U E' D'"],
        ["z", "F S B'"],
    ]) {
        assert.deepEqual(
            parseRouxAlg(wide).moves,
            parseRouxAlg(expanded).moves,
            `${wide} 应等价于 ${expanded}`
        );
    }
    for (const token of ["r", "l", "u", "d", "f", "b", "x", "y", "z"]) {
        assert.ok(sameCube(
            applyRouxMoves(solved, parseRouxAlg(`${token} ${token}'`).moves),
            solved
        ), `${token} 与逆动作应还原`);
    }
});

test("STM 口径：宽层 / 中层算 1 步，转体不算步数", () => {
    const parsed = parseRouxAlg("x r U' M2 [注释] y'");
    assert.equal(parsed.tokenCount, 5);
    assert.equal(parsed.stm, 3);
    assert.equal(parsed.rotations, 2);
    assert.equal(parsed.moves.length, 3 + 2 + 1 + 1 + 3);
    assert.equal(formatRouxMoves(parseRouxAlg("r U").moves), "R M' U");
    assert.equal(ROUX_MOVE_NAMES.length, 27);
});

test("动作化简会跨抵消合并同组动作", () => {
    const moves = parseRouxAlg("R U U' R2 R").moves;
    assert.deepEqual(simplifyRouxMoves(moves), []);
    assert.deepEqual(
        simplifyRouxMoves(parseRouxAlg("r M").moves),
        parseRouxAlg("R").moves
    );
});

test("紧凑单字符动作编码可往返", () => {
    const moves = [0, 5, 17, 18, 20, 26];
    const compact = encodeRouxCompactMoves(moves);
    assert.equal(compact.length, moves.length);
    assert.deepEqual(decodeRouxCompactMoves(compact), moves);
    assert.throws(() => decodeRouxCompactMoves("!"), /非法紧凑动作字符/);
});

test("未知或超范围记号给出明确错误", () => {
    assert.throws(() => parseRouxAlg("3Rw"), /只支持两层宽转/);
    assert.throws(() => parseRouxAlg("Q"), /无法识别/);
    assert.throws(() => parseRouxAlg("3Rw"), /只支持两层宽转/);
    assert.throws(() => parseRouxAlg("2R"), /无法识别/);
    assert.throws(() => applyRouxMoves(new CubieCube(), [99]), /非法桥式动作下标/);
});
