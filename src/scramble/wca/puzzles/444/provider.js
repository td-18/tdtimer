// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4x4 个人计时用随机状态打乱 provider。
//
// 运行时只读取离线验证过的随机状态池；分片不可用时交给 cubing.js。
// 该随机池公开可下载，不适合正式 WCA 比赛。

import { createCodedError, ERROR_CODES } from "../../protocol.js";
import { createFourByFourPool } from "./pool.js";

export function createFourByFourProvider(options = {}) {
    const pool = options.pool || createFourByFourPool(options.poolOptions);
    const meta = {
        algorithm: "personal-random-state-pool",
        randomState: true,
        personalUseOnly: true,
        tableBuildMs: 0,
        minLength: null,
        maxLength: null,
        avgLength: null,
        retries: 0,
    };

    return {
        meta,

        async init() {
            return meta;
        },

        async generate({ event, count, onProgress }) {
            if (event && event.randomOrientation) {
                throw createCodedError(
                    ERROR_CODES.DELEGATE_LEGACY,
                    `${event.id} 需要随机朝向，交给 legacy`
                );
            }

            const scrambles = [];
            const seen = new Set();
            let minLength = Infinity;
            let maxLength = 0;
            let totalLength = 0;
            let attempts = 0;
            const maxAttempts = count * 20;

            try {
                while (scrambles.length < count && attempts < maxAttempts) {
                    attempts++;
                    const text = String(await pool.next() || "").trim();
                    if (!text) {
                        meta.retries++;
                        continue;
                    }
                    if (event && event.dedupe && seen.has(text)) {
                        meta.retries++;
                        continue;
                    }
                    seen.add(text);
                    const length = text.split(/\s+/).filter(Boolean).length;
                    minLength = Math.min(minLength, length);
                    maxLength = Math.max(maxLength, length);
                    totalLength += length;
                    scrambles.push(text);
                    if (typeof onProgress === "function") {
                        onProgress({
                            phase: "solve",
                            current: scrambles.length,
                            total: count,
                        });
                    }
                }
            } catch (error) {
                throw createCodedError(
                    ERROR_CODES.DELEGATE_LEGACY,
                    "4x4 离线打乱池不可用，交给 cubing.js",
                    { cause: String(error) }
                );
            }

            if (scrambles.length !== count) {
                throw createCodedError(
                    ERROR_CODES.DELEGATE_LEGACY,
                    `4x4 离线打乱池没有返回 ${count} 条不重复打乱`
                );
            }

            meta.minLength = Number.isFinite(minLength) ? minLength : 0;
            meta.maxLength = maxLength;
            // 直调 API 时 count 可为 0；统计值保持有限数，避免出现 NaN。
            meta.avgLength = count > 0 ? totalLength / count : 0;
            return scrambles;
        },
    };
}
