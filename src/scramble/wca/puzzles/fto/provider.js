// SPDX-License-Identifier: GPL-3.0-only
//
// FTO 本地 provider：启发式随机状态打乱。
// 随机合法状态 -> 三阶段启发式求解（移植自 csTimer FTO 求解器）-> 逆序列输出。
// 非最优求解；表在首次初始化/生成时懒建并复用。

import { createCodedError, ERROR_CODES } from "../../protocol.js";
import { randomInt } from "../../rng.js";
import { generateRandomFtoScramble } from "./fto.js";

const MAX_ATTEMPTS = 16;

export function createFtoProvider() {
    let ready = false;
    let warmup = null;

    const meta = {
        algorithm: "three-phase-heuristic-random-state",
        randomState: true,
        minMoves: 4,
        tableBuildMs: null,
        minLength: null,
        maxLength: null,
        avgLength: null,
        retries: 0,
    };

    function warmupOnce(intFn) {
        if (ready) return;
        const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
        const result = generateRandomFtoScramble(intFn);
        warmup = result.text;
        meta.tableBuildMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt;
        meta.retries += result.retries;
        ready = true;
    }

    return {
        meta,

        async init({ onProgress } = {}) {
            if (typeof onProgress === "function") onProgress({ phase: "init", percent: 5 });
            warmupOnce(randomInt);
            if (typeof onProgress === "function") onProgress({ phase: "init", percent: 100 });
            return meta;
        },

        async generate({ count, options, onProgress }) {
            const random = options && typeof options.rng === "function" ? options.rng : randomInt;
            if (random !== randomInt) warmup = null;
            if (!ready) warmupOnce(random);

            const scrambles = [];
            let minLength = Infinity;
            let maxLength = 0;
            let totalLength = 0;
            let retries = 0;

            for (let i = 0; i < count; i++) {
                let text = null;
                if (warmup) {
                    text = warmup;
                    warmup = null;
                } else {
                    for (let attempt = 0; attempt < MAX_ATTEMPTS && !text; attempt++) {
                        try {
                            const result = generateRandomFtoScramble(random);
                            retries += result.retries;
                            text = result.text;
                        } catch (error) {
                            retries++;
                        }
                    }
                }
                if (!text) {
                    throw createCodedError(
                        ERROR_CODES.INTERNAL,
                        `FTO 在 ${MAX_ATTEMPTS} 次尝试内没有生成合法打乱`
                    );
                }
                const length = text.split(/\s+/).filter(Boolean).length;
                minLength = Math.min(minLength, length);
                maxLength = Math.max(maxLength, length);
                totalLength += length;
                scrambles.push(text);
                if (typeof onProgress === "function") {
                    onProgress({ phase: "solve", current: i + 1, total: count });
                }
            }

            meta.minLength = Number.isFinite(minLength) ? minLength : 0;
            meta.maxLength = maxLength;
            meta.avgLength = count ? totalLength / count : 0;
            meta.retries += retries;
            return scrambles;
        },
    };
}
