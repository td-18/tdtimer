// 仅用于 Knip 追踪页面入口；不参与运行时。
// 与各 .html 的 <script src> / 内联模块 import 对齐，改动页面入口时同步更新。
import "./src/archMap.js";
import "./src/bld-entry.js";
import "./src/competition-entry.js";
import "./src/eventAssist-entry.js";
import "./src/fmc-entry.js";
import "./src/formula-entry.js";
import "./src/roux-entry.js";
import "./src/roux-board-entry.js";
import "./src/timer-entry.js";
import "./src/training-entry.js";
import "./src/tutorial-entry.js";
import "./src/zbll/main.js";
import "./src/theme.js";
import "./src/offlineNotice.js";

import "./formulas.js";
import "./data/cuberoot/cuberoot.js";
import "./data/cuberoot/cuberoot-bld.js";
import "./data/cuberoot/lsll.js";
import "./data/lbl.js";
import "./data/cfop-2look.js";
import "./data/tutorial-lessons.js";
import "./data/zbll-codes.js";

// solver.html 内联模块
import {
    COMMON_FAMILIES,
    generateCandidates,
    resolveStartState,
    resolveStatePair,
    solveBetween,
    solveToDR,
} from "./src/solver/index.js";
import { applyFilter } from "./src/solver/filter.js";
import { runSelfTest } from "./src/solver/selftest.js";
import { initTwoByTwoSolverUI } from "./src/solver/twoByTwoUI.js";
import { invertMoves, movesToString, stringToMoves } from "./src/scramble/wca/puzzles/333/cubie.js";

// tools/*.html 内联模块
import {
    PROTOCOL_VERSION,
    ScrambleService,
    getEvent,
    getScrambler,
    listOfficialEvents,
    listScramblers,
    validateScramble,
    invertAlg,
    simplifyFaceAlg,
    createSeededRng,
    getScrambleService,
} from "./src/scramble/wca/index.js";
import {
    CubieCube,
    applyMoves,
    randomCube,
    simplifyMoves,
    isSolved,
} from "./src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "./src/scramble/wca/puzzles/333/tables.js";
import { solveCube, verifyScramble, verifySolution } from "./src/scramble/wca/puzzles/333/search.js";
import { sq1ThumbSVG, sq1PiecesFromAlg } from "./src/sq1Thumb.js";
import { normalizeFormulaAlg } from "./src/algNotation.js";
import "./tools/benchmark-333-search.mjs";
import "./tools/benchmark-333-reference-pdb.mjs";
import "./tools/benchmark-333-lower-bound-scan.mjs";
import "./tools/benchmark-333-corner-symmetry.mjs";
import "./tools/build-333-symmetry-shards.mjs";
import "./tools/build-222-distance-table.mjs";
import "./tools/build-roux-slot-formulas.mjs";
import "./tools/build-roux-slot-alg-sets.mjs";
import "./tools/build-roux-slot-fast-formulas.mjs";
import "./tools/benchmark-333-joint-symmetry-shards.mjs";
import "./tools/benchmark-333-frontier-prefetch.mjs";
import "./src/solver/optimal/worker.js";

// Worker 入口
import "./src/scramble/wca/worker.js";
import "./src/scramble/wca/puzzles/444/three-phase-worker.js";

void [
    COMMON_FAMILIES,
    generateCandidates,
    resolveStartState,
    resolveStatePair,
    solveBetween,
    solveToDR,
    applyFilter,
    runSelfTest,
    initTwoByTwoSolverUI,
    invertMoves,
    movesToString,
    stringToMoves,
    PROTOCOL_VERSION,
    ScrambleService,
    getEvent,
    getScrambler,
    listOfficialEvents,
    listScramblers,
    validateScramble,
    invertAlg,
    simplifyFaceAlg,
    createSeededRng,
    getScrambleService,
    CubieCube,
    applyMoves,
    randomCube,
    simplifyMoves,
    isSolved,
    getTables,
    solveCube,
    verifyScramble,
    verifySolution,
    sq1ThumbSVG,
    sq1PiecesFromAlg,
    normalizeFormulaAlg,
];
