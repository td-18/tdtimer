// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 三子阶段求解器的 classic worker。
//
// 由 three-phase-client.js 从现有打乱 worker 内嵌套创建；这里用
// importScripts 按 vendor README 的顺序加载 csTimer / 魔方根代码。
// 建表是同步阻塞的，所以必须放在独立 worker 里，不能占用计时页的
// 主线程或现有打乱 worker 的池请求。
//
// 与 three-phase-solver.js 的 Node 加载顺序保持一致；改 vendor 文件时
// 两处一起核对。

"use strict";

self.kernel = {
    getProp: () => "",
    setProp: () => {},
    regProp: () => {},
    regListener: () => {},
    pushSignal: () => {},
};

const VENDOR = "../../../../../vendor/cstimer-scramble/";

self.importScripts(
    `${VENDOR}lib/utillib.js`,
    `${VENDOR}lib/isaac.js`,
    `${VENDOR}lib/mathlib.js`,
    `${VENDOR}lib/min2phase.js`,
    `${VENDOR}scramble/scramble.js`,
    `${VENDOR}scramble/scramble_333_edit.js`,
    `${VENDOR}scramble/scramble_444.js`
);

let warmupScramble = null;
let initialized = false;

function generateScramble() {
    const scrambler = self.scrMgr && self.scrMgr.scramblers && self.scrMgr.scramblers["444wca"];
    if (typeof scrambler !== "function") {
        throw new Error("444wca 未注册");
    }

    let result;
    for (let poll = 0; poll < 1000; poll++) {
        result = scrambler();
        if (result !== undefined) break;
    }
    if (result === undefined) {
        throw new Error("三子阶段求解器没有返回打乱");
    }

    const text = self.scrMgr.toTxt ? self.scrMgr.toTxt(String(result)) : String(result);
    const trimmed = text.trim();
    if (!trimmed) throw new Error("三子阶段求解器返回了空打乱");
    return trimmed;
}

function handleInit(id) {
    const startedAt = performance.now();
    warmupScramble = generateScramble();
    initialized = true;
    self.postMessage({
        type: "ready",
        id,
        initMs: performance.now() - startedAt,
        moveCount: warmupScramble.split(/\s+/).length,
    });
}

function handleGenerate(id) {
    if (!initialized) throw new Error("三子阶段求解器尚未初始化");
    const text = warmupScramble || generateScramble();
    warmupScramble = null;
    self.postMessage({ type: "scramble", id, text });
}

self.onmessage = (event) => {
    const message = event && event.data ? event.data : {};
    const { type, id } = message;
    try {
        if (type === "init") {
            handleInit(id);
        } else if (type === "generate") {
            handleGenerate(id);
        }
    } catch (error) {
        self.postMessage({
            type: "error",
            id,
            message: error && error.message ? error.message : String(error),
        });
    }
};
