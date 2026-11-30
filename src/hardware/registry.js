// 设备画像：用 GATT 服务 UUID 判断连上的是什么
//
// Web Bluetooth 只能靠广播名 / 服务 UUID 区分设备，这里集中维护
// 名称前缀和需要提前申请的 optionalServices；新增品牌时优先改 profiles.js。

import {
    GAN_GEN2_SERVICE,
    GAN_GEN3_SERVICE,
    GAN_GEN4_SERVICE,
} from "./protocols/gan.js";
import { GAN_TIMER_SERVICE } from "./protocols/gan-timer.js";
import { GAN_CIC_LIST } from "./transport.js";
import { allServiceUUIDs, findProfile, normalizeUUID, profileSummary } from "./profiles.js";

export const NAME_PREFIXES = ["GAN", "Gan", "gan", "MG", "AiCube"];

export const OPTIONAL_SERVICES = allServiceUUIDs();

export const PROFILE_GAN_TIMER = { kind: "gan-timer", label: "GAN 智能计时器" };
export const PROFILE_GAN_CUBE = (gen) => ({ kind: "gan-cube", gen, label: `GAN 智能魔方 Gen${gen}` });

export { normalizeUUID };

// 返回最小画像，保持既有形状；连接流程用 resolveProfile 取完整画像
export function detectProfile(serviceUUIDs) {
    return profileSummary(findProfile(serviceUUIDs));
}

// 连接流程使用：带服务 / 特征 / 编解码器
export function resolveProfile(serviceUUIDs) {
    return findProfile(serviceUUIDs);
}

export function requestOptions() {
    return {
        filters: NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
        optionalServices: OPTIONAL_SERVICES,
        // 只有带这个才能收到厂商广播数据；CIC 覆盖 0x0001..0xFF01
        optionalManufacturerData: GAN_CIC_LIST,
    };
}

export { GAN_TIMER_SERVICE, GAN_GEN2_SERVICE, GAN_GEN3_SERVICE, GAN_GEN4_SERVICE };
