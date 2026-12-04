import test from "node:test";
import assert from "node:assert/strict";

import { createFourByFourProvider } from "../src/scramble/wca/puzzles/444/provider.js";
import { validateScramble } from "../src/scramble/wca/rules.js";
import { ERROR_CODES } from "../src/scramble/wca/protocol.js";

const SAMPLE = "Uw R U' R' Uw' F R' F' Rw U2 L' Dw";

test("4x4 provider：优先使用离线随机状态池", async () => {
    let calls = 0;
    const provider = createFourByFourProvider({
        pool: {
            async next() {
                calls++;
                return SAMPLE;
            },
        },
    });
    const init = await provider.init();
    assert.equal(init.algorithm, "personal-random-state-pool");
    assert.equal(init.randomState, true);
    assert.equal(init.personalUseOnly, true);

    const scrambles = await provider.generate({ count: 2 });
    assert.equal(calls, 2);
    for (const text of scrambles) {
        assert.equal(validateScramble("444", text).ok, true);
    }
    assert.equal(provider.meta.minLength, 12);
    assert.equal(provider.meta.maxLength, 12);
});

test("4x4 provider：池失败时交给 cubing.js 降级", async () => {
    const provider = createFourByFourProvider({
        pool: {
            async next() {
                throw new Error("分片不可用");
            },
        },
    });
    await assert.rejects(
        () => provider.generate({ count: 1 }),
        (error) => error.code === ERROR_CODES.DELEGATE_LEGACY
    );
});

test("4x4 provider：4BLD 仍交给 legacy 随机朝向", async () => {
    const provider = createFourByFourProvider({
        pool: { next: async () => SAMPLE },
    });
    await assert.rejects(
        () => provider.generate({
            event: { id: "444bf", randomOrientation: true },
            count: 1,
        }),
        (error) => error.code === ERROR_CODES.DELEGATE_LEGACY
    );
});

test("4x4 provider：count=0 时统计值不出现 NaN", async () => {
    const provider = createFourByFourProvider({
        pool: { next: async () => SAMPLE },
    });
    const scrambles = await provider.generate({ count: 0 });
    assert.deepEqual(scrambles, []);
    assert.equal(provider.meta.minLength, 0);
    assert.equal(provider.meta.maxLength, 0);
    assert.equal(provider.meta.avgLength, 0);
    assert.equal(Number.isNaN(provider.meta.avgLength), false);
});
