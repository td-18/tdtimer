// 当前成绩分组的备份序列化、校验与去重。不读写存储，写入仍走 records.js。

export const RECORD_BACKUP_FORMAT = "tdtimer-records-v1";
export const COMMENT_MAX = 200;

const PENALTIES = new Set(["", "+2", "DNF"]);

export function normalizeComment(value) {
    if (value == null) return "";
    if (typeof value !== "string") return null;
    const text = value.trim();
    if (text.length > COMMENT_MAX) return null;
    return text;
}

export function normalizeRecord(row) {
    if (!row || typeof row !== "object") return null;
    if (typeof row.time !== "number" || !Number.isFinite(row.time) || row.time < 0) return null;
    const time = row.time;
    if (typeof row.scramble !== "string") return null;
    const penalty = row.penalty == null ? "" : row.penalty;
    if (!PENALTIES.has(penalty)) return null;
    if (typeof row.date !== "string" || !row.date) return null;
    const comment = normalizeComment(row.comment);
    if (comment === null) return null;
    const next = { time, scramble: row.scramble, penalty, date: row.date };
    if (comment) next.comment = comment;
    return next;
}

export function recordFingerprint(row) {
    return JSON.stringify([
        Number(row?.time),
        String(row?.scramble ?? ""),
        String(row?.date ?? ""),
        String(row?.penalty ?? ""),
    ]);
}

export function buildBackup(key, records) {
    const rows = [];
    for (const row of Array.isArray(records) ? records : []) {
        const next = normalizeRecord(row);
        if (!next) throw new Error("当前成绩里有无法识别的记录，已停止导出。");
        rows.push(next);
    }
    return {
        format: RECORD_BACKUP_FORMAT,
        key,
        exportedAt: new Date().toISOString(),
        records: rows,
    };
}

function recordDateMs(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    const text = value.trim();
    const stamp = Date.parse(text);
    if (Number.isFinite(stamp)) return stamp;
    const match = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})(?:\D+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/.exec(text);
    if (!match) return null;
    const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4] || 0),
        Number(match[5] || 0),
        Number(match[6] || 0),
    );
    const ms = date.getTime();
    return Number.isFinite(ms) ? ms : null;
}

/** 合并后按日期从新到旧排列；日期无法解析的记录保持相对顺序并留在可解析记录之后。 */
export function mergeRecordsNewestFirst(existing, added) {
    const rows = [
        ...(Array.isArray(added) ? added : []),
        ...(Array.isArray(existing) ? existing : []),
    ];
    return rows
        .map((row, index) => ({ row, index, ms: recordDateMs(row?.date) }))
        .sort((left, right) => {
            if (left.ms == null && right.ms == null) return left.index - right.index;
            if (left.ms == null) return 1;
            if (right.ms == null) return -1;
            if (right.ms !== left.ms) return right.ms - left.ms;
            return left.index - right.index;
        })
        .map((item) => item.row);
}

export function parseBackup(text, expectedKey) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        return { error: "备份文件不是有效 JSON。" };
    }
    if (!data || typeof data !== "object") return { error: "备份文件格式不正确。" };
    if (data.format !== RECORD_BACKUP_FORMAT) return { error: "备份格式不受支持。" };
    if (typeof data.key !== "string" || !data.key) return { error: "备份缺少成绩分组。" };
    if (data.key !== expectedKey) return { error: "备份属于其他项目或训练分组，已拒绝导入。" };
    if (!Array.isArray(data.records)) return { error: "备份缺少成绩列表。" };
    const records = [];
    for (const row of data.records) {
        const next = normalizeRecord(row);
        if (!next) return { error: "备份中有无法识别的成绩。" };
        records.push(next);
    }
    return { key: data.key, records };
}

export function recordsToAppend(existing, incoming) {
    const seen = new Set((Array.isArray(existing) ? existing : []).map(recordFingerprint));
    const added = [];
    for (const row of Array.isArray(incoming) ? incoming : []) {
        const next = normalizeRecord(row);
        if (!next) continue;
        const mark = recordFingerprint(next);
        if (seen.has(mark)) continue;
        seen.add(mark);
        added.push(next);
    }
    return added;
}

// 接受 12.34 / 1:23.45 / 83.45；按整数毫秒保存。与比赛页同一套写法，但不引用比赛模块。
export function parseManualTimeMs(text) {
    if (typeof text !== "string") return null;
    const value = text.trim();
    if (!value) return null;
    const hasMinutes = value.includes(":");
    const match = hasMinutes
        ? /^(\d{1,3}):([0-5]?\d)(?:\.(\d{1,3}))?$/.exec(value)
        : /^(\d{1,4})(?:\.(\d{1,3}))?$/.exec(value);
    if (!match) return null;
    const minutes = hasMinutes ? Number(match[1]) : 0;
    const seconds = Number(match[hasMinutes ? 2 : 1]);
    const fraction = (match[hasMinutes ? 3 : 2] || "").padEnd(3, "0");
    const ms = minutes * 60000 + seconds * 1000 + Number(fraction);
    if (!Number.isFinite(ms) || ms <= 0) return null;
    return ms;
}
