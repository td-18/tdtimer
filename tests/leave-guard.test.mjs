import test from "node:test";
import assert from "node:assert/strict";

import {
    confirmLeaveIfNeeded,
    confirmLeaveWhen,
    isLeaveGuardActive,
    registerLeaveGuard,
    resetLeaveGuardsForTests,
} from "../src/leaveGuard.js";

test("leaveGuard：注册后可检测活跃状态，注销后恢复", () => {
    resetLeaveGuardsForTests();
    let active = false;
    const unregister = registerLeaveGuard(() => active);
    assert.equal(isLeaveGuardActive(), false);
    active = true;
    assert.equal(isLeaveGuardActive(), true);
    unregister();
    assert.equal(isLeaveGuardActive(), false);
});

test("leaveGuard：confirmLeaveWhen 只看传入判定", () => {
    resetLeaveGuardsForTests();
    const original = globalThis.window;
    let prompts = 0;
    globalThis.window = {
        confirm() {
            prompts += 1;
            return false;
        },
    };
    try {
        assert.equal(confirmLeaveWhen(() => false), true);
        assert.equal(prompts, 0);
        assert.equal(confirmLeaveWhen(() => true), false);
        assert.equal(prompts, 1);
    } finally {
        if (original === undefined) delete globalThis.window;
        else globalThis.window = original;
        resetLeaveGuardsForTests();
    }
});

test("leaveGuard：confirmLeaveIfNeeded 聚合全部守卫", () => {
    resetLeaveGuardsForTests();
    const original = globalThis.window;
    let prompts = 0;
    globalThis.window = {
        confirm() {
            prompts += 1;
            return true;
        },
    };
    try {
        registerLeaveGuard(() => false);
        assert.equal(confirmLeaveIfNeeded(), true);
        assert.equal(prompts, 0);
        registerLeaveGuard(() => true);
        assert.equal(confirmLeaveIfNeeded(), true);
        assert.equal(prompts, 1);
    } finally {
        if (original === undefined) delete globalThis.window;
        else globalThis.window = original;
        resetLeaveGuardsForTests();
    }
});
