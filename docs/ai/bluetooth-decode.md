# 蓝牙逆向解码架构

本文说明「从 BLE 原始字节到语义事件」的分层、各层职责，以及后续接入新品牌
时如何把逆向结论固化成可回放的测试。协议字段细节见
[`bluetooth.md`](./bluetooth.md)。

## 现状（P1 之后）

```text
Web Bluetooth 通知 (Uint8Array)
  → transport.subscribe            只负责订阅和取字节
  → session                        连接流程、状态汇总、错误提示
  → profiles（设备画像）            选服务 / 特征 / 编解码器 / 初始命令
  → codec                          位读取、CRC、AES
  → driver（纯函数）                bytes → events
  → ui / timer.external            展示与计时联动
```

| 层 | 文件 | 职责 | 不做什么 |
| --- | --- | --- | --- |
| 传输 | `src/hardware/transport.js` | 请求设备、连接、订阅、写队列、广播 MAC | 不解析协议 |
| 画像 | `src/hardware/profiles.js` | 服务 UUID → 设备描述、编解码器工厂、初始命令 | 不含位偏移 |
| 会话 | `src/hardware/session.js` | 串联画像、维护设备状态、MAC 容错 | 不写死品牌 |
| 编解码 | `src/hardware/codec/` | `BitReader`、CRC、通用位 / 校验能力 | 不含业务事件 |
| 驱动 | `src/hardware/protocols/*.js` | 分帧、解密后字段解析、串号窗口 | 不碰 GATT / DOM |
| 回放 | `src/hardware/replay.js` | fixture → 与真机相同的解码路径 | 不依赖浏览器 |

设备画像字段：

```js
{
  id: "gan-4",
  kind: "gan-cube",
  gen: 4,
  label: "GAN 智能魔方 Gen4",
  services: ["00000010-0000-fff7-fff6-fff5fff4fff0"],
  command: "0000fff5-...",
  state: "0000fff6-...",
  encrypted: true,
  capabilities: ["moves", "facelets", "battery", "hardware", "gyro", "history"],
  initCommands: ["hardware", "facelets", "battery"],
  createCodec: (mac) => ({ encrypt, decrypt }),
  createDriver: () => ({ command, handle }),
}
```

计时器画像不走加密管线，直接提供 `parseFrame` / `parseRecordedTimes`。

## 逆向流程

逆向结论只在开发期产生，运行时不猜测协议。每一轮按下面走：

1. **抓包**：记录特征 UUID、方向、时间、设备名、MAC 来源和原始 hex。
2. **定框架**：先找固定位置（magic、长度、CRC、eventType），再找变长字段。
3. **定字段**：用位查看器逐位对比「同一动作、不同数值」的帧，优先找
   单调变化（时间戳、串号、电量）和对称变化（面片、转动）。
4. **写 fixture**：把脱敏后的帧和期望事件存成 JSON，先失败再修驱动。
5. **回归**：`node --test tests/hardware-*.test.mjs` 必须覆盖正例和反例
   （错误帧、错 MAC、越界状态）。

判断「解对了」的最低标准：同一份抓包能稳定复现事件，且换一个 MAC /
换一台设备后仍按同一规则工作；只对上一条帧不算。

## Fixture 契约

```js
{
  schemaVersion: 1,
  device: {
    name: "GAN12uiM",
    services: ["00000010-0000-fff7-fff6-fff5fff4fff0"],
    mac: "AA:BB:CC:DD:EE:FF", // 可选；加密设备必填
  },
  frames: [
    { dir: "rx", t: 0, hex: "55 01 ..." },
    { dir: "rx", t: 12, hex: "ED 0B ...", plain: true }, // 已解密帧
  ],
}
```

- `dir: "rx"` 参与解码；写出方向暂不参与断言。
- `plain: true` 表示抓包时已经是明文（例如调试工具导出的解密结果）。
- `replayFixture()` 返回
  `{ profile, mac, events, commands, decoded, errors, disconnected }`；
  `commands` 同时保留明文和加密后的写包，便于核对历史窗口请求。
- fixture 不写真实 MAC、账号或设备序列号；真机抓包入仓前必须脱敏。

## 已知边界

- 加密设备的 AES 基底是互操作性常量，来自社区实现；只用于与设备通讯。
- 错误 MAC 不会抛异常，只会解出垃圾；会话层用「连续 N 帧无事件」兜底。
- 目前只有 GAN 画像；新增品牌应优先加 `profiles.js`，不要改 `session.js`。
- 没有真机抓包时，只允许写纯逻辑测试和基于已有格式的构造帧，不能声称
  已完成真机联调。

## 后续阶段

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| P1 | 抽出 `profiles` / `codec` / `replay`，GAN 行为不变 | 已完成 |
| P2 | 浏览器工作台：抓包导出、位查看、候选偏移对比 | 待做 |
| P3 | 第二个品牌驱动 + fixture 回放 | 待定（当前继续深挖 GAN） |

## 验证

```powershell
node --test tests/hardware-*.test.mjs
node --test tests/*.test.mjs
npm run lint
```

浏览器侧仍需按 [`bluetooth.md`](./bluetooth.md) 的连接、MAC、计时联动清单
实测；P1 是结构调整，不改变真机行为。
