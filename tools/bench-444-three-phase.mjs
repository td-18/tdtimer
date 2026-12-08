// 三子阶段 4x4 求解器基准：生成 N 条 444wca 打乱，独立校验并统计长度/耗时。
// 用法：node tools/bench-444-three-phase.mjs [N]

import {
    initFourByFourSolver,
    generateFourByFourScramble,
} from "../src/scramble/wca/puzzles/444/three-phase-solver.js";
import { verifyScramble } from "../src/scramble/wca/puzzles/444/verify.js";

const COUNT = Math.max(1, Number(process.argv[2] || 20));

function percentile(sorted, ratio) {
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1));
    return sorted[index];
}

const initStart = performance.now();
initFourByFourSolver();
const initMs = performance.now() - initStart;

const times = [];
const lengths = [];
const seen = new Set();
let valid = 0;

for (let i = 0; i < COUNT; i++) {
    const start = performance.now();
    const scramble = generateFourByFourScramble();
    times.push(performance.now() - start);

    lengths.push(scramble.trim().split(/\s+/).filter(Boolean).length);
    if (!seen.has(scramble)) seen.add(scramble);
    if (verifyScramble(scramble).ok) valid++;
}

const sortedTimes = times.slice().sort((a, b) => a - b);
const sortedLengths = lengths.slice().sort((a, b) => a - b);
const sum = (values) => values.reduce((total, value) => total + value, 0);

console.log(`三子阶段 4x4：${COUNT} 条`);
console.log(`初始化：${initMs.toFixed(0)} ms`);
console.log(
    `生成耗时：min ${sortedTimes[0].toFixed(0)} ms，median ${percentile(sortedTimes, 0.5).toFixed(0)} ms，` +
        `p95 ${percentile(sortedTimes, 0.95).toFixed(0)} ms，max ${sortedTimes[sortedTimes.length - 1].toFixed(0)} ms，` +
        `avg ${(sum(times) / times.length).toFixed(0)} ms`
);
console.log(
    `长度：min ${sortedLengths[0]}，median ${percentile(sortedLengths, 0.5)}，` +
        `max ${sortedLengths[sortedLengths.length - 1]}，avg ${(sum(lengths) / lengths.length).toFixed(1)}`
);
console.log(`唯一：${seen.size}/${COUNT}，独立校验通过：${valid}/${COUNT}`);
