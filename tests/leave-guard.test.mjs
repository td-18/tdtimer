import test from "node:test";
import assert from "node:assert/strict";

import {
    confirmLeaveIfNeeded,
    confirmLeaveWhen,
    installLeaveShell,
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

test("leaveGuard：确认离开会绕过随后的 beforeunload", () => {
    resetLeaveGuardsForTests();
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    let confirms = 0;
    const exit = { clicks: [] };
    globalThis.window = {
        confirm() {
            confirms += 1;
            return true;
        },
        addEventListener(type, handler) {
            if (type === "beforeunload") exit.beforeunload = handler;
        },
    };
    globalThis.document = {
        querySelector(selector) {
            if (selector !== ".module-exit") return null;
            return {
                addEventListener(type, handler) {
                    if (type === "click") exit.click = handler;
                },
            };
        },
    };
    try {
        registerLeaveGuard(() => true);
        installLeaveShell();
        const event = { preventDefault() { exit.prevented = true; }, returnValue: "" };
        // 顶栏确认离开后，beforeunload 不应再拦。
        exit.click({ preventDefault() { exit.linkPrevented = true; } });
        assert.equal(confirms, 1);
        assert.equal(exit.linkPrevented, undefined);
        exit.beforeunload(event);
        assert.equal(event.returnValue, "");
        assert.equal(exit.prevented, undefined);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
        resetLeaveGuardsForTests();
    }
});

test("leaveGuard：页内 confirmLeaveWhen 不会旁路后续 beforeunload", () => {
    resetLeaveGuardsForTests();
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    let active = true;
    globalThis.window = {
        confirm() {
            return true;
        },
        addEventListener(type, handler) {
            if (type === "beforeunload") globalThis.window._beforeunload = handler;
        },
    };
    globalThis.document = {
        querySelector() {
            return { addEventListener() {} };
        },
    };
    try {
        registerLeaveGuard(() => active);
        installLeaveShell();
        assert.equal(confirmLeaveWhen(() => true), true);
        // 仍在进行中时刷新应继续提示。
        const event = {
            prevented: false,
            returnValue: "",
            preventDefault() {
                this.prevented = true;
            },
        };
        globalThis.window._beforeunload(event);
        assert.equal(event.prevented, true);
        assert.equal(event.returnValue, "");
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
        resetLeaveGuardsForTests();
    }
});

test("leaveGuard：取消确认会调用 onConfirmStart 返回的恢复函数", () => {
    resetLeaveGuardsForTests();
    const original = globalThis.window;
    let resumed = 0;
    globalThis.window = {
        confirm() {
            return false;
        },
    };
    try {
        registerLeaveGuard(() => true, {
            onConfirmStart() {
                return () => {
                    resumed += 1;
                };
            },
        });
        assert.equal(confirmLeaveIfNeeded(), false);
        assert.equal(resumed, 1);

        resumed = 0;
        assert.equal(confirmLeaveWhen(() => true, undefined, {
            onConfirmStart() {
                return () => {
                    resumed += 1;
                };
            },
        }), false);
        assert.equal(resumed, 1);
    } finally {
        if (original === undefined) delete globalThis.window;
        else globalThis.window = original;
        resetLeaveGuardsForTests();
    }
});
