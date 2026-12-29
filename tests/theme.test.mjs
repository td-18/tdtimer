import test from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_THEME,
    THEME_STORAGE_KEY,
    currentTheme,
    normalizeTheme,
    readStoredTheme,
    resolveTheme,
    saveTheme,
    toggleLabel,
    toggleTheme,
    updateToggleLabels,
} from "../src/theme.js";

function fakeStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return {
        getItem: (key) => (data.has(key) ? data.get(key) : null),
        setItem: (key, value) => data.set(key, String(value)),
        dump: () => Object.fromEntries(data),
    };
}

function fakeRoot() {
    return { dataset: {}, style: {} };
}

test("默认主题是深色，非法值回退默认", () => {
    assert.equal(DEFAULT_THEME, "dark");
    assert.equal(resolveTheme(null), "dark");
    assert.equal(resolveTheme("purple"), "dark");
    assert.equal(resolveTheme("light"), "light");
    assert.equal(resolveTheme("dark"), "dark");
    assert.equal(normalizeTheme("light"), "light");
    assert.equal(normalizeTheme(""), null);
});

test("读取存储失败时才用系统浅色偏好兜底", () => {
    assert.equal(resolveTheme(null, { storageAvailable: false, systemPrefersLight: true }), "light");
    assert.equal(resolveTheme(null, { storageAvailable: false, systemPrefersLight: false }), "dark");
    assert.equal(resolveTheme(null, { storageAvailable: true, systemPrefersLight: true }), "dark");
    assert.equal(resolveTheme("dark", { storageAvailable: false, systemPrefersLight: true }), "dark");
});

test("主题写入 localStorage 固定键，不覆盖其他键", () => {
    const storage = fakeStorage({ other: "keep" });
    assert.equal(saveTheme("light", storage), true);
    assert.equal(storage.dump()[THEME_STORAGE_KEY], "light");
    assert.equal(storage.dump().other, "keep");
    assert.equal(readStoredTheme(storage), "light");
    assert.equal(saveTheme("bad", storage), false);
    assert.equal(readStoredTheme(storage), "light");
});

test("存储抛错时读写不崩并返回兜底", () => {
    const broken = {
        getItem() {
            throw new Error("blocked");
        },
        setItem() {
            throw new Error("blocked");
        },
    };
    assert.equal(readStoredTheme(broken), null);
    assert.equal(saveTheme("light", broken), false);
});

test("切换主题会同步 html 属性、colorScheme 与存储", () => {
    const root = fakeRoot();
    const storage = fakeStorage();
    assert.equal(currentTheme(root), "dark");
    assert.equal(toggleTheme(root, storage), "light");
    assert.equal(root.dataset.theme, "light");
    assert.equal(root.style.colorScheme, "light");
    assert.equal(storage.dump()[THEME_STORAGE_KEY], "light");
    assert.equal(toggleTheme(root, storage), "dark");
    assert.equal(root.dataset.theme, "dark");
    assert.equal(storage.dump()[THEME_STORAGE_KEY], "dark");
});

test("按钮文案指向下一步可切换到的主题", () => {
    assert.equal(toggleLabel("dark"), "切换到浅色");
    assert.equal(toggleLabel("light"), "切换到深色");
});

test("太阳 / 月亮图标按钮只更新无障碍文案，不覆盖图标", () => {
    const attrs = {};
    const iconButton = {
        textContent: "",
        querySelector: (selector) => (selector === "svg" ? {} : null),
        setAttribute: (name, value) => { attrs[name] = value; },
    };
    const root = { querySelectorAll: () => [iconButton] };
    // currentTheme 读取全局 document；这里用假 document 单独验证。
    const previousDocument = globalThis.document;
    globalThis.document = { documentElement: { dataset: { theme: "dark" } } };
    try {
        updateToggleLabels(root);
    } finally {
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
    }
    assert.equal(iconButton.textContent, "");
    assert.equal(attrs["aria-label"], "切换到浅色");
    assert.equal(attrs.title, "切换到浅色");
    assert.equal(attrs["aria-pressed"], "true");
});
