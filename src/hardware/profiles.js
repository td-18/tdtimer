// 设备画像注册表
//
// 一个设备 = 一份画像：用哪些服务识别、怎么建编解码器、怎么解析通知、
// 连上后先发哪些命令。session 只按画像流程走，不再硬编码品牌。
//
// 新增品牌时优先加画像；只有协议本身需要新的分帧 / 加密方式时，
// 才动 codec/ 下的通用模块。

import {
    GAN_GEN2_COMMAND_CHARACTERISTIC,
    GAN_GEN2_SERVICE,
    GAN_GEN2_STATE_CHARACTERISTIC,
    GAN_GEN3_COMMAND_CHARACTERISTIC,
    GAN_GEN3_SERVICE,
    GAN_GEN3_STATE_CHARACTERISTIC,
    GAN_GEN4_COMMAND_CHARACTERISTIC,
    GAN_GEN4_SERVICE,
    GAN_GEN4_STATE_CHARACTERISTIC,
    createDriver as createGanDriver,
    createEncrypter,
} from "./protocols/gan.js";
import {
    GAN_TIMER_SERVICE,
    GAN_TIMER_STATE,
    GAN_TIMER_STATE_CHARACTERISTIC,
    GAN_TIMER_TIME_CHARACTERISTIC,
    parseRecordedTimes,
    parseTimerFrame,
} from "./protocols/gan-timer.js";

function normalizeUUID(uuid) {
    return String(uuid || "").toLowerCase();
}

// 代际顺序固定：魔方优先于计时器。Gen4 与计时器都可能出现 0xfff0，
// 先按更具体的魔方服务判断。
export const GAN_CUBE_PROFILES = [
    {
        id: "gan-2",
        type: "cube",
        kind: "gan-cube",
        gen: 2,
        label: "GAN 智能魔方 Gen2",
        services: [GAN_GEN2_SERVICE],
        command: GAN_GEN2_COMMAND_CHARACTERISTIC,
        state: GAN_GEN2_STATE_CHARACTERISTIC,
        encrypted: true,
        capabilities: ["moves", "facelets", "battery", "hardware", "gyro"],
        initCommands: ["hardware", "facelets", "battery"],
        createCodec: (mac) => createEncrypter(mac),
        createDriver: () => createGanDriver(2),
    },
    {
        id: "gan-3",
        type: "cube",
        kind: "gan-cube",
        gen: 3,
        label: "GAN 智能魔方 Gen3",
        services: [GAN_GEN3_SERVICE],
        command: GAN_GEN3_COMMAND_CHARACTERISTIC,
        state: GAN_GEN3_STATE_CHARACTERISTIC,
        encrypted: true,
        capabilities: ["moves", "facelets", "battery", "hardware", "history"],
        initCommands: ["hardware", "facelets", "battery"],
        createCodec: (mac) => createEncrypter(mac),
        createDriver: () => createGanDriver(3),
    },
    {
        id: "gan-4",
        type: "cube",
        kind: "gan-cube",
        gen: 4,
        label: "GAN 智能魔方 Gen4",
        services: [GAN_GEN4_SERVICE],
        command: GAN_GEN4_COMMAND_CHARACTERISTIC,
        state: GAN_GEN4_STATE_CHARACTERISTIC,
        encrypted: true,
        capabilities: ["moves", "facelets", "battery", "hardware", "gyro", "history"],
        initCommands: ["hardware", "facelets", "battery"],
        createCodec: (mac) => createEncrypter(mac),
        createDriver: () => createGanDriver(4),
    },
];

export const GAN_TIMER_PROFILE = {
    id: "gan-timer",
    type: "timer",
    states: {
        [GAN_TIMER_STATE.HANDS_ON]: "arm",
        [GAN_TIMER_STATE.HANDS_OFF]: "cancelReady",
        [GAN_TIMER_STATE.RUNNING]: "start",
        [GAN_TIMER_STATE.STOPPED]: "stop",
        [GAN_TIMER_STATE.GAN_RESET]: "cancelReady",
        [GAN_TIMER_STATE.DISCONNECT]: "cancelReady",
        [GAN_TIMER_STATE.IDLE]: "reset",
    },
    kind: "gan-timer",
    label: "GAN 智能计时器",
    services: [GAN_TIMER_SERVICE],
    state: GAN_TIMER_STATE_CHARACTERISTIC,
    time: GAN_TIMER_TIME_CHARACTERISTIC,
    encrypted: false,
    capabilities: ["timer", "history"],
    parseFrame: parseTimerFrame,
    parseRecordedTimes,
};

export const PROFILES = [...GAN_CUBE_PROFILES, GAN_TIMER_PROFILE];

export { normalizeUUID };

// 返回完整画像；没有匹配时返回 null
export function findProfile(serviceUUIDs) {
    const uuids = new Set((serviceUUIDs || []).map(normalizeUUID));
    return PROFILES.find((profile) => profile.services.some((service) => uuids.has(normalizeUUID(service)))) || null;
}

// 对外展示用的最小信息，保持既有字段形状
export function profileSummary(profile) {
    if (!profile) return null;
    const summary = { kind: profile.kind, label: profile.label };
    if (profile.gen != null) summary.gen = profile.gen;
    return summary;
}

export function allServiceUUIDs() {
    return PROFILES.flatMap((profile) => profile.services);
}
