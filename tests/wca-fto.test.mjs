import test from "node:test";
import assert from "node:assert/strict";

import {
    LOCAL_STATUS,
    getEvent,
    getScrambler,
    listOfficialEvents,
    normalizeEventId,
} from "../src/scramble/wca/events.js";
import { validateScramble } from "../src/scramble/wca/rules.js";
import { validateToken } from "../src/scramble/wca/notation.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import {
    applyFtoScramble,
    applyFtoTokens,
    expandFtoFaceToken,
    generateRandomFtoScramble,
    invertFtoTokens,
    isSolvedFtoState,
    isUniformFtoFacelet,
    rewriteFtoScrambleNotation,
    tokenizeFtoAlg,
} from "../src/scramble/wca/puzzles/fto/fto.js";
import { checkScrambleState } from "../src/eventAssistState.js";
import { listNearOfficialEvents } from "../src/eventAssistGenerate.js";
import {
    buildNearOfficialInterchange,
    parseInterchangeJson,
    validateInterchangePack,
} from "../src/eventAssistModel.js";
import { createFtoProvider } from "../src/scramble/wca/puzzles/fto/provider.js";

test("FTO 项目已启用并注册本地 provider", () => {
    const event = getEvent("fto");
    assert.equal(normalizeEventId("fto"), "fto");
    assert.equal(event.official, true);
    assert.equal(event.minMoves, 4);
    assert.equal(getScrambler("fto").local, LOCAL_STATUS.READY);
    assert.ok(listOfficialEvents().some((item) => item.id === "fto"));
    assert.equal(validateToken("BR'", "fto").ok, true);
    assert.equal(validateToken("2U", "fto").ok, true);
    assert.equal(validateToken("2BL'", "fto").ok, true);
    assert.equal(validateToken("u", "fto").ok, true);
    assert.equal(validateToken("bl'", "fto").ok, true);
    assert.equal(validateToken("Uw", "fto").ok, false);
    assert.equal(validateToken("Us", "fto").ok, false);
    assert.equal(validateScramble("fto", "R U F' BR").ok, true);
    assert.equal(validateScramble("fto", "U 2F' bl u'").ok, true);
});

test("FTO 切片 / 宽层状态可复算", () => {
    const tokens = ["U", "2F'", "bl", "u'", "2BR", "r"];
    const state = applyFtoTokens(applyFtoScramble(""), tokens);
    const back = applyFtoTokens(state, invertFtoTokens(tokens));
    assert.equal(isSolvedFtoState(back), true);
    assert.equal(
        isSolvedFtoState(applyFtoTokens(applyFtoScramble("u"), ["U'", "2U'"])),
        true,
    );
    assert.equal(checkScrambleState("fto", "U 2F' bl u'").status, "passed");
});

test("FTO 面转改写成宽层加切片后状态不变", () => {
    assert.deepEqual(expandFtoFaceToken("U"), ["u", "2U'"]);
    assert.deepEqual(expandFtoFaceToken("BL'"), ["bl'", "2BL"]);
    assert.equal(
        applyFtoScramble("U").isEqual(applyFtoScramble("u 2U'")),
        true,
    );
    assert.equal(
        applyFtoScramble("BR'").isEqual(applyFtoScramble("br' 2BR")),
        true,
    );

    const faceTokens = ["U", "R'", "BL", "F", "D'"];
    const rewritten = rewriteFtoScrambleNotation(faceTokens, createSeededRng(7).nextInt, 3);
    assert.equal(
        applyFtoScramble(faceTokens.join(" ")).isEqual(applyFtoScramble(rewritten.join(" "))),
        true,
    );
    assert.ok(rewritten.some((token) => token.startsWith("2")));
    assert.ok(rewritten.some((token) => /^[a-z]/.test(token)));
});

test("FTO 随机状态打乱可复算且不还原", () => {
    const rng = createSeededRng(20261231);
    const result = generateRandomFtoScramble(rng.nextInt);
    const tokens = tokenizeFtoAlg(result.text);
    assert.ok(tokens.length >= 4);
    assert.ok(tokens.every((token) => validateToken(token, "fto").ok));
    assert.ok(tokens.some((token) => token.startsWith("2")), "打乱应包含切片");
    assert.ok(tokens.some((token) => /^[a-z]/.test(token)), "打乱应包含小写宽层");

    const state = applyFtoScramble(result.text);
    assert.equal(isSolvedFtoState(state), false);
    assert.equal(isUniformFtoFacelet(state.toFaceCube()), false);

    const back = applyFtoTokens(state, invertFtoTokens(tokens));
    assert.equal(isSolvedFtoState(back), true);
});

test("FTO 赛事辅助生成与 TNoodle 导入导出", async () => {
    assert.ok(listNearOfficialEvents().some((event) => event.id === "fto"));
    const provider = createFtoProvider();
    const rng = createSeededRng(20261231);
    const [scramble] = await provider.generate({
        count: 1,
        options: { rng: rng.nextInt },
    });
    assert.ok(scramble);
    assert.equal(validateScramble("fto", scramble).ok, true);
    assert.equal(checkScrambleState("fto", scramble).status, "passed");

    const interchange = buildNearOfficialInterchange({
        competitionName: "FTO Test",
        eventId: "fto",
        format: "a",
        scrambleSets: [[scramble]],
        extraScrambles: [[]],
    });
    const parsed = parseInterchangeJson(interchange);
    assert.equal(parsed.ok, true);
    const report = validateInterchangePack(parsed.pack);
    assert.equal(report.ok, true);
    assert.equal(report.results[0].eventId, "fto");

    const tnoodle = {
        version: "TNoodle-WCA-1.3.1",
        wcif: {
            name: "TNoodle FTO",
            events: [{
                id: "fto",
                rounds: [{
                    id: "fto-r1",
                    scrambleSets: [{ id: 1, scrambles: ["R U F' BR"] }],
                }],
            }],
        },
    };
    const imported = parseInterchangeJson(tnoodle);
    assert.equal(imported.ok, true);
    assert.equal(validateInterchangePack(imported.pack).ok, true);
    assert.equal(checkScrambleState("fto", "R R'").status, "failed");
});
