// 成绩记录：存取、列表渲染、详情弹窗、备份与补录
import { state } from "./state.js";
import { safeLS, useDatabase, historyTransaction } from "./storage.js";
import { effectiveTimeMs, renderStats } from "./stats.js";
import { renderRecordChart } from "./recordChart.js";
import {
    COMMENT_MAX,
    buildBackup,
    normalizeComment,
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
    return document.getElementById("historyPanel").style.display === "flex";
}

const pending = new Map();
const cache = new Map();
const saving = new Set();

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

async function refresh(key) {
    try {
        const data = await historyTransaction(key, { cache: cache.get(key) });
        display(key, data);
    } catch {
        if (key !== recordsKey() || document.getElementById("retryLoadRecords")) return;
        const button = document.createElement("button");
        button.id = "retryLoadRecords";
        button.textContent = "历史读取失败，点击重试";
        button.onclick = () => refresh(recordsKey());
        document.getElementById("historyPanel").before(button);
    }
}

async function commitPending(key) {
    if (saving.has(key)) return;
    saving.add(key);
    try {
        while (pending.has(key)) {
            const queue = pending.get(key);
            const batch = queue.slice();
            let data;
            try {
                data = await historyTransaction(key, { append: batch, cache: cache.get(key) });
            } catch { break; }
            queue.splice(-batch.length);
            if (!queue.length) pending.delete(key);
            display(key, data);
        }
    } finally {
        saving.delete(key);
        updateRetry();
    }
}

function flushRecords(key) {
    if (useDatabase) return commitPending(key);
    const queue = pending.get(key);
    if (!queue) return;
    const saved = safeLS.get(key, null);
    const records = saved && queue.concat(saved);
    if (!records || !safeLS.set(key, records)) return;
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

export function addRecord(time, scramble, penalty, key = recordsKey()) {
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).unshift({ time, scramble, penalty, date: new Date().toLocaleString() });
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
    link.click();
    URL.revokeObjectURL(url);
}

export function exportCurrentRecords() {
    const key = recordsKey();
    if (pending.has(key)) return alert("请先保存待处理成绩。");
    downloadBackup(buildBackup(key, loadRecords()));
}

export async function importCurrentRecords(text) {
    const key = recordsKey();
    if (pending.has(key)) return alert("请先保存待处理成绩。");
    const parsed = parseBackup(text, key);
    if (parsed.error) return alert(parsed.error);
    const added = recordsToAppend(loadRecords(), parsed.records);
    if (!added.length) return alert("没有可追加的新成绩。");
    if (!confirm(`将向当前成绩追加 ${added.length} 条，已有记录保持不变。继续？`)) return;
    pending.set(key, added);
    await flushRecords(key);
    updateRetry();
    if (pending.has(key)) showRecords(loadRecords());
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
        date.textContent = i < unsavedCount ? `未保存 · ${x.date}` : x.date;

        row.appendChild(left);
        row.appendChild(date);

        const openDetail = () => {
            const index = i - unsavedCount;
            activeRecord = { key, index, id: items?.[index]?.id, row: x };
            document.getElementById("detailScramble").textContent = x.scramble;
            document.getElementById("detailDate").textContent = "记录时间: " + x.date;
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
    if (exportBtn) exportBtn.onclick = () => exportCurrentRecords();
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

    document.getElementById("btnStatTab").onclick = () => {
        document.getElementById("btnStatTab").classList.add("active");
        document.getElementById("btnHistoryTab").classList.remove("active");
        document.getElementById("statPanel").style.display = "block";
        document.getElementById("historyPanel").style.display = "none";
        refreshChart(loadRecords());
    };

    document.getElementById("btnHistoryTab").onclick = () => {
        document.getElementById("btnHistoryTab").classList.add("active");
        document.getElementById("btnStatTab").classList.remove("active");
        document.getElementById("statPanel").style.display = "none";
        document.getElementById("historyPanel").style.display = "flex";
        renderHist();
    };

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
}
