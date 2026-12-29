// 成绩备份只动这些前缀；与 src/backup.js 保持一致。
const RECORD_PREFIX = "td_records_";
const COMPETITION_PREFIX = "td_competition_";
const DUAL_ZBLL_PREFIX = "td_dualzbll_";
const TIMER_PREFS_KEY = "td_timer_prefs_v1";
const AUF_PREFIX = "td_auf_";

function isRecordKey(key) {
    return typeof key === "string" && key.startsWith(RECORD_PREFIX);
}

function isTimerPrefsKey(key) {
    return key === TIMER_PREFS_KEY;
}

function isArrayBackupKey(key) {
    return typeof key === "string"
        && (key.startsWith(COMPETITION_PREFIX)
            || key.startsWith(DUAL_ZBLL_PREFIX)
            || isTimerPrefsKey(key));
}

function isObjectBackupKey(key) {
    return typeof key === "string" && key.startsWith(AUF_PREFIX);
}

function isManagedBackupKey(key) {
    return isRecordKey(key) || isArrayBackupKey(key) || isObjectBackupKey(key);
}

function isPlainObjectValue(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function cloneRecordRows(rows) {
    if (!Array.isArray(rows)) throw new Error("成绩行无效");
    return rows.map((row) => {
        if (row === null || typeof row !== "object" || Array.isArray(row)) {
            throw new Error("成绩行无效");
        }
        return { ...row };
    });
}

// 导出合并用：跳过坏行，避免陈旧 localStorage 脏数据拖垮整包导出。
function cloneRecordRowsLenient(rows) {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const row of rows) {
        if (row === null || typeof row !== "object" || Array.isArray(row)) continue;
        out.push({ ...row });
    }
    return out;
}

// 默认读取失败返回空数组；成绩写入前须区分读取失败与空历史。
// fallback 为普通对象时按对象读取（AUF 自定义公式 / 偏好），其余保持数组语义。
export const safeLS = {
    get(key, fallback = []) {
        try {
            const raw = localStorage.getItem(key);
            if (raw === null) return [];
            const v = JSON.parse(raw);
            if (Array.isArray(v)) return v;
            if (isPlainObjectValue(v) && isPlainObjectValue(fallback)) return v;
            return fallback;
        } catch (e) {
            return fallback;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) { return false; }
    },
    // 保留原来的数组 key。以首次读取的原文校验冲突，写入中断时尽力恢复已写项。
    snapshot(keys) {
        const before = new Map();
        const values = {};
        try {
            for (const key of keys) {
                const raw = localStorage.getItem(key);
                before.set(key, raw);
                values[key] = raw === null ? [] : JSON.parse(raw);
                if (!Array.isArray(values[key])) return null;
            }
        } catch { return null; }
        return { values, save(entries) {
            const written = [];
            try {
                const changes = Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]);
                for (const [key, raw] of changes) {
                    if (localStorage.getItem(key) !== before.get(key)) throw Error("历史已有变化");
                    if (raw === before.get(key)) continue;
                    localStorage.setItem(key, raw);
                    written.push([key, raw]);
                }
                for (const [key, raw] of written) before.set(key, raw);
                return true;
            } catch {
                for (const [key, raw] of written.reverse()) {
                    try {
                        if (localStorage.getItem(key) !== raw) continue;
                        const old = before.get(key);
                        if (old === null) localStorage.removeItem(key);
                        else localStorage.setItem(key, old);
                    } catch { /* 仍返回失败，让用户保留页面 */ }
                }
                return false;
            }
        } };
    },
    remove(key) {
        try {
            localStorage.removeItem(key);
            return true;
        } catch (e) { return false; }
    },
};

// 已启用数据库的页面不能在打开失败时悄悄写回旧备份。
const databaseMarker = "td_history_indexeddb_v1";
export let useDatabase = typeof window !== "undefined" && (() => {
    try { return !!window.indexedDB || localStorage.getItem(databaseMarker) !== null; }
    catch { return true; }
})();
let connection;

// 浏览器拒绝访问数据库（如隐私模式）且本机从未启用过时，改回 localStorage 数组。
// 已启用过的页面不降级：旧数组只是迁移前备份，写回去会把过期成绩当成最新数据。
function downgradeIfBlocked(error) {
    if (!useDatabase || error?.name !== "SecurityError") return;
    let enabled = true;
    try { enabled = localStorage.getItem(databaseMarker) !== null; } catch { /* 读失败按已启用处理 */ }
    if (!enabled) useDatabase = false;
}

function openDatabase() {
    // 降级后不再尝试数据库，避免写入落到数据库而读取仍来自旧数组。
    if (!useDatabase) return Promise.reject(new Error("数据库不可用"));
    if (!connection) connection = new Promise((resolve, reject) => {
        const request = indexedDB.open("tdtimer-history", 1);
        request.onupgradeneeded = () => {
            // 已经迁移过却丢失数据库时，禁止把过期备份当成最新成绩重新导入。
            if (localStorage.getItem(databaseMarker) !== null) {
                request.transaction.abort();
                return;
            }
            request.result.createObjectStore("groups");
            request.result.createObjectStore("records");
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            if (!safeLS.set(databaseMarker, [1])) {
                db.close();
                reject(Error("无法登记数据库，请检查存储空间"));
                return;
            }
            db.onversionchange = () => { db.close(); connection = null; };
            db.onclose = () => { connection = null; };
            resolve(db);
        };
    }).catch(error => {
        connection = null;
        downgradeIfBlocked(error);
        throw error;
    });
    return connection;
}

function result(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// 事务内只等待本事务的请求。直到 complete 才允许 UI 清空待保存队列。
async function transact(work) {
    const db = await openDatabase();
    const tx = db.transaction(["groups", "records"], "readwrite");
    const done = new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || Error("保存中断"));
    });
    try {
        const value = await work(tx.objectStore("groups"), tx.objectStore("records"));
        await done;
        return value;
    } catch (error) {
        try { tx.abort(); } catch { /* 已结束 */ }
        await done.catch(() => {});
        throw error;
    }
}

function legacyRows(key) {
    const rows = safeLS.get(key, null);
    if (!rows) throw Error("旧数据读取失败，暂缓迁移");
    return rows;
}

// 成绩主键为 [原分组名, 递增序号]。清空不重置序号，旧详情不会命中新记录。
export function historyTransaction(key, action = {}) {
    return transact(async (groups, rows) => {
        const range = IDBKeyRange.bound([key, 0], [key, Infinity]);
        let meta = await result(groups.get(key));
        if (!meta) {
            const old = legacyRows(key);
            meta = { last: old.length, revision: 0 };
            old.forEach((row, i) => rows.add({ id: old.length - i, row }, [key, old.length - i]));
            const copy = await result(rows.getAll(range));
            if (JSON.stringify(copy.reverse().map(item => item.row)) !== JSON.stringify(old)) {
                throw Error("历史迁移校验失败");
            }
            groups.add(meta, key);
        }
        const initial = meta.revision;
        const added = [];
        if (action.append) {
            for (const row of [...action.append].reverse()) {
                const item = { id: ++meta.last, row };
                rows.add(item, [key, item.id]);
                added.push(item);
            }
        } else if (action.clear) {
            if (action.revision !== initial) throw Error("成绩已更新，请重新确认清空");
            rows.delete(range);
        } else if (action.replace) {
            if (action.revision !== initial) throw Error("成绩已更新，请重新导入");
            rows.delete(range);
            for (const row of [...action.replace].reverse()) {
                const item = { id: ++meta.last, row };
                rows.add(item, [key, item.id]);
                added.push(item);
            }
        } else if (action.target) {
            const { id, row } = action.target;
            const item = await result(rows.get([key, id]));
            if (!item || JSON.stringify(item.row) !== JSON.stringify(row)) throw Error("成绩已变化，请重新选择");
            if (action.remove) rows.delete([key, id]);
            else {
                if (Object.prototype.hasOwnProperty.call(action, "penalty")) item.row.penalty = action.penalty;
                if (Object.prototype.hasOwnProperty.call(action, "comment")) {
                    if (action.comment) item.row.comment = action.comment;
                    else delete item.row.comment;
                }
                rows.put(item, [key, id]);
            }
        }
        if (action.append || action.clear || action.replace || action.target) {
            meta.revision++;
            groups.put(meta, key);
        }
        const items = !action.clear && !action.replace && !action.target && action.cache?.revision === initial
            ? added.reverse().concat(action.cache.items)
            : (await result(rows.getAll(range))).reverse();
        return { items, revision: meta.revision };
    });
}

// 比赛的有限历史和训练的多个数组在一次事务中读取、比较并写入。
export function updateArrays(keys, transform) {
    return transact(async groups => {
        const values = {};
        for (const key of keys) {
            let array = await result(groups.get(key));
            if (array === undefined) {
                array = legacyRows(key);
                groups.add(array, key);
                if (JSON.stringify(await result(groups.get(key))) !== JSON.stringify(array)) throw Error("迁移校验失败");
            }
            values[key] = array;
        }
        const changes = transform?.(values) || {};
        for (const [key, value] of Object.entries(changes)) groups.put(value, key);
        return Object.assign(values, changes);
    });
}

export async function trainingSnapshot(keys) {
    if (!useDatabase) return safeLS.snapshot(keys);
    let saved = await updateArrays(keys);
    return { values: structuredClone(saved), async save(changes) {
        saved = await updateArrays(keys, current => {
            if (JSON.stringify(saved) !== JSON.stringify(current)) throw Error("其他页面已修改训练进度");
            return changes;
        });
        return true;
    } };
}

export function saveWithRetry(label, save) {
    let button;
    let busy = false;
    let again = false;
    return async function retry() {
        if (busy) { again = true; return; }
        busy = true;
        let ok;
        do {
            again = false;
            try {
                const attempt = save();
                ok = typeof attempt === "boolean" ? attempt : await attempt;
            } catch { ok = false; }
        } while (again);
        busy = false;
        if (ok) {
            button?.remove();
            button = null;
        } else if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.style.cssText = "position:fixed;bottom:12px;left:5%;width:90%;z-index:9999";
            button.textContent = `${label}未保存。请保留本页，检查存储或其他标签页后点击重试`;
            button.onclick = retry;
            document.body.append(button);
        }
    };
}

function listLocalManagedKeys() {
    const keys = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (isManagedBackupKey(key)) keys.push(key);
        }
    } catch { /* 读失败当作空 */ }
    return keys.sort();
}

function readLocalBackupPayload() {
    const records = {};
    const arrays = {};
    const objects = {};
    for (const key of listLocalManagedKeys()) {
        if (isObjectBackupKey(key)) {
            const value = safeLS.get(key, {});
            if (isPlainObjectValue(value)) objects[key] = { ...value };
            continue;
        }
        const value = safeLS.get(key, null);
        if (!Array.isArray(value)) continue;
        if (isRecordKey(key)) {
            const rows = cloneRecordRowsLenient(value);
            if (rows.length) records[key] = rows;
            continue;
        }
        arrays[key] = value.slice();
    }
    return { records, arrays, objects };
}

function snapshotManagedLocalRaw() {
    const raw = new Map();
    for (const key of listLocalManagedKeys()) {
        try {
            // getItem 读失败不登记，避免回滚时被当成「应删除」。
            raw.set(key, localStorage.getItem(key));
        } catch { /* 跳过该键 */ }
    }
    return raw;
}

function restoreManagedLocalRaw(raw) {
    // 就地回滚：绝不先全删。先去掉快照里没有的多余键腾空间，再按体积增量从小到大写回。
    for (const key of listLocalManagedKeys()) {
        if (raw.has(key)) continue;
        try {
            localStorage.removeItem(key);
        } catch { /* 尽力腾空 */ }
    }
    const entries = [...raw.entries()].sort((a, b) => {
        let curA = 0;
        let curB = 0;
        try {
            curA = localStorage.getItem(a[0])?.length || 0;
            curB = localStorage.getItem(b[0])?.length || 0;
        } catch { /* 按 0 处理 */ }
        const nextA = a[1]?.length || 0;
        const nextB = b[1]?.length || 0;
        return (nextA - curA) - (nextB - curB);
    });
    const failed = [];
    for (const [key, value] of entries) {
        try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        } catch {
            failed.push([key, value]);
        }
    }
    for (const [key, value] of failed) {
        try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        } catch {
            throw new Error(`导入失败且无法恢复本地键 ${key}`);
        }
    }
}

function writeLocalBackupPayload({ records, arrays, objects = {} }) {
    // 先写入再删多余键；失败时按 raw 快照整包回滚，避免半写入再叠回 pending。
    const previous = snapshotManagedLocalRaw();
    const keep = new Set();
    // 旧版备份没有计时偏好或 AUF 配置：保留本机现有值，不因整包覆盖被清掉。
    for (const key of previous.keys()) {
        if (isTimerPrefsKey(key) && !Object.prototype.hasOwnProperty.call(arrays, TIMER_PREFS_KEY)) {
            keep.add(key);
        }
        if (isObjectBackupKey(key) && !Object.prototype.hasOwnProperty.call(objects, key)) {
            keep.add(key);
        }
    }
    try {
        for (const [key, rows] of Object.entries(records)) {
            if (!isRecordKey(key)) continue;
            if (!safeLS.set(key, cloneRecordRows(rows))) {
                throw new Error(`无法写入成绩键 ${key}`);
            }
            keep.add(key);
        }
        for (const [key, rows] of Object.entries(arrays)) {
            if (!isArrayBackupKey(key)) continue;
            if (!Array.isArray(rows) || !safeLS.set(key, rows.slice())) {
                throw new Error(`无法写入数组键 ${key}`);
            }
            keep.add(key);
        }
        for (const [key, obj] of Object.entries(objects)) {
            if (!isObjectBackupKey(key)) continue;
            if (!isPlainObjectValue(obj) || !safeLS.set(key, { ...obj })) {
                throw new Error(`无法写入对象键 ${key}`);
            }
            keep.add(key);
        }
        for (const key of listLocalManagedKeys()) {
            if (!keep.has(key)) safeLS.remove(key);
        }
    } catch (error) {
        restoreManagedLocalRaw(previous);
        throw error;
    }
}

function clearManagedLocalKeys(skipKeys = null) {
    for (const key of listLocalManagedKeys()) {
        if (skipKeys && skipKeys.has(key)) continue;
        safeLS.remove(key);
    }
}

function mergeLocalOnlyPayload(target) {
    const local = readLocalBackupPayload();
    for (const [key, rows] of Object.entries(local.records)) {
        if (!(key in target.records)) target.records[key] = rows;
    }
    for (const [key, rows] of Object.entries(local.arrays)) {
        if (!(key in target.arrays)) target.arrays[key] = rows;
    }
    target.objects = target.objects || {};
    for (const [key, obj] of Object.entries(local.objects)) {
        if (!(key in target.objects)) target.objects[key] = obj;
    }
    return target;
}

function isHistoryMeta(value) {
    return value !== null
        && typeof value === "object"
        && !Array.isArray(value)
        && Number.isFinite(value.last)
        && Number.isFinite(value.revision);
}

// 导出当前本机托管数据：普通计时 / 训练、模拟比赛、双面 ZBLL、AUF 配置与计时偏好。
// IndexedDB 优先；尚未迁移、仍只在 localStorage 的分组、td_auf_* 与计时偏好一并带上。
export async function readBackupPayload() {
    if (!useDatabase) return readLocalBackupPayload();
    const payload = await transact(async (groups, rows) => {
        const records = {};
        const arrays = {};
        const objects = {};
        const keys = await result(groups.getAllKeys());
        for (const key of keys) {
            if (!isManagedBackupKey(key) || isTimerPrefsKey(key)) continue;
            const meta = await result(groups.get(key));
            if (Array.isArray(meta)) {
                if (isArrayBackupKey(key)) arrays[key] = meta.slice();
                continue;
            }
            if (!isRecordKey(key) || !isHistoryMeta(meta)) continue;
            const range = IDBKeyRange.bound([key, 0], [key, Infinity]);
            const items = (await result(rows.getAll(range))).reverse();
            records[key] = cloneRecordRows(items.map((item) => item.row));
        }
        return { records, arrays, objects };
    });
    return mergeLocalOnlyPayload(payload);
}

// 整包覆盖写入；只动托管前缀，不影响蓝牙 MAC 等其它 key。
export async function writeBackupPayload({ records = {}, arrays = {}, objects = {} }) {
    for (const key of Object.keys(records)) {
        if (!isRecordKey(key)) throw new Error(`非法成绩键：${key}`);
        cloneRecordRows(records[key]);
    }
    for (const [key, rows] of Object.entries(arrays)) {
        if (!isArrayBackupKey(key)) throw new Error(`非法数组键：${key}`);
        if (!Array.isArray(rows)) throw new Error(`数组键不是数组：${key}`);
    }
    for (const [key, obj] of Object.entries(objects)) {
        if (!isObjectBackupKey(key)) throw new Error(`非法对象键：${key}`);
        if (!isPlainObjectValue(obj)) throw new Error(`对象键不是对象：${key}`);
    }
    if (!useDatabase) {
        writeLocalBackupPayload({ records, arrays, objects });
        return;
    }
    // 用墙钟 revision，避免其他标签页缓存的旧 revision 挡住刷新。
    const revision = Date.now();
    await transact(async (groups, rows) => {
        const keys = await result(groups.getAllKeys());
        for (const key of keys) {
            if (!isManagedBackupKey(key)) continue;
            const meta = await result(groups.get(key));
            if (isHistoryMeta(meta) || isRecordKey(key)) {
                rows.delete(IDBKeyRange.bound([key, 0], [key, Infinity]));
            }
            groups.delete(key);
        }
        for (const [key, list] of Object.entries(records)) {
            const rowsList = cloneRecordRows(list);
            const meta = { last: rowsList.length, revision };
            rowsList.forEach((row, index) => {
                const id = rowsList.length - index;
                rows.add({ id, row }, [key, id]);
            });
            groups.add(meta, key);
        }
        for (const [key, list] of Object.entries(arrays)) {
            if (isTimerPrefsKey(key)) continue;
            groups.add(list.slice(), key);
        }
    });
    // 清掉迁移前残留，避免缺组时把旧 localStorage 再迁回 IndexedDB；
    // 计时偏好与 td_auf_* 只存 localStorage，导入缺对应键时保留本机现有值。
    const localOnlyKeep = new Set();
    for (const key of listLocalManagedKeys()) {
        if (isTimerPrefsKey(key) && !Object.prototype.hasOwnProperty.call(arrays, TIMER_PREFS_KEY)) {
            localOnlyKeep.add(key);
        }
        if (isObjectBackupKey(key) && !Object.prototype.hasOwnProperty.call(objects, key)) {
            localOnlyKeep.add(key);
        }
    }
    clearManagedLocalKeys(localOnlyKeep);
    for (const [key, list] of Object.entries(arrays)) {
        if (!isTimerPrefsKey(key)) continue;
        if (!safeLS.set(key, list.slice())) throw new Error(`无法写入计时偏好键 ${key}`);
    }
    for (const [key, obj] of Object.entries(objects)) {
        if (!isObjectBackupKey(key)) continue;
        if (!isPlainObjectValue(obj) || !safeLS.set(key, { ...obj })) {
            throw new Error(`无法写入对象键 ${key}`);
        }
    }
}
