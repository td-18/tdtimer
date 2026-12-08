// 4x4 provider 混合路径测试：首把池只在求解器未就绪时使用，失败回退 20k 池。

import test from "node:test";
import assert from "node:assert/strict";

import { createFourByFourProvider } from "../src/scramble/wca/puzzles/444/provider.js";
import { ERROR_CODES } from "../src/scramble/wca/protocol.js";

function createFakePool(values) {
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

function createFakeSolver({ ready = false, text = "SOLVER", fail = false } = {}) {
    return {
        startCalls: 0,
        generateCalls: 0,
        initMs: 123,
        async start() {
            this.startCalls++;
        },
        isReady() {
            return ready;
        },
        async generate() {
            this.generateCalls++;
            if (fail) throw new Error("solver failed");
            return text;
        },
    };
}

function createProvider(overrides = {}) {
    const firstPool = overrides.firstPool || createFakePool(["FIRST"]);
    const pool = overrides.pool || createFakePool(["POOL"]);
    const solver = overrides.solver || createFakeSolver();
    return {
        provider: createFourByFourProvider({
            firstPool,
            pool,
            solver,
            logger: { warn() {} },
        }),
        firstPool,
        pool,
        solver,
    };
}

test("init 只预取首把池，不启动建表", async () => {
    const { provider, firstPool, solver } = createProvider();
    await provider.init();

    assert.equal(solver.startCalls, 0);
    assert.equal(firstPool.calls, 1);
});

test("求解器未就绪时，首把读 200 池", async () => {
    const { provider, firstPool, solver } = createProvider();
    const scrambles = await provider.generate({ count: 1 });

    assert.deepEqual(scrambles, ["FIRST"]);
    assert.equal(firstPool.calls, 1);
    assert.equal(solver.generateCalls, 0);
    assert.equal(solver.startCalls, 1);
    assert.equal(provider.meta.lastSource, "first-pool");
});

test("求解器已就绪时，首把直接读求解器", async () => {
    const solver = createFakeSolver({ ready: true, text: "READY" });
    const { provider, firstPool } = createProvider({ solver });
    const scrambles = await provider.generate({ count: 1 });

    assert.deepEqual(scrambles, ["READY"]);
    assert.equal(firstPool.calls, 0);
    assert.equal(solver.generateCalls, 1);
    assert.equal(provider.meta.lastSource, "three-phase");
});

test("首把之后即使求解器仍未就绪，也改走求解器", async () => {
    const { provider, firstPool, solver } = createProvider();
    await provider.generate({ count: 1 });
    const second = await provider.generate({ count: 1 });

    assert.deepEqual(second, ["SOLVER"]);
    assert.equal(firstPool.calls, 1);
    assert.equal(solver.generateCalls, 1);
});

test("一批多条时只让第一条读首把池", async () => {
    const { provider, firstPool, solver } = createProvider();
    const scrambles = await provider.generate({ count: 2 });

    assert.deepEqual(scrambles, ["FIRST", "SOLVER"]);
    assert.equal(firstPool.calls, 1);
    assert.equal(solver.generateCalls, 1);
});

test("求解器失败时回退 20k 池", async () => {
    const solver = createFakeSolver({ ready: true, fail: true });
    const { provider, pool } = createProvider({ solver });
    const scrambles = await provider.generate({ count: 1 });

    assert.deepEqual(scrambles, ["POOL"]);
    assert.equal(pool.calls, 1);
    assert.equal(provider.meta.lastSource, "pool");
});

test("首把池失败时继续走求解器", async () => {
    const firstPool = createFakePool([]);
    const { provider, solver } = createProvider({ firstPool });
    const scrambles = await provider.generate({ count: 1 });

    assert.deepEqual(scrambles, ["SOLVER"]);
    assert.equal(solver.generateCalls, 1);
});

test("首把池与求解器都失败时回退 20k 池", async () => {
    const firstPool = createFakePool([]);
    const solver = createFakeSolver({ fail: true });
    const { provider, pool } = createProvider({ firstPool, solver });
    const scrambles = await provider.generate({ count: 1 });

    assert.deepEqual(scrambles, ["POOL"]);
    assert.equal(pool.calls, 1);
});

test("需要随机朝向时交给 legacy", async () => {
    const { provider } = createProvider();
    await assert.rejects(
        provider.generate({ event: { id: "444bf", randomOrientation: true }, count: 1 }),
        (error) => error && error.code === ERROR_CODES.DELEGATE_LEGACY
    );
});
