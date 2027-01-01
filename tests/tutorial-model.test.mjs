import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

import { applyAlgToFaceletsForPuzzle } from "../src/cubeThumb.js";
import { normalizeFormulaAlg } from "../src/algNotation.js";
import { groupCategories, normalizeCategories, ROUX_CATEGORY_GROUPS } from "../src/formulaSets.js";
import { TUTORIAL_LESSONS } from "../data/tutorial-lessons.js";
import {
    buildDemoSetupAlg,
    buildTutorialTrainingUrl,
    filterTutorialLessons,
    parseBridgeQuery,
    parseTrainingQuery,
    readTutorialProgress,
    resolveLessonFormulas,
    resolveTutorialProject,
    tutorialCategoryRows,
    validateTutorialData,
} from "../src/tutorialModel.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadFormulaDB() {
    const ctx = { window: {} };
    ctx.window.window = ctx.window;
    vm.createContext(ctx);
    for (const file of ["data/cuberoot/cuberoot.js", "data/cuberoot/lsll.js", "formulas.js", "data/lbl.js", "data/cfop-2look.js"]) {
        vm.runInContext(readFileSync(path.join(repoRoot, file), "utf8"), ctx);
    }
    return ctx.window;
}

const windowCtx = loadFormulaDB();
const db = windowCtx.FormulaDB;
globalThis.window = windowCtx;
const { registerRouxGeneratedCategories } = await import("../src/rouxCategories.js");
registerRouxGeneratedCategories();

function allLessons() {
    const out = [];
    for (const track of TUTORIAL_LESSONS.tracks) {
        for (const lesson of track.lessons) out.push({ track, lesson });
    }
    return out;
}

test("教程课程数据完整且 id 唯一", () => {
    assert.deepEqual(validateTutorialData(TUTORIAL_LESSONS), []);
    const ids = TUTORIAL_LESSONS.tracks.map((track) => track.id);
    assert.deepEqual(ids, ["lbl", "cfop", "roux", "bigcube", "variants"]);
});

test("NxN 与异形路线按具体项目筛选课程", () => {
    const bigcube = TUTORIAL_LESSONS.tracks.find((track) => track.id === "bigcube");
    const variants = TUTORIAL_LESSONS.tracks.find((track) => track.id === "variants");
    const pick = (track, project) => filterTutorialLessons(track, project).map((lesson) => lesson.id);
    assert.equal(bigcube.name, "NxN");
    assert.deepEqual(bigcube.filters.map((item) => item.name), ["二阶", "四阶", "五阶", "六阶"]);
    assert.deepEqual(pick(bigcube, "2x2"), [
        "var-222-ortega",
        "var-222-cll",
        "var-222-eg",
        "var-222-teg",
        "var-222-ls",
    ]);
    assert.deepEqual(pick(bigcube, "4x4"), [
        "big-444-centers",
        "big-444-edges",
        "var-444-parity",
        "big-444-yau-centers",
        "big-444-yau-323",
        "big-444-pll-parity",
    ]);
    assert.deepEqual(pick(bigcube, "5x5"), [
        "big-555-centers",
        "big-555-edges",
        "big-555-freeslice",
        "var-555",
        "big-555-parity",
    ]);
    assert.deepEqual(pick(bigcube, "6x6"), ["var-666"]);
    assert.equal(filterTutorialLessons(bigcube, "").length, bigcube.lessons.length);
    assert.equal(filterTutorialLessons(bigcube, "unknown").length, bigcube.lessons.length);
    assert.deepEqual(variants.filters.map((item) => item.name), ["五魔方", "金字塔", "斜转", "SQ1", "FTO"]);
    assert.deepEqual(pick(variants, "megaminx"), ["var-megaminx"]);
    assert.deepEqual(pick(variants, "pyraminx"), ["var-pyraminx"]);
    assert.deepEqual(pick(variants, "skewb"), ["var-skewb"]);
    assert.deepEqual(pick(variants, "sq1"), ["var-sq1-basic", "var-sq1-adv"]);
    assert.deepEqual(pick(variants, "fto"), [
        "var-fto-basics",
        "var-fto-white-center",
        "var-fto-white-triples",
        "var-fto-side-centers",
        "var-fto-last-white",
        "var-fto-pair-formation",
        "var-fto-two-look",
        "var-fto-layer-by-layer",
        "var-fto-speed",
    ]);
    assert.equal(resolveTutorialProject(variants, "sq1"), "sq1");
    assert.equal(resolveTutorialProject(variants, "nope"), "");
    const lbl = TUTORIAL_LESSONS.tracks.find((track) => track.id === "lbl");
    assert.equal(resolveTutorialProject(lbl, "2x2"), "");
    assert.equal(filterTutorialLessons(lbl, "2x2").length, lbl.lessons.length);
});

test("项目筛选数据校验拦截缺失或对不上的 project", () => {
    const lesson = (id, project) => ({
        id,
        project,
        title: "标题",
        brief: "简介",
        goal: "目标",
        points: ["要点"],
        steps: ["步骤"],
        mistakes: ["错误"],
    });
    const data = {
        tracks: [{
            id: "demo",
            name: "测试",
            tagline: "测试",
            intro: "测试",
            filters: [{ id: "a", name: "项目 A" }, { id: "b", name: "项目 B" }],
            lessons: [lesson("l1", "a"), lesson("l2", "x")],
        }],
    };
    const errors = validateTutorialData(data);
    assert.ok(errors.some((message) => message.includes("demo/l2 的 project 不在 filters 中")));
    assert.ok(errors.some((message) => message.includes("demo 筛选 b 没有课程")));
    data.tracks[0].lessons[1].project = "a";
    assert.deepEqual(validateTutorialData(data), ["demo 筛选 b 没有课程"]);
    data.tracks[0].lessons.push(lesson("l3", "b"));
    assert.deepEqual(validateTutorialData(data), []);
    data.tracks[0].filters = undefined;
    assert.ok(validateTutorialData(data).some((message) => message.includes("路线没有 filters")));
});

test("层先分组与 CFOP 入门分组已注册且分类有公式", () => {
    const cats = normalizeCategories("3x3", db["3x3"]);
    const groups = groupCategories("3x3", cats);
    for (const groupName of ["层先", "CFOP 入门"]) {
        const group = groups.find((item) => item.name === groupName);
        assert.ok(group, `缺少分组：${groupName}`);
        for (const catName of group.cats) {
            const cat = cats.find((item) => item.key === catName);
            assert.ok(cat && cat.cases.length > 0, `${groupName}/${catName} 没有公式`);
        }
    }
    const entry = groups.find((item) => item.name === "CFOP 入门");
    assert.deepEqual(entry.cats, ["2-Look OLL", "2-Look OLL 角", "2-Look PLL"]);
    assert.equal(tutorialCategoryRows(db, "3x3", "非标").length, 54);
    assert.equal(tutorialCategoryRows(db, "3x3", "伪槽").length, 33);
});

test("每节课都能解析到演示公式，且公式可被 3D 记法规范化", () => {
    for (const { track, lesson } of allLessons()) {
        const formulas = resolveLessonFormulas(lesson, db);
        assert.ok(formulas.length > 0, `${track.id}/${lesson.id} 没有演示公式`);
        const puzzleKey = lesson.formulaRefs && lesson.formulaRefs[0]
            ? lesson.formulaRefs[0].puzzle
            : (lesson.formulas && lesson.formulas[0] && lesson.formulas[0].puzzle) || "3x3";
        for (const formula of formulas) {
            const normalized = normalizeFormulaAlg(puzzleKey, formula.alg);
            assert.ok(normalized.length > 0, `${lesson.id}/${formula.name} 公式为空`);
        }
    }
});

test("LBL 基础公式执行后都能回到复原态（公式与逆序互逆）", () => {
    const categories = ["底角", "中层棱", "顶面十字", "顶面角朝向", "顶角归位", "顶棱归位"];
    for (const category of categories) {
        const rows = db["3x3"][category];
        assert.ok(Array.isArray(rows) && rows.length >= 2, `${category} 公式不足`);
        for (const [name, alg] of rows) {
            const forward = applyAlgToFaceletsForPuzzle("3x3", alg);
            const solved = applyAlgToFaceletsForPuzzle("3x3", "");
            assert.notEqual(forward, solved, `${category}/${name} 没有改变魔方状态`);
            const roundTrip = applyAlgToFaceletsForPuzzle("3x3", `${alg} ${invert(alg)}`);
            assert.equal(roundTrip, solved, `${category}/${name} 与逆公式不能抵消`);
        }
    }
});

function invert(alg) {
    return String(alg).trim().split(/\s+/).filter(Boolean).reverse().map((token) => {
        if (token.endsWith("2")) return token;
        if (token.endsWith("'")) return token.slice(0, -1);
        return token + "'";
    }).join(" ");
}

const BRIDGE_EXTRA_CATS = [
    "第一桥公式",
    "第二桥公式",
    "FL 槽公式",
    "LB 槽公式",
    "FR 槽公式",
    "RB 槽公式",
    "底棱公式",
    "E-LS-F",
    "E-LS-B",
    "C-LS-F",
    "C-LS-B",
];

test("每个训练入口都能对应到实际分组与分类", () => {
    for (const { track, lesson } of allLessons()) {
        for (const target of lesson.training || []) {
            if (target.bridge) {
                const allowed = new Set([
                    ...ROUX_CATEGORY_GROUPS.basic,
                    ...ROUX_CATEGORY_GROUPS.advanced,
                    ...BRIDGE_EXTRA_CATS,
                ]);
                assert.ok(allowed.has(target.cat), `${track.id}/${lesson.id} 桥式分类不存在：${target.cat}`);
                continue;
            }
            assert.ok(db[target.puzzle], `${track.id}/${lesson.id} 项目不存在：${target.puzzle}`);
            const cats = normalizeCategories(target.puzzle, db[target.puzzle]);
            const group = groupCategories(target.puzzle, cats).find((item) => item.name === target.group);
            assert.ok(group, `${track.id}/${lesson.id} 分组不存在：${target.puzzle}/${target.group}`);
            assert.ok(group.cats.includes(target.cat), `${track.id}/${lesson.id} 分类不存在：${target.group}/${target.cat}`);
            const cat = cats.find((item) => item.key === target.cat);
            assert.ok(cat && cat.cases.length > 0, `${target.group}/${target.cat} 没有公式`);
        }
    }
});

test("训练链接与查询参数解析", () => {
    const url = buildTutorialTrainingUrl({
        label: "训练",
        puzzle: "3x3",
        group: "CFOP",
        cat: "OLL",
    });
    assert.equal(url, "training.html?puzzle=3x3&group=CFOP&cat=OLL&autostart=1");
    const parsed = parseTrainingQuery(url.slice(url.indexOf("?")));
    assert.deepEqual(parsed, { puzzle: "3x3", group: "CFOP", cat: "OLL", autostart: true });

    const bridgeUrl = buildTutorialTrainingUrl({ label: "训练", bridge: true, cat: "CMLL" });
    assert.equal(bridgeUrl, "bridge.html?view=training&cat=CMLL");
    assert.deepEqual(parseBridgeQuery("?view=training&cat=CMLL"), { view: "training", cat: "CMLL" });
    assert.deepEqual(parseBridgeQuery(""), { view: "formula", cat: "" });
    assert.equal(parseTrainingQuery(""), null);
});

test("演示步骤状态 = 公式求逆 + 前 k 步", () => {
    assert.equal(buildDemoSetupAlg("R U R'", 0), "R U' R'");
    assert.equal(buildDemoSetupAlg("R U R'", 1), "R U' R' R");
    assert.equal(buildDemoSetupAlg("R U R'", 3), "R U' R' R U R'");
    assert.equal(buildDemoSetupAlg("", 2), "");
    assert.deepEqual(readTutorialProgress({ "lbl/a": true, "lbl/b": false }), { "lbl/a": true });
    assert.deepEqual(readTutorialProgress(null), {});
    assert.deepEqual(readTutorialProgress([]), {});
});
