import test from "node:test";
import assert from "node:assert/strict";
import {
    OFFICIAL_TNOODLE_VERSION,
    NEAR_OFFICIAL_PROGRAM,
    buildNearOfficialInterchange,
    filterPackRowIndexes,
    listPackFacets,
    parseInterchangeJson,
    summarizeValidation,
    validateInterchangePack,
} from "../src/eventAssistModel.js";
import { wrapFmcScramble } from "../src/eventAssistGenerate.js";

const SAMPLE = {
    competitionName: "Sample Open 2026",
    version: OFFICIAL_TNOODLE_VERSION,
    generationDate: "Jan  1, 2026 12:00:00 PM",
    wcif: {
        formatVersion: "1.0",
        name: "Sample Open 2026",
        shortName: "Sample 2026",
        events: [
            {
                id: "333",
                rounds: [
                    {
                        id: "333-r1",
                        scrambleSetCount: 1,
                        scrambleSets: [
                            {
                                id: 1,
                                scrambles: [
                                    "R U R' U' R' F R2 U' R' U' R U R' F'",
                                    "F R U' R' U' R U R' F' R U R' U' R' F R F'",
                                ],
                                extraScrambles: ["U R U' R'"],
                            },
                        ],
                    },
                ],
            },
        ],
    },
};

test("解析 TNoodle Interchange JSON 并展平打乱", () => {
    const parsed = parseInterchangeJson(JSON.stringify(SAMPLE));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.rows.length, 3);
    assert.equal(parsed.pack.programKind, "official");
    assert.equal(parsed.pack.isCurrentOfficial, true);
    assert.equal(parsed.pack.rows[2].extra, true);
});

test("校验能标出非法记法", () => {
    const bad = structuredClone(SAMPLE);
    bad.wcif.events[0].rounds[0].scrambleSets[0].scrambles[0] = "R U R' QQ";
    const parsed = parseInterchangeJson(bad);
    assert.equal(parsed.ok, true);
    const report = validateInterchangePack(parsed.pack);
    assert.equal(report.ok, false);
    assert.ok(report.failed >= 1);
    const summary = summarizeValidation(report);
    assert.match(summary.programLabel, /官方/);
});

test("近官方导出可再导入并识别为 near-official", () => {
    const built = buildNearOfficialInterchange({
        competitionName: "练习赛",
        eventId: "222",
        scrambleSets: [["R U R' U' R' F R2 U' R' U' R U R' F'"]],
        extraScrambles: [[]],
    });
    assert.equal(built.version, NEAR_OFFICIAL_PROGRAM);
    assert.equal(built.tdtimer.nearOfficial, true);

    const parsed = parseInterchangeJson(built);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.programKind, "near-official");
    assert.equal(parsed.pack.isCurrentOfficial, false);
});

test("旧官方版仍识别为 official，但不是当前官网版", () => {
    const sample = structuredClone(SAMPLE);
    sample.version = "TNoodle-WCA-1.2.3";
    const parsed = parseInterchangeJson(sample);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.programKind, "official");
    assert.equal(parsed.pack.isCurrentOfficial, false);
    assert.equal(OFFICIAL_TNOODLE_VERSION, "TNoodle-WCA-1.3.1");
});

test("缺少 wcif/sheets 时失败", () => {
    const parsed = parseInterchangeJson({ version: "x" });
    assert.equal(parsed.ok, false);
});

test("空打乱条目保留并校验失败", () => {
    const sample = structuredClone(SAMPLE);
    sample.wcif.events[0].rounds[0].scrambleSets[0].scrambles = ["", "R U R' U'"];
    const parsed = parseInterchangeJson(sample);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.rows.length, 3);
    const report = validateInterchangePack(parsed.pack);
    assert.equal(report.ok, false);
    assert.ok(report.results.some((item) => item.errors.some((error) => error.code === "EMPTY_SCRAMBLE")));
});

test("空轮次警告进入校验报告", () => {
    const sample = structuredClone(SAMPLE);
    sample.wcif.events[0].rounds.push({ id: "333-r2", scrambleSets: [] });
    const parsed = parseInterchangeJson(sample);
    assert.equal(parsed.ok, true);
    assert.ok(parsed.pack.warnings.some((item) => item.code === "EMPTY_ROUND"));
    const report = validateInterchangePack(parsed.pack);
    assert.equal(report.packWarnings.length >= 1, true);
    const summary = summarizeValidation(report);
    assert.match(summary.summary, /包级警告/);
    assert.match(summary.summary, /行警告 0/);
    assert.equal(report.warned, 0);
    assert.equal(report.packWarnings.length >= 1, true);
});

test("打乱包可按项目 / 轮次 / 组别筛选", () => {
    const sample = structuredClone(SAMPLE);
    sample.wcif.events.push({
        id: "444",
        rounds: [
            {
                id: "444-r1",
                scrambleSetCount: 2,
                scrambleSets: [
                    { id: 1, scrambles: ["Rw U"], extraScrambles: [] },
                    { id: 2, scrambles: ["Rw U'"], extraScrambles: ["Fw R"] },
                ],
            },
        ],
    });
    const parsed = parseInterchangeJson(sample);
    assert.equal(parsed.ok, true);
    const facets = listPackFacets(parsed.pack);
    assert.deepEqual(facets.events, ["333", "444"]);
    assert.deepEqual(facets.roundsByEvent["444"], ["444-r1"]);
    assert.deepEqual(filterPackRowIndexes(parsed.pack, { eventId: "444" }).length, 3);
    assert.deepEqual(filterPackRowIndexes(parsed.pack, { eventId: "444", setKey: "2" }).length, 2);
    assert.equal(filterPackRowIndexes(parsed.pack, { eventId: "333", roundId: "333-r1" }).length, 3);
});

test("TNoodle Interchange 支持 FTO 事件与记法", () => {
    const sample = structuredClone(SAMPLE);
    sample.wcif.events.push({
        id: "fto",
        rounds: [{
            id: "fto-r1",
            scrambleSets: [{
                id: 1,
                scrambles: ["R U F' BR", "BL' D B R'"],
                extraScrambles: [],
            }],
        }],
    });
    const parsed = parseInterchangeJson(sample);
    assert.equal(parsed.ok, true);
    const report = validateInterchangePack(parsed.pack);
    assert.equal(report.ok, true);
    assert.equal(report.results.filter((item) => item.eventId === "fto").length, 2);
    const facets = listPackFacets(parsed.pack);
    assert.ok(facets.events.includes("fto"));

    const built = buildNearOfficialInterchange({
        competitionName: "FTO 练习",
        eventId: "fto",
        scrambleSets: [["R U F' BR"]],
        format: "a",
    });
    assert.equal(built.wcif.events[0].id, "fto");
    assert.equal(built.wcif.events[0].rounds[0].format, "a");
});

test("近官方 format 与 FMC 包装", () => {
    const built = buildNearOfficialInterchange({
        competitionName: "练习赛",
        eventId: "333",
        scrambleSets: [["R U R' U' R' F R2 U' R' U' R U R' F'"]],
        format: "a",
    });
    assert.equal(built.wcif.events[0].rounds[0].format, "a");
    const mo3 = buildNearOfficialInterchange({
        competitionName: "练习赛",
        eventId: "666",
        scrambleSets: [["Rw U", "Rw U'", "Rw U2"]],
        format: "m",
    });
    assert.equal(mo3.wcif.events[0].rounds[0].format, "m");
    const four = buildNearOfficialInterchange({
        eventId: "444",
        scrambleSets: [["Rw U Rw'"]],
        format: "a",
    });
    assert.equal(four.wcif.events[0].id, "444");
    assert.equal(
        wrapFmcScramble("R U R' U'"),
        "R' U' F R U R' U' R' U' F"
    );
});
