import test from "node:test";
import assert from "node:assert/strict";
import { ROUX_CMLL_EO_CONTROL_ROWS, ROUX_CMLL_EO_PRESERVE_ROWS } from "../data/roux-cmll-eo.js";
import { applyRouxMoves, parseRouxAlg } from "../src/roux/moves.js";
import {
    isRouxLeftBlockSolved,
    isRouxRightBlockSolved,
    isRouxTopCornersSolved,
    rouxCubeFromAlg,
} from "../src/roux/stages.js";
import { invertAlg } from "../src/algInverse.js";
import { ROUX_CATEGORY_GROUPS } from "../src/formulaSets.js";

const LSE_EDGES = [0, 1, 2, 3, 5, 7];

function verifyAgainstBase(baseAlg, candidateAlg) {
    const setup = rouxCubeFromAlg(invertAlg(baseAlg));
    const parsed = parseRouxAlg(candidateAlg);
    assert.ok(parsed.moves.length > 0, `empty alg: ${candidateAlg}`);
    const c = applyRouxMoves(setup.clone(), parsed.moves);
    assert.ok(isRouxLeftBlockSolved(c) && isRouxRightBlockSolved(c), `blocks broken: ${candidateAlg}`);
    for (const postU of ["", "U", "U2", "U'"]) {
        const c2 = postU ? applyRouxMoves(c.clone(), parseRouxAlg(postU).moves) : c;
        if (isRouxTopCornersSolved(c2)) {
            return LSE_EDGES.filter((id) => c2.eo[id] !== 0).join(",");
        }
    }
    assert.fail(`top corners not solved: ${candidateAlg} (base: ${baseAlg})`);
}

test("ROUX_CATEGORY_GROUPS.advanced 包含 CMLL 控 EO 与 CMLL 保 EO", () => {
    assert.ok(ROUX_CATEGORY_GROUPS.advanced.includes("CMLL 控 EO"));
    assert.ok(ROUX_CATEGORY_GROUPS.advanced.includes("CMLL 保 EO"));
});

test("CMLL 保 EO：42 态全部保持双桥、复原顶角且保持 6 棱 EO", () => {
    assert.equal(ROUX_CMLL_EO_PRESERVE_ROWS.length, 42);
    for (const [name, alg] of ROUX_CMLL_EO_PRESERVE_ROWS) {
        const badKey = verifyAgainstBase(alg, alg);
        assert.equal(badKey, "", `${name} 应保持 6 棱 EO，实际翻转: ${badKey}`);
    }
});

test("CMLL 控 EO：42 态全部保持双桥、复原顶角，且同态备选产生不同 EO 效果", () => {
    assert.equal(ROUX_CMLL_EO_CONTROL_ROWS.length, 42);
    for (let i = 0; i < ROUX_CMLL_EO_CONTROL_ROWS.length; i += 1) {
        const [name, primaryAlg, algs] = ROUX_CMLL_EO_CONTROL_ROWS[i];
        const [preserveName, preserveAlg] = ROUX_CMLL_EO_PRESERVE_ROWS[i];
        assert.equal(name, preserveName);
        assert.ok(Array.isArray(algs) && algs.length >= 2, `${name} 至少需要 2 条不同 EO 效果的公式`);
        assert.equal(primaryAlg, algs[0]);
        const eoKeys = new Set();
        for (const alg of algs) {
            eoKeys.add(verifyAgainstBase(preserveAlg, alg));
        }
        assert.equal(eoKeys.size, algs.length, `${name} 存在重复 EO 效果公式`);
        assert.ok(eoKeys.has(""), `${name} 应包含一条保持 EO 的公式`);
    }
});
