// 仅用于 Knip 标记有意保留、但仓库内暂无生产调用方的公共 API；不参与运行时。
// 新增这类导出时同步到本文件；一旦出现真实调用方即可从这里移除。
import { loadAllLsllOneStep } from "./src/lsllLoader.js";
import {
    disposeScrambleService,
    generateScramble,
    generateScrambleGroup,
    getScrambleCapabilities,
} from "./src/scramble/wca/index.js";
import { simplifyMoves as simplifyTwoByTwoMoves } from "./src/scramble/wca/puzzles/222/cubie.js";
import { applyCanonicalMoves } from "./src/scramble/wca/puzzles/222/tables.js";

void [
    loadAllLsllOneStep,
    disposeScrambleService,
    generateScramble,
    generateScrambleGroup,
    getScrambleCapabilities,
    simplifyTwoByTwoMoves,
    applyCanonicalMoves,
];
