// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 离线随机状态打乱池的二进制分片格式。

export const POOL_MAGIC = "TD44";
export const POOL_VERSION = 1;
export const POOL_HEADER_SIZE = 8;
export const MAX_MOVES_PER_SCRAMBLE = 255;
export const MOVE_COUNT = 36;

function bytesOf(value) {
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) {
        return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    }
    throw new TypeError("打乱池分片必须是 ArrayBuffer 或 TypedArray");
}

function validateChunkIndex(chunkIndex) {
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 255) {
        throw new RangeError(`块序号必须在 0..255: ${chunkIndex}`);
    }
}

export function encodeScrambleShard(entries, chunkIndex) {
    if (!Array.isArray(entries)) throw new TypeError("打乱池条目必须是数组");
    validateChunkIndex(chunkIndex);
    if (entries.length > 0xffff) throw new RangeError("单块条目不能超过 65535");

    let size = POOL_HEADER_SIZE;
    for (const entry of entries) {
        if (!Array.isArray(entry) || entry.length < 1) {
            throw new RangeError("每条打乱必须至少有一个动作数量");
        }
        if (entry.length > MAX_MOVES_PER_SCRAMBLE) {
            throw new RangeError(`动作数量超过 ${MAX_MOVES_PER_SCRAMBLE}`);
        }
        for (const move of entry) {
            if (!Number.isInteger(move) || move < 0 || move >= MOVE_COUNT) {
                throw new RangeError(`非法动作下标: ${move}`);
            }
        }
        size += 1 + entry.length;
    }

    const bytes = new Uint8Array(size);
    bytes.set(new TextEncoder().encode(POOL_MAGIC), 0);
    bytes[4] = POOL_VERSION;
    bytes[5] = chunkIndex;
    new DataView(bytes.buffer).setUint16(6, entries.length, true);

    let offset = POOL_HEADER_SIZE;
    for (const entry of entries) {
        bytes[offset++] = entry.length;
        bytes.set(entry, offset);
        offset += entry.length;
    }
    return bytes;
}

export function decodeScrambleShard(value, expectedChunkIndex) {
    const parsed = parseScrambleShard(value, expectedChunkIndex);
    const entries = new Array(parsed.count);
    for (let index = 0; index < parsed.count; index++) {
        const offset = parsed.entryOffsets[index];
        const length = parsed.entryLengths[index];
        entries[index] = Array.from(parsed.bytes.subarray(offset, offset + length));
    }
    return {
        version: parsed.version,
        chunkIndex: parsed.chunkIndex,
        entries,
    };
}

export function parseScrambleShard(value, expectedChunkIndex) {
    const bytes = bytesOf(value);
    if (bytes.length < POOL_HEADER_SIZE) throw new Error("打乱池分片已截断");

    const magic = new TextDecoder().decode(bytes.subarray(0, 4));
    if (magic !== POOL_MAGIC) throw new Error(`打乱池 magic 错误: ${magic}`);
    const version = bytes[4];
    if (version !== POOL_VERSION) throw new Error(`不支持的打乱池 version: ${version}`);

    const chunkIndex = bytes[5];
    if (expectedChunkIndex !== undefined && chunkIndex !== expectedChunkIndex) {
        throw new Error(
            `打乱池块序号不匹配: ${chunkIndex} != ${expectedChunkIndex}`
        );
    }
    const count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(
        6,
        true
    );
    if (count === 0) throw new Error("打乱池分片条目为空");
    const entryOffsets = new Uint32Array(count);
    const entryLengths = new Uint32Array(count);
    let offset = POOL_HEADER_SIZE;

    for (let index = 0; index < count; index++) {
        if (offset >= bytes.length) throw new Error("打乱池条目已截断");
        const moveCount = bytes[offset++];
        if (moveCount < 1 || moveCount > MAX_MOVES_PER_SCRAMBLE) {
            throw new Error(`打乱池条目动作数量非法: ${moveCount}`);
        }
        if (offset + moveCount > bytes.length) throw new Error("打乱池条目已截断");
        for (let moveIndex = 0; moveIndex < moveCount; moveIndex++) {
            if (bytes[offset + moveIndex] >= MOVE_COUNT) {
                throw new Error("打乱池条目包含非法动作下标");
            }
        }
        entryOffsets[index] = offset;
        entryLengths[index] = moveCount;
        offset += moveCount;
    }

    if (offset !== bytes.length) throw new Error("打乱池分片包含多余字节");
    return {
        version,
        chunkIndex,
        count,
        bytes,
        entryOffsets,
        entryLengths,
    };
}
