// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 首把兜底池：200 条三阶段随机状态打乱，单分片。
// 数据以 base64 内嵌在 first-pool-data.js 里，运行时不再发 manifest /
// 分片请求；只在三阶段求解器尚未就绪时读取一次。

import { randomInt } from "../../rng.js";
import { MOVE_NAMES } from "./alphabet.js";
import { FIRST_POOL_BASE64, FIRST_POOL_COUNT, FIRST_POOL_SHA256 } from "./first-pool-data.js";
import { parseScrambleShard } from "./pool-format.js";

export const FIRST_POOL_SIZE = FIRST_POOL_COUNT;
export { FIRST_POOL_SHA256 };

function decodePool() {
    const binary = atob(FIRST_POOL_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) {
        bytes[index] = binary.charCodeAt(index);
    }
    const parsed = parseScrambleShard(bytes, 0);
    if (parsed.count !== FIRST_POOL_COUNT) {
        throw new Error(`首把池条目数不匹配: ${parsed.count} != ${FIRST_POOL_COUNT}`);
    }
    return Array.from({ length: parsed.count }, (_, entryIndex) => {
        const offset = parsed.entryOffsets[entryIndex];
        const length = parsed.entryLengths[entryIndex];
        const moves = new Array(length);
        for (let index = 0; index < length; index++) {
            moves[index] = MOVE_NAMES[parsed.bytes[offset + index]];
        }
        return moves.join(" ");
    });
}

let scrambles = [];
try {
    scrambles = decodePool();
} catch (error) {
    console.warn("[4x4 首把池] 内嵌数据解码失败，跳过首把兜底", error);
}

export function createFirstScramblePool() {
    return {
        size: scrambles.length,
        async next() {
            if (scrambles.length === 0) throw new Error("首把池为空");
            return scrambles[randomInt(scrambles.length)];
        },
    };
}
