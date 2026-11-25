// Web Bluetooth 薄封装
//
// 只处理「拿设备 → 连 GATT → 订阅 / 写」这些浏览器 API 差异，
// 不掺协议逻辑，方便在 Node 里对协议做纯逻辑测试。

export function isBluetoothSupported() {
    return typeof navigator !== "undefined" && !!navigator.bluetooth;
}

export async function requestDevice(options) {
    if (!isBluetoothSupported()) throw new Error("当前浏览器不支持 Web Bluetooth");
    return navigator.bluetooth.requestDevice(options);
}

export async function connectGatt(device) {
    if (!device || !device.gatt) throw new Error("设备不可用");
    return device.gatt.connect();
}

export async function listPrimaryServices(server) {
    return server.getPrimaryServices();
}

export function findService(services, uuid) {
    const target = String(uuid).toLowerCase();
    return services.find((service) => String(service.uuid).toLowerCase() === target) || null;
}

export async function getCharacteristic(service, uuid) {
    return service.getCharacteristic(uuid);
}

export function dataViewToBytes(dataView) {
    if (!dataView) return new Uint8Array(0);
    return new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength);
}

export function bytesToHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

// 系统蓝牙适配器是否可用；浏览器不支持该查询时按可用处理
export async function bluetoothAvailable() {
    try {
        if (navigator.bluetooth && typeof navigator.bluetooth.getAvailability === "function") {
            return await navigator.bluetooth.getAvailability();
        }
        return true;
    } catch (err) {
        return true;
    }
}

// 把 Web Bluetooth 的异常翻译成能直接给用户看的文案
// 只有「用户真的取消了选择框」才算取消：Chrome 在无法弹出选择器时
// 也会抛 NotFoundError "User cancelled..."，用耗时区分（真人取消不可能几十毫秒）
export function describeRequestError(err, elapsedMs = Number.POSITIVE_INFINITY) {
    const name = (err && err.name) || "Error";
    const message = String((err && err.message) || "");
    const detail = `${name}${message ? `：${message}` : ""}`;
    const tooFast = Number.isFinite(elapsedMs) && elapsedMs < 300;

    if (/cancel/i.test(message)) {
        if (!tooFast) return { cancelled: true, message: "已取消选择设备", detail };
        return {
            cancelled: false,
            message: `无法打开蓝牙设备选择器：当前环境不支持或系统蓝牙未开启，请用 Chrome / Edge 打开本页重试（${detail}）`,
            detail,
        };
    }

    let friendly = "蓝牙请求失败";
    if (name === "NotFoundError") {
        friendly = /adapter/i.test(message)
            ? "系统没有可用的蓝牙适配器：请打开系统蓝牙或接上适配器后重试"
            : "没有找到可用设备：请确认设备已开机、处于可连接状态";
    } else if (name === "SecurityError") {
        friendly = "浏览器拒绝了蓝牙请求：需要 HTTPS 页面并由点击触发";
    } else if (name === "NotSupportedError") {
        friendly = "当前浏览器不支持 Web Bluetooth（需要 Chrome / Edge；iOS Safari 不支持）";
    } else if (name === "NotAllowedError") {
        friendly = "蓝牙权限被拒绝，请在浏览器地址栏重新允许";
    } else if (name === "NetworkError") {
        friendly = "蓝牙连接中断：设备可能已断开或距离过远";
    } else if (name === "InvalidStateError") {
        friendly = "上一次蓝牙请求还没结束，请稍候再试";
    } else if (name === "AbortError") {
        friendly = "蓝牙请求被中止，请重试";
    }
    return { cancelled: false, message: `${friendly}（${detail}）`, detail };
}

// 通知订阅：返回取消函数
export async function subscribe(characteristic, handler) {
    const listener = (event) => {
        const target = event.target;
        if (!target || !target.value) return;
        handler(dataViewToBytes(target.value));
    };
    characteristic.addEventListener("characteristicvaluechanged", listener);
    await characteristic.startNotifications();
    return () => {
        characteristic.removeEventListener("characteristicvaluechanged", listener);
        return characteristic.stopNotifications().catch(() => {});
    };
}

// GATT 写必须串行：命令之间互相覆盖会丢帧
export function createWriter(characteristic) {
    let chain = Promise.resolve();
    return (bytes) => {
        const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        const job = chain.then(async () => {
            if (typeof characteristic.writeValueWithResponse === "function") {
                await characteristic.writeValueWithResponse(payload);
            } else {
                await characteristic.writeValue(payload);
            }
        });
        // 单次写失败也要放行后续命令，否则队列会一直挂住
        chain = job.catch(() => {});
        return job;
    };
}

export function disconnectDevice(device) {
    if (device && device.gatt && device.gatt.connected) device.gatt.disconnect();
}
