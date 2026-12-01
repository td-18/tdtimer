import test from "node:test";
import assert from "node:assert/strict";
import {
    GAN_GEN2_SERVICE,
    GAN_GEN4_SERVICE,
    SOLVED_FACELETS,
    createEncrypter,
} from "../src/hardware/protocols/gan.js";
import {
    GAN_TIMER_SERVICE,
    GAN_TIMER_STATE,
    crc16ccitt,
} from "../src/hardware/protocols/gan-timer.js";
import { bytesToHex, hexToBytes, replayFixture } from "../src/hardware/replay.js";

const MAC = "AA:BB:CC:DD:EE:FF";

function bitsToBytes(setter, length = 16) {
    const bits = new Uint8Array(length * 8);
    setter({
        set(start, value, width) {
            for (let i = 0; i < width; i++) bits[start + i] = (value >> (width - 1 - i)) & 1;
        },
    });
    const out = new Uint8Array(length);
    for (let i = 0; i < out.length; i++) {
        let byte = 0;
        for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i * 8 + j];
        out[i] = byte;
    }
    return out;
}

function timerFrame(payload) {
    const bytes = Uint8Array.from([0xfe, 0x00, 0x00, ...payload]);
    const crc = crc16ccitt(bytes, 2, bytes.length);
    return Uint8Array.from([...bytes, crc & 0xff, crc >> 8]);
}

test("回放：Gen4 加密电量帧走同一套解密与驱动", () => {
    const plain = new Uint8Array(16);
    plain[0] = 0xef;
    plain[1] = 0x01;
    plain[2] = 55;
    const wire = createEncrypter(MAC).encrypt(plain);
    const fixture = {
        schemaVersion: 1,
        device: { name: "GAN12uiM", services: [GAN_GEN4_SERVICE] },
        mac: MAC,
        frames: [{ dir: "rx", t: 10, hex: bytesToHex(wire) }],
    };
    const result = replayFixture(fixture);
    assert.equal(result.profile.id, "gan-4");
    assert.equal(result.mac, MAC);
    assert.deepEqual(result.errors, []);
    assert.equal(result.events.length, 1);
    assert.deepEqual(result.events[0], { type: "battery", batteryLevel: 55 });
});

test("回放：Gen2 已解密帧不需要 MAC", () => {
    const frame = new Uint8Array(20);
    frame[0] = 0x90; // 高 4 位 eventType = 0x09 电量
    frame[1] = 48;
    const result = replayFixture({
        schemaVersion: 1,
        device: { services: [GAN_GEN2_SERVICE] },
        frames: [{ dir: "rx", t: 0, hex: bytesToHex(frame), plain: true }],
    });
    assert.equal(result.profile.id, "gan-2");
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.events, [{ type: "battery", batteryLevel: 48 }]);
});

test("回放：计时器帧走 profile.parseFrame", () => {
    const result = replayFixture({
        schemaVersion: 1,
        device: { services: [GAN_TIMER_SERVICE] },
        frames: [{ dir: "rx", t: 0, hex: bytesToHex(timerFrame([GAN_TIMER_STATE.HANDS_ON])) }],
    });
    assert.equal(result.profile.id, "gan-timer");
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].type, "timer");
    assert.equal(result.events[0].state, GAN_TIMER_STATE.HANDS_ON);
});

test("回放：Gen4 面片帧解出已复原状态", () => {
    const frame = bitsToBytes((writer) => {
        writer.set(0, 0xed, 8);
        writer.set(8, 0x0b, 8);
        writer.set(16, 0, 16);
        for (let i = 0; i < 7; i++) writer.set(32 + i * 3, i, 3);
        for (let i = 0; i < 7; i++) writer.set(53 + i * 2, 0, 2);
        for (let i = 0; i < 11; i++) writer.set(69 + i * 4, i, 4);
        for (let i = 0; i < 11; i++) writer.set(113 + i, 0, 1);
    });
    const result = replayFixture({
        schemaVersion: 1,
        device: { services: [GAN_GEN4_SERVICE] },
        frames: [{ dir: "rx", hex: bytesToHex(frame), plain: true }],
    });
    assert.deepEqual(result.errors, []);
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].type, "facelets");
    assert.equal(result.events[0].facelets, SOLVED_FACELETS);
    assert.equal(result.events[0].solved, true);
});

test("回放：未知服务与非法帧给出可读错误", () => {
    const unknown = replayFixture({
        device: { services: ["0000180a-0000-1000-8000-00805f9b34fb"] },
        frames: [],
    });
    assert.equal(unknown.profile, null);
    assert.equal(unknown.errors.length, 1);

    assert.throws(() => hexToBytes("ABC"), /偶数/);
    assert.deepEqual(Array.from(hexToBytes("0a 0B")), [0x0a, 0x0b]);
});
