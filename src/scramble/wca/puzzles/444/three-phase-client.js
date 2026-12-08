// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 三子阶段求解器的 provider 侧客户端。
//
// 从现有打乱 worker 内嵌套创建一个 classic worker，负责建表和出乱。
// 调用方可注入 WorkerCtor / workerUrl，方便测试；浏览器里默认用
// 全局 Worker 和同目录的 three-phase-worker.js。

const DEFAULT_INIT_TIMEOUT_MS = 15000;
const DEFAULT_GENERATE_TIMEOUT_MS = 10000;

export function createThreePhaseClient(options = {}) {
    const WorkerCtor = options.WorkerCtor || globalThis.Worker;
    const workerUrl = options.workerUrl || new URL("./three-phase-worker.js", import.meta.url);
    const initTimeoutMs = Number.isFinite(options.initTimeoutMs)
        ? options.initTimeoutMs
        : DEFAULT_INIT_TIMEOUT_MS;
    const generateTimeoutMs = Number.isFinite(options.generateTimeoutMs)
        ? options.generateTimeoutMs
        : DEFAULT_GENERATE_TIMEOUT_MS;
    const label = options.label || "4x4 三子阶段";

    let worker = null;
    let seq = 0;
    let pending = new Map();
    let readyPromise = null;
    let ready = false;
    let failed = false;
    let initMs = 0;

    function abort(error) {
        if (failed) return;
        failed = true;
        ready = false;
        for (const item of pending.values()) {
            clearTimeout(item.timer);
            item.reject(error);
        }
        pending.clear();
        if (worker) {
            worker.terminate();
            worker = null;
        }
    }

    function handleMessage(event) {
        const message = event && event.data ? event.data : {};
        if (message.type === "error") {
            const item = pending.get(message.id);
            if (item) {
                pending.delete(message.id);
                clearTimeout(item.timer);
                item.reject(new Error(`${label}失败：${message.message || "未知错误"}`));
            }
            return;
        }
        if (message.type === "ready" || message.type === "scramble") {
            const item = pending.get(message.id);
            if (!item) return;
            pending.delete(message.id);
            clearTimeout(item.timer);
            if (message.type === "ready") {
                initMs = Number.isFinite(message.initMs) ? message.initMs : 0;
                ready = true;
                item.resolve({ initMs, moveCount: message.moveCount });
            } else {
                item.resolve({ text: String(message.text || "").trim() });
            }
        }
    }

    function ensureWorker() {
        if (worker) return worker;
        if (failed) throw new Error(`${label}已失败`);
        if (typeof WorkerCtor !== "function") {
            throw new Error("当前环境不支持 Worker");
        }
        worker = new WorkerCtor(workerUrl, { name: "tdtimer-444-three-phase" });
        worker.onmessage = handleMessage;
        worker.onerror = (event) => {
            const message = event && event.message ? event.message : "worker 加载失败";
            abort(new Error(`${label} worker 错误：${message}`));
        };
        worker.onmessageerror = () => {
            abort(new Error(`${label} worker 消息无法解析`));
        };
        return worker;
    }

    function send(type, timeoutMs) {
        const current = ensureWorker();
        const id = `444-three-${++seq}`;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                pending.delete(id);
                const error = new Error(`${label}超时（${timeoutMs}ms）`);
                abort(error);
                reject(error);
            }, timeoutMs);
            pending.set(id, { resolve, reject, timer });
            try {
                current.postMessage({ type, id });
            } catch (error) {
                pending.delete(id);
                clearTimeout(timer);
                reject(error);
            }
        });
    }

    async function start() {
        if (failed) throw new Error(`${label}已失败`);
        if (readyPromise) return readyPromise;
        readyPromise = send("init", initTimeoutMs)
            .then((result) => {
                initMs = result.initMs;
                return result;
            })
            .catch((error) => {
                abort(error);
                throw error;
            });
        return readyPromise;
    }

    async function generate() {
        await start();
        if (!ready) throw new Error(`${label}尚未就绪`);
        const result = await send("generate", generateTimeoutMs);
        if (!result.text) throw new Error(`${label}返回了空打乱`);
        return result.text;
    }

    function dispose() {
        if (worker) {
            worker.terminate();
            worker = null;
        }
        for (const item of pending.values()) {
            clearTimeout(item.timer);
            item.reject(new Error(`${label}已关闭`));
        }
        pending.clear();
        ready = false;
        readyPromise = null;
    }

    return {
        start,
        generate,
        dispose,
        isReady() {
            return ready;
        },
        get initMs() {
            return initMs;
        },
        get failed() {
            return failed;
        },
    };
}
