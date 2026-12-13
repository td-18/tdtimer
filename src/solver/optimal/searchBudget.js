// 迭代加深的预算预测：按已完成深度的节点 / 时间增长，预估下一层还要多少。
//
// 只在“下一层几乎肯定装不进剩余预算”时叫停，已经完成的层不受影响，
// 因此不会把没穷尽的深度当成已穷尽，也不会改变最优性判定。
// 预测必须高出剩余预算 3 倍才停：迭代大小并不单调，宁可多搜一层，
// 也不误伤本来能完成的证明。

export const BUDGET_PROJECTION_SAFETY = 3;

function positiveIntegerOrInfinity(value, label) {
    if (value === undefined || value === null || value === 0) return Infinity;
    if (!Number.isInteger(value) || value < 0) throw new RangeError(`${label} 必须是非负整数`);
    return value;
}

/**
 * `nodeLimit` / `timeLimitMs` 传 0 或不传表示该维度不预测。
 * 返回 `observe({ completedDepth, nodes, elapsedMs })`：需要继续时返回 null，
 * 需要提前停止时返回停止原因与预测快照。
 */
export function createBudgetProjection({
    nodeLimit,
    timeLimitMs,
    safety = BUDGET_PROJECTION_SAFETY,
} = {}) {
    const nodesCap = positiveIntegerOrInfinity(nodeLimit, "nodeLimit");
    const timeCap = positiveIntegerOrInfinity(timeLimitMs, "timeLimitMs");
    if (typeof safety !== "number" || !(safety >= 1)) throw new RangeError("safety 必须 ≥ 1");

    const nodeSamples = [];
    const timeSamples = [];

    return {
        observe({ completedDepth, nodes, elapsedMs }) {
            if (!Number.isInteger(completedDepth) || completedDepth < 0) {
                throw new RangeError("completedDepth 必须是非负整数");
            }
            if (!Number.isFinite(nodes) || nodes < 0) throw new RangeError("nodes 必须是非负数");
            if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new RangeError("elapsedMs 必须是非负数");

            const previousNodes = nodeSamples.length ? nodeSamples[nodeSamples.length - 1] : 0;
            const previousTime = timeSamples.length ? timeSamples[timeSamples.length - 1] : 0;
            nodeSamples.push(nodes);
            timeSamples.push(elapsedMs);
            if (nodeSamples.length < 3) return null;

            const lastNodeDelta = nodes - previousNodes;
            const previousNodeDelta = previousNodes - nodeSamples[nodeSamples.length - 3];
            const lastTimeDelta = elapsedMs - previousTime;
            const previousTimeDelta = previousTime - timeSamples[timeSamples.length - 3];

            const nodeGrowth = previousNodeDelta > 0 ? lastNodeDelta / previousNodeDelta : 1;
            const predictedNodes = Math.ceil(lastNodeDelta * Math.max(nodeGrowth, 1));
            const remainingNodes = nodesCap - nodes;
            if (Number.isFinite(nodesCap) && predictedNodes > remainingNodes * safety) {
                return {
                    reason: "budget-projection",
                    dimension: "nodes",
                    completedDepth,
                    predictedNodes,
                    remainingNodes,
                };
            }

            if (Number.isFinite(timeCap)) {
                const timeGrowth = previousTimeDelta > 0 ? lastTimeDelta / previousTimeDelta : 1;
                const predictedMs = Math.ceil(lastTimeDelta * Math.max(timeGrowth, 1));
                const remainingMs = timeCap - elapsedMs;
                if (predictedMs > remainingMs * safety) {
                    return {
                        reason: "budget-projection",
                        dimension: "time",
                        completedDepth,
                        predictedMs,
                        remainingMs,
                    };
                }
            }

            return null;
        },
    };
}
