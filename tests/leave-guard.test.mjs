import test from "node:test";
import assert from "node:assert/strict";

import {
    confirmLeaveIfNeeded,
    confirmLeaveWhen,
    installLeaveShell,
    isLeaveGuardActive,
    registerLeaveClockShift,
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

test("leaveGuard：顶栏退出确认后跳过随后的 beforeunload 二次弹窗", () => {
    resetLeaveGuardsForTests();
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const clickListeners = [];
    const beforeUnloadListeners = [];
    let confirmResult = true;
    let prompts = 0;

    globalThis.document = {
        querySelector(selector) {
            if (selector !== ".module-exit") return null;
            return {
                addEventListener(type, fn) {
                    if (type === "click") clickListeners.push(fn);
                },
            };
        },
    };
    globalThis.window = {
        confirm() {
            prompts += 1;
            return confirmResult;
        },
        addEventListener(type, fn) {
            if (type === "beforeunload") beforeUnloadListeners.push(fn);
        },
    };

    try {
        registerLeaveGuard(() => true);
        installLeaveShell();
        assert.equal(clickListeners.length, 1);
        assert.equal(beforeUnloadListeners.length, 1);

        // 取消退出：拦截跳转，后续 beforeunload 仍需生效。
        confirmResult = false;
        let clickPrevented = false;
        clickListeners[0]({
            button: 0,
            defaultPrevented: false,
            preventDefault() { clickPrevented = true; },
        });
        assert.equal(prompts, 1);
        assert.equal(clickPrevented, true);

        let unloadPrevented = false;
        const unloadEvent1 = {
            returnValue: undefined,
            preventDefault() { unloadPrevented = true; },
        };
        beforeUnloadListeners[0](unloadEvent1);
        assert.equal(unloadPrevented, true);
        assert.equal(unloadEvent1.returnValue, "");

        // 确认退出：允许跳转，且随后的 beforeunload 不再二次拦截。
        confirmResult = true;
        clickPrevented = false;
        clickListeners[0]({
            button: 0,
            defaultPrevented: false,
            preventDefault() { clickPrevented = true; },
        });
        assert.equal(prompts, 2);
        assert.equal(clickPrevented, false);

        unloadPrevented = false;
        const unloadEvent2 = {
            returnValue: undefined,
            preventDefault() { unloadPrevented = true; },
        };
        beforeUnloadListeners[0](unloadEvent2);
        assert.equal(unloadPrevented, false);
        assert.equal(unloadEvent2.returnValue, undefined);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
        resetLeaveGuardsForTests();
    }
});

test("leaveGuard：取消离开确认时把弹窗耗时补偿给已注册计时器", () => {
    resetLeaveGuardsForTests();
    const originalWindow = globalThis.window;
    const originalNow = performance.now;
    let fakeNow = 1000;
    let confirmResult = false;
    const shifted = [];

    performance.now = () => fakeNow;
    globalThis.window = {
        confirm() {
            fakeNow += 3250;
            return confirmResult;
        },
    };

    try {
        registerLeaveGuard(() => true);
        const unregister = registerLeaveClockShift((ms) => shifted.push(ms));

        assert.equal(confirmLeaveIfNeeded(), false);
        assert.deepEqual(shifted, [3250]);

        assert.equal(confirmLeaveWhen(() => true), false);
        assert.deepEqual(shifted, [3250, 3250]);

        confirmResult = true;
        assert.equal(confirmLeaveIfNeeded(), true);
        assert.deepEqual(shifted, [3250, 3250]);

        unregister();
        confirmResult = false;
        assert.equal(confirmLeaveWhen(() => true), false);
        assert.deepEqual(shifted, [3250, 3250]);
    } finally {
        performance.now = originalNow;
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        resetLeaveGuardsForTests();
    }
});
