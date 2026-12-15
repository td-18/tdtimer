import { renderStats } from "../src/stats.js";

globalThis.document = { getElementById: () => null };
for (const count of [1000, 10000, 50000]) {
    const rows = Array.from({ length: count }, (_, i) => ({ time: 10000 + i * 7919 % 7331 }));
    const start = performance.now();
    renderStats(rows);
    const cold = performance.now() - start;
    const samples = [];
    for (let i = 0; i < 21; i++) {
        rows.unshift({ time: 9000 + i });
        const before = performance.now();
        renderStats(rows);
        samples.push(performance.now() - before);
    }
    console.log(`${count} 条，统计首次 ${cold.toFixed(2)} ms，追加中位 ${samples.sort((a,b) => a-b)[10].toFixed(2)} ms`);
}
