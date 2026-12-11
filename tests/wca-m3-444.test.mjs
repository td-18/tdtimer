import test from "node:test";
import assert from "node:assert/strict";

import { createFourByFourProvider } from "../src/scramble/wca/puzzles/444/provider.js";
import { validateScramble } from "../src/scramble/wca/rules.js";
import { ERROR_CODES } from "../src/scramble/wca/protocol.js";

const SAMPLE = "Uw R U' R' Uw' F R' F' Rw U2 L' Dw";

function createSolver({ ready = true, text = SAMPLE, fail = false } = {}) {
    return {
        initMs: 12,
        async start() {},
        isReady() {
            return ready;
        },
        async generate() {
            if (fail) throw new Error("solver failed");
            return text;
        },
    };
}

function createPool(values = [SAMPLE]) {
    const queue = values.slice();
    return {
        calls: 0,
        async next() {
            this.calls++;
            if (queue.length === 0) throw new Error("pool exhausted");
            return queue.shift();
        },
    };
}

test("4x4 provider：优先使用三子阶段求解器", async () => {
    const pool = createPool();
    const provider = createFourByFourProvider({
        pool,
        firstPool: createPool(["FIRST"]),
        solver: createSolver(),
    });
    const init = await provider.init();
    assert.equal(init.algorithm, "three-phase-random-state");
    assert.equal(init.randomState, true);
    assert.equal(init.personalUseOnly, true);

    const scrambles = await provider.generate({ count: 2 });
    assert.equal(pool.calls, 0);
    for (const text of scrambles) {
        assert.equal(validateScramble("444", text).ok, true);
    }
    assert.equal(provider.meta.minLength, 12);
    assert.equal(provider.meta.maxLength, 12);
});

test("4x4 provider：求解器和 10k 池都失败时交给 cubing.js 降级", async () => {
    const provider = createFourByFourProvider({
        pool: createPool([]),
        firstPool: createPool([]),
        solver: createSolver({ fail: true }),
        logger: { warn() {} },
    });
    await assert.rejects(
        () => provider.generate({ count: 1 }),
        (error) => error.code === ERROR_CODES.DELEGATE_LEGACY
    );
});

test("4x4 provider：4BLD 仍交给 legacy 随机朝向", async () => {
    const provider = createFourByFourProvider({
        pool: createPool(),
        firstPool: createPool(),
        solver: createSolver(),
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
        pool: createPool(),
        firstPool: createPool(),
        solver: createSolver(),
    });
    const scrambles = await provider.generate({ count: 0 });
    assert.deepEqual(scrambles, []);
    assert.equal(provider.meta.minLength, 0);
    assert.equal(provider.meta.maxLength, 0);
    assert.equal(provider.meta.avgLength, 0);
    assert.equal(Number.isNaN(provider.meta.avgLength), false);
});
