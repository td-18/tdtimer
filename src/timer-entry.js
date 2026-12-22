import { pList, state } from "./state.js";
import { initNav, initPuzzleDropdown } from "./ui.js";
import { initTimer } from "./timer.js";
import { initRecordsUI, renderHist } from "./records.js";
import {
    genScr,
    loadCubing,
    prefetchNextScramble,
    preloadLocalProvider,
    resetScrambleCache,
} from "./scramble.js";
import { renderFlatCube } from "./flatCubeView.js";
import { loadTimerPrefs, saveTimerPrefs } from "./timerPrefs.js";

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
