// 设备 MAC 处理
//
// Web Bluetooth 不暴露适配器 MAC，而 GAN Gen2-4 的密钥需要 MAC 参与派生。
// M1 只做手输（照魔方卡片 / 官方 App 里的地址），并缓存到 localStorage，
// 下次连接同一设备名时自动带出；广播包反推留到 M2。

const MAC_CACHE_KEY = "td_hw_mac_v1";

// 统一成 "AA:BB:CC:DD:EE:FF"；无法识别时返回 null
export function normalizeMac(input) {
    if (typeof input !== "string") return null;
    const hex = input.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
    if (hex.length !== 12) return null;
    return hex.match(/.{2}/g).join(":");
}

// GAN 用倒序 MAC 作为盐，返回 6 字节
export function macToSalt(mac) {
    const normalized = normalizeMac(mac);
    if (!normalized) return null;
    return new Uint8Array(normalized.split(":").map((part) => parseInt(part, 16)).reverse());
}

function emptyCache() {
    return { last: "", byName: {} };
}

function readCache() {
    try {
        const raw = localStorage.getItem(MAC_CACHE_KEY);
        if (!raw) return emptyCache();
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyCache();
        const byName = parsed.byName && typeof parsed.byName === "object" && !Array.isArray(parsed.byName)
            ? parsed.byName
            : {};
        return { last: typeof parsed.last === "string" ? parsed.last : "", byName };
    } catch (e) {
        return emptyCache();
    }
}

function writeCache(cache) {
    try {
        localStorage.setItem(MAC_CACHE_KEY, JSON.stringify(cache));
    } catch (e) {}
}

// 设备名优先，其次用上一次成功连接的地址
export function getCachedMac(deviceName) {
    const cache = readCache();
    if (deviceName && cache.byName[deviceName]) return cache.byName[deviceName];
    return cache.last || "";
}

export function saveMac(deviceName, mac) {
    const normalized = normalizeMac(mac);
    if (!normalized) return "";
    const cache = readCache();
    cache.last = normalized;
    if (deviceName) cache.byName[deviceName] = normalized;
    writeCache(cache);
    return normalized;
}

export function clearMacCache() {
    try {
        localStorage.removeItem(MAC_CACHE_KEY);
    } catch (e) {}
}
