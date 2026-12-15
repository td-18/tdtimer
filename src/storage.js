// 默认读取失败返回空数组；成绩写入前须区分读取失败与空历史。
export const safeLS = {
    get(key, fallback = []) {
        try {
            const raw = localStorage.getItem(key);
            if (raw === null) return [];
            const v = JSON.parse(raw);
            return Array.isArray(v) ? v : fallback;
        } catch (e) {
            return fallback;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) { return false; }
    },
    // 保留原来的数组 key。以首次读取的原文校验冲突，写入中断时尽力恢复已写项。
    snapshot(keys) {
        const before = new Map();
        const values = {};
        try {
            for (const key of keys) {
                const raw = localStorage.getItem(key);
                before.set(key, raw);
                values[key] = raw === null ? [] : JSON.parse(raw);
                if (!Array.isArray(values[key])) return null;
            }
        } catch { return null; }
        return { values, save(entries) {
            const written = [];
            try {
                const changes = Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]);
                for (const [key, raw] of changes) {
                    if (localStorage.getItem(key) !== before.get(key)) throw Error("历史已有变化");
                    if (raw === before.get(key)) continue;
                    localStorage.setItem(key, raw);
                    written.push([key, raw]);
                }
                for (const [key, raw] of written) before.set(key, raw);
                return true;
            } catch {
                for (const [key, raw] of written.reverse()) {
                    try {
                        if (localStorage.getItem(key) !== raw) continue;
                        const old = before.get(key);
                        if (old === null) localStorage.removeItem(key);
                        else localStorage.setItem(key, old);
                    } catch { /* 仍返回失败，让用户保留页面 */ }
                }
                return false;
            }
        } };
    },
    remove(key) {
        try {
            localStorage.removeItem(key);
            return true;
        } catch (e) { return false; }
    },
};

export function saveWithRetry(label, save) {
    let button;
    return function retry() {
        if (save()) {
            button?.remove();
            button = null;
        } else if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.style.cssText = "position:fixed;bottom:12px;left:5%;width:90%;z-index:9999";
            button.textContent = `${label}未保存。请保留本页，检查存储或其他标签页后点击重试`;
            button.onclick = retry;
            document.body.append(button);
        }
    };
}
