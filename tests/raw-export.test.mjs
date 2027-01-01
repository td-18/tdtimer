import test from "node:test";
import assert from "node:assert/strict";
import {
    FALLBACK_IDB_NAME,
    RAW_EXPORT_FORMAT,
    RAW_EXPORT_NOTICE,
    RAW_EXPORT_VERSION,
    collectRawExportDocument,
    rawExportFilename,
    serializeRawExport,
} from "../src/rawExport.js";
import { parseBackupDocument } from "../src/backup.js";

function createFakeStorage(entries) {
    const map = new Map(Object.entries(entries));
    return {
        get length() {
            return map.size;
        },
        key(i) {
            return [...map.keys()][i] ?? null;
        },
        getItem(k) {
            return map.has(k) ? map.get(k) : null;
        },
    };
}

function createFakeIndexedDB(dbFixtures, { supportDatabasesApi = true } = {}) {
    function makeReq(executor) {
        const req = {
            result: undefined,
            error: null,
            onsuccess: null,
            onerror: null,
            onupgradeneeded: null,
            onblocked: null,
            transaction: null,
        };
        queueMicrotask(() => executor(req));
        return req;
    }

    const idb = {
        open(name) {
            return makeReq((req) => {
                const fixture = dbFixtures[name];
                if (!fixture) {
                    let aborted = false;
                    req.transaction = {
                        abort() {
                            aborted = true;
                        },
                    };
                    req.onupgradeneeded?.({});
                    if (aborted) {
                        req.error = new Error("AbortError");
                        req.onerror?.({});
                        return;
                    }
                    req.result = {
                        version: 1,
                        objectStoreNames: [],
                        close() {},
                    };
                    req.onsuccess?.({});
                    return;
                }

                const db = {
                    version: fixture.version ?? 1,
                    objectStoreNames: Object.keys(fixture.stores || {}),
                    close() {},
                    transaction([storeName]) {
                        const rows = fixture.stores[storeName] || [];
                        return {
                            error: null,
                            onabort: null,
                            objectStore() {
                                return {
                                    openCursor() {
                                        let idx = 0;
                                        return makeReq((cursorReq) => {
                                            const step = () => {
                                                if (idx >= rows.length) {
                                                    cursorReq.result = null;
                                                    cursorReq.onsuccess?.({});
                                                    return;
                                                }
                                                const item = rows[idx++];
                                                cursorReq.result = {
                                                    key: item.key,
                                                    value: item.value,
                                                    continue() {
                                                        queueMicrotask(step);
                                                    },
                                                };
                                                cursorReq.onsuccess?.({});
                                            };
                                            step();
                                        });
                                    },
                                };
                            },
                        };
                    },
                };
                req.result = db;
                req.onsuccess?.({});
            });
        },
    };

    if (supportDatabasesApi) {
        idb.databases = async () =>
            Object.entries(dbFixtures).map(([name, info]) => ({
                name,
                version: info.version ?? 1,
            }));
    }
    return idb;
}

test("收集 localStorage、全部 IndexedDB（经 databases()）、pending 成绩与元信息", async () => {
    const storage = createFakeStorage({
        td_theme_v1: "dark",
        td_timer_prefs_v1: '{"observe":true}',
        custom_key: "raw-value",
    });
    const idb = createFakeIndexedDB({
        "tdtimer-history": {
            version: 2,
            stores: {
                records: [
                    { key: 1, value: { scope: "td_records_333", time: 12340 } },
                ],
            },
        },
        "other-db": {
            version: 1,
            stores: {
                kv: [{ key: "a", value: { ok: true } }],
            },
        },
    });

    const doc = await collectRawExportDocument({
        storage,
        idb,
        getPendingRecords: () => ({
            td_records_333: [{ time: 9870, scramble: "R U R' U'" }],
        }),
        userAgent: "TestAgent/1.0",
        exportedAt: "2027-01-01T08:00:00.000Z",
    });

    assert.equal(doc.format, RAW_EXPORT_FORMAT);
    assert.equal(doc.version, RAW_EXPORT_VERSION);
    assert.equal(doc.importable, false);
    assert.equal(doc.notice, RAW_EXPORT_NOTICE);
    assert.equal(doc.exportedAt, "2027-01-01T08:00:00.000Z");
    assert.equal(doc.userAgent, "TestAgent/1.0");

    assert.deepEqual(doc.localStorage, {
        td_theme_v1: "dark",
        td_timer_prefs_v1: '{"observe":true}',
        custom_key: "raw-value",
    });
    assert.equal(doc.indexedDB.supported, true);
    assert.equal(doc.indexedDB.enumeratedViaDatabasesApi, true);
    assert.deepEqual(Object.keys(doc.indexedDB.databases).sort(), ["other-db", "tdtimer-history"]);
    assert.equal(doc.indexedDB.databases["tdtimer-history"].stores.records.length, 1);
    assert.deepEqual(doc.pendingRecords, {
        td_records_333: [{ time: 9870, scramble: "R U R' U'" }],
    });
});

test("浏览器不支持 indexedDB.databases() 时至少兜底导出 tdtimer-history", async () => {
    const idb = createFakeIndexedDB(
        {
            [FALLBACK_IDB_NAME]: {
                version: 1,
                stores: {
                    records: [{ key: 10, value: { time: 11000 } }],
                },
            },
        },
        { supportDatabasesApi: false },
    );

    const doc = await collectRawExportDocument({
        storage: createFakeStorage({}),
        idb,
        getPendingRecords: () => ({}),
    });

    assert.equal(doc.indexedDB.supported, true);
    assert.equal(doc.indexedDB.enumeratedViaDatabasesApi, false);
    assert.ok(doc.indexedDB.databases[FALLBACK_IDB_NAME]);
    assert.equal(doc.indexedDB.databases[FALLBACK_IDB_NAME].stores.records[0].value.time, 11000);
});

test("排障导出文件明确不可导入，parseBackupDocument 会拒绝导入", async () => {
    const doc = await collectRawExportDocument({
        storage: createFakeStorage({ k: "v" }),
        idb: createFakeIndexedDB({}),
    });
    const text = serializeRawExport(doc);
    assert.throws(() => parseBackupDocument(text));
    assert.match(rawExportFilename(new Date("2027-01-01T08:09:10Z")), /^tdtimer-raw-diagnostic-\d{8}-\d{6}\.json$/);
});
