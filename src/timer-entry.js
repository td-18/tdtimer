import { pList, state } from "./state.js";
import { initNav, initPuzzleDropdown } from "./ui.js";
import { initTimer } from "./timer.js";
import {
    finishBackupImport,
    getPendingRecordsSnapshot,
    hasUnsavedRecords,
    initRecordsUI,
    prepareBackupImport,
    renderHist,
} from "./records.js";
import {
    genScr,
    loadCubing,
    prefetchNextScramble,
    preloadLocalProvider,
    resetScrambleCache,
} from "./scramble.js";
import { renderFlatCube } from "./flatCubeView.js";
import { loadTimerPrefs, saveTimerPrefs } from "./timerPrefs.js";
import {
    backupFilename,
    downloadBackupDocument,
    exportBackupDocument,
    parseBackupDocument,
    summarizeBackup,
} from "./backup.js";
import {
    collectRawExportDocument,
    downloadRawExportDocument,
    rawExportFilename,
} from "./rawExport.js";
import { writeBackupPayload } from "./storage.js";
import "./theme.js";
import "./offlineNotice.js";

window.onerror = function (msg) {
    console.log("防崩捕获:", msg);
    return true;
};

initNav();
initRecordsUI();
const timer = initTimer({
    onStart: prefetchNextScramble,
    onStop: genScr,
});

// 蓝牙模块体积较大，首次点击蓝牙按钮（卡片打开时）再加载。
let hardwareUI = null;

function ensureHardwareUI() {
    if (hardwareUI) return hardwareUI;

    const statusEl = document.getElementById("btStatus");
    const connectBtn = document.getElementById("btConnectBtn");
    if (statusEl) {
        statusEl.textContent = "蓝牙模块加载中…";
        statusEl.dataset.kind = "idle";
    }
    if (connectBtn) connectBtn.disabled = true;

    hardwareUI = import("./hardware/ui.js")
        .then(({ initHardwareUI }) => initHardwareUI(timer))
        .catch((error) => {
            console.log("蓝牙模块加载失败", error);
            hardwareUI = null;
            if (statusEl) {
                statusEl.textContent = "蓝牙模块加载失败，关闭卡片后重试";
                statusEl.dataset.kind = "error";
            }
            return null;
        });
    return hardwareUI;
}

document.getElementById("navBluetooth").addEventListener("click", () => {
    if (document.getElementById("btConnectBtn")) ensureHardwareUI();
});

const cube = document.getElementById("scrambleCube");
renderFlatCube(cube, {
    puzzle: state.puzzle.puzzle || state.puzzle.key,
    alg: "",
    whiteTop: true,
    label: "当前打乱状态的六面平面展开图",
});

function bindPrefSwitch(id, key, onChange) {
    const button = document.getElementById(id);
    if (!button) return;
    const prefs = loadTimerPrefs();
    button.setAttribute("aria-checked", String(!!prefs[key]));
    button.onclick = () => {
        const next = button.getAttribute("aria-checked") !== "true";
        if (!saveTimerPrefs({ [key]: next })) {
            alert("设置未保存，请检查浏览器存储。");
            return;
        }
        button.setAttribute("aria-checked", String(next));
        onChange?.(next);
    };
}

const observeSwitch = document.getElementById("observeCheckbox");
state.observe = loadTimerPrefs().observe;
observeSwitch.setAttribute("aria-checked", String(state.observe));
document.getElementById("observeBadge").hidden = !state.observe;
observeSwitch.onclick = () => {
    state.observe = !state.observe;
    if (!saveTimerPrefs({ observe: state.observe })) {
        state.observe = !state.observe;
        alert("设置未保存，请检查浏览器存储。");
        return;
    }
    observeSwitch.setAttribute("aria-checked", String(state.observe));
    document.getElementById("observeBadge").hidden = !state.observe;
};
bindPrefSwitch("hideTimeCheckbox", "hideRunningTime");
bindPrefSwitch("soundCheckbox", "sound");

function setBackupStatus(text, { error = false } = {}) {
    const status = document.getElementById("backupStatus");
    if (!status) return;
    if (!text) {
        status.hidden = true;
        status.textContent = "";
        return;
    }
    status.hidden = false;
    status.textContent = text;
    status.style.color = error ? "var(--color-red-05)" : "var(--color-neutral-08)";
}

const exportBackupBtn = document.getElementById("exportBackupBtn");
const importBackupBtn = document.getElementById("importBackupBtn");
const importBackupFile = document.getElementById("importBackupFile");

let lastBackupObjectUrl = null;

function showBackupDownloadStatus(name, url, summary) {
    const status = document.getElementById("backupStatus");
    if (!status) return;
    status.hidden = false;
    status.style.color = "var(--color-neutral-08)";
    status.replaceChildren();
    status.append(
        document.createTextNode(
            `已准备 ${name}：${summary.recordCount} 条成绩 · ${summary.competitionRounds} 轮比赛 · ${summary.dualKeys} 个双面 ZBLL 键。若未自动下载，`,
        ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.textContent = "点此保存";
    status.append(link);
}

exportBackupBtn?.addEventListener("click", async () => {
    exportBackupBtn.disabled = true;
    // 不先清空状态：保留上次「点此保存」，避免重试失败后旧包也丢了。
    try {
        const doc = await exportBackupDocument();
        const name = backupFilename();
        const previousUrl = lastBackupObjectUrl;
        const { url } = downloadBackupDocument(doc, name);
        lastBackupObjectUrl = url;
        showBackupDownloadStatus(name, url, summarizeBackup(doc));
        if (previousUrl) URL.revokeObjectURL(previousUrl);
    } catch (error) {
        const status = document.getElementById("backupStatus");
        const keepLink = lastBackupObjectUrl && status?.querySelector("a[download]");
        if (keepLink) {
            status.hidden = false;
            const note = document.createElement("div");
            note.style.color = "var(--color-red-05)";
            note.textContent = error?.message || "导出失败；仍可点上方链接保存上次备份。";
            status.prepend(note);
        } else {
            setBackupStatus(error?.message || "导出失败", { error: true });
        }
    } finally {
        exportBackupBtn.disabled = false;
    }
});

importBackupBtn?.addEventListener("click", () => importBackupFile?.click());

importBackupFile?.addEventListener("change", async () => {
    const file = importBackupFile.files?.[0];
    importBackupFile.value = "";
    if (!file) return;
    if (hasUnsavedRecords()) {
        const dropPending = confirm(
            "当前有未保存成绩。导入会丢弃这些未保存记录并覆盖本机已有成绩。确定继续？",
        );
        if (!dropPending) return;
    } else {
        const confirmed = confirm(
            "导入会覆盖本机已有的计时 / 训练成绩、模拟比赛历史、双面 ZBLL 数据与计时偏好。确定继续？",
        );
        if (!confirmed) return;
    }
    importBackupBtn.disabled = true;
    setBackupStatus("正在导入…");
    let pendingSnapshot = null;
    try {
        const text = await file.text();
        // 先校验文档，失败时不动 pending。
        const doc = parseBackupDocument(text);
        pendingSnapshot = await prepareBackupImport();
        await writeBackupPayload({ records: doc.records, arrays: doc.arrays });
        // 成功也要解锁并清掉写入期间的 pending，否则 beforeunload 可能取消刷新并卡死导入锁。
        finishBackupImport();
        const summary = summarizeBackup(doc);
        setBackupStatus(
            `导入成功：${summary.recordCount} 条成绩 · ${summary.competitionRounds} 轮比赛。页面即将刷新…`,
        );
        location.reload();
    } catch (error) {
        if (pendingSnapshot !== null) finishBackupImport({ restoreSnapshot: pendingSnapshot });
        setBackupStatus(error?.message || "导入失败", { error: true });
        importBackupBtn.disabled = false;
    }
});

const exportRawDataBtn = document.getElementById("exportRawDataBtn");
let lastRawExportObjectUrl = null;

function setRawExportStatus(text, { error = false } = {}) {
    const status = document.getElementById("rawExportStatus");
    if (!status) return;
    if (!text) {
        status.hidden = true;
        status.textContent = "";
        return;
    }
    status.hidden = false;
    status.textContent = text;
    status.style.color = error ? "var(--color-red-05)" : "var(--color-neutral-08)";
}

exportRawDataBtn?.addEventListener("click", async () => {
    exportRawDataBtn.disabled = true;
    try {
        const doc = await collectRawExportDocument({
            getPendingRecords: getPendingRecordsSnapshot,
        });
        const name = rawExportFilename();
        const previousUrl = lastRawExportObjectUrl;
        const { url } = downloadRawExportDocument(doc, name);
        lastRawExportObjectUrl = url;
        const status = document.getElementById("rawExportStatus");
        if (status) {
            const lsCount = Object.keys(doc.localStorage || {}).length;
            const dbCount = Object.keys(doc.indexedDB?.databases || {}).length;
            const pendingCount = Object.values(doc.pendingRecords || {}).reduce(
                (sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0),
                0,
            );
            status.hidden = false;
            status.style.color = "var(--color-neutral-08)";
            status.replaceChildren();
            status.append(
                document.createTextNode(
                    `已准备 ${name}（仅排障导出，不可导入）：${lsCount} 项 localStorage · ${dbCount} 个 IndexedDB 库 · ${pendingCount} 条未写入成绩。若未自动下载，`,
                ),
            );
            const link = document.createElement("a");
            link.href = url;
            link.download = name;
            link.textContent = "点此保存";
            status.append(link);
        }
        if (previousUrl) URL.revokeObjectURL(previousUrl);
    } catch (error) {
        setRawExportStatus(error?.message || "原始数据导出失败", { error: true });
    } finally {
        exportRawDataBtn.disabled = false;
    }
});

document.getElementById("newScrambleBtn").onclick = () => genScr();

initPuzzleDropdown(async (puzzle) => {
    state.puzzle = puzzle;
    preloadLocalProvider(puzzle);
    resetScrambleCache();
    await genScr();
    renderHist();
});

// 四阶 provider 和 200 条首把池体积不大；页面空闲时提前加载，
// 让首次切到四阶不再等 provider 模块和首把池。只加载模块与池数据，
// 不启动三阶段建表，不占 30 MB 求解器内存。
function preloadFourByFourSoon() {
    const puzzle = pList.find((item) => item.key === "4x4x4");
    if (!puzzle || state.puzzle.key === puzzle.key) return;
    // 不阻塞首屏；600 ms 后再拉 provider 模块和首把池。
    setTimeout(() => preloadLocalProvider(puzzle), 600);
}

renderHist();
genScr();
loadCubing();
preloadFourByFourSoon();
