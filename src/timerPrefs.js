// 计时偏好：观察开关、隐藏计时数字、提示音。safeLS 只承载数组。
import { safeLS } from "./storage.js";

export const TIMER_PREFS_KEY = "td_timer_prefs_v1";

const DEFAULTS = Object.freeze({
    observe: false,
    hideRunningTime: false,
    sound: false,
});

export function normalizeTimerPrefs(value) {
    const row = value && typeof value === "object" ? value : {};
    return {
        observe: !!row.observe,
        hideRunningTime: !!row.hideRunningTime,
        sound: !!row.sound,
    };
}

export function loadTimerPrefs() {
    const list = safeLS.get(TIMER_PREFS_KEY, []);
    return normalizeTimerPrefs(Array.isArray(list) ? list[0] : null);
}

export function saveTimerPrefs(patch) {
    const next = normalizeTimerPrefs({ ...loadTimerPrefs(), ...patch });
    return safeLS.set(TIMER_PREFS_KEY, [next]) ? next : null;
}

export function defaultTimerPrefs() {
    return { ...DEFAULTS };
}
