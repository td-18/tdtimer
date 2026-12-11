// 预留 provider 模板
//
// 当前没有注册的占位项目；本文件保留给测试和未来预留项目：
// - capabilities / init 能报告 scaffold 状态
// - generate 明确返回 DELEGATE_LEGACY，由主线程 client 回退到 legacy

import { createCodedError, ERROR_CODES } from "../protocol.js";

export function createScaffoldProvider({ algorithm, milestone, note, randomState = true }) {
    const meta = Object.freeze({
        algorithm,
        milestone,
        note,
        randomState,
        scaffold: true,
    });

    return {
        meta,
        init() {
            return meta;
        },
        async generate() {
            throw createCodedError(
                ERROR_CODES.DELEGATE_LEGACY,
                `${note}（计划 ${milestone} 接入）`
            );
        },
    };
}
