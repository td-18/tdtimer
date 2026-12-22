// 页面离开守卫：训练 / 比赛进行中拦截「← 退出」与 beforeunload，并供各模式的退出按钮复用。

const guards = new Set();
let shellInstalled = false;
let unloadBypass = false;

export const DEFAULT_LEAVE_CONFIRM_MESSAGE =
    "进行中的内容还未完成，退出后当前进度将丢失，确定退出吗？";

/** 注册一个「是否有未完成进度」判定；可选 onConfirmStart 在弹窗前暂停计时并返回恢复函数。 */
export function registerLeaveGuard(isActive, options = {}) {
    if (typeof isActive !== "function") {
        throw new TypeError("registerLeaveGuard expects an isActive function");
    }
    const entry = {
        isActive,
        onConfirmStart: typeof options.onConfirmStart === "function"
            ? options.onConfirmStart
            : null,
    };
    guards.add(entry);
    return () => {
        guards.delete(entry);
    };
}

export function isLeaveGuardActive() {
    for (const entry of guards) {
        if (entry.isActive()) return true;
    }
    return false;
}

function armUnloadBypass() {
    unloadBypass = true;
}

function clearUnloadBypass() {
    unloadBypass = false;
}

function consumeUnloadBypass() {
    if (!unloadBypass) return false;
    unloadBypass = false;
    return true;
}

function collectResumes(predicate) {
    const resumes = [];
    for (const entry of guards) {
        if (!entry.isActive()) continue;
        if (predicate && !predicate(entry)) continue;
        if (!entry.onConfirmStart) continue;
        const resume = entry.onConfirmStart();
        if (typeof resume === "function") resumes.push(resume);
    }
    return () => {
        for (const resume of resumes) resume();
    };
}

function askConfirm(message, resumeAll) {
    const ok = window.confirm(message);
    if (!ok) resumeAll();
    return ok;
}

/** 有活跃守卫时弹出确认；返回 true 表示可以离开。 */
export function confirmLeaveIfNeeded(message = DEFAULT_LEAVE_CONFIRM_MESSAGE) {
    if (!isLeaveGuardActive()) return true;
    return askConfirm(message, collectResumes());
}

/**
 * 仅在给定判定为进行中时确认；供各模式自己的退出按钮使用。
 * options.onConfirmStart：弹窗前暂停，取消时恢复。
 */
export function confirmLeaveWhen(isActive, message = DEFAULT_LEAVE_CONFIRM_MESSAGE, options = {}) {
    const active = typeof isActive === "function" ? isActive() : Boolean(isActive);
    if (!active) return true;
    const localResume = typeof options.onConfirmStart === "function"
        ? options.onConfirmStart()
        : null;
    const resumeAll = () => {
        if (typeof localResume === "function") localResume();
    };
    return askConfirm(message, resumeAll);
}

/** 每个页面装一次：拦截顶栏退出链接，并在关闭标签页时提示。 */
export function installLeaveShell(options = {}) {
    if (shellInstalled || typeof document === "undefined") return;
    shellInstalled = true;
    const message = options.message || DEFAULT_LEAVE_CONFIRM_MESSAGE;
    document.querySelector(".module-exit")?.addEventListener("click", (event) => {
        const active = isLeaveGuardActive();
        if (!confirmLeaveIfNeeded(message)) {
            clearUnloadBypass();
            event.preventDefault();
            return;
        }
        if (active) armUnloadBypass();
    });
    window.addEventListener("beforeunload", (event) => {
        // 顶栏退出已确认后放行本次导航，避免二次弹窗。
        if (consumeUnloadBypass()) return;
        if (!isLeaveGuardActive()) return;
        event.preventDefault();
        event.returnValue = "";
    });
}

/** 测试用：清空守卫并允许重新安装 shell。 */
export function resetLeaveGuardsForTests() {
    guards.clear();
    shellInstalled = false;
    unloadBypass = false;
}
