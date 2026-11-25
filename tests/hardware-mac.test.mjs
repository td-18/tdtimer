import test from "node:test";
import assert from "node:assert/strict";
import { clearMacCache, getCachedMac, macToSalt, normalizeMac, saveMac } from "../src/hardware/mac.js";

test("MAC 归一化：接受常见分隔符和大写 / 小写", () => {
    assert.equal(normalizeMac("aabbccddeeff"), "AA:BB:CC:DD:EE:FF");
    assert.equal(normalizeMac("aa-bb-cc-dd-ee-ff"), "AA:BB:CC:DD:EE:FF");
    assert.equal(normalizeMac(" AA:BB:CC:DD:EE:FF "), "AA:BB:CC:DD:EE:FF");
    assert.equal(normalizeMac("AA:BB:CC:DD:EE"), null);
    assert.equal(normalizeMac("ZZ:BB:CC:DD:EE:FF"), null);
    assert.equal(normalizeMac(null), null);
});

test("MAC 转盐：倒序 6 字节", () => {
    assert.deepEqual(Array.from(macToSalt("11:22:33:44:55:66")), [0x66, 0x55, 0x44, 0x33, 0x22, 0x11]);
    assert.equal(macToSalt("bad"), null);
});

test("MAC 缓存：无 localStorage 时静默降级", () => {
    clearMacCache();
    assert.equal(getCachedMac("GAN-TEST"), "");
    assert.equal(saveMac("GAN-TEST", "aabbccddeeff"), "AA:BB:CC:DD:EE:FF");
    assert.equal(saveMac("GAN-TEST", "broken"), "");
});
