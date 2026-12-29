// 成绩备份：自描述 JSON 的组装、校验、下载与导入编排。
// IndexedDB / localStorage 读写只经 storage.js。

import { readBackupPayload, writeBackupPayload } from "./storage.js";
import { TIMER_PREFS_KEY } from "./timerPrefs.js";

export const BACKUP_FORMAT = "tdtimer-backup";
export const BACKUP_VERSION = 1;

export const RECORD_PREFIX = "td_records_";
export const COMPETITION_PREFIX = "td_competition_";
export const DUAL_ZBLL_PREFIX = "td_dualzbll_";
export const AUF_PREFIX = "td_auf_";

export function isRecordKey(key) {
    return typeof key === "string" && key.startsWith(RECORD_PREFIX);
}

export function isArrayBackupKey(key) {
    return typeof key === "string"
        && (key.startsWith(COMPETITION_PREFIX)
            || key.startsWith(DUAL_ZBLL_PREFIX)
            || key === TIMER_PREFS_KEY);
}

export function isObjectBackupKey(key) {
    return typeof key === "string" && key.startsWith(AUF_PREFIX);
}

export function isManagedBackupKey(key) {
    return isRecordKey(key) || isArrayBackupKey(key) || isObjectBackupKey(key);
}

function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function cloneRows(rows) {
    if (!Array.isArray(rows)) return null;
    return rows.map((row) => {
        if (!isPlainObject(row)) return null;
        return { ...row };
    });
}

function normalizeKeyMap(source, acceptKey) {
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [key, value] of Object.entries(source)) {
        if (!acceptKey(key)) continue;
        if (!Array.isArray(value)) return null;
        out[key] = value.slice();
    }
    return out;
}

function normalizeObjectKeyMap(source, acceptKey) {
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [key, value] of Object.entries(source)) {
        if (!acceptKey(key)) continue;
        if (!isPlainObject(value)) return null;
        out[key] = { ...value };
    }
    return out;
}

// 组装可下载的备份文档；records / arrays 为「key → 数组」，objects 为「key → 对象」（如 AUF 自定义公式与偏好）。
export function buildBackupDocument({
    records = {},
    arrays = {},
    objects = {},
    exportedAt = new Date().toISOString(),
} = {}) {
    const recordMap = normalizeKeyMap(records, isRecordKey);
    const arrayMap = normalizeKeyMap(arrays, isArrayBackupKey);
    const objectMap = normalizeObjectKeyMap(objects, isObjectBackupKey);
    if (!recordMap || !arrayMap || !objectMap) throw new Error("备份数据无效");
    const doc = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: typeof exportedAt === "string" ? exportedAt : new Date().toISOString(),
        records: recordMap,
        arrays: arrayMap,
    };
    if (Object.keys(objectMap).length > 0) doc.objects = objectMap;
    return doc;
}

// 接受对象或 JSON 字符串；校验通过后返回规范化文档。
export function parseBackupDocument(raw) {
    let data = raw;
    if (typeof raw === "string") {
        try {
            data = JSON.parse(raw);
        } catch {
            throw new Error("备份文件不是有效 JSON");
        }
    }
    if (!isPlainObject(data)) throw new Error("备份文件格式无效");
    if (data.format !== BACKUP_FORMAT) throw new Error("不是 TDtimer 备份文件");
    if (data.version !== BACKUP_VERSION) throw new Error(`不支持的备份版本：${data.version}`);
    const records = normalizeKeyMap(data.records ?? {}, isRecordKey);
    const arrays = normalizeKeyMap(data.arrays ?? {}, isArrayBackupKey);
    const objects = normalizeObjectKeyMap(data.objects ?? {}, isObjectBackupKey);
    if (!records || !arrays || !objects) throw new Error("备份内容缺少有效的成绩分组");
    // 拒绝夹带其它托管前缀之外的字段键，避免误写。
    if (isPlainObject(data.records)) {
        for (const key of Object.keys(data.records)) {
            if (!isRecordKey(key)) throw new Error(`备份含有非法成绩键：${key}`);
        }
    }
    if (isPlainObject(data.arrays)) {
        for (const key of Object.keys(data.arrays)) {
            if (!isArrayBackupKey(key)) throw new Error(`备份含有非法数组键：${key}`);
        }
    }
    if (isPlainObject(data.objects)) {
        for (const key of Object.keys(data.objects)) {
            if (!isObjectBackupKey(key)) throw new Error(`备份含有非法对象键：${key}`);
        }
    }
    return buildBackupDocument({
        records,
        arrays,
        objects,
        exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : new Date().toISOString(),
    });
}

export function summarizeBackup(doc) {
    const records = isPlainObject(doc?.records) ? doc.records : {};
    const arrays = isPlainObject(doc?.arrays) ? doc.arrays : {};
    let recordCount = 0;
    for (const rows of Object.values(records)) {
        if (Array.isArray(rows)) recordCount += rows.length;
    }
    let competitionRounds = 0;
    let dualKeys = 0;
    for (const [key, rows] of Object.entries(arrays)) {
        if (!Array.isArray(rows)) continue;
        if (key.startsWith(COMPETITION_PREFIX)) competitionRounds += rows.length;
        if (key.startsWith(DUAL_ZBLL_PREFIX)) dualKeys += 1;
    }
    return {
        recordGroups: Object.keys(records).length,
        recordCount,
        competitionRounds,
        dualKeys,
        exportedAt: typeof doc?.exportedAt === "string" ? doc.exportedAt : "",
    };
}

export function backupFilename(date = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = [
        date.getFullYear(),
        pad(date.getMonth() + 1),
        pad(date.getDate()),
        "-",
        pad(date.getHours()),
        pad(date.getMinutes()),
        pad(date.getSeconds()),
    ].join("");
    return `tdtimer-backup-${stamp}.json`;
}

export function backupDocumentBlob(doc) {
    return new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
}

// 返回 object URL，调用方负责在适当时机 revoke；用于异步导出后补点下载。
export function downloadBackupDocument(doc, filename = backupFilename()) {
    const url = URL.createObjectURL(backupDocumentBlob(doc));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return { filename, url };
}

// 深拷贝 records 行，避免调用方持有的可变引用泄漏进备份。
export function snapshotRecordRows(rows) {
    const cloned = cloneRows(rows);
    if (!cloned || cloned.some((row) => row === null)) throw new Error("成绩行无效");
    return cloned;
}

export async function exportBackupDocument() {
    const payload = await readBackupPayload();
    return buildBackupDocument(payload);
}

export async function importBackupDocument(raw) {
    const doc = parseBackupDocument(raw);
    await writeBackupPayload({
        records: doc.records,
        arrays: doc.arrays,
        objects: doc.objects || {},
    });
    return doc;
}
