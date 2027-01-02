// 原生 H48 多线程并行子任务 Worker（兼容 Node worker_threads 与浏览器 Web Worker）。
// 所有 Worker 共享同一份 WebAssembly.Memory（SharedArrayBuffer），通过原子计数器动态认领 2 步前缀任务。

const CTRL_NEXT_TASK = 0;
const CTRL_STOP = 1;
const STACK_TOP = 1_048_576;
const STACK_STRIDE = 32_768;

let workerId = 0;
let exports = null;
let memory = null;
let ctrl = null;
let prefixes2 = null;
let prefixes3 = null;

async function handleMessage(msg, post) {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "init") {
        workerId = msg.workerId;
        memory = msg.memory;
        ctrl = new Int32Array(msg.ctrlSab);
        prefixes2 = msg.prefixes2;
        prefixes3 = msg.prefixes3;
        const instance = await WebAssembly.instantiate(msg.wasmModule, {
            env: {
                memory,
                should_stop: () => (Atomics.load(ctrl, CTRL_STOP) !== 0 ? 1 : 0),
            },
        });
        exports = instance.exports;
        if (exports.__stack_pointer) {
            exports.__stack_pointer.value = STACK_TOP - workerId * STACK_STRIDE;
        }
        post({ type: "ready", workerId });
        return;
    }

    if (msg.type === "run-depth") {
        const { bound, prefixLen, taskCount, perTaskNodeLimit, useInverse } = msg;
        const invFlag = useInverse ? 1 : 0;
        const use3 = prefixLen === 3;
        const pref = use3 ? prefixes3 : prefixes2;
        let totalNodes = 0;
        let foundMoves = null;
        let stopCode = 0;

        while (true) {
            if (Atomics.load(ctrl, CTRL_STOP) !== 0) {
                stopCode = -3;
                break;
            }
            const taskIdx = Atomics.add(ctrl, CTRL_NEXT_TASK, 1);
            if (taskIdx >= taskCount) break;

            const ret = use3
                ? exports.search_prefix3(
                    workerId,
                    bound,
                    pref[taskIdx * 3],
                    pref[taskIdx * 3 + 1],
                    pref[taskIdx * 3 + 2],
                    perTaskNodeLimit >>> 0,
                    invFlag,
                )
                : exports.search_prefix2(
                    workerId,
                    bound,
                    pref[taskIdx * 2],
                    pref[taskIdx * 2 + 1],
                    perTaskNodeLimit >>> 0,
                    invFlag,
                );
            totalNodes += exports.worker_last_nodes(workerId) >>> 0;

            if (ret >= 0) {
                Atomics.store(ctrl, CTRL_STOP, 1);
                const ptr = exports.ptr_worker_result_moves(workerId) >>> 0;
                foundMoves = Array.from(new Uint8Array(memory.buffer, ptr, ret));
                stopCode = 0;
                break;
            }
            if (ret === -2 || ret === -3) {
                stopCode = ret;
                break;
            }
        }

        post({ type: "done", workerId, nodes: totalNodes, foundMoves, stopCode });
    }
}

if (typeof self !== "undefined" && typeof self.postMessage === "function") {
    self.onmessage = (event) => {
        handleMessage(event.data, (payload) => self.postMessage(payload)).catch((error) => {
            self.postMessage({ type: "error", workerId, error: error.message });
        });
    };
} else if (globalThis.process?.versions?.node) {
    const { parentPort } = await import("node:worker_threads");
    if (parentPort) {
        parentPort.on("message", (msg) => {
            handleMessage(msg, (payload) => parentPort.postMessage(payload)).catch((error) => {
                parentPort.postMessage({ type: "error", workerId, error: error.message });
            });
        });
    }
}
