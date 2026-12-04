import test from "node:test";
import assert from "node:assert/strict";

import {
    POOL_HEADER_SIZE,
    decodeScrambleShard,
    encodeScrambleShard,
    parseScrambleShard,
} from "../src/scramble/wca/puzzles/444/pool-format.js";

test("4x4 打乱池：二进制分片往返", () => {
    const entries = [
        [0, 18, 19, 2],
        [5, 22, 17, 8, 35],
    ];
    const encoded = encodeScrambleShard(entries, 3);
    const decoded = decodeScrambleShard(encoded);

    assert.equal(encoded.length, POOL_HEADER_SIZE + 1 + 4 + 1 + 5);
    assert.deepEqual(decoded, {
        version: 1,
        chunkIndex: 3,
        entries,
    });
});

test("4x4 打乱池：解码时错误期望块序号被拒绝", () => {
    const encoded = encodeScrambleShard([[0, 18], [5]], 3);

    assert.equal(decodeScrambleShard(encoded, 3).chunkIndex, 3);
    assert.throws(() => decodeScrambleShard(encoded, 2), /块序号不匹配/);
});

test("4x4 打乱池：坏 magic、版本和截断内容被拒绝", () => {
    const encoded = encodeScrambleShard([[1, 2, 3]], 0);

    const badMagic = encoded.slice();
    badMagic[0] = 0;
    assert.throws(() => decodeScrambleShard(badMagic), /magic/);

    const badVersion = encoded.slice();
    badVersion[4] = 2;
    assert.throws(() => decodeScrambleShard(badVersion), /version/);

    assert.throws(() => decodeScrambleShard(encoded.slice(0, -1)), /截断/);
});

test("4x4 打乱池：尾部多余字节被拒绝", () => {
    const encoded = encodeScrambleShard([[1, 2, 3]], 0);
    const withTail = new Uint8Array(encoded.length + 1);
    withTail.set(encoded);
    assert.throws(() => decodeScrambleShard(withTail), /多余字节/);
});

test("4x4 打乱池：非法动作下标和空条目被拒绝", () => {
    assert.throws(() => encodeScrambleShard([[36]], 0), /动作下标/);
    assert.throws(() => encodeScrambleShard([[]], 0), /动作数量/);
});

test("4x4 打乱池：解析层拒绝零条目分片", () => {
    const empty = encodeScrambleShard([], 0);

    assert.equal(empty.length, POOL_HEADER_SIZE);
    assert.throws(() => parseScrambleShard(empty), /条目为空/);
    assert.throws(() => decodeScrambleShard(empty), /条目为空/);
});

test("4x4 打乱池：块序号超过 uint8 被拒绝", () => {
    assert.throws(() => encodeScrambleShard([[0, 1]], 256), /块序号/);
});

test("4x4 打乱池：零拷贝解析保留原视图并生成条目偏移", () => {
    const entries = [
        [0, 18],
        [5],
    ];
    const encoded = encodeScrambleShard(entries, 3);
    const padded = new Uint8Array(encoded.length + 2);
    padded.set(encoded, 1);
    const view = padded.subarray(1, encoded.length + 1);
    const parsed = parseScrambleShard(view, 3);

    assert.equal(parsed.version, 1);
    assert.equal(parsed.chunkIndex, 3);
    assert.equal(parsed.count, 2);
    assert.equal(parsed.bytes.buffer, view.buffer);
    assert.equal(parsed.bytes.byteOffset, view.byteOffset);
    assert.equal(parsed.bytes.byteLength, view.byteLength);
    assert.deepEqual([...parsed.entryOffsets], [9, 12]);
    assert.deepEqual([...parsed.entryLengths], [2, 1]);
});

test("4x4 打乱池：零拷贝解析继续拒绝块序号、截断、尾字节和非法动作", () => {
    const encoded = encodeScrambleShard([[1, 2, 3]], 0);

    assert.throws(() => parseScrambleShard(encoded, 1), /块序号不匹配/);
    assert.throws(() => parseScrambleShard(encoded.slice(0, -1)), /截断/);

    const withTail = new Uint8Array(encoded.length + 1);
    withTail.set(encoded);
    assert.throws(() => parseScrambleShard(withTail), /多余字节/);

    const badMove = encoded.slice();
    badMove[9] = 36;
    assert.throws(() => parseScrambleShard(badMove), /非法动作下标/);
});
