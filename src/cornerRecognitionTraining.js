// 角块识别专项训练：用 cubing.js 渲染固定视角的三阶 3D 魔方。
// 目标角块出现在随机的显示角位，只保留它的三张贴纸和可选中心块。
// 出题、位置序列、掩码和选项图标保持纯函数，方便测试。

import { loadTwisty } from "./twistyView.js";

// 与 cubing.js 3D 一致的 WCA 标准配色：U 白、D 黄、F 绿、B 蓝、R 红、L 橙。
const COLORS = {
    u: "#FFFFFF",
    d: "#FFD500",
    f: "#009B48",
    b: "#0046AD",
    r: "#B71234",
    l: "#FF5800",
};

const COLOR_NAMES = {
    u: "白",
    d: "黄",
    f: "绿",
    b: "蓝",
    r: "红",
    l: "橙",
};

// 按 cubing.js / Kociemba 的角块顺序排列：
// URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB。
const CORNER_DEFS = [
    ["URF", ["U", "F", "R"]],
    ["UFL", ["U", "F", "L"]],
    ["ULB", ["U", "B", "L"]],
    ["UBR", ["U", "B", "R"]],
    ["DFR", ["D", "F", "R"]],
    ["DLF", ["D", "F", "L"]],
    ["DBL", ["D", "B", "L"]],
    ["DRB", ["D", "B", "R"]],
];

export const CORNERS = CORNER_DEFS.map(([key, faces], index) => ({
    index,
    key,
    faces,
    colors: faces.map((face) => face.toLowerCase()),
}));

export const URF_INDEX = CORNERS.findIndex((corner) => corner.key === "URF");
export const BLD_INDEX = CORNERS.findIndex((corner) => corner.key === "DBL");

// 把 DBL 转到 UFL 的整颗魔方旋转（cubing.js 的 x / y / z 记号）。
const BLD_TO_UFL = ["x2", "x z", "x' y'"];
const ALL_POSITIONS = CORNERS.map((corner) => corner.index);

const VIEW_LATITUDE = 35.264;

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

export function cornerColorName(color) {
    return COLOR_NAMES[color] || "?";
}

export function cornerLabel(corner) {
    return corner.colors.map(cornerColorName).join("");
}

export function cornerAccuracy(correct, total) {
    if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return 0;
    return Math.round((correct / total) * 100);
}

// 冷却序列：URF 出现后接下来 20 次排除 URF；其余 7 个连续出现 2 次后
// 接下来 10 次排除该项。这里只用于「显示角位」。
function createCooldownSequence() {
    const repeatCooldowns = new Map();
    let urfCooldown = 0;
    let last = -1;

    const tick = () => {
        if (urfCooldown > 0) urfCooldown -= 1;
        for (const [index, remaining] of repeatCooldowns) {
            if (remaining <= 1) repeatCooldowns.delete(index);
            else repeatCooldowns.set(index, remaining - 1);
        }
    };

    return {
        excluded(index) {
            if (index === URF_INDEX && urfCooldown > 0) return true;
            return (repeatCooldowns.get(index) || 0) > 0;
        },
        update(index) {
            tick();
            if (index === URF_INDEX) {
                urfCooldown = 20;
            } else if (index === last) {
                repeatCooldowns.set(index, 10);
            }
            last = index;
        },
        allowed(indices) {
            const pool = indices.filter((index) => !this.excluded(index));
            return pool.length ? pool : indices;
        },
        reset() {
            repeatCooldowns.clear();
            urfCooldown = 0;
            last = -1;
        },
    };
}

// 出题器：只对「显示角位」做冷却；魔方保持复原状态，答案就是该角位上的角块。
export function createCornerQuestionPicker(options = {}) {
    const random = typeof options.random === "function" ? options.random : Math.random;
    const positionCooldown = createCooldownSequence();

    return {
        next() {
            const positions = positionCooldown.allowed(ALL_POSITIONS);
            const position = positions[Math.floor(safeRandom(random) * positions.length)];
            positionCooldown.update(position);
            return { position };
        },
        reset() {
            positionCooldown.reset();
        },
    };
}

// 一道题：pick 只带显示角位。魔方保持复原，目标角块就是该角位的本位块；
// 除 DBL 外不转动视角，DBL 才把魔方转到顶前左看全三种颜色。
export function buildCornerQuestion(pick, options = {}) {
    const random = typeof options.random === "function" ? options.random : Math.random;
    const positionIndex = pick && ALL_POSITIONS.includes(pick.position)
        ? pick.position
        : URF_INDEX;
    const piece = CORNERS[positionIndex];
    let view = { latitude: VIEW_LATITUDE, longitude: 45 };
    let setupAlg = "";

    if (positionIndex === BLD_INDEX) {
        setupAlg = BLD_TO_UFL[Math.floor(safeRandom(random) * BLD_TO_UFL.length)];
        view = { latitude: VIEW_LATITUDE, longitude: -45 };
    }

    const answerOptions = shuffle(CORNERS, random).map((corner) => ({
        corner,
        orientation: Math.floor(safeRandom(random) * 3),
    }));

    return {
        position: positionIndex,
        positionKey: CORNERS[positionIndex].key,
        piece,
        pieceIndex: positionIndex,
        orientation: 0,
        scramble: "",
        setupAlg,
        view,
        options: answerOptions,
    };
}

// cubing.js 贴纸掩码的角块顺序并不是 Kociemba 顺序：
// 实测顶层为 URF, UBR, ULB, UFL，底层为 DFR, DLF, DBL, DRB。
// 这里把 CORNERS 的索引映射到掩码的角块索引，否则 UFL / UBR 会互换。
export const CORNER_MASK_ORDER = [0, 3, 2, 1, 4, 5, 6, 7];

export function cornerMaskIndex(pieceIndex) {
    return CORNER_MASK_ORDER[pieceIndex] ?? pieceIndex;
}

// cubing.js 的贴纸掩码：只保留目标角块（和可选中心块）。
export function cornerMask(pieceIndex, showCenters = true) {
    const targetIndex = cornerMaskIndex(pieceIndex);
    const cornerPieces = Array.from({ length: 8 }, (_, index) => ({
        facelets: Array(5).fill(index === targetIndex ? "regular" : "ignored"),
    }));
    const edgePieces = Array.from({ length: 12 }, () => ({
        facelets: Array(5).fill("ignored"),
    }));
    const centerPieces = Array.from({ length: 6 }, () => ({
        facelets: Array(5).fill(showCenters ? "regular" : "ignored"),
    }));
    return {
        orbits: {
            CORNERS: { pieces: cornerPieces },
            EDGES: { pieces: edgePieces },
            CENTERS: { pieces: centerPieces },
        },
    };
}

const FACE_STYLES = {
    U: { fill: "#f7fbff", stroke: "#c7d6e6" },
    F: { fill: "#eef5fc", stroke: "#c2d3e4" },
    R: { fill: "#e5eef8", stroke: "#b9cbdd" },
};
const FACE_AXIS = {
    U: { axis: "y", sign: 1 },
    F: { axis: "z", sign: 1 },
    R: { axis: "x", sign: 1 },
};
const VISIBLE_FACES = ["U", "F", "R"];

function project(point) {
    return {
        x: (point.x - point.z) * 0.8660254,
        y: (point.x + point.z) * 0.5 - point.y,
    };
}

function pointOnFace(face, values) {
    const point = {};
    point[face.axis] = face.sign;
    ["x", "y", "z"].forEach((axis) => {
        if (axis !== face.axis) point[axis] = values[axis];
    });
    return point;
}

function pointsAttr(points) {
    return points.map((point) => {
        const p = project(point);
        return `${p.x.toFixed(4)},${p.y.toFixed(4)}`;
    }).join(" ");
}

function faceQuad(faceKey) {
    const face = FACE_AXIS[faceKey];
    const others = ["x", "y", "z"].filter((axis) => axis !== face.axis);
    return pointsAttr([
        pointOnFace(face, { [others[0]]: 1, [others[1]]: 1 }),
        pointOnFace(face, { [others[0]]: 1, [others[1]]: -1 }),
        pointOnFace(face, { [others[0]]: -1, [others[1]]: -1 }),
        pointOnFace(face, { [others[0]]: -1, [others[1]]: 1 }),
    ]);
}

function cornerCellQuad(faceKey, cornerFaces) {
    const face = FACE_AXIS[faceKey];
    const ranges = {};
    ["x", "y", "z"].forEach((axis) => {
        if (axis === face.axis) return;
        const otherKey = cornerFaces.find((key) => FACE_AXIS[key].axis === axis);
        const sign = FACE_AXIS[otherKey].sign;
        ranges[axis] = sign > 0 ? [1 / 3, 1] : [-1, -1 / 3];
    });
    const others = ["x", "y", "z"].filter((axis) => axis !== face.axis);
    const [a, b] = others;
    return pointsAttr([
        pointOnFace(face, { [a]: ranges[a][0], [b]: ranges[b][0] }),
        pointOnFace(face, { [a]: ranges[a][1], [b]: ranges[b][0] }),
        pointOnFace(face, { [a]: ranges[a][1], [b]: ranges[b][1] }),
        pointOnFace(face, { [a]: ranges[a][0], [b]: ranges[b][1] }),
    ]);
}

function faceGrid(faceKey) {
    const face = FACE_AXIS[faceKey];
    const others = ["x", "y", "z"].filter((axis) => axis !== face.axis);
    const [a, b] = others;
    const lines = [];
    [-1 / 3, 1 / 3].forEach((value) => {
        const first = pointOnFace(face, { [a]: value, [b]: -1 });
        const second = pointOnFace(face, { [a]: value, [b]: 1 });
        lines.push(`<line x1="${project(first).x.toFixed(4)}" y1="${project(first).y.toFixed(4)}" `
            + `x2="${project(second).x.toFixed(4)}" y2="${project(second).y.toFixed(4)}"/>`);
        const third = pointOnFace(face, { [a]: -1, [b]: value });
        const fourth = pointOnFace(face, { [a]: 1, [b]: value });
        lines.push(`<line x1="${project(third).x.toFixed(4)}" y1="${project(third).y.toFixed(4)}" `
            + `x2="${project(fourth).x.toFixed(4)}" y2="${project(fourth).y.toFixed(4)}"/>`);
    });
    return lines.join("");
}

// 选项 / 降级用的小角块图标。三个面固定为 U、F、R，颜色按 orientation 轮换。
export function cornerOptionSVG(corner, orientation = 0, size = 54) {
    const slots = ["U", "F", "R"];
    const fill = slots.map((face, index) => {
        const color = corner.colors[(index + orientation) % 3];
        return `<polygon class="cornerOptionSticker" points="${cornerCellQuad(face, slots)}" `
            + `fill="${COLORS[color] || "#cfd8e3"}" stroke="#17253b" stroke-width="0.035"/>`;
    }).join("");
    const bodies = VISIBLE_FACES.map((face) => {
        const style = FACE_STYLES[face];
        return `<polygon points="${faceQuad(face)}" fill="${style.fill}" `
            + `stroke="${style.stroke}" stroke-width="0.03"/>`;
    }).join("");
    const grids = VISIBLE_FACES.map((face) => (
        `<g stroke="#d3dfeb" stroke-width="0.016" fill="none">${faceGrid(face)}</g>`
    )).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.95 -2.2 3.9 4.4" `
        + `width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" `
        + `aria-hidden="true" focusable="false">${bodies}${grids}${fill}</svg>`;
}

function createCornerPlayer(question, showCenters) {
    const player = document.createElement("twisty-player");
    player.setAttribute("puzzle", "3x3x3");
    player.setAttribute("visualization", "3D");
    player.setAttribute("control-panel", "none");
    player.setAttribute("background", "none");
    player.setAttribute("hint-facelets", "none");
    player.setAttribute("experimental-setup-alg", question.setupAlg);
    player.setAttribute("aria-label", `固定视角三阶魔方，高亮角块是 ${question.piece.key}`);
    player.setAttribute("data-corner-position", question.positionKey);
    player.setAttribute("data-corner-piece", question.piece.key);
    player.cameraLatitude = question.view.latitude;
    player.cameraLongitude = question.view.longitude;
    player.experimentalStickeringMaskOrbits = cornerMask(question.pieceIndex, showCenters);
    return player;
}

export function initCornerRecognitionTrainingUI() {
    const modal = document.getElementById("specialTrainingModal");
    const openBtn = document.getElementById("btnSpecialTrain");
    const closeBtn = document.getElementById("btnCloseSpecialTrainingModal");
    const startBtn = document.getElementById("btnStartCornerRecognition");
    const panel = document.getElementById("cornerRecognitionTraining");
    if (!modal || !startBtn || !panel) return;

    const exitBtn = document.getElementById("btnExitCornerRecognition");
    const centersBtn = document.getElementById("btnCornerCenters");
    const diagram = document.getElementById("cornerDiagram");
    const answers = document.getElementById("cornerAnswers");
    const feedback = document.getElementById("cornerFeedback");
    const nextBtn = document.getElementById("btnCornerNext");
    const progress = document.getElementById("cornerProgress");
    const accuracy = document.getElementById("cornerAccuracy");
    const sixPanel = document.getElementById("sixStickerTraining");
    const normalBlocks = [
        document.querySelector(".trainerPanel"),
        document.getElementById("trainBar"),
        document.querySelector(".timer-layout"),
    ].filter(Boolean);

    let picker = createCornerQuestionPicker();
    let showCenters = true;
    let current = null;
    let currentPlayer = null;
    let renderToken = 0;
    let answered = 0;
    let correctCount = 0;
    let locked = false;

    const closeModal = () => {
        modal.classList.remove("show");
        if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    };

    const updateStats = () => {
        progress.textContent = `已答 ${answered} 题`;
        accuracy.textContent = `正确率 ${cornerAccuracy(correctCount, answered)}%（${correctCount}/${answered}）`;
    };

    const showFallback = (noteText) => {
        const fallback = document.createElement("div");
        fallback.className = "cornerCubeFallback";
        fallback.innerHTML = cornerOptionSVG(current.piece, current.orientation, 220)
            + `<span class="twistyFallbackNote">${noteText || "3D 加载中…"}</span>`;
        diagram.replaceChildren(fallback);
        return fallback;
    };

    const updatePlayer = () => {
        if (!current || !currentPlayer) return;
        currentPlayer.setAttribute("experimental-setup-alg", current.setupAlg);
        currentPlayer.setAttribute("aria-label", `固定视角三阶魔方，高亮角块是 ${current.piece.key}`);
        currentPlayer.setAttribute("data-corner-position", current.positionKey);
        currentPlayer.setAttribute("data-corner-piece", current.piece.key);
        currentPlayer.cameraLatitude = current.view.latitude;
        currentPlayer.cameraLongitude = current.view.longitude;
        currentPlayer.experimentalStickeringMaskOrbits = cornerMask(
            current.pieceIndex,
            showCenters
        );
    };

    const renderCube = async () => {
        if (!current) return;
        if (currentPlayer) {
            updatePlayer();
            return;
        }
        const token = ++renderToken;
        const fallback = showFallback();
        const ready = await loadTwisty();
        if (token !== renderToken) return;
        if (!ready) {
            const note = fallback.querySelector(".twistyFallbackNote");
            if (note) note.textContent = "3D 加载失败，已显示平面角块";
            return;
        }
        // 等面板完成一次布局再创建 3D 播放器，避免隐藏状态下以 0 尺寸初始化。
        await new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
        if (token !== renderToken) return;
        currentPlayer = createCornerPlayer(current, showCenters);
        diagram.replaceChildren(currentPlayer);
    };

    const renderQuestion = () => {
        current = buildCornerQuestion(picker.next());

        locked = false;
        feedback.textContent = "";
        feedback.dataset.kind = "";
        nextBtn.hidden = true;
        updateStats();
        renderCube();
        answers.replaceChildren();
        current.options.forEach((option) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "cornerOptionBtn";
            button.dataset.answer = option.corner.key;
            button.innerHTML = cornerOptionSVG(option.corner, option.orientation)
                + `<span class="cornerOptionLabel">${cornerLabel(option.corner)}</span>`;
            button.onclick = () => answerQuestion(option.corner.key);
            answers.appendChild(button);
        });
    };

    const answerQuestion = (key) => {
        if (locked || !current) return;
        locked = true;
        const correct = key === current.piece.key;
        answered += 1;
        if (correct) correctCount += 1;
        Array.from(answers.querySelectorAll("button")).forEach((button) => {
            button.disabled = true;
            if (button.dataset.answer === current.piece.key) button.classList.add("correct");
            if (!correct && button.dataset.answer === key) button.classList.add("wrong");
        });
        feedback.dataset.kind = correct ? "correct" : "wrong";
        feedback.textContent = correct
            ? "正确"
            : `错误，正确答案是 ${current.piece.key}（${cornerLabel(current.piece)}）`;
        updateStats();
        nextBtn.hidden = false;
        nextBtn.focus();
    };

    const setCenters = (value) => {
        showCenters = value;
        if (centersBtn) {
            centersBtn.classList.toggle("active", showCenters);
            centersBtn.setAttribute("aria-pressed", String(showCenters));
            centersBtn.textContent = showCenters ? "中心块颜色：开" : "中心块颜色：关";
        }
        if (currentPlayer && current) {
            currentPlayer.experimentalStickeringMaskOrbits = cornerMask(
                current.pieceIndex,
                showCenters
            );
        }
    };

    const showSpecial = () => {
        closeModal();
        normalBlocks.forEach((block) => { block.hidden = true; });
        if (sixPanel) sixPanel.hidden = true;
        panel.hidden = false;
        answered = 0;
        correctCount = 0;
        picker = createCornerQuestionPicker();
        setCenters(true);
        renderQuestion();
    };

    const hideSpecial = () => {
        renderToken += 1;
        panel.hidden = true;
        normalBlocks.forEach((block) => { block.hidden = false; });
    };

    startBtn.onclick = showSpecial;
    if (exitBtn) exitBtn.onclick = hideSpecial;
    nextBtn.onclick = renderQuestion;
    if (centersBtn) centersBtn.onclick = () => setCenters(!showCenters);

    if (openBtn) {
        openBtn.addEventListener("click", () => {
            modal.classList.add("show");
            openBtn.setAttribute("aria-expanded", "true");
            startBtn.focus();
        });
    }
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (event) => {
        if (event.target === modal) closeModal();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && modal.classList.contains("show")) closeModal();
    });

    setCenters(true);
}
