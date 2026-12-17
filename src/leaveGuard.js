// 页面离开守卫：训练 / 比赛进行中拦截「← 退出」与 beforeunload，并供各模式的退出按钮复用。

const guards = new Set();
const clockShifters = new Set();
let shellInstalled = false;
let bypassBeforeUnload = false;

export const DEFAULT_LEAVE_CONFIRM_MESSAGE =
    "进行中的内容还未完成，退出后当前进度将丢失，确定退出吗？";

function nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
}

/** 注册一个「是否有未完成进度」判定；返回取消注册函数。 */
export function registerLeaveGuard(isActive) {
    if (typeof isActive !== "function") {
        throw new TypeError("registerLeaveGuard expects an isActive function");
    }
    const entry = { isActive };
    guards.add(entry);
    return () => {
        guards.delete(entry);
    };
}

/** 注册阻塞确认框耗时补偿回调；取消离开时扣除弹窗耗时，避免计时或观察前进。 */
export function registerLeaveClockShift(shift) {
    if (typeof shift !== "function") {
        throw new TypeError("registerLeaveClockShift expects a shift function");
    }
    const entry = { shift };
    clockShifters.add(entry);
    return () => {
        clockShifters.delete(entry);
    };
}

export function isLeaveGuardActive() {
    for (const entry of guards) {
        if (entry.isActive()) return true;
    }
    return false;
}

function runLeaveConfirm(message) {
    const startedAt = nowMs();
    const confirmed = window.confirm(message);
    if (!confirmed) {
        const pausedMs = Math.max(0, nowMs() - startedAt);
        if (pausedMs > 0) {
            for (const entry of clockShifters) {
                entry.shift(pausedMs);
            }
        }
    }
    return confirmed;
}

/** 有活跃守卫时弹出确认；返回 true 表示可以离开。 */
export function confirmLeaveIfNeeded(message = DEFAULT_LEAVE_CONFIRM_MESSAGE) {
    if (!isLeaveGuardActive()) return true;
    return runLeaveConfirm(message);
}

/** 仅在给定判定为进行中时确认；供各模式自己的退出按钮使用。 */
export function confirmLeaveWhen(isActive, message = DEFAULT_LEAVE_CONFIRM_MESSAGE) {
    if (typeof isActive === "function" ? !isActive() : !isActive) return true;
    return runLeaveConfirm(message);
}

/** 每个页面装一次：拦截顶栏退出链接，并在关闭标签页时提示。 */
export function installLeaveShell(options = {}) {
    if (shellInstalled || typeof document === "undefined") return;
    shellInstalled = true;
    const message = options.message || DEFAULT_LEAVE_CONFIRM_MESSAGE;
    document.querySelector(".module-exit")?.addEventListener("click", (event) => {
        if (event.defaultPrevented || (event.button !== undefined && event.button !== 0) ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        if (!isLeaveGuardActive()) return;
        if (!confirmLeaveIfNeeded(message)) {
            event.preventDefault();
            return;
        }
        bypassBeforeUnload = true;
    });
    window.addEventListener("beforeunload", (event) => {
        if (bypassBeforeUnload) {
            bypassBeforeUnload = false;
            return;
        }
        if (!isLeaveGuardActive()) return;
        event.preventDefault();
        event.returnValue = "";
    });
}

/** 测试用：清空守卫并允许重新安装 shell。 */
export function resetLeaveGuardsForTests() {
    guards.clear();
    clockShifters.clear();
    shellInstalled = false;
    bypassBeforeUnload = false;
}
