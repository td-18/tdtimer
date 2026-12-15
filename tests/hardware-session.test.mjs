import test from "node:test";
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { HardwareSession } from "../src/hardware/session.js";
import { PROFILES, GAN_TIMER_PROFILE } from "../src/hardware/profiles.js";
import { findService } from "../src/hardware/transport.js";
import { crc16ccitt } from "../src/hardware/protocols/gan-timer.js";

function mockDevice(t, uuid, rejectSubscription = false) {
    const characteristic = Object.assign(new EventTarget(), {
        async startNotifications() { if (rejectSubscription) throw Error("subscribe failed"); },
        async stopNotifications() {},
        async writeValue() {},
    });
    const service = { uuid, getCharacteristic: async () => characteristic };
    const device = Object.assign(new EventTarget(), { name: "test", gatt: {
        async connect() { this.connected = true; return this; },
        async getPrimaryServices() { return [service]; },
        disconnect() { this.connected = false; },
    } });
    const old = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { configurable: true,
        value: { bluetooth: { requestDevice: async () => device } } });
    t.after(() => old ? Object.defineProperty(globalThis, "navigator", old) : delete globalThis.navigator);
    return { characteristic, service, device };
}

for (const profile of PROFILES) {
    test(`${profile.id} 连接、订阅和释放模拟 GATT`, async t => {
        const { characteristic, service, device } = mockDevice(t, profile.services[0].toUpperCase());
        assert.equal(findService([service], ["missing", ...profile.services]), service);
        const session = new HardwareSession();
        const info = await session.connect("11:22:33:44:55:66");
        assert.equal(info.profile, profile);
        assert.equal(session.connected, true);
        assert.equal(getEventListeners(characteristic, "characteristicvaluechanged").length, 1);
        if (profile.type === "timer") {
            const actions = [];
            session.addEventListener("timer", e => actions.push(e.detail.action));
            for (const state of [6, 3, 5]) {
                const bytes = Uint8Array.from([0xfe, 0, 0, state, 0, 0]);
                characteristic.value = new DataView(bytes.buffer);
                characteristic.value.setUint16(4, crc16ccitt(bytes, 2, 4), true);
                characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
            }
            assert.deepEqual(actions, ["arm", "start", "cancelReady"]);
        }
        await session.disconnect();
        assert.equal(device.gatt.connected, false);
        assert.equal(getEventListeners(characteristic, "characteristicvaluechanged").length, 0);
    });
}

for (const uuid of ["unknown", GAN_TIMER_PROFILE.services[0]]) {
    test(`不支持的设备或订阅失败时释放资源 ${uuid}`, async t => {
        const { characteristic, device } = mockDevice(t, uuid, true);
        const session = new HardwareSession();
        await assert.rejects(session.connect(), uuid === "unknown" ? /unsupported-device/ : /subscribe failed/);
        assert.equal(session.device, null);
        assert.equal(device.gatt.connected, false);
        assert.equal(getEventListeners(characteristic, "characteristicvaluechanged").length, 0);
    });
}
