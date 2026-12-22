// 赛事辅助：从 TNoodle 导出 ZIP 取出 Interchange JSON。
// 复用检索关键词：zip / interchange / event-assist / tnoodle → 命中赛事辅助能力，
// 现有模块只解析 JSON，没有 ZIP 读取，故在本能力下新增本文件。
// 外层 ZIP 无密码或使用 TNoodle 的 ZipCrypto；不解析 PDF，也不打开嵌套的展示用 ZIP。

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const ZIP64_SENTINEL = 0xffffffff;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;
const METHOD_AES = 99;
const FLAG_ENCRYPTED = 0x0001;
const FLAG_DATA_DESCRIPTOR = 0x0008;
const FLAG_UTF8 = 0x0800;

const CRC_TABLE = makeCrcTable();

/**
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
export function looksLikeZip(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 4) return false;
    return bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
}

/**
 * 从导出字节中取出 Interchange 文本。JSON 原样解码；ZIP 则抽取其中的 JSON / JSONP。
 * @param {Uint8Array} bytes
 * @param {{ password?: string }} [options]
 * @returns {Promise<
 *   | { ok: true, text: string, source: "json" | "zip", entryName?: string }
 *   | { ok: false, error: string, needsPassword?: boolean }
 * >}
 */
export async function readExportBytes(bytes, options = {}) {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
        return { ok: false, error: "内容为空" };
    }
    if (!looksLikeZip(bytes)) {
        return { ok: true, text: decodeUtf8(bytes), source: "json" };
    }
    return extractInterchangeFromZip(bytes, options);
}

/**
 * @param {Uint8Array} bytes
 * @param {{ password?: string }} [options]
 */
export async function extractInterchangeFromZip(bytes, options = {}) {
    let entries;
    try {
        entries = listZipEntries(bytes);
    } catch (error) {
        return { ok: false, error: error.message || "无法读取 ZIP" };
    }

    if (entries.length === 0) {
        return { ok: false, error: "ZIP 是空的" };
    }

    if (isComputerDisplayZip(entries)) {
        return {
            ok: false,
            error: "这是电脑展示 PDF 压缩包。请打开完整的 TNoodle 导出 ZIP，或其中的 Interchange JSON。",
        };
    }

    const password = typeof options.password === "string" ? options.password : "";
    const encrypted = entries.some((entry) => entry.encrypted);
    if (encrypted && !password) {
        return { ok: false, error: "这个 ZIP 有密码，请输入 TNoodle 导出时设置的密码。", needsPassword: true };
    }

    const jsonEntries = rankInterchangeCandidates(entries, ".json");
    const jsonpEntries = rankInterchangeCandidates(entries, ".jsonp");
    const candidates = jsonEntries.length ? jsonEntries : jsonpEntries;
    if (candidates.length === 0) {
        return { ok: false, error: "ZIP 里没有 Interchange JSON。请打开 TNoodle 导出包，或单独选择其中的 JSON。" };
    }

    let lastError = "ZIP 里的 JSON 无法读取";
    for (const entry of candidates) {
        try {
            const raw = await readZipEntry(bytes, entry, password);
            const text = unwrapJsonp(decodeUtf8(raw));
            if (text.trim()) {
                return { ok: true, text, source: "zip", entryName: entry.name };
            }
        } catch (error) {
            lastError = error.message || lastError;
            if (encrypted || (error && error.needsPassword)) {
                return { ok: false, error: lastError || "ZIP 密码不正确", needsPassword: true };
            }
        }
    }
    if (encrypted) {
        return { ok: false, error: lastError || "ZIP 密码不正确", needsPassword: true };
    }
    return { ok: false, error: lastError };
}

/**
 * 列出 ZIP 内文件名，供电脑展示 PDF 使用。
 * @param {Uint8Array} bytes
 */
export function listZipFileNames(bytes) {
    return listZipEntries(bytes).filter((entry) => !entry.directory).map((entry) => entry.name);
}

/**
 * 读取 ZIP 中的单个文件。
 * @param {Uint8Array} bytes
 * @param {string} name
 * @param {string} [password]
 */
export async function readZipFile(bytes, name, password = "") {
    const entries = listZipEntries(bytes);
    const entry = entries.find((item) => item.name === name);
    if (!entry) throw new Error(`ZIP 里没有 ${name}`);
    return readZipEntry(bytes, entry, password);
}

/**
 * 从 TNoodle 导出包或电脑展示 ZIP 中取出 PDF 列表。
 * @param {Uint8Array} bytes
 * @param {string} [password]
 */
export async function extractDisplayPdfs(bytes, password = "") {
    const names = listZipFileNames(bytes);
    const direct = names.filter((name) => /\.pdf$/i.test(name));
    if (direct.length && names.every((name) => /\.pdf$/i.test(name))) {
        const files = [];
        for (const name of direct) {
            files.push({ name, bytes: await readZipFile(bytes, name, password) });
        }
        return files;
    }
    const nestedName = names.find((name) => /Computer Display PDFs\.zip$/i.test(name));
    if (!nestedName) return [];
    const nested = await readZipFile(bytes, nestedName, password);
    const nestedNames = listZipFileNames(nested).filter((name) => /\.pdf$/i.test(name));
    const files = [];
    for (const name of nestedNames) {
        files.push({ name, bytes: await readZipFile(nested, name, "") });
    }
    return files;
}

function listZipEntries(bytes) {
    const eocd = findEocd(bytes);
    if (eocd.disk !== 0 || eocd.cdDisk !== 0) {
        throw new Error("暂不支持分卷 ZIP");
    }
    if (eocd.entryCount === 0xffff || eocd.cdOffset === ZIP64_SENTINEL || eocd.cdSize === ZIP64_SENTINEL) {
        throw new Error("暂不支持 ZIP64");
    }
    if (eocd.cdOffset + eocd.cdSize > bytes.length) {
        throw new Error("ZIP 目录损坏");
    }

    const entries = [];
    let offset = eocd.cdOffset;
    for (let index = 0; index < eocd.entryCount; index += 1) {
        if (offset + 46 > bytes.length || readU32(bytes, offset) !== CENTRAL_SIG) {
            throw new Error("ZIP 目录损坏");
        }
        const flags = readU16(bytes, offset + 8);
        const method = readU16(bytes, offset + 10);
        const time = readU16(bytes, offset + 12);
        const crc = readU32(bytes, offset + 16);
        const compressedSize = readU32(bytes, offset + 20);
        const uncompressedSize = readU32(bytes, offset + 24);
        const nameLen = readU16(bytes, offset + 28);
        const extraLen = readU16(bytes, offset + 30);
        const commentLen = readU16(bytes, offset + 32);
        const localOffset = readU32(bytes, offset + 42);
        const nameStart = offset + 46;
        const nameEnd = nameStart + nameLen;
        if (nameEnd + extraLen + commentLen > bytes.length) {
            throw new Error("ZIP 目录损坏");
        }
        if (compressedSize === ZIP64_SENTINEL || uncompressedSize === ZIP64_SENTINEL || localOffset === ZIP64_SENTINEL) {
            throw new Error("暂不支持 ZIP64");
        }
        const nameBytes = bytes.subarray(nameStart, nameEnd);
        const name = decodeFileName(nameBytes, flags);
        entries.push({
            name,
            flags,
            method,
            time,
            crc,
            compressedSize,
            uncompressedSize,
            localOffset,
            encrypted: (flags & FLAG_ENCRYPTED) !== 0,
            directory: name.endsWith("/"),
        });
        offset = nameEnd + extraLen + commentLen;
    }
    return entries;
}

async function readZipEntry(bytes, entry, password) {
    if (entry.method === METHOD_AES) {
        throw new Error("暂不支持 AES 加密的 ZIP");
    }
    if (entry.localOffset + 30 > bytes.length || readU32(bytes, entry.localOffset) !== LOCAL_SIG) {
        throw new Error(`ZIP 条目损坏：${entry.name}`);
    }
    const nameLen = readU16(bytes, entry.localOffset + 26);
    const extraLen = readU16(bytes, entry.localOffset + 28);
    const dataStart = entry.localOffset + 30 + nameLen + extraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > bytes.length) {
        throw new Error(`ZIP 条目损坏：${entry.name}`);
    }

    let payload = bytes.subarray(dataStart, dataEnd);
    if (entry.encrypted) {
        payload = decryptZipCrypto(payload, password, entry);
    }

    let raw;
    if (entry.method === METHOD_STORE) {
        raw = payload;
    } else if (entry.method === METHOD_DEFLATE) {
        raw = await inflateRaw(payload);
    } else {
        throw new Error(`不支持的 ZIP 压缩方式：${entry.method}`);
    }

    if (entry.uncompressedSize && raw.length !== entry.uncompressedSize) {
        throw new Error(`ZIP 解压长度不符：${entry.name}`);
    }
    if (crc32(raw) !== entry.crc) {
        const error = new Error(entry.encrypted ? "ZIP 密码不正确" : `ZIP 校验失败：${entry.name}`);
        if (entry.encrypted) error.needsPassword = true;
        throw error;
    }
    return raw;
}

function decryptZipCrypto(payload, password, entry) {
    if (!password) {
        const error = new Error("这个 ZIP 有密码，请输入 TNoodle 导出时设置的密码。");
        error.needsPassword = true;
        throw error;
    }
    if (payload.length < 12) {
        throw new Error("加密 ZIP 条目损坏");
    }
    const keys = initZipCryptoKeys(password);
    const header = new Uint8Array(12);
    for (let i = 0; i < 12; i += 1) {
        header[i] = decryptZipCryptoByte(keys, payload[i]);
    }
    const check = (entry.flags & FLAG_DATA_DESCRIPTOR) !== 0
        ? (entry.time >>> 8) & 0xff
        : (entry.crc >>> 24) & 0xff;
    if (header[11] !== check) {
        const error = new Error("ZIP 密码不正确");
        error.needsPassword = true;
        throw error;
    }
    const out = new Uint8Array(payload.length - 12);
    for (let i = 12; i < payload.length; i += 1) {
        out[i - 12] = decryptZipCryptoByte(keys, payload[i]);
    }
    return out;
}

function initZipCryptoKeys(password) {
    const keys = { k0: 0x12345678, k1: 0x23456789, k2: 0x34567890 };
    const bytes = encodePassword(password);
    for (const byte of bytes) updateZipCryptoKeys(keys, byte);
    return keys;
}

function decryptZipCryptoByte(keys, encrypted) {
    const temp = (keys.k2 | 2) & 0xffff;
    const plain = encrypted ^ (((temp * (temp ^ 1)) >>> 8) & 0xff);
    updateZipCryptoKeys(keys, plain);
    return plain;
}

function updateZipCryptoKeys(keys, byte) {
    keys.k0 = crc32Update(keys.k0, byte);
    keys.k1 = (keys.k1 + (keys.k0 & 0xff)) >>> 0;
    keys.k1 = (Math.imul(keys.k1, 134775813) + 1) >>> 0;
    keys.k2 = crc32Update(keys.k2, (keys.k1 >>> 24) & 0xff);
}

function encodePassword(password) {
    return new TextEncoder().encode(String(password));
}

async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== "function") {
        throw new Error("当前环境无法解压 ZIP");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
}

function rankInterchangeCandidates(entries, extension) {
    const matched = entries.filter((entry) => {
        if (entry.directory) return false;
        const lower = entry.name.replace(/\\/g, "/").toLowerCase();
        if (extension === ".json") {
            return lower.endsWith(".json") && !lower.endsWith(".jsonp");
        }
        return lower.endsWith(extension);
    });
    matched.sort((left, right) => candidateScore(right.name) - candidateScore(left.name));
    return matched;
}

function candidateScore(name) {
    const normalized = name.replace(/\\/g, "/");
    if (/(^|\/)Interchange\/[^/]+\.jsonp?$/i.test(normalized)) return 3;
    if (/(^|\/)Interchange\//i.test(normalized)) return 2;
    return 1;
}

function isComputerDisplayZip(entries) {
    const files = entries.filter((entry) => !entry.directory);
    if (files.length === 0) return false;
    const hasJson = files.some((entry) => /\.jsonp?$/i.test(entry.name));
    if (hasJson) return false;
    return files.every((entry) => /\.pdf$/i.test(entry.name));
}

function unwrapJsonp(text) {
    const trimmed = String(text || "").trim();
    const match = trimmed.match(/^(?:var\s+)?SCRAMBLES_JSON\s*=\s*([\s\S]*?);?\s*$/);
    return match ? match[1].trim() : trimmed;
}

function findEocd(bytes) {
    const min = Math.max(0, bytes.length - 22 - 65535);
    for (let offset = bytes.length - 22; offset >= min; offset -= 1) {
        if (readU32(bytes, offset) !== EOCD_SIG) continue;
        const commentLen = readU16(bytes, offset + 20);
        if (offset + 22 + commentLen !== bytes.length) continue;
        return {
            disk: readU16(bytes, offset + 4),
            cdDisk: readU16(bytes, offset + 6),
            entryCount: readU16(bytes, offset + 10),
            cdSize: readU32(bytes, offset + 12),
            cdOffset: readU32(bytes, offset + 16),
        };
    }
    throw new Error("不是有效的 ZIP 文件");
}

function decodeFileName(bytes, flags) {
    if ((flags & FLAG_UTF8) !== 0) return decodeUtf8(bytes);
    const utf8 = decodeUtf8(bytes);
    if (!utf8.includes("\uFFFD")) return utf8;
    return Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
}

function decodeUtf8(bytes) {
    return new TextDecoder("utf-8").decode(bytes);
}

function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crc32Update(crc, byte);
    return (crc ^ 0xffffffff) >>> 0;
}

function crc32Update(crc, byte) {
    return (CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)) >>> 0;
}

function makeCrcTable() {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
        let value = i;
        for (let bit = 0; bit < 8; bit += 1) {
            value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
        }
        table[i] = value >>> 0;
    }
    return table;
}

function readU16(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32(bytes, offset) {
    return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}
