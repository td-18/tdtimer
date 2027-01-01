import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

import { normalizeFormulaAlg } from "../src/algNotation.js";
import { invertAlg } from "../src/algInverse.js";

const ALLOWED = /^(?:2?(?:U|D|F|B|R|L|BL|BR)|(?:u|d|f|b|r|l|bl|br))'?$/;

test("FTO 旧 Bencisco 记法换算为 cubing.js 支持的固定朝向记法", () => {
    assert.equal(
        normalizeFormulaAlg("fto", "Ro R' U R' D' R U' R' D R' Ro'"),
        "F' BR F' L' F BR' F' L F'"
    );
    assert.equal(normalizeFormulaAlg("fto", "S"), "F' BR F BR'");
    assert.equal(normalizeFormulaAlg("fto", "H"), "F BL' F' BL");
    assert.equal(normalizeFormulaAlg("fto", "Rt2 U Ro' Rw Rs'"), "F bl 2BL'");
});

test("全部 FTO 公式换算后只剩 cubing.js FTO 记法", () => {
    const source = readFileSync(new URL("../data/cuberoot/cuberoot.js", import.meta.url), "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);
    const fto = sandbox.window.CubeRootDB.fto;
    const expectedCounts = {
        L2C: 50,
        LBT: 79,
        "1LP": 11,
        TCP: 18,
        "1L3T": 179,
        PF: 10,
        TL: 5,
        LT: 3,
    };
    let cases = 0;
    let formulas = 0;

    assert.deepEqual(Object.keys(fto), Object.keys(expectedCounts));
    for (const [cat, rows] of Object.entries(fto)) {
        assert.equal(rows.length, expectedCounts[cat], `${cat} 题量不一致`);
        for (const [name, alg, extraAlgs] of rows) {
            const algs = Array.isArray(extraAlgs) ? extraAlgs : [alg];
            assert.equal(algs[0], alg, `${cat}/${name} 主公式与备选列表不一致`);
            for (const item of algs) {
                const normalized = normalizeFormulaAlg("fto", item);
                assert.ok(normalized, `${cat}/${name} 换算为空`);
                for (const token of normalized.split(/\s+/)) {
                    assert.match(token, ALLOWED, `${cat}/${name} 含不支持的 token: ${token}`);
                }
                const inverted = invertAlg(normalized);
                for (const token of inverted.split(/\s+/)) {
                    assert.match(token, ALLOWED, `${cat}/${name} 求逆后含不支持的 token: ${token}`);
                }
                formulas++;
            }
            cases++;
        }
    }

    assert.equal(cases, 355);
    assert.equal(formulas, 493);
});
