import "./offlineNotice.js";
import { registerRouxGeneratedCategories } from "./rouxCategories.js";
import { initTimer } from "./timer.js";

registerRouxGeneratedCategories();
import { initRecordsUI } from "./records.js";
import { initTrainingUI, nextTrainingScramble, showFormulaTrainingView, stopTraining } from "./training.js";
import { initSixStickerTrainingUI } from "./sixStickerTraining.js";
import { initCornerRecognitionTrainingUI } from "./cornerRecognitionTraining.js";
import { initDualZbllTrainingUI } from "./dualZbllTraining.js";
import { initAufTrainingUI } from "./aufTrainingUI.js";
import { initFourTrainingUI } from "./fourTrainingUI.js";
import { initFiveTrainingUI } from "./fiveTrainingUI.js";
import { renderFlatCube } from "./flatCubeView.js";
import { state } from "./state.js";
import { loadTimerPrefs, saveTimerPrefs } from "./timerPrefs.js";
import { installLeaveShell } from "./leaveGuard.js";

initRecordsUI();
const timer = initTimer({ onStop: nextTrainingScramble });
stopTraining();
initTrainingUI({
    pauseForLeaveConfirm: () => timer.pauseForLeaveConfirm(),
});
initSixStickerTrainingUI();
initCornerRecognitionTrainingUI();
initDualZbllTrainingUI();
initAufTrainingUI();
initFourTrainingUI();
initFiveTrainingUI();
installLeaveShell();

const cube = document.getElementById("scrambleCube");
renderFlatCube(cube, {
    puzzle: state.puzzle.puzzle || state.puzzle.key,
    alg: "",
    label: "训练待开始",
});

document.getElementById("newScrambleBtn").onclick = () => {
    if (state.trainMode) nextTrainingScramble();
};

const startFormulaBtn = document.getElementById("btnStartFormulaTraining");
if (startFormulaBtn) startFormulaBtn.onclick = () => showFormulaTrainingView();

function bindPrefSwitch(id, key) {
    const button = document.getElementById(id);
    if (!button) return;
    button.setAttribute("aria-checked", String(!!loadTimerPrefs()[key]));
    button.onclick = () => {
        const next = button.getAttribute("aria-checked") !== "true";
        if (!saveTimerPrefs({ [key]: next })) {
            alert("设置未保存，请检查浏览器存储。");
            return;
        }
        button.setAttribute("aria-checked", String(next));
    };
}
bindPrefSwitch("hideTimeCheckbox", "hideRunningTime");
bindPrefSwitch("soundCheckbox", "sound");
