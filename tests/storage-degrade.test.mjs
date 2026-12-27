// 守卫：浏览器拒绝访问 IndexedDB 时，从未启用过数据库的页面降级回 localStorage，
// 已启用过的页面保持失败，不把迁移前的旧数组当成最新成绩写回。

import test from "node:test";
import assert from "node:assert/strict";

const MARKER = "td_history_indexeddb_v1";

function install(t, { blockedVia = "throw", marker = null } = {}) {
    const store = new Map(marker ? [[MARKER, marker]] : []);
    const localStorage = {
        get length() { return store.size; },
        key: (i) => [...store.keys()][i] ?? null,
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => { store.set(key, String(value)); },
        removeItem: (key) => { store.delete(key); },
    };
    const denied = () => Object.assign(new Error("denied"), { name: "SecurityError" });
    const indexedDB = {
        open() {
            if (blockedVia === "throw") throw denied();
            const request = {};
            setTimeout(() => { request.error = denied(); request.onerror?.(); });
            return request;
        },
    };
    const window = { indexedDB };
    for (const [key, value] of Object.entries({ localStorage, indexedDB, window })) {
        const old = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
        t.after(() => (old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]));
    }
    return store;
}

async function loadStorage() {
    return import(`../src/storage.js?degrade=${Math.random()}`);
}

test("从未启用过：打开被拒绝后降级，成绩改写 localStorage", async (t) => {
    const store = install(t);
    const storage = await loadStorage();
    assert.equal(storage.useDatabase, true);
    await assert.rejects(storage.historyTransaction("td_records_3x3x3"));
    assert.equal(storage.useDatabase, false);
    assert.deepEqual(store.get("td_records_3x3x3"), undefined);

    // 降级后的整包导入走 localStorage 路径
    await storage.writeBackupPayload({ records: { td_records_3x3x3: [{ time: 1234, scramble: "R U" }] } });
    assert.equal(JSON.parse(store.get("td_records_3x3x3"))[0].time, 1234);
    assert.equal(store.has(MARKER), false);
});

test("异步 onerror 报 SecurityError 同样降级，之后不再打开数据库", async (t) => {
    let opened = 0;
    const store = install(t, { blockedVia: "onerror" });
    const storage = await loadStorage();
    const originalOpen = globalThis.indexedDB.open;
    globalThis.indexedDB.open = (...args) => { opened++; return originalOpen(...args); };
    await assert.rejects(storage.historyTransaction("td_records_3x3x3"));
    assert.equal(storage.useDatabase, false);
    await assert.rejects(storage.historyTransaction("td_records_3x3x3"));
    assert.equal(opened, 1);
    assert.equal(store.size, 0);
});

test("已启用过数据库：打开被拒绝也不降级", async (t) => {
    install(t, { marker: "[1]" });
    const storage = await loadStorage();
    assert.equal(storage.useDatabase, true);
    await assert.rejects(storage.historyTransaction("td_records_3x3x3"));
    assert.equal(storage.useDatabase, true);
});

test("其他错误不触发降级", async (t) => {
    const store = install(t);
    const storage = await loadStorage();
    globalThis.indexedDB.open = () => { throw Object.assign(new Error("disk"), { name: "UnknownError" }); };
    await assert.rejects(storage.historyTransaction("td_records_3x3x3"));
    assert.equal(storage.useDatabase, true);
    assert.equal(store.size, 0);
});

test("计时页：成绩因数据库被拒而滞留后，自动改写 localStorage 并清掉重试提示", async (t) => {
    const store = install(t);
    const buttons = [];
    const nodes = { timeDisplay: {}, historyPanel: { style: {} }, curSingle: {} };
    const document = {
        getElementById: (id) => nodes[id] ?? null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => ({ style: {}, remove() { buttons.pop(); } }),
        body: { append(el) { buttons.push(el); } },
    };
    Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: document });
    t.after(() => delete globalThis.document);

    const { addRecord, loadRecords } = await import(`../src/records.js?degrade=${Math.random()}`);
    addRecord(1234, "R U", "", "td_records_3x3x3");
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));

    assert.deepEqual(JSON.parse(store.get("td_records_3x3x3")).map((row) => row.time), [1234]);
    assert.equal(loadRecords()[0].time, 1234);
    assert.equal(buttons.length, 0);
});
