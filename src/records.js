// 成绩记录：存取、列表渲染、详情弹窗、备份与补录
import { state } from "./state.js";
import { safeLS, useDatabase, historyTransaction } from "./storage.js";
import { effectiveTimeMs, renderStats, setStatWindow } from "./stats.js";
import { renderRecordChart } from "./recordChart.js";
import {
    COMMENT_MAX,
    buildBackup,
    normalizeComment,
    mergeRecordsNewestFirst,
    parseBackup,
    parseManualTimeMs,
    recordsToAppend,
} from "./recordBackup.js";

let activeRecord = null;

export function recordsKey() {
    // 整个分组：[puzzle, group]；单套：[puzzle, group, cat]
    const scope = state.trainMode ? state.trainMode.filter(Boolean).join("_") : state.puzzle.key;
    return "td_records_" + scope;
}

export function loadRecords() {
    const key = recordsKey();
    const saved = useDatabase ? (cache.get(key)?.items ?? []).map(item => item.row) : safeLS.get(key);
    return (pending.get(key) || []).concat(saved);
}

function isHistVisible() {
    const panel = document.getElementById("historyPanel");
    return !!panel && (panel.style.display === "flex" || panel.dataset?.alwaysShow === "true");
}

const pending = new Map();
const cache = new Map();
const saving = new Set();
// 导入 / 丢弃时递增，使进行中的 commitPending 在 await 后放弃落盘结果。
let writeGeneration = 0;
// 导入进行中禁止 flush，避免等待期新成绩只进 pending 又被二次 clear 丢掉。
let importLocked = false;

function waitForSavingIdle() {
    if (!saving.size) return Promise.resolve();
    return new Promise((resolve) => {
        const tick = () => {
            if (!saving.size) resolve();
            else setTimeout(tick, 0);
        };
        tick();
    });
}

function snapshotPendingQueues() {
    return [...pending.entries()].map(([key, rows]) => [key, rows.map((row) => ({ ...row }))]);
}

export function getPendingRecordsSnapshot() {
    const out = {};
    for (const [key, rows] of snapshotPendingQueues()) {
        out[key] = rows;
    }
    return out;
}

function refreshChart(records) {
    renderRecordChart(document.getElementById("recordChart"), records);
}

function showRecords(records) {
    if (isHistVisible()) renderHist(records);
    else {
        renderStats(records);
        refreshChart(records);
    }
}

function display(key, data) {
    if (cache.get(key)?.revision > data.revision) return;
    cache.set(key, data);
    if (key !== recordsKey()) return;
    document.getElementById("retryLoadRecords")?.remove();
    showRecords(loadRecords());
}

// 数据库被浏览器拒绝并降级后，历史直接来自旧数组，去掉读取失败提示并按旧数组重绘。
function showLocalHistory(key) {
    document.getElementById("retryLoadRecords")?.remove();
    if (key === recordsKey()) showRecords(loadRecords());
}

async function refresh(key) {
    if (!useDatabase) return showLocalHistory(key);
    try {
        const data = await historyTransaction(key, { cache: cache.get(key) });
        display(key, data);
    } catch {
        if (!useDatabase) return showLocalHistory(key);
        if (key !== recordsKey() || document.getElementById("retryLoadRecords")) return;
        const button = document.createElement("button");
        button.id = "retryLoadRecords";
        button.textContent = "历史读取失败，点击重试";
        button.onclick = () => refresh(recordsKey());
        document.getElementById("historyPanel").before(button);
    }
}

async function commitPending(key) {
    if (saving.has(key) || importLocked) return;
    const generation = writeGeneration;
    saving.add(key);
    try {
        while (pending.has(key)) {
            if (generation !== writeGeneration) break;
            const queue = pending.get(key);
            if (!queue) break;
            const batch = queue.slice();
            let data;
            try {
                data = await historyTransaction(key, { append: batch, cache: cache.get(key) });
            } catch { break; }
            // 世代变了，或 restore 已换掉队列引用：勿 splice / delete 掉恢复后的 pending。
            if (generation !== writeGeneration || pending.get(key) !== queue) break;
            queue.splice(-batch.length);
            if (!queue.length && pending.get(key) === queue) pending.delete(key);
            display(key, data);
        }
    } finally {
        saving.delete(key);
        // 数据库被拒绝且已降级时，把滞留的成绩改走 localStorage。
        if (!useDatabase) for (const pendingKey of pending.keys()) flushRecords(pendingKey);
        updateRetry();
    }
}

function flushRecords(key) {
    if (importLocked) return;
    if (useDatabase) return commitPending(key);
    const queue = pending.get(key);
    if (!queue) return;
    const saved = safeLS.get(key, null);
    const records = saved && queue.concat(saved);
    if (!records || !safeLS.set(key, records)) return;
    if (pending.get(key) !== queue) return;
    pending.delete(key);
    if (key !== recordsKey()) return;
    showRecords(records);
}

function updateRetry() {
    let retry = document.getElementById("retryRecords");
    const failed = [...pending].filter(([key]) => !saving.has(key));
    if (!failed.length) {
        retry?.remove();
        return;
    }
    if (!retry) {
        retry = document.createElement("button");
        retry.id = "retryRecords";
        retry.style.cssText = "position:fixed;bottom:12px;left:5%;width:90%;z-index:9999";
        retry.onclick = () => {
            for (const key of pending.keys()) flushRecords(key);
            updateRetry();
        };
        document.body.append(retry);
    }
    const count = failed.reduce((n, [, rows]) => n + rows.length, 0);
    retry.textContent = `${count} 条成绩未保存，离开页面会丢失。检查存储后点击重试`;
}

export function hasUnsavedRecords() {
    return pending.size > 0 || saving.size > 0;
}

// 导入前：锁住 flush、作废进行中的写入、等收尾后再快照并清空；失败用 finishBackupImport 恢复。
export async function prepareBackupImport() {
    importLocked = true;
    writeGeneration += 1;
    await waitForSavingIdle();
    const snapshot = snapshotPendingQueues();
    pending.clear();
    cache.clear();
    updateRetry();
    document.getElementById("retryLoadRecords")?.remove();
    return snapshot;
}

// restoreSnapshot 有值：失败回滚；缺省：导入成功，丢掉写入期间产生的 pending 并解锁。
export function finishBackupImport({ restoreSnapshot } = {}) {
    writeGeneration += 1;
    if (restoreSnapshot !== undefined) {
        const duringWrite = snapshotPendingQueues();
        pending.clear();
        for (const [key, rows] of restoreSnapshot || []) {
            if (!Array.isArray(rows) || !rows.length) continue;
            pending.set(key, rows.map((row) => ({ ...row })));
        }
        // 写入过程中新产生的成绩叠在快照之上，避免失败回滚时丢掉。
        for (const [key, rows] of duringWrite) {
            if (!rows.length) continue;
            const queue = pending.get(key) || [];
            pending.set(key, rows.map((row) => ({ ...row })).concat(queue));
        }
    } else {
        pending.clear();
    }
    importLocked = false;
    updateRetry();
}

// 展示用：ISO 转本地；旧 toLocaleString 原文原样。
export function formatRecordDate(value) {
    if (typeof value !== "string" || !value) return "";
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
        const ms = Date.parse(value);
        if (Number.isFinite(ms)) return new Date(ms).toLocaleString();
    }
    return value;
}

export function addRecord(time, scramble, penalty, key = recordsKey()) {
    if (!pending.has(key)) pending.set(key, []);
    // ISO 便于按日汇总；旧 toLocaleString 记录仍由 stats 兼容解析。
    pending.get(key).unshift({ time, scramble, penalty, date: new Date().toISOString() });
    flushRecords(key);
    updateRetry();
    if (key === recordsKey() && pending.has(key)) showRecords(loadRecords());
}

async function editStored(target, action) {
    const { key, id } = target;
    if (!id) return alert("请先重试保存成绩，再重新选择。");
    if (key !== recordsKey()) return;
    try {
        const data = await historyTransaction(key, { target, ...action });
        if (!action.remove) target.row = data.items.find(item => item.id === id).row;
        display(key, data);
        return true;
    } catch (error) {
        if (target === activeRecord) document.getElementById("closeDetailBtn").click();
        await refresh(key);
        alert(`更改未保存。${error.message}`);
    }
}

function editRecord(target, change) {
    const { key, index, row } = target;
    const records = safeLS.get(key, null);
    if (!records || index < 0) return alert("请先重试保存成绩。");
    if (key !== recordsKey() || JSON.stringify(records[index]) !== JSON.stringify(row)) {
        document.getElementById("closeDetailBtn").click();
        renderHist();
        return alert("成绩已变化，请从更新后的历史中重新选择。");
    }
    change(records, index);
    if (!safeLS.set(key, records)) return alert("更改未保存，请检查浏览器存储。");
    target.row = records[index];
    renderHist((pending.get(key) || []).concat(records));
    return true;
}

export function setPenalty(target, penalty) {
    if (useDatabase) return editStored(target, { penalty });
    return editRecord(target, (rows, i) => { rows[i].penalty = penalty; });
}

export function setComment(target, comment) {
    const next = normalizeComment(comment);
    if (next === null) return alert(`备注最多 ${COMMENT_MAX} 字。`);
    if (useDatabase) return editStored(target, { comment: next });
    return editRecord(target, (rows, i) => {
        if (next) rows[i].comment = next;
        else delete rows[i].comment;
    });
}

export function deleteRecord(target) {
    if (useDatabase) return editStored(target, { remove: true });
    return editRecord(target, (rows, i) => rows.splice(i, 1));
}

export async function clearRecords() {
    const key = recordsKey();
    if (useDatabase) {
        if (pending.has(key)) return alert("请先保存待处理成绩。");
        try {
            const data = await historyTransaction(key, { clear: true, revision: cache.get(key)?.revision });
            activeRecord = null;
            display(key, data);
        } catch (error) {
            await refresh(key);
            alert(`清空失败。${error.message}`);
        }
        return;
    }
    if (!safeLS.remove(key)) return alert("清空失败，请检查浏览器存储。");
    pending.delete(key);
    updateRetry();
    activeRecord = null;
    renderHist();
}

function downloadBackup(payload) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${payload.key}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function readCurrentHistory(key) {
    if (pending.has(key)) return { error: "请先保存待处理成绩。" };
    if (useDatabase) {
        if (!cache.has(key)) await refresh(key);
        if (!cache.has(key)) return { error: "历史尚未读取成功，请先重试。" };
        return { records: loadRecords() };
    }
    const saved = safeLS.get(key, null);
    if (!saved) return { error: "历史读取失败，请检查浏览器存储。" };
    return { records: saved };
}

async function writeMergedHistory(key, records) {
    if (useDatabase) {
        const data = await historyTransaction(key, {
            replace: records,
            revision: cache.get(key)?.revision,
        });
        display(key, data);
        return true;
    }
    if (!safeLS.set(key, records)) return false;
    showRecords(records);
    return true;
}

export async function exportCurrentRecords() {
    const key = recordsKey();
    const history = await readCurrentHistory(key);
    if (history.error) return alert(history.error);
    try {
        downloadBackup(buildBackup(key, history.records));
    } catch (error) {
        alert(error.message || "导出失败。");
    }
}

export async function importCurrentRecords(text) {
    const key = recordsKey();
    await waitForSavingIdle();
    const history = await readCurrentHistory(key);
    if (history.error) return alert(history.error);
    const parsed = parseBackup(text, key);
    if (parsed.error) return alert(parsed.error);
    const preview = recordsToAppend(history.records, parsed.records);
    if (!preview.length) return alert("没有可追加的新成绩。");
    if (!confirm(`将向当前成绩追加 ${preview.length} 条，已有记录保持不变。继续？`)) return;
    // 确认框期间可能又写入成绩；锁住 flush，按最新历史重新合并后再整组写回。
    importLocked = true;
    try {
        await waitForSavingIdle();
        const latest = await readCurrentHistory(key);
        if (latest.error) return alert(latest.error);
        const added = recordsToAppend(latest.records, parsed.records);
        if (!added.length) return alert("没有可追加的新成绩。");
        const merged = mergeRecordsNewestFirst(latest.records, added);
        if (!await writeMergedHistory(key, merged)) alert("导入失败，请检查浏览器存储。");
    } catch (error) {
        if (useDatabase) await refresh(key);
        alert(`导入失败。${error.message || ""}`);
    } finally {
        importLocked = false;
        if (pending.has(key)) flushRecords(key);
    }
}

export function addManualRecord(timeText, penalty) {
    const time = parseManualTimeMs(timeText);
    if (time == null) return alert("请填写有效成绩，例如 12.34 或 1:02.34。");
    if (!state.scramble) return alert("当前没有打乱，无法补录。");
    const mark = penalty === "+2" || penalty === "DNF" ? penalty : "";
    addRecord(time, state.scramble, mark);
    return true;
}

export function renderHist(r) {
    if (!r && useDatabase) return refresh(recordsKey());
    r ??= loadRecords();
    renderStats(r);
    refreshChart(r);

    const box = document.getElementById("historyList");
    while (box.firstChild) box.removeChild(box.firstChild);

    const key = recordsKey();
    const items = cache.get(key)?.items;
    const unsavedCount = (pending.get(key) || []).length;
    const appendRow = (x, i) => {
        if (!x || typeof x !== "object") return;
        const row = document.createElement("div");
        row.className = "history-item";
        row.tabIndex = 0;
        row.setAttribute("role", "button");

        const left = document.createElement("span");
        left.className = "history-left";

        const num = document.createElement("span");
        num.className = "history-index";
        num.textContent = String(r.length - i);

        const time = document.createElement("span");
        time.className = "history-time";
        const effective = effectiveTimeMs(x.time, x.penalty);
        time.textContent = effective === null
            ? "—"
            : (effective === Infinity ? "DNF" : (effective / 1000).toFixed(2));

        if (x.penalty) {
            const tag = document.createElement("span");
            tag.className = "penalty " + (x.penalty === "+2" ? "p2" : "dnf");
            tag.textContent = x.penalty;
            time.appendChild(tag);
            // 只有 +2 才需要显示原始时间；DNF 没有有效原始时间
            if (x.penalty === "+2" && effective !== null) {
                const raw = document.createElement("span");
                raw.className = "raw-time";
                raw.textContent = `(${(x.time / 1000).toFixed(2)})`;
                time.appendChild(raw);
            }
        }

        left.appendChild(num);
        left.appendChild(time);
        if (x.comment) {
            const note = document.createElement("span");
            note.className = "history-comment";
            note.textContent = "注";
            note.title = x.comment;
            left.appendChild(note);
        }

        const date = document.createElement("span");
        date.className = "date-text";
        const dateLabel = formatRecordDate(x.date);
        date.textContent = i < unsavedCount ? `未保存 · ${dateLabel}` : dateLabel;

        row.appendChild(left);
        row.appendChild(date);

        const openDetail = () => {
            const index = i - unsavedCount;
            activeRecord = { key, index, id: items?.[index]?.id, row: x };
            document.getElementById("detailScramble").textContent = x.scramble;
            document.getElementById("detailDate").textContent = "记录时间: " + dateLabel;
            const commentBox = document.getElementById("detailComment");
            if (commentBox) commentBox.value = x.comment || "";
            document.getElementById("detailModal").classList.add("show");
        };
        row.onclick = openDetail;
        row.onkeydown = (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            openDetail();
        };

        box.appendChild(row);
    };
    const panel = document.getElementById("historyPanel");
    let cursor = 0;
    const more = document.createElement("button");
    more.type = "button";
    const appendPage = () => {
        const end = Math.min(cursor + 50, r.length);
        more.remove();
        while (cursor < end) {
            appendRow(r[cursor], cursor);
            cursor++;
        }
        if (cursor < r.length) {
            more.textContent = `加载更多（还剩 ${r.length - cursor} 条）`;
            box.appendChild(more);
        }
    };
    more.onclick = appendPage;
    panel.onscroll = () => {
        if (cursor < r.length && panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 60) appendPage();
    };
    appendPage();
}

function bindBackupUI() {
    const exportBtn = document.getElementById("exportRecordsBtn");
    const importBtn = document.getElementById("importRecordsBtn");
    const importInput = document.getElementById("importRecordsInput");
    if (exportBtn) exportBtn.onclick = () => { exportCurrentRecords(); };
    if (importBtn && importInput) {
        importBtn.onclick = () => importInput.click();
        importInput.onchange = async () => {
            const file = importInput.files && importInput.files[0];
            importInput.value = "";
            if (!file) return;
            await importCurrentRecords(await file.text());
        };
    }
}

function bindManualUI() {
    const openBtn = document.getElementById("manualRecordBtn");
    const modal = document.getElementById("manualRecordModal");
    if (!openBtn || !modal) return;
    const close = () => modal.classList.remove("show");
    openBtn.onclick = () => {
        const timeInput = document.getElementById("manualRecordTime");
        const penaltyInput = document.getElementById("manualRecordPenalty");
        if (timeInput) timeInput.value = "";
        if (penaltyInput) penaltyInput.value = "";
        modal.classList.add("show");
        timeInput?.focus();
    };
    document.getElementById("closeManualRecordBtn")?.addEventListener("click", close);
    modal.addEventListener("click", (event) => {
        if (event.target === modal) close();
    });
    document.getElementById("saveManualRecordBtn")?.addEventListener("click", () => {
        const timeText = document.getElementById("manualRecordTime")?.value || "";
        const penalty = document.getElementById("manualRecordPenalty")?.value || "";
        if (addManualRecord(timeText, penalty)) close();
    });
}

export function initRecordsUI() {
    if (useDatabase) {
        window.addEventListener("focus", () => refresh(recordsKey()));
        window.addEventListener("beforeunload", event => {
            if (!pending.size) return;
            event.preventDefault();
            event.returnValue = true;
        });
    }
    const modal = document.getElementById("detailModal");

    // 计时页仪表盘取消页签、统计与历史同时常显；训练 / 桥式仍保留页签。
    const statTab = document.getElementById("btnStatTab");
    const historyTab = document.getElementById("btnHistoryTab");
    if (statTab && historyTab) {
        statTab.onclick = () => {
            statTab.classList.add("active");
            historyTab.classList.remove("active");
            document.getElementById("statPanel").style.display = "block";
            document.getElementById("historyPanel").style.display = "none";
            refreshChart(loadRecords());
        };

        historyTab.onclick = () => {
            historyTab.classList.add("active");
            statTab.classList.remove("active");
            document.getElementById("statPanel").style.display = "none";
            document.getElementById("historyPanel").style.display = "flex";
            renderHist();
        };
    }

    document.getElementById("closeDetailBtn").onclick = () => {
        modal.classList.remove("show");
        activeRecord = null;
    };

    document.getElementById("detailPenaltyBtns").onclick = async (e) => {
        const btn = e.target.closest("button");
        if (!btn || !activeRecord) return;

        const act = btn.dataset.act;
        if (act === "del") {
            const target = activeRecord;
            if (await deleteRecord(target) && activeRecord === target) document.getElementById("closeDetailBtn").click();
            return;
        }
        if (act === "p2") setPenalty(activeRecord, "+2");
        else if (act === "dnf") setPenalty(activeRecord, "DNF");
        else if (act === "clear") setPenalty(activeRecord, "");
    };

    document.getElementById("saveDetailCommentBtn")?.addEventListener("click", async () => {
        if (!activeRecord) return;
        const comment = document.getElementById("detailComment")?.value || "";
        await setComment(activeRecord, comment);
    });

    document.getElementById("clearRecordsBtn").onclick = () => {
        if (confirm("清空当前记录？")) clearRecords();
    };
    bindBackupUI();
    bindManualUI();

    document.querySelector(".stat-window-btns")?.addEventListener("click", (event) => {
        const button = event.target.closest("[data-stat-window]");
        if (!button) return;
        const n = Number(button.getAttribute("data-stat-window"));
        if (!Number.isInteger(n)) return;
        setStatWindow(n);
        renderStats(loadRecords());
    });
}
