import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { safeRandom } from "../src/state.js";
import {
    STAY_OPTIONS,
    analyzeAufCase,
    buildAufQuestion,
    getAufCasesForSet,
    getZbllAufFamilies,
    normalizeCustomAlg,
    resolveCaseAlg,
    stayingSlotsToKey,
} from "../src/aufTraining.js";

function loadCubeRootDB() {
    const source = fs.readFileSync(new URL("../data/cuberoot/cuberoot.js", import.meta.url), "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);
    return sandbox.window.CubeRootDB;
}

function loadPllCases() {
    return loadCubeRootDB()["3x3"]["PLL"];
}

test("safeRandom 省略随机源时回退 Math.random，供 AUF 出题直接调用", () => {
    const value = safeRandom();
    assert.equal(Number.isFinite(value), true);
    assert.equal(value >= 0 && value < 1, true);
});

test("21 个 PLL 不动贴纸均实时算出且与 AUF 无关", () => {
    const plls = loadPllCases();
    assert.equal(plls.length, 21);

    const validKeys = new Set(STAY_OPTIONS.map((opt) => opt.value));
    for (const [name, alg] of plls) {
        const result = analyzeAufCase(alg);
        const key = stayingSlotsToKey(result.stayingSlots);
        assert.ok(validKeys.has(key), `${name} 得到了无效分类 ${key}`);
        assert.equal(result.steps.length > 1, true, `${name} 应生成分步回放步骤`);
    }
});

test("公式取逆后加 U^k 出题，所需 AUF 实时算为 U^-k", () => {
    const plls = loadPllCases();
    const expectedAuf = ["", "U'", "U2", "U"];
    for (const [name, alg] of plls) {
        const analyzed = analyzeAufCase(alg);
        if (analyzed.orientationChanged) continue;
        for (let k = 0; k < 4; k++) {
            const q = buildAufQuestion({ key: `PLL:${name}`, name, alg, aufK: k });
            assert.equal(q.answerAuf, expectedAuf[k], `${name} k=${k} AUF 错误`);
            assert.equal(q.stayingKey, analyzed.stayingKey, `${name} k=${k} 不动贴纸应与 AUF 无关`);
            assert.equal(q.steps.length > 1, true, `${name} 应生成分步回放步骤`);
        }
    }
});

test("含旋转公式（如 V）能标记旋转提示并实时算出答案", () => {
    const plls = loadPllCases();
    const vEntry = plls.find(([name]) => name === "V");
    assert.ok(vEntry);
    const q = buildAufQuestion({ key: "PLL:V", name: "V", alg: vEntry[1], aufK: 1 });
    assert.equal(q.hasRotation, true);
    assert.equal(["", "U", "U2", "U'"].includes(q.answerAuf), true);
});

test("ZBLL 按 7 大类分组加载且全部 472 题可实时算出分类与回放步骤", () => {
    const db = loadCubeRootDB();
    const families = getZbllAufFamilies(db);
    assert.deepEqual(
        families.map((f) => f.key),
        ["AS", "H", "L", "Pi", "S", "T", "U"]
    );
    const allCases = getAufCasesForSet("ZBLL", db);
    assert.equal(allCases.length, 472);

    const validKeys = new Set(STAY_OPTIONS.map((opt) => opt.value));
    for (const item of allCases) {
        const result = analyzeAufCase(item.originalAlg);
        assert.ok(validKeys.has(result.stayingKey), `${item.name} 得到了无效分类 ${result.stayingKey}`);
        assert.equal(result.steps.length > 1, true, `${item.name} 应生成分步回放步骤`);
    }
});

test("ZBLL 抽样出题加 U^k 后所需 AUF 实时算为 U^-k", () => {
    const db = loadCubeRootDB();
    const families = getZbllAufFamilies(db);
    const expectedAuf = ["", "U'", "U2", "U"];
    for (const family of families) {
        const samples = family.cases
            .filter((item) => !analyzeAufCase(item.originalAlg).orientationChanged)
            .slice(0, 2);
        assert.ok(samples.length > 0, `${family.key} 应至少有非旋转样例`);
        for (const item of samples) {
            const analyzed = analyzeAufCase(item.originalAlg);
            for (let k = 0; k < 4; k++) {
                const q = buildAufQuestion({
                    key: item.key,
                    name: item.name,
                    alg: item.originalAlg,
                    aufK: k,
                });
                assert.equal(q.answerAuf, expectedAuf[k], `${item.name} k=${k} AUF 错误`);
                assert.equal(q.stayingKey, analyzed.stayingKey, `${item.name} k=${k} 不动贴纸应与 AUF 无关`);
            }
        }
    }
});

test("自定义公式校验与删除后自动回退原公式（PLL 与 ZBLL）", () => {
    assert.equal(normalizeCustomAlg("R U R' U'").ok, true);
    assert.equal(normalizeCustomAlg("").ok, false);
    assert.equal(normalizeCustomAlg("R Q2 U").ok, false);

    for (const [key, orig] of [
        ["PLL:T", "R U R' U' R' F R2 U' R' U' R U R' F'"],
        ["ZBLL:ZBLL AS 1", "R' U' R U' R' U2 R"],
    ]) {
        const custom = "R U R' U'";
        const picked = resolveCaseAlg(key, orig, { [key]: custom }, { [key]: "custom" });
        assert.equal(picked.source, "custom");
        assert.equal(picked.alg, custom);

        const fallback = resolveCaseAlg(key, orig, {}, { [key]: "custom" });
        assert.equal(fallback.source, "original");
        assert.equal(fallback.alg, orig);
    }
});
