import { applyAlgToFaceletsForPuzzle, cubeNetSVG, WCA_NET_COLORS } from "./cubeThumb.js";
import { renderSq1ScrambleInto } from "./sq1FlatView.js";
import { skewbScrambleSVG } from "./skewbFlatView.js";
import { pyraminxScrambleSVG } from "./pyraFlatView.js";
import { megaminxScrambleSVG } from "./minxFlatView.js";
import { ftoScrambleSVG } from "./ftoFlatView.js";

const SQ1_KEYS = new Set(["sq1", "square1"]);
const SKEWB_KEYS = new Set(["skewb"]);
const PYRAMINX_KEYS = new Set(["pyraminx", "pyram"]);
const MINX_KEYS = new Set(["minx", "megaminx"]);
const FTO_KEYS = new Set(["fto"]);

const CUBE_KEY_BY_PUZZLE = {
    "2x2": "2x2",
    "2x2x2": "2x2",
    "3x3": "3x3",
    "3x3x3": "3x3",
    "4x4": "4x4",
    "4x4x4": "4x4",
    "5x5": "5x5",
    "5x5x5": "5x5",
    "6x6": "6x6",
    "6x6x6": "6x6",
    "7x7": "7x7",
    "7x7x7": "7x7",
};

export function flatCubeSVG(puzzle, alg, size = 220, options = {}) {
    const cubeKey = CUBE_KEY_BY_PUZZLE[puzzle];
    if (cubeKey) {
        try {
            const facelets = applyAlgToFaceletsForPuzzle(cubeKey, alg || "");
            return cubeNetSVG(facelets, size, {
                label: options.label || "当前打乱状态的六面平面展开图",
                // 计时页的打乱按 WCA 朝向显示（白顶绿前）；不传时沿用黄顶。
                colors: options.whiteTop ? WCA_NET_COLORS : null,
            });
        } catch {
            // 原始记法暂时无法解析时，仍保留可识别的平面占位，不影响计时。
        }
    }
    if (SKEWB_KEYS.has(puzzle)) {
        try {
            return skewbScrambleSVG(alg || "", size, {
                label: options.label || "Skewb 当前打乱的六面平面展开图",
                colors: options.whiteTop ? WCA_NET_COLORS : null,
            });
        } catch {
            // 记法无法解析或状态异常时降级为占位，不影响计时。
        }
    }
    if (PYRAMINX_KEYS.has(puzzle)) {
        try {
            return pyraminxScrambleSVG(alg || "", size, {
                label: options.label || "Pyraminx 当前打乱的四面平面展开图",
                colors: options.whiteTop ? WCA_NET_COLORS : null,
            });
        } catch {
            // 记法无法解析或状态异常时降级为占位，不影响计时。
        }
    }
    if (MINX_KEYS.has(puzzle)) {
        try {
            return megaminxScrambleSVG(alg || "", size, {
                label: options.label || "Megaminx 当前打乱的十二面展开图",
            });
        } catch {
            // 记法无法解析或状态异常时降级为占位，不影响计时。
        }
    }
    if (FTO_KEYS.has(puzzle)) {
        try {
            // 调用方给的通用文案写的是「六面展开图」，FTO 固定用自己的八面文案。
            return ftoScrambleSVG(alg || "", size, {
                label: "FTO 当前打乱的八面展开图",
            });
        } catch {
            // 无法解析的记法降级为占位，不影响计时。切片 2X 与小写宽层可以绘制。
        }
    }
    return `<div class="flatStateUnavailable" role="img" aria-label="当前项目暂无本地平面状态模拟">`
        + `<span>${options.puzzleLabel || puzzle || "当前项目"}</span>`
        + `<small>暂无本地平面状态模拟</small></div>`;
}

export function renderFlatCube(element, options = {}) {
    if (!element) return;
    // SQ1 走专用平面图（上下两层俯视面板），状态计算依赖 cubing.js，
    // 由 renderSq1ScrambleInto 异步完成并自带防竞态与降级占位。
    if (SQ1_KEYS.has(options.puzzle)) {
        delete element.dataset.flatLayout;
        renderSq1ScrambleInto(element, options.alg, options);
        return;
    }
    element.dataset.flatState = "ready";
    const svg = flatCubeSVG(
        options.puzzle,
        options.alg,
        options.size || 220,
        options
    );
    element.innerHTML = svg;
    // 标出实际渲染出的平面图类型，供样式按项目定制展示位（目前只有 FTO）。
    if (svg.includes('data-layout="fto-net"')) {
        element.dataset.flatLayout = "fto-net";
    } else {
        delete element.dataset.flatLayout;
    }
}
