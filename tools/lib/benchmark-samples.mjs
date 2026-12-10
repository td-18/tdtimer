// 基准样本生成：随机 HTM 动作串，禁止相邻同面。
//
// 为什么禁止：随机 18 动作里相邻两步同面（R R'、F F2 …）的概率约 1/6，
// 而这类动作总能被化简。实测旧口径 seed 20261212 的 60 例中有 50 例含同面
// 相邻，12 步样例化简后最短只剩 3 步——「深度 10/11/12」名不副实。
//
// 另一个必须写进报告的上限：打乱的逆序本身就是一条解，所以样本的真实最优解
// 长度天然 ≤ 打乱长度。这类样本永远测不出 15 步以上的难度，不能外推。
import { simplifyToFixed } from "../../src/solver/moveset.js";

export function makeScrambleMoves(rng, length) {
    const moves = [];
    let lastFace = -1;
    for (let i = 0; i < length; i++) {
        let move;
        do {
            move = rng.nextInt(18);
        } while (Math.floor(move / 3) === lastFace);
        lastFace = Math.floor(move / 3);
        moves.push(move);
    }
    return moves;
}

/**
 * 按目标长度循环生成样本，并在生成时就验证「不可化简」。
 * 任何一次化简都说明生成器坏了，直接抛错，避免静默产出偏浅的样本。
 */
export function buildBenchmarkSamples(rng, count, pattern = [10, 11, 12]) {
    const samples = [];
    for (let index = 0; index < count; index++) {
        const nominal = pattern[index % pattern.length];
        const moves = makeScrambleMoves(rng, nominal);
        const simplified = simplifyToFixed(moves).length;
        if (simplified !== nominal) {
            throw new Error(`样本 ${index + 1} 可被化简：${nominal} -> ${simplified}`);
        }
        samples.push({ index: index + 1, moves, nominal, simplified });
    }
    return samples;
}

export function describeSamples(samples) {
    const distribution = {};
    for (const sample of samples) {
        const key = String(sample.nominal);
        distribution[key] = (distribution[key] || 0) + 1;
    }
    return {
        rule: "no-adjacent-same-face",
        pattern: [...new Set(samples.map((sample) => sample.nominal))],
        distribution,
        reducible: samples.filter((sample) => sample.simplified !== sample.nominal).length,
        // 逆序即解：样本最优解长度的硬上限就是打乱长度。
        optimalUpperBound: "≤ 打乱长度（逆序即解）",
    };
}
