import test from "node:test";
import assert from "node:assert/strict";
import {
    OFFICIAL_TNOODLE_VERSION,
    NEAR_OFFICIAL_PROGRAM,
    buildNearOfficialInterchange,
    parseInterchangeJson,
    summarizeValidation,
    validateInterchangePack,
} from "../src/eventAssistModel.js";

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

test("缺少 wcif/sheets 时失败", () => {
    const parsed = parseInterchangeJson({ version: "x" });
    assert.equal(parsed.ok, false);
});
