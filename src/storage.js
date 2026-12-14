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
    remove(key) {
        try {
            localStorage.removeItem(key);
            return true;
        } catch (e) { return false; }
    },
};
