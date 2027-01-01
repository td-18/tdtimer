// 全站离线与 cubing.js CDN 失败提示条。
// 浏览器离线或 cubing.js CDN 加载失败时在页顶显示同一条提示，恢复联网后自动隐藏。

export const OFFLINE_NOTICE_TEXT =
    "当前离线：3D 演示、盲拧类项目打乱（cubing.js CDN）不可用，其余功能正常";

const NOTICE_ID = "tdOfflineNotice";

let cdnFailed = false;
let initialized = false;
let currentEnv = null;

function defaultEnv() {
    return {
        win: typeof window !== "undefined" ? window : null,
        doc: typeof document !== "undefined" ? document : null,
        nav: typeof navigator !== "undefined" ? navigator : null,
    };
}

function getEnv(env) {
    return env || currentEnv || defaultEnv();
}

function isBrowserOffline(nav) {
    return !!(nav && nav.onLine === false);
}

function ensureBanner(doc) {
    if (!doc) return null;
    let el = doc.getElementById(NOTICE_ID);
    if (el) return el;
    if (!doc.body) return null;

    el = doc.createElement("div");
    el.id = NOTICE_ID;
    el.className = "offline-notice";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.textContent = OFFLINE_NOTICE_TEXT;
    el.hidden = true;

    const header = typeof doc.querySelector === "function" ? doc.querySelector("header.app-header") : null;
    if (header && header.parentNode) {
        header.parentNode.insertBefore(el, header.nextSibling);
    } else if (doc.body.firstChild) {
        doc.body.insertBefore(el, doc.body.firstChild);
    } else {
        doc.body.appendChild(el);
    }
    return el;
}

function syncBanner(env) {
    const resolved = getEnv(env);
    const shouldShow = isBrowserOffline(resolved.nav) || cdnFailed;
    const doc = resolved.doc;
    if (!doc) return shouldShow;
    if (!shouldShow) {
        const existing = doc.getElementById(NOTICE_ID);
        if (existing) existing.hidden = true;
        return false;
    }
    const banner = ensureBanner(doc);
    if (banner) {
        banner.textContent = OFFLINE_NOTICE_TEXT;
        banner.hidden = false;
    }
    return true;
}

export function notifyCdnFailed(env) {
    cdnFailed = true;
    return syncBanner(env);
}

export function isOfflineNoticeVisible(env) {
    const resolved = getEnv(env);
    if (!resolved.doc) return isBrowserOffline(resolved.nav) || cdnFailed;
    const el = resolved.doc.getElementById(NOTICE_ID);
    return !!(el && !el.hidden);
}

export function resetOfflineNoticeForTests() {
    cdnFailed = false;
    initialized = false;
    currentEnv = null;
}

export function initOfflineNotice(env) {
    const resolved = env || defaultEnv();
    currentEnv = resolved;
    if (!initialized && resolved.win && typeof resolved.win.addEventListener === "function") {
        initialized = true;
        resolved.win.addEventListener("offline", () => {
            syncBanner(currentEnv);
        });
        resolved.win.addEventListener("online", () => {
            cdnFailed = false;
            syncBanner(currentEnv);
        });
    }
    syncBanner(resolved);
    return {
        sync: () => syncBanner(currentEnv),
        notifyCdnFailed: () => notifyCdnFailed(currentEnv),
    };
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
    initOfflineNotice();
}
