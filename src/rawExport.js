// 紧急排障导出：原样收集 localStorage、本站全部 IndexedDB 与内存中未落盘的 pending 成绩。
// 本导出文件仅供排障与数据抢救使用，不可导入回 TDtimer。

export const RAW_EXPORT_FORMAT = "tdtimer-raw-diagnostic-export";
export const RAW_EXPORT_VERSION = 1;
export const RAW_EXPORT_NOTICE =
    "本文件仅用于排障与数据抢救，不可导入回 TDtimer（请勿通过「导入备份」导入）。";
export const FALLBACK_IDB_NAME = "tdtimer-history";

function readAllLocalStorage(storage) {
    if (!storage) return { data: {}, error: "localStorage 不可用" };
    try {
        const data = {};
        for (let i = 0; i < storage.length; i += 1) {
            const key = storage.key(i);
            if (typeof key !== "string") continue;
            data[key] = storage.getItem(key);
        }
        return { data, error: null };
    } catch (error) {
        return { data: {}, error: error?.message || String(error) };
    }
}

function readObjectStore(db, storeName) {
    return new Promise((resolve, reject) => {
        try {
            const tx = db.transaction([storeName], "readonly");
            const store = tx.objectStore(storeName);
            const rows = [];
            const req = store.openCursor();
            req.onsuccess = () => {
                const cursor = req.result;
                if (cursor) {
                    rows.push({ key: cursor.key, value: cursor.value });
                    cursor.continue();
                } else {
                    resolve(rows);
                }
            };
            req.onerror = () => reject(req.error || new Error(`读取表 ${storeName} 失败`));
            tx.onabort = () => reject(tx.error || new Error(`读取表 ${storeName} 事务中止`));
        } catch (error) {
            reject(error);
        }
    });
}

function readDatabase(idb, name, { allowCreate = false } = {}) {
    return new Promise((resolve, reject) => {
        let abortedForMissing = false;
        let req;
        try {
            req = idb.open(name);
        } catch (error) {
            reject(error);
            return;
        }
        req.onupgradeneeded = () => {
            if (!allowCreate && req.transaction) {
                abortedForMissing = true;
                try {
                    req.transaction.abort();
                } catch {}
            }
        };
        req.onerror = () => {
            if (abortedForMissing) {
                resolve(null);
                return;
            }
            reject(req.error || new Error(`打开数据库 ${name} 失败`));
        };
        req.onblocked = () => reject(new Error(`数据库 ${name} 被阻塞`));
        req.onsuccess = async () => {
            const db = req.result;
            try {
                const storeNames = Array.from(db.objectStoreNames || []);
                const stores = {};
                const storeErrors = {};
                for (const storeName of storeNames) {
                    try {
                        stores[storeName] = await readObjectStore(db, storeName);
                    } catch (error) {
                        storeErrors[storeName] = error?.message || String(error);
                    }
                }
                const result = {
                    version: db.version,
                    stores,
                };
                if (Object.keys(storeErrors).length > 0) result.errors = storeErrors;
                resolve(result);
            } catch (error) {
                reject(error);
            } finally {
                try {
                    db.close();
                } catch {}
            }
        };
    });
}

async function readAllIndexedDB(idb) {
    if (!idb || typeof idb.open !== "function") {
        return {
            supported: false,
            enumeratedViaDatabasesApi: false,
            databases: {},
            errors: ["当前环境不支持 IndexedDB"],
        };
    }

    const errors = [];
    let enumeratedViaDatabasesApi = false;
    let dbNames = [];

    if (typeof idb.databases === "function") {
        try {
            const list = await idb.databases();
            enumeratedViaDatabasesApi = true;
            if (Array.isArray(list)) {
                dbNames = list
                    .map((item) => item && item.name)
                    .filter((name) => typeof name === "string" && name.length > 0);
            }
        } catch (error) {
            errors.push(`indexedDB.databases() 失败：${error?.message || String(error)}`);
        }
    }

    if (!enumeratedViaDatabasesApi && !dbNames.includes(FALLBACK_IDB_NAME)) {
        dbNames.push(FALLBACK_IDB_NAME);
    }

    const uniqueNames = [...new Set(dbNames)];
    const databases = {};
    for (const name of uniqueNames) {
        try {
            const snapshot = await readDatabase(idb, name, { allowCreate: false });
            if (snapshot !== null) databases[name] = snapshot;
        } catch (error) {
            errors.push(`读取数据库 ${name} 失败：${error?.message || String(error)}`);
        }
    }

    const out = {
        supported: true,
        enumeratedViaDatabasesApi,
        databases,
    };
    if (errors.length > 0) out.errors = errors;
    return out;
}

export function serializeRawExport(doc) {
    return JSON.stringify(
        doc,
        (_key, value) => {
            if (typeof value === "bigint") return value.toString();
            if (value instanceof Map) return { __type: "Map", entries: [...value.entries()] };
            if (value instanceof Set) return { __type: "Set", values: [...value.values()] };
            if (ArrayBuffer.isView(value)) return Array.from(value);
            return value;
        },
        2,
    );
}

export async function collectRawExportDocument({
    storage = globalThis.localStorage,
    idb = globalThis.indexedDB,
    getPendingRecords = () => ({}),
    userAgent = globalThis.navigator?.userAgent || "",
    exportedAt = new Date().toISOString(),
} = {}) {
    const ls = readAllLocalStorage(storage);
    const indexedDB = await readAllIndexedDB(idb);
    let pendingRecords = {};
    let pendingError = null;
    try {
        const snapshot = typeof getPendingRecords === "function" ? getPendingRecords() : {};
        pendingRecords = snapshot && typeof snapshot === "object" ? snapshot : {};
    } catch (error) {
        pendingError = error?.message || String(error);
    }

    const doc = {
        format: RAW_EXPORT_FORMAT,
        version: RAW_EXPORT_VERSION,
        importable: false,
        notice: RAW_EXPORT_NOTICE,
        exportedAt: typeof exportedAt === "string" ? exportedAt : new Date().toISOString(),
        userAgent: typeof userAgent === "string" ? userAgent : "",
        localStorage: ls.data,
        indexedDB,
        pendingRecords,
    };
    if (ls.error) doc.localStorageError = ls.error;
    if (pendingError) doc.pendingRecordsError = pendingError;
    return doc;
}

export function rawExportFilename(now = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return (
        `tdtimer-raw-diagnostic-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
        + `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`
    );
}

export function downloadRawExportDocument(doc, filename = rawExportFilename()) {
    const json = serializeRawExport(doc);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { filename, url, bytes: blob.size };
}
