// 主题：默认深色，可切回浅色并记住选择；偏好只存本机，不进全量备份。

export const THEME_STORAGE_KEY = "td_theme_v1";
export const DEFAULT_THEME = "dark";

export function normalizeTheme(value) {
    return value === "light" || value === "dark" ? value : null;
}

// 有合法记录就用记录；否则默认深色。仅在读取存储失败时才用系统偏好兜底。
export function resolveTheme(stored, { storageAvailable = true, systemPrefersLight = false } = {}) {
    const saved = normalizeTheme(stored);
    if (saved) return saved;
    if (!storageAvailable && systemPrefersLight) return "light";
    return DEFAULT_THEME;
}

export function readStoredTheme(storage = globalThis.localStorage) {
    try {
        return storage ? storage.getItem(THEME_STORAGE_KEY) : null;
    } catch {
        return null;
    }
}

export function saveTheme(theme, storage = globalThis.localStorage) {
    const next = normalizeTheme(theme);
    if (!next) return false;
    try {
        if (!storage) return false;
        storage.setItem(THEME_STORAGE_KEY, next);
        return true;
    } catch {
        return false;
    }
}

export function currentTheme(root = globalThis.document?.documentElement) {
    return normalizeTheme(root?.dataset?.theme) || DEFAULT_THEME;
}

export function applyTheme(theme, root = globalThis.document?.documentElement) {
    const next = normalizeTheme(theme) || DEFAULT_THEME;
    if (root) {
        root.dataset.theme = next;
        root.style.colorScheme = next;
    }
    return next;
}

export function toggleTheme(root = globalThis.document?.documentElement, storage = globalThis.localStorage) {
    const next = currentTheme(root) === "dark" ? "light" : "dark";
    applyTheme(next, root);
    saveTheme(next, storage);
    return next;
}

export function toggleLabel(theme) {
    return theme === "dark" ? "切换到浅色" : "切换到深色";
}

export function updateToggleLabels(root = globalThis.document) {
    if (!root) return;
    const theme = currentTheme();
    const label = toggleLabel(theme);
    for (const button of root.querySelectorAll("[data-theme-toggle]")) {
        // 带太阳 / 月亮图标的按钮只更新无障碍文案，不用文本覆盖图标。
        if (typeof button.querySelector === "function" && button.querySelector("svg")) {
            button.setAttribute("aria-label", label);
            button.setAttribute("title", label);
        } else {
            button.textContent = label;
        }
        button.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }
}

export function initThemeToggle(root = globalThis.document) {
    if (!root) return;
    for (const button of root.querySelectorAll("[data-theme-toggle]")) {
        if (button.dataset.themeBound === "1") continue;
        button.dataset.themeBound = "1";
        button.addEventListener("click", () => {
            toggleTheme();
            updateToggleLabels(root);
        });
    }
    updateToggleLabels(root);
}

if (typeof document !== "undefined") {
    initThemeToggle();
}
