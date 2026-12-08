# vendor/cstimer-scramble — csTimer 四阶三子阶段求解器（vendored）

csTimer（cs0x7f/陈霜）的四阶 **Three-phase（三子阶段）** 求解器：
WCA 4x4 random-state 打乱生成的核心算法，由魔方根（cuberoot.me）仓库
vendor 后原样提取入库。**未做任何修改，未接入任何页面/模块**，
后续按需引用（见下）。

## 三子阶段结构

| 子阶段 | 内容 |
| --- | --- |
| Phase 1 | centers —— 中心块随机状态归约（48 对称 + Center1SymPrun 剪枝表） |
| Phase 2 | wings —— 翼棱归约（`checkPhase2Edge` 校验） |
| Phase 3 | corners —— 角块归约，末段交给三阶（min2phase）收尾 |

输出 WCA 规范 4x4 宽记号（~44 步）。`scramble_444.js` 内另有
13 个四阶子阶段训练求解器（`4edge`、`444edo`、`444ll`、`444ell`、
`444ppll`、`444poll` 等），经 `scrMgr.scramblers['<key>']` 调用。

## 来源与许可

- 提取自魔方根官方仓库 `2017YANR02/cuberoot.me`
  （`tools/cstimer-scramble/`，HEAD `f0c18f09`，2026-12-08）。
- 上游：`cs0x7f/cstimer` commit `22a6aed`，见 `UPSTREAM.txt`。
- 许可证 **GPL v3**（`LICENSE`）。本项目引用即视为接受其传染性约束。

## 文件与加载顺序

```text
lib/utillib.js        worker shim（自带 Node 兼容分支）
lib/isaac.js          RNG
lib/mathlib.js        Cnk/circle/IDA*/剪枝表生成（核心数学库）
lib/min2phase.js      三阶 min2phase（Phase 3 收尾依赖）
scramble/scramble.js  scrMgr 注册表工厂
scramble/scramble_333_edit.js  魔方根编辑版三阶打乱（提供全局 scramble_333）
scramble/scramble_444.js       ★ 三子阶段求解器本体（79KB）
scrambler.worker.js   魔方根 worker 桥接（importScripts 顺序参考）
```

按上述顺序加载后调用：

```js
const s = scrMgr.scramblers['444wca']();
// 剪枝表未建好时返回 undefined，需轮询；每 worker 剪枝表 ~30MB，
// 冷启动 ~1.5s，热调用 60–300ms/题（魔方根实测口径）。
```

## 本仓库验证

```bash
node tools/verify-444-scramble.mjs          # 生成一把 444wca 打乱
node tools/verify-444-scramble.mjs --count 5
```

脚本能跑通即 vendor 链完整。该目录整体不参与 eslint / knip / 前端
构建；引用方式（classic Worker `importScripts` 或 Node 求值）由后续
接入方决定，参照 `scrambler.worker.js` 的加载顺序即可。
