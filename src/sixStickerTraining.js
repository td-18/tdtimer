import { applyAlgToFacelets, applyAlgToFaceletsForPuzzle, normalizeYellowTop } from "./cubeThumb.js";
import { invertAlg } from "./algInverse.js";
import { normalizeFormulaAlg } from "./algNotation.js";
import { safeRandom, shuffle } from "./state.js";
import { confirmLeaveWhen, registerLeaveGuard } from "./leaveGuard.js";

// F/R/B/L，按从顶面俯视的顺时针方向排列。
const SIDE_FACE_ORDER = [2, 1, 5, 4];
const FACE_LABELS = { 1: "R", 2: "F", 4: "L", 5: "B" };
const COLORS = {
    u: "#FFD43B",
    r: "#E5484D",
    f: "#35B86B",
    d: "#F3F6FA",
    l: "#FF9F43",
    b: "#3978D4",
    o: "#A3ACB8",
};

export function getPllCases(db = window.FormulaDB) {
    return ((db && db["3x3"] && db["3x3"].PLL) || [])
        .filter((row) => Array.isArray(row) && row[0] && row[1])
        .map(([name, alg]) => [String(name), String(alg)]);
}

export function createPllRound(cases, options = {}) {
    const random = typeof options.random === "function" ? options.random : Math.random;
    const unique = Array.from(new Map(cases.map((row) => [row[0], row])).values());
    return shuffle(unique, random);
}

export function roundAccuracy(correct, total) {
    if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return 0;
    return Math.round((correct / total) * 100);
}

export function buildSixStickerQuestion(cases, options = {}) {
    if (!Array.isArray(cases) || cases.length < 8) {
        throw new Error("PLL 题库至少需要 8 个位次");
    }
    const visibleFaces = Number(options.visibleFaces || 4);
    if (![2, 3, 4].includes(visibleFaces)) {
        throw new RangeError("visibleFaces 只能是 2、3 或 4");
    }
    const random = typeof options.random === "function" ? options.random : Math.random;
    const caseRow = Array.isArray(options.caseRow) ? options.caseRow : null;
    const candidates = cases.filter(([name]) => name !== options.previousName);
    const pool = candidates.length >= 8 ? candidates : cases;
    const [correctName, alg] = caseRow || pool[Math.floor(safeRandom(random) * pool.length)];

    const baseFacelets = normalizeYellowTop(applyAlgToFaceletsForPuzzle(
        "3x3",
        invertAlg(normalizeFormulaAlg("3x3", alg))
    ));
    const rotationCount = Math.floor(safeRandom(random) * 4);
    const rotation = Array(rotationCount).fill("U").join(" ");
    const facelets = applyAlgToFacelets(rotation, baseFacelets);

    const start = Math.floor(safeRandom(random) * SIDE_FACE_ORDER.length);
    const direction = safeRandom(random) < 0.5 ? 1 : -1;
    const faceOrder = Array.from({ length: visibleFaces }, (_, index) => (
        SIDE_FACE_ORDER[(start + direction * index + SIDE_FACE_ORDER.length * 4) % SIDE_FACE_ORDER.length]
    ));
    const distractors = shuffle(
        Array.from(new Set(
            cases.map(([name]) => name).filter((name) => name !== correctName)
        )),
        random
    ).slice(0, 7);
    const answerOptions = shuffle([correctName, ...distractors], random);

    return {
        correctName,
        alg,
        visibleFaces,
        rotation,
        rotationCount,
        faceOrder,
        facelets,
        options: answerOptions,
    };
}

export function pllObservationCells(facelets, faceOrder) {
    const fd = String(facelets || "");
    const indices = {
        // 四个面都取朝向顶层的那一行；仅按展开图方向调整读取顺序。
        5: [47, 46, 45],
        2: [18, 19, 20],
        4: [36, 37, 38],
        1: [11, 10, 9],
    };
    return faceOrder.map((faceIndex) => ({
        face: faceIndex,
        label: FACE_LABELS[faceIndex],
        cells: indices[faceIndex].map((index) => fd[index] || "o"),
    }));
}

export function pllObservationSVG(question, size = 360) {
    const faces = pllObservationCells(question.facelets, question.faceOrder);
    const n = 3;
    const cell = 100 / (n + 1);
    const edge = cell / 2;
    const skew = cell * 0.08;
    const taper = cell * 0.06;
    const stroke = Math.max(0.35, cell * 0.04);
    const coreFace = question.facelets.slice(0, 9);
    const core = coreFace.split("").map((color, index) => {
        const row = Math.floor(index / n);
        const col = index % 3;
        return `<rect class="pllCoreSticker" x="${edge + col * cell}" y="${edge + row * cell}" `
            + `width="${cell}" height="${cell}" fill="${COLORS[color] || COLORS.u}" `
            + `stroke="#17253b" stroke-width="${stroke}"/>`;
    }).join("");
    const polygon = (points, color) => {
        const text = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
        return `<polygon class="pllSticker" points="${text}" fill="${COLORS[color] || COLORS.o}" `
            + `stroke="#17253b" stroke-width="${stroke}"/>`;
    };
    const horizontal = (cells, top) => {
        const innerY = top ? edge : 100 - edge;
        const outerY = top ? 0 : 100;
        return cells.map((color, index) => {
            const x0 = edge + index * cell;
            const x1 = x0 + cell;
            const isCorner = index === 0 || index === n - 1;
            const dx0 = isCorner ? (index === 0 ? skew : -skew) : taper;
            const dx1 = isCorner ? (index === n - 1 ? -skew : skew) : -taper;
            return polygon([[x0, innerY], [x1, innerY], [x1 + dx1, outerY], [x0 + dx0, outerY]], color);
        }).join("");
    };
    const vertical = (cells, left) => {
        const innerX = left ? edge : 100 - edge;
        const outerX = left ? 0 : 100;
        return cells.map((color, index) => {
            const y0 = edge + index * cell;
            const y1 = y0 + cell;
            const isCorner = index === 0 || index === n - 1;
            const dy0 = isCorner ? (index === 0 ? skew : -skew) : taper;
            const dy1 = isCorner ? (index === n - 1 ? -skew : skew) : -taper;
            return polygon([[innerX, y0], [innerX, y1], [outerX, y1 + dy1], [outerX, y0 + dy0]], color);
        }).join("");
    };
    const groups = faces.map((face) => {
        const stickers = face.face === 5 ? horizontal(face.cells, true)
            : face.face === 2 ? horizontal(face.cells, false)
                : face.face === 4 ? vertical(face.cells, true)
                    : vertical(face.cells, false);
        return `<g data-observation-face="${face.label}" aria-label="${face.label} 面顶行">${stickers}</g>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" `
        + `width="${size}" height="${size}" data-layout="pll-observation" style="overflow:visible" `
        + `role="img" aria-label="${faces.length} 个侧面的 PLL 顶行平面图">`
        + core + groups + "</svg>";
}

export function initSixStickerTrainingUI() {
    const modal = document.getElementById("specialTrainingModal");
    const openBtn = document.getElementById("btnSpecialTrain");
    const closeBtn = document.getElementById("btnCloseSpecialTrainingModal");
    const startBtn = document.getElementById("btnStartSixSticker");
    const panel = document.getElementById("sixStickerTraining");
    const exitBtn = document.getElementById("btnExitSixSticker");
    const modeButtons = Array.from(document.querySelectorAll("[data-six-faces]"));
    const diagram = document.getElementById("sixStickerDiagram");
    const answers = document.getElementById("sixStickerAnswers");
    const feedback = document.getElementById("sixStickerFeedback");
    const nextBtn = document.getElementById("btnSixStickerNext");
    const progress = document.getElementById("sixRoundProgress");
    const accuracy = document.getElementById("sixRoundAccuracy");
    const resultModal = document.getElementById("sixResultModal");
    const resultPercent = document.getElementById("sixResultPercent");
    const resultDetail = document.getElementById("sixResultDetail");
    const restartBtn = document.getElementById("btnSixRoundRestart");
    const resultExitBtn = document.getElementById("btnSixRoundExit");
    const normalBlocks = [
        document.querySelector(".trainerPanel"),
        document.getElementById("trainBar"),
        document.querySelector(".timer-layout"),
    ].filter(Boolean);

    const cases = getPllCases();
    let visibleFaces = 4;
    let current = null;
    let round = [];
    let roundIndex = 0;
    let roundCorrect = 0;
    let roundAnswered = false;

    const closeModal = () => {
        modal.classList.remove("show");
        openBtn.setAttribute("aria-expanded", "false");
    };

    const updateRoundStats = () => {
        const answeredCount = roundAnswered ? roundIndex + 1 : roundIndex;
        progress.textContent = `第 ${Math.min(roundIndex + 1, round.length)} / ${round.length} 题`;
        accuracy.textContent = `本轮正确率 ${roundAccuracy(roundCorrect, answeredCount)}%（${roundCorrect}/${answeredCount}）`;
    };

    const renderQuestion = () => {
        current = buildSixStickerQuestion(cases, {
            visibleFaces,
            caseRow: round[roundIndex],
        });
        roundAnswered = false;
        diagram.innerHTML = pllObservationSVG(current, 180);
        feedback.textContent = "";
        feedback.dataset.kind = "";
        nextBtn.hidden = true;
        nextBtn.textContent = roundIndex === round.length - 1 ? "查看本轮结果" : "下一题";
        updateRoundStats();
        answers.replaceChildren();
        current.options.forEach((name) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "sixAnswerBtn";
            button.dataset.answer = name;
            button.textContent = name;
            button.onclick = () => answerQuestion(name);
            answers.appendChild(button);
        });
    };

    const answerQuestion = (name) => {
        if (roundAnswered) return;
        const correct = name === current.correctName;
        roundAnswered = true;
        if (correct) roundCorrect += 1;
        Array.from(answers.querySelectorAll("button")).forEach((button) => {
            button.disabled = true;
            if (button.dataset.answer === current.correctName) button.classList.add("correct");
            if (!correct && button.dataset.answer === name) button.classList.add("wrong");
        });
        feedback.dataset.kind = correct ? "correct" : "wrong";
        feedback.textContent = correct
            ? "正确"
            : `错误，正确答案是 ${current.correctName}`;
        updateRoundStats();
        nextBtn.hidden = false;
        nextBtn.focus();
    };

    const startRound = () => {
        round = createPllRound(cases);
        roundIndex = 0;
        roundCorrect = 0;
        roundAnswered = false;
        resultModal.classList.remove("show");
        renderQuestion();
    };

    const showResult = () => {
        const percent = roundAccuracy(roundCorrect, round.length);
        resultPercent.textContent = `${percent}%`;
        resultDetail.textContent = `答对 ${roundCorrect} / ${round.length}`;
        resultModal.classList.add("show");
        restartBtn.focus();
    };

    const setVisibleFaces = (count) => {
        visibleFaces = count;
        modeButtons.forEach((button) => {
            button.classList.toggle("active", Number(button.dataset.sixFaces) === count);
        });
        if (cases.length) startRound();
    };

    const showSpecial = () => {
        closeModal();
        normalBlocks.forEach((block) => { block.hidden = true; });
        panel.hidden = false;
        setVisibleFaces(4);
    };

    const hideSpecial = () => {
        panel.hidden = true;
        resultModal.classList.remove("show");
        normalBlocks.forEach((block) => { block.hidden = false; });
    };

    // 答题进行中需确认；结果页已完成本轮，可直接离开。
    const isSixRoundActive = () => !panel.hidden && !resultModal.classList.contains("show");
    const leaveSpecialIfConfirmed = () => {
        if (!confirmLeaveWhen(isSixRoundActive)) return;
        hideSpecial();
    };

    registerLeaveGuard(isSixRoundActive);

    openBtn.onclick = () => {
        modal.classList.add("show");
        openBtn.setAttribute("aria-expanded", "true");
        startBtn.focus();
    };
    closeBtn.onclick = closeModal;
    modal.onclick = (event) => {
        if (event.target === modal) closeModal();
    };
    // 结果弹窗是完整遮罩：点遮罩或按 Escape 都应结束本轮并回到训练页。
    resultModal.addEventListener("click", (event) => {
        if (event.target === resultModal) hideSpecial();
    });
    startBtn.onclick = showSpecial;
    exitBtn.onclick = leaveSpecialIfConfirmed;
    nextBtn.onclick = () => {
        if (roundIndex >= round.length - 1) {
            showResult();
            return;
        }
        roundIndex += 1;
        renderQuestion();
    };
    restartBtn.onclick = startRound;
    resultExitBtn.onclick = hideSpecial;
    modeButtons.forEach((button) => {
        button.onclick = () => setVisibleFaces(Number(button.dataset.sixFaces));
    });
    document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (resultModal.classList.contains("show")) {
            hideSpecial();
            return;
        }
        if (modal.classList.contains("show")) closeModal();
    });

    if (!cases.length) {
        startBtn.disabled = true;
        startBtn.textContent = "PLL 数据未加载";
    }
}
