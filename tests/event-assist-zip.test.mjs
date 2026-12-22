import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
    extractDisplayPdfs,
    extractInterchangeFromZip,
    looksLikeZip,
    readExportBytes,
} from "../src/eventAssistZip.js";
import { parseInterchangeJson } from "../src/eventAssistModel.js";

const SAMPLE = {
    competitionName: "Sample Open 2026",
    version: "TNoodle-WCA-1.3.1",
    generationDate: "Jan  1, 2026 12:00:00 PM",
    wcif: {
        formatVersion: "1.0",
        name: "Sample Open 2026",
        shortName: "Sample 2026",
        events: [
            {
                id: "333",
                rounds: [
                    {
                        id: "333-r1",
                        scrambleSetCount: 1,
                        scrambleSets: [
                            {
                                id: 1,
                                scrambles: ["R U R' U' R' F R2 U' R' U' R U R' F'"],
                                extraScrambles: ["U R U' R'"],
                            },
                        ],
                    },
                ],
            },
        ],
    },
};

const SAMPLE_JSON = `${JSON.stringify(SAMPLE, null, 2)}\n`;

test("识别 ZIP 魔数，JSON 文本不当成 ZIP", () => {
    const zip = buildZip([{ name: "Interchange/Sample.json", data: SAMPLE_JSON }]);
    assert.equal(looksLikeZip(zip), true);
    assert.equal(looksLikeZip(new TextEncoder().encode(SAMPLE_JSON)), false);
});

test("从 TNoodle 风格 ZIP 抽出 Interchange JSON", async () => {
    const zip = buildZip([
        { name: "Printing/readme.txt", data: "ignore" },
        { name: "Interchange/Sample Open 2026.json", data: SAMPLE_JSON, deflate: true },
        { name: "Interchange/Sample Open 2026.jsonp", data: `var SCRAMBLES_JSON = ${JSON.stringify(SAMPLE)};` },
    ]);
    const extracted = await extractInterchangeFromZip(zip);
    assert.equal(extracted.ok, true);
    assert.equal(extracted.entryName, "Interchange/Sample Open 2026.json");
    const parsed = parseInterchangeJson(extracted.text);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.rows.length, 2);
    assert.equal(parsed.pack.isCurrentOfficial, true);
});

test("没有 JSON 时可回退 JSONP", async () => {
    const zip = buildZip([
        { name: "Interchange/Sample.jsonp", data: `var SCRAMBLES_JSON = ${JSON.stringify(SAMPLE)};\n` },
    ]);
    const extracted = await extractInterchangeFromZip(zip);
    assert.equal(extracted.ok, true);
    const parsed = parseInterchangeJson(extracted.text);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.competitionName, "Sample Open 2026");
});

test("电脑展示 PDF 压缩包给出明确错误", async () => {
    const zip = buildZip([
        { name: "Sample - 3x3x3 Cube Round 1.pdf", data: "%PDF-fake" },
    ]);
    const extracted = await extractInterchangeFromZip(zip);
    assert.equal(extracted.ok, false);
    assert.match(extracted.error, /电脑展示 PDF/);
    const pdfs = await extractDisplayPdfs(zip);
    assert.equal(pdfs.length, 1);
    assert.equal(pdfs[0].name, "Sample - 3x3x3 Cube Round 1.pdf");
});

test("缺少 Interchange JSON 时失败", async () => {
    const zip = buildZip([{ name: "notes.txt", data: "hello" }]);
    const extracted = await extractInterchangeFromZip(zip);
    assert.equal(extracted.ok, false);
    assert.match(extracted.error, /没有 Interchange JSON/);
});

test("readExportBytes 对 JSON 原样解码", async () => {
    const result = await readExportBytes(new TextEncoder().encode(SAMPLE_JSON));
    assert.equal(result.ok, true);
    assert.equal(result.source, "json");
    assert.equal(parseInterchangeJson(result.text).ok, true);
});

test("ZipCrypto 加密 ZIP 需要正确密码", async () => {
    const bytes = buildZip(
        [{ name: "Interchange/Sample.json", data: SAMPLE_JSON, deflate: true }],
        { password: "secret-pass" },
    );

    const locked = await extractInterchangeFromZip(bytes);
    assert.equal(locked.ok, false);
    assert.equal(locked.needsPassword, true);

    const wrong = await extractInterchangeFromZip(bytes, { password: "nope" });
    assert.equal(wrong.ok, false);
    assert.equal(wrong.needsPassword, true);

    const unlocked = await extractInterchangeFromZip(bytes, { password: "secret-pass" });
    assert.equal(unlocked.ok, true);
    const parsed = parseInterchangeJson(unlocked.text);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.pack.rows.length, 2);
});

test("能解开 zip -P 生成的 ZipCrypto 包", async () => {
    const zipBin = spawnSync("zip", ["-v"], { encoding: "utf8" });
    if (zipBin.error || zipBin.status !== 0) {
        return;
    }
    const dir = mkdtempSync(join(tmpdir(), "tdtimer-zip-"));
    try {
        const jsonPath = join(dir, "Sample.json");
        const zipPath = join(dir, "export.zip");
        writeFileSync(jsonPath, SAMPLE_JSON);
        const packed = spawnSync("zip", ["-P", "secret-pass", "-j", zipPath, jsonPath], { encoding: "utf8" });
        assert.equal(packed.status, 0, packed.stderr || packed.stdout);
        const bytes = new Uint8Array(readFileSync(zipPath));
        const unlocked = await extractInterchangeFromZip(bytes, { password: "secret-pass" });
        assert.equal(unlocked.ok, true);
        assert.equal(parseInterchangeJson(unlocked.text).ok, true);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

function buildZip(files, options = {}) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    const password = options.password || "";

    for (const file of files) {
        const nameBytes = Buffer.from(file.name, "utf8");
        const raw = Buffer.from(file.data, "utf8");
        const method = file.deflate ? 8 : 0;
        let payload = file.deflate ? deflateRawSync(raw) : raw;
        const crc = crc32(raw);
        let flags = 0x0800;
        if (password) {
            flags |= 0x0001;
            payload = encryptZipCrypto(payload, password, crc);
        }

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(flags, 6);
        local.writeUInt16LE(method, 8);
        local.writeUInt16LE(0, 10);
        local.writeUInt16LE(0, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(payload.length, 18);
        local.writeUInt32LE(raw.length, 22);
        local.writeUInt16LE(nameBytes.length, 26);
        local.writeUInt16LE(0, 28);

        const localFull = Buffer.concat([local, nameBytes, payload]);
        locals.push(localFull);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(flags, 8);
        central.writeUInt16LE(method, 10);
        central.writeUInt16LE(0, 12);
        central.writeUInt16LE(0, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(payload.length, 20);
        central.writeUInt32LE(raw.length, 24);
        central.writeUInt16LE(nameBytes.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE(0, 38);
        central.writeUInt32LE(offset, 42);
        centrals.push(Buffer.concat([central, nameBytes]));
        offset += localFull.length;
    }

    const centralDir = Buffer.concat(centrals);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    return new Uint8Array(Buffer.concat([...locals, centralDir, eocd]));
}

function encryptZipCrypto(payload, password, crc) {
    const keys = { k0: 0x12345678, k1: 0x23456789, k2: 0x34567890 };
    for (const byte of Buffer.from(password, "utf8")) updateKeys(keys, byte);
    const header = Buffer.alloc(12);
    for (let i = 0; i < 11; i += 1) header[i] = i * 17 + 3;
    header[11] = (crc >>> 24) & 0xff;
    const out = Buffer.alloc(12 + payload.length);
    for (let i = 0; i < 12; i += 1) out[i] = encryptByte(keys, header[i]);
    for (let i = 0; i < payload.length; i += 1) out[12 + i] = encryptByte(keys, payload[i]);
    return out;
}

function encryptByte(keys, plain) {
    const temp = (keys.k2 | 2) & 0xffff;
    const encrypted = plain ^ (((temp * (temp ^ 1)) >>> 8) & 0xff);
    updateKeys(keys, plain);
    return encrypted;
}

function updateKeys(keys, byte) {
    keys.k0 = crc32Update(keys.k0, byte);
    keys.k1 = (keys.k1 + (keys.k0 & 0xff)) >>> 0;
    keys.k1 = (Math.imul(keys.k1, 134775813) + 1) >>> 0;
    keys.k2 = crc32Update(keys.k2, (keys.k1 >>> 24) & 0xff);
}

function crc32Update(crc, byte) {
    let value = (crc ^ byte) & 0xff;
    for (let i = 0; i < 8; i += 1) {
        value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    }
    return ((crc >>> 8) ^ value) >>> 0;
}

function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
        crc ^= byte;
        for (let i = 0; i < 8; i += 1) {
            crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}
