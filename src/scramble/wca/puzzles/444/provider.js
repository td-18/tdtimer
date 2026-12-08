// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4x4 个人计时用随机状态打乱 provider。
//
// 正常路径：三子阶段求解器在独立 worker 内建表并生成打乱。
// 首次兜底：求解器尚未就绪时，只让第一把读取 200 条离线小池。
// 故障兜底：求解器失败或超时后，回退到原有 20,000 条离线池；再失败
// 交给 cubing.js。离线池公开可下载，不适合正式 WCA 比赛。

import { createCodedError, ERROR_CODES } from "../../protocol.js";
import { createFourByFourPool } from "./pool.js";
import { createFirstScramblePool } from "./first-pool.js";
import { createThreePhaseClient } from "./three-phase-client.js";

export function createFourByFourProvider(options = {}) {
    const pool = options.pool || createFourByFourPool(options.poolOptions);
    const firstPool = options.firstPool || createFirstScramblePool();
    const solver = options.solver || createThreePhaseClient(options.solverOptions);
    const log = options.logger || console;
    const meta = {
        algorithm: "three-phase-random-state",
        randomState: true,
        personalUseOnly: true,
        tableBuildMs: 0,
        firstPoolMs: 0,
        lastSource: null,
        minLength: null,
        maxLength: null,
        avgLength: null,
        retries: 0,
    };

    let started = false;
    let solverStartPromise = null;
    let firstScramblePromise = null;
    let firstHandled = false;

    function startSolver() {
        if (!solverStartPromise) {
            solverStartPromise = Promise.resolve()
                .then(() => solver.start())
                .then(() => {
                    if (Number.isFinite(solver.initMs)) meta.tableBuildMs = solver.initMs;
                })
                .catch((error) => {
                    log.warn("[4x4 三子阶段] 初始化失败，后续走离线池", error);
                });
        }
        return solverStartPromise;
    }

    function ensureStarted() {
        if (started) return;
        started = true;
        if (solver.isReady()) {
            startSolver();
            return;
        }
        // 先让首把池请求出发，再建表：vendor 体积远大于首把池，
        // 同时发请求会在串行网络上把首把池排在后面。
        takeFirstScramble().finally(() => startSolver());
    }

    function takeFirstScramble() {
        if (!firstScramblePromise) {
            const startedAt = performance.now();
            firstScramblePromise = Promise.resolve()
                .then(() => firstPool.next())
                .then((text) => String(text || "").trim())
                .catch((error) => {
                    log.warn("[4x4 首把池] 读取失败，改走求解器或 20k 池", error);
                    return "";
                })
                .then((text) => {
                    meta.firstPoolMs = performance.now() - startedAt;
                    return text;
                });
        }
        return firstScramblePromise;
    }

    async function nextScramble({ first }) {
        if (first && !solver.isReady()) {
            const fallback = await takeFirstScramble();
            if (fallback) {
                meta.lastSource = "first-pool";
                return fallback;
            }
        }

        try {
            const text = await solver.generate();
            if (text) {
                meta.lastSource = "three-phase";
                return text;
            }
        } catch (error) {
            log.warn("[4x4 三子阶段] 生成失败，回退离线池", error);
        }

        const fallback = String((await pool.next()) || "").trim();
        if (fallback) meta.lastSource = "pool";
        return fallback;
    }

    return {
        meta,

        async init() {
            // 只预热首把池和 provider 模块，不启动建表；建表留到首次生成，
            // 避免用户在计时页停留但没玩四阶时白占 30 MB 内存。
            if (!solver.isReady()) takeFirstScramble();
            return meta;
        },

        async generate({ event, count, onProgress }) {
            if (event && event.randomOrientation) {
                throw createCodedError(
                    ERROR_CODES.DELEGATE_LEGACY,
                    `${event.id} 需要随机朝向，交给 legacy`
                );
            }

            ensureStarted();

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
                    const isFirst = !firstHandled;
                    if (isFirst) firstHandled = true;

                    const text = await nextScramble({ first: isFirst });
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
                    "4x4 打乱生成失败，交给 cubing.js",
                    { cause: String(error) }
                );
            }

            if (scrambles.length !== count) {
                throw createCodedError(
                    ERROR_CODES.DELEGATE_LEGACY,
                    `4x4 没有返回 ${count} 条不重复打乱`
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
