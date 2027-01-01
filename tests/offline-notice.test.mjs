import test from "node:test";
import assert from "node:assert/strict";
import {
    OFFLINE_NOTICE_TEXT,
    initOfflineNotice,
    isOfflineNoticeVisible,
    notifyCdnFailed,
    resetOfflineNoticeForTests,
} from "../src/offlineNotice.js";

function createFakeEnv({ onLine = true, hasHeader = true } = {}) {
    const listeners = new Map();
    const elementsById = new Map();
    const children = [];

    function makeNode(tag) {
        const node = {
            tag,
            id: "",
            className: "",
            textContent: "",
            hidden: false,
            attrs: new Map(),
            parentNode: null,
            setAttribute(k, v) {
                this.attrs.set(k, String(v));
            },
            getAttribute(k) {
                return this.attrs.get(k) ?? null;
            },
        };
        return node;
    }

    const body = {
        get firstChild() {
            return children[0] || null;
        },
        appendChild(el) {
            el.parentNode = body;
            children.push(el);
            if (el.id) elementsById.set(el.id, el);
            return el;
        },
        insertBefore(el, ref) {
            el.parentNode = body;
            const idx = ref ? children.indexOf(ref) : -1;
            if (idx === -1) children.push(el);
            else children.splice(idx, 0, el);
            if (el.id) elementsById.set(el.id, el);
            return el;
        },
    };

    const header = hasHeader ? makeNode("header") : null;
    if (header) {
        header.className = "app-header";
        body.appendChild(header);
    }

    const doc = {
        body,
        createElement: makeNode,
        getElementById(id) {
            return elementsById.get(id) || null;
        },
        querySelector(sel) {
            if (sel === "header.app-header") return header;
            return null;
        },
    };

    const win = {
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        dispatch(type) {
            for (const fn of listeners.get(type) || []) fn();
        },
    };

    const nav = { onLine };
    return { win, doc, nav, children };
}

test("离线初始化时立即在页顶显示提示条，恢复联网后自动隐藏", () => {
    resetOfflineNoticeForTests();
    const env = createFakeEnv({ onLine: false });
    initOfflineNotice(env);

    assert.equal(isOfflineNoticeVisible(env), true);
    const banner = env.doc.getElementById("tdOfflineNotice");
    assert.ok(banner);
    assert.equal(banner.textContent, OFFLINE_NOTICE_TEXT);
    assert.equal(banner.hidden, false);

    env.nav.onLine = true;
    env.win.dispatch("online");
    assert.equal(isOfflineNoticeVisible(env), false);
    assert.equal(banner.hidden, true);
});

test("在线初始化不显示，收到 offline 事件显示，online 后隐藏", () => {
    resetOfflineNoticeForTests();
    const env = createFakeEnv({ onLine: true });
    initOfflineNotice(env);
    assert.equal(isOfflineNoticeVisible(env), false);

    env.nav.onLine = false;
    env.win.dispatch("offline");
    assert.equal(isOfflineNoticeVisible(env), true);

    env.nav.onLine = true;
    env.win.dispatch("online");
    assert.equal(isOfflineNoticeVisible(env), false);
});

test("在线时 CDN 加载失败也显示同一条提示，恢复联网后自动隐藏", () => {
    resetOfflineNoticeForTests();
    const env = createFakeEnv({ onLine: true });
    initOfflineNotice(env);
    assert.equal(isOfflineNoticeVisible(env), false);

    notifyCdnFailed(env);
    assert.equal(isOfflineNoticeVisible(env), true);
    assert.equal(env.doc.getElementById("tdOfflineNotice").textContent, OFFLINE_NOTICE_TEXT);

    env.win.dispatch("online");
    assert.equal(isOfflineNoticeVisible(env), false);
});
