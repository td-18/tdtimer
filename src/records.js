// 成绩记录：存取、列表渲染、详情弹窗
import { state } from "./state.js";
import { safeLS } from "./storage.js";
import { effectiveTimeMs, renderStats } from "./stats.js";

let activeRecord = null;

export function recordsKey() {
    // 整个分组：[puzzle, group]；单套：[puzzle, group, cat]
    const scope = state.trainMode ? state.trainMode.filter(Boolean).join("_") : state.puzzle.key;
    return "td_records_" + scope;
}

export function loadRecords() {
    const key = recordsKey();
    return (pending.get(key) || []).concat(safeLS.get(key));
}

function isHistVisible() {
    return document.getElementById("historyPanel").style.display === "flex";
}

const pending = new Map();

function flushRecords(key) {
    const queue = pending.get(key);
    if (!queue) return;
    const saved = safeLS.get(key, null);
    const records = saved && queue.concat(saved);
    if (!records || !safeLS.set(key, records)) return;
    pending.delete(key);
    if (key !== recordsKey()) return;
    if (isHistVisible()) renderHist(records);
    else renderStats(records);
}

function updateRetry() {
    let retry = document.getElementById("retryRecords");
    if (!pending.size) {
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
    const count = Array.from(pending.values()).reduce((n, rows) => n + rows.length, 0);
    retry.textContent = `${count} 条成绩未保存，离开页面会丢失。检查存储后点击重试`;
}

export function addRecord(time, scramble, penalty, key = recordsKey()) {
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).unshift({ time, scramble, penalty, date: new Date().toLocaleString() });
    flushRecords(key);
    updateRetry();
    if (key === recordsKey() && pending.has(key)) {
        if (isHistVisible()) renderHist();
        else renderStats(loadRecords());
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
    return editRecord(target, (rows, i) => { rows[i].penalty = penalty; });
}

export function deleteRecord(target) {
    return editRecord(target, (rows, i) => rows.splice(i, 1));
}

export function clearRecords() {
    const key = recordsKey();
    if (!safeLS.remove(key)) return alert("清空失败，请检查浏览器存储。");
    pending.delete(key);
    updateRetry();
    activeRecord = null;
    renderHist();
}

export function renderHist(r = loadRecords()) {
    renderStats(r);

    const box = document.getElementById("historyList");
    while (box.firstChild) box.removeChild(box.firstChild);

    const key = recordsKey();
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

        const date = document.createElement("span");
        date.className = "date-text";
        date.textContent = i < unsavedCount ? `未保存 · ${x.date}` : x.date;

        row.appendChild(left);
        row.appendChild(date);

        const openDetail = () => {
            activeRecord = { key, index: i - unsavedCount, row: x };
            document.getElementById("detailScramble").textContent = x.scramble;
            document.getElementById("detailDate").textContent = "记录时间: " + x.date;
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

export function initRecordsUI() {
    const modal = document.getElementById("detailModal");

    document.getElementById("btnStatTab").onclick = () => {
        document.getElementById("btnStatTab").classList.add("active");
        document.getElementById("btnHistoryTab").classList.remove("active");
        document.getElementById("statPanel").style.display = "block";
        document.getElementById("historyPanel").style.display = "none";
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

    document.getElementById("detailPenaltyBtns").onclick = (e) => {
        const btn = e.target.closest("button");
        if (!btn || !activeRecord) return;

        const act = btn.dataset.act;
        if (act === "del") {
            if (deleteRecord(activeRecord)) document.getElementById("closeDetailBtn").click();
            return;
        }
        if (act === "p2") setPenalty(activeRecord, "+2");
        else if (act === "dnf") setPenalty(activeRecord, "DNF");
        else if (act === "clear") setPenalty(activeRecord, "");
    };

    document.getElementById("clearRecordsBtn").onclick = () => {
        if (confirm("清空当前记录？")) clearRecords();
    };
}
