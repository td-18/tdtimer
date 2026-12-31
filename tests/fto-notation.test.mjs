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
    const source = readFileSync(new URL("../data/cuberoot.js", import.meta.url), "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);
    const fto = sandbox.window.CubeRootDB.fto;
    let total = 0;

    for (const [cat, rows] of Object.entries(fto)) {
        for (const [name, alg] of rows) {
            const normalized = normalizeFormulaAlg("fto", alg);
            assert.ok(normalized, `${cat}/${name} 换算为空`);
            for (const token of normalized.split(/\s+/)) {
                assert.match(token, ALLOWED, `${cat}/${name} 含不支持的 token: ${token}`);
            }
            const inverted = invertAlg(normalized);
            for (const token of inverted.split(/\s+/)) {
                assert.match(token, ALLOWED, `${cat}/${name} 求逆后含不支持的 token: ${token}`);
            }
            total++;
        }
    }

    assert.equal(total, 215);
});
