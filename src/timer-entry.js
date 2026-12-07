import { state } from "./state.js";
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
    ensureHardwareUI();
});

const cube = document.getElementById("scrambleCube");
renderFlatCube(cube, {
    puzzle: state.puzzle.puzzle || state.puzzle.key,
    alg: "",
    whiteTop: true,
    label: "当前打乱状态的六面平面展开图",
});

const observeSwitch = document.getElementById("observeCheckbox");
observeSwitch.onclick = () => {
    state.observe = !state.observe;
    observeSwitch.setAttribute("aria-checked", String(state.observe));
    document.getElementById("observeBadge").hidden = !state.observe;
};

document.getElementById("newScrambleBtn").onclick = () => genScr();

initPuzzleDropdown(async (puzzle) => {
    state.puzzle = puzzle;
    preloadLocalProvider(puzzle);
    resetScrambleCache();
    await genScr();
    renderHist();
});

renderHist();
genScr();
loadCubing();
