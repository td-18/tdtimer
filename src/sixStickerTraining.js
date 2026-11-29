import { applyAlgToFacelets, applyAlgToFaceletsForPuzzle } from "./cubeThumb.js";
import { invertAlg } from "./algInverse.js";
import { normalizeFormulaAlg } from "./algNotation.js";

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
const ROTATIONS = ["U", "U'", "U2"];

function safeRandom(random) {
    const value = Number(random());
    return Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
}

function shuffle(items, random) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(safeRandom(random) * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export function getPllCases(db = window.FormulaDB) {
    return ((db && db["3x3"] && db["3x3"].PLL) || [])
        .filter((row) => Array.isArray(row) && row[0] && row[1])
        .map(([name, alg]) => [String(name), String(alg)]);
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
    const candidates = cases.filter(([name]) => name !== options.previousName);
    const pool = candidates.length >= 8 ? candidates : cases;
    const [correctName, alg] = pool[Math.floor(safeRandom(random) * pool.length)];

    const baseFacelets = applyAlgToFaceletsForPuzzle(
        "3x3",
        invertAlg(normalizeFormulaAlg("3x3", alg))
    );
    const rotation = ROTATIONS[Math.floor(safeRandom(random) * ROTATIONS.length)];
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
        faceOrder,
        facelets,
        options: answerOptions,
    };
}

export function pllObservationCells(facelets, faceOrder) {
    const fd = String(facelets || "");
    return faceOrder.map((faceIndex) => ({
        face: faceIndex,
        label: FACE_LABELS[faceIndex],
        cells: fd.slice(faceIndex * 9, faceIndex * 9 + 3).split(""),
    }));
}

export function pllObservationSVG(question, size = 360) {
    const faces = pllObservationCells(question.facelets, question.faceOrder);
    const cell = 30;
    const width = cell * 6;
    const height = cell * 6;
    const coreOrigin = cell;
    const coreFace = question.facelets.slice(0, 9);
    const core = coreFace.split("").map((color, index) => {
        const row = Math.floor(index / 3);
        const col = index % 3;
        return `<rect class="pllCoreSticker" x="${coreOrigin + col * cell}" y="${coreOrigin + row * cell}" `
            + `width="${cell}" height="${cell}" fill="${COLORS[color] || COLORS.u}" `
            + 'stroke="#17253b" stroke-width="1"/>';
    }).join("");
    const around = {
        5: (colors) => colors.map((color, index) => [coreOrigin + index * cell, 0, color]),
        2: (colors) => colors.map((color, index) => [coreOrigin + index * cell, cell * 5, color]),
        4: (colors) => colors.map((color, index) => [0, coreOrigin + index * cell, color]),
        1: (colors) => colors.map((color, index) => [cell * 5, coreOrigin + index * cell, color]),
    };
    const groups = faces.map((face) => {
        const stickers = around[face.face](face.cells).map(([x, y, color]) => (
            `<rect class="pllSticker" x="${x}" y="${y}" width="${cell}" height="${cell}" `
            + `fill="${COLORS[color] || COLORS.o}" stroke="#17253b" stroke-width="1"/>`
        )).join("");
        return `<g data-observation-face="${face.label}" aria-label="${face.label} 面顶行">${stickers}</g>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" `
        + `width="${size}" height="${size}" data-layout="pll-observation" `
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
    const normalBlocks = [
        document.querySelector(".trainerPanel"),
        document.getElementById("trainBar"),
        document.querySelector(".timer-layout"),
    ].filter(Boolean);

    const cases = getPllCases();
    let visibleFaces = 4;
    let current = null;

    const closeModal = () => {
        modal.classList.remove("show");
        openBtn.setAttribute("aria-expanded", "false");
    };

    const renderQuestion = () => {
        current = buildSixStickerQuestion(cases, {
            visibleFaces,
            previousName: current ? current.correctName : "",
        });
        diagram.innerHTML = pllObservationSVG(current, 360);
        feedback.textContent = "";
        feedback.dataset.kind = "";
        nextBtn.hidden = true;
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
        const correct = name === current.correctName;
        Array.from(answers.querySelectorAll("button")).forEach((button) => {
            button.disabled = true;
            if (button.dataset.answer === current.correctName) button.classList.add("correct");
            if (!correct && button.dataset.answer === name) button.classList.add("wrong");
        });
        feedback.dataset.kind = correct ? "correct" : "wrong";
        feedback.textContent = correct
            ? "正确"
            : `错误，正确答案是 ${current.correctName}`;
        nextBtn.hidden = false;
        nextBtn.focus();
    };

    const setVisibleFaces = (count) => {
        visibleFaces = count;
        modeButtons.forEach((button) => {
            button.classList.toggle("active", Number(button.dataset.sixFaces) === count);
        });
        renderQuestion();
    };

    const showSpecial = () => {
        closeModal();
        normalBlocks.forEach((block) => { block.hidden = true; });
        panel.hidden = false;
        setVisibleFaces(4);
    };

    const hideSpecial = () => {
        panel.hidden = true;
        normalBlocks.forEach((block) => { block.hidden = false; });
    };

    openBtn.onclick = () => {
        modal.classList.add("show");
        openBtn.setAttribute("aria-expanded", "true");
        startBtn.focus();
    };
    closeBtn.onclick = closeModal;
    modal.onclick = (event) => {
        if (event.target === modal) closeModal();
    };
    startBtn.onclick = showSpecial;
    exitBtn.onclick = hideSpecial;
    nextBtn.onclick = renderQuestion;
    modeButtons.forEach((button) => {
        button.onclick = () => setVisibleFaces(Number(button.dataset.sixFaces));
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && modal.classList.contains("show")) closeModal();
    });

    if (!cases.length) {
        startBtn.disabled = true;
        startBtn.textContent = "PLL 数据未加载";
    }
}
