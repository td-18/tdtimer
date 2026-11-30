// 抓包回放
//
// 把一份 fixture（原始通知帧）喂给与真机完全相同的编解码器和驱动，
// 输出事件数组。浏览器工作台和 Node 测试共用这一条路径，避免「测试里
// 能过、真机却不一样」。
//
// fixture 格式（schemaVersion 1）：
// {
//   schemaVersion: 1,
//   device: { name: "GAN12uiM", services: ["00000010-..."] },
//   mac: "AA:BB:CC:DD:EE:FF",        // 加密设备必填
//   frames: [
//     { dir: "rx", t: 0, hex: "55 01 ..." },
//     { dir: "rx", t: 12, hex: "...", plain: true }  // 已解密的帧
//   ]
// }

import { normalizeMac } from "./mac.js";
import { findProfile } from "./profiles.js";

export function hexToBytes(text) {
    const hex = String(text || "").replace(/[^0-9a-fA-F]/g, "");
    if (hex.length % 2 !== 0) throw new Error("十六进制长度不是偶数");
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
}

export function bytesToHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

export function replayFixture(fixture) {
    if (!fixture || !Array.isArray(fixture.frames)) {
        throw new Error("fixture 缺少 frames");
    }
    const services = (fixture.device && fixture.device.services) || [];
    const profile = findProfile(services);
    if (!profile) {
        return { profile: null, mac: "", events: [], commands: [], decoded: [], errors: ["未识别的设备服务"] };
    }

    const mac = normalizeMac(fixture.mac || (fixture.device && fixture.device.mac) || "") || "";
    const needsCodec = profile.encrypted
        && fixture.frames.some((frame) => (frame.dir || "rx") === "rx" && !frame.plain);
    if (needsCodec && !mac) throw new Error(`fixture 缺少 MAC：${profile.id} 需要 MAC 派生密钥`);
    const codec = profile.encrypted && mac ? profile.createCodec(mac) : null;
    const driver = profile.createDriver ? profile.createDriver() : null;

    const events = [];
    const commands = [];
    const decoded = [];
    const errors = [];
    let disconnected = false;

    fixture.frames.forEach((frame, index) => {
        const dir = frame.dir || "rx";
        const t = Number.isFinite(frame.t) ? frame.t : index;
        let bytes;
        try {
            bytes = hexToBytes(frame.hex);
        } catch (err) {
            errors.push(`第 ${index} 帧无法解析：${err.message}`);
            return;
        }
        if (dir !== "rx") return;

        let plain = bytes;
        if (profile.encrypted && !frame.plain) {
            if (!codec) {
                errors.push(`第 ${index} 帧需要 MAC 才能解密`);
                return;
            }
            try {
                plain = codec.decrypt(bytes);
            } catch (err) {
                errors.push(`第 ${index} 帧解密失败：${err.message}`);
                return;
            }
        }

        const io = {
            send: (message) => {
                const payload = message instanceof Uint8Array ? message : new Uint8Array(message);
                commands.push({
                    index,
                    plain: bytesToHex(payload),
                    wire: profile.encrypted && codec ? bytesToHex(codec.encrypt(payload)) : bytesToHex(payload),
                });
            },
            disconnect: () => {
                disconnected = true;
            },
            now: () => t,
        };

        const frameEvents = [];
        try {
            if (profile.parseFrame) {
                const parsed = profile.parseFrame(plain);
                if (parsed) frameEvents.push({ type: "timer", ...parsed });
            } else if (driver) {
                frameEvents.push(...(driver.handle(plain, io) || []));
            }
        } catch (err) {
            errors.push(`第 ${index} 帧解码失败：${err.message}`);
        }
        events.push(...frameEvents);
        decoded.push({ index, t, plain: bytesToHex(plain), events: frameEvents });
    });

    return { profile, mac, events, commands, decoded, errors, disconnected };
}
