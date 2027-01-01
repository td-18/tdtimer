# Third-Party Notices / 第三方声明

TDtimer 以 **GPL-3.0-only** 分发。完整许可证见根目录 `LICENSE`。

本项目包含或运行时使用以下第三方作品。各作品的版权归其作者所有。

## csTimer

- 来源：https://github.com/cs0x7f/cstimer
- 许可：GNU General Public License v3.0（GPLv3）
- 使用位置：
  - `vendor/cstimer-scramble/`（四阶三子阶段求解器原始文件）
  - `src/scramble/wca/puzzles/444/three-phase-worker.js`（运行时 classic worker）
  - `src/scramble/wca/puzzles/444/three-phase-solver.js`（离线生成 / 基准适配）
  - `src/scramble/wca/puzzles/fto/solver.js`、`src/scramble/wca/puzzles/fto/mathlib.js`
    （FTO 三阶段启发式求解器与最小 mathlib 子集，移植并做 ESM 包装 / 裁剪）
- 说明：
  - `vendor/cstimer-scramble/` 原样保存 csTimer 中 `isaac.js`、`min2phase.js`、
    `mathlib.js`、`scramble_333_edit.js`、`scramble_444.js`。
  - 运行时由 `three-phase-worker.js` 通过 `importScripts` 加载；
    离线生成由 `three-phase-solver.js` 用 `vm.runInThisContext` 加载。
  - 本地修改仅包括：Node / worker 加载 shim、导出适配；
    求解算法本身未修改。
  - FTO 求解器来自 csTimer `src/js/solver/ftocta.js` 与 `lib/mathlib.js`，
    仅做 ESM 包装、去掉测试入口并裁剪所需 mathlib 函数；求解算法未修改。
  - 对应源码可从上述仓库获取；本项目也随附完整
    `vendor/cstimer-scramble/`。

## gan-web-bluetooth

- 来源：https://github.com/afedotov/gan-web-bluetooth
- 作者：Andy Fedotov
- 许可：MIT
- 使用位置：
  - `src/hardware/protocols/gan.js`（Gen2 / Gen3 / Gen4 协议与密钥常量）
  - `src/hardware/protocols/gan-timer.js`（计时器帧与 CRC）
- 说明：
  - 按 MIT 许可改写为原生 ES Module：移除 RxJS、去掉异步驱动，
    把事件解析改为纯函数；帧格式、位偏移、CRC 覆盖范围与密钥派生方式
    与该库保持一致。
  - GAN Gen2-4 的 AES 密钥基底属于互操作性常量，由社区逆向得到，
    仅用于与设备通讯；集中放在 `gan.js` 顶部，便于日后替换。
  - 对应源码可从上述仓库获取。

## min2phase

- 来源：https://github.com/cs0x7f/min2phase
- 作者：Shuang Chen
- 许可：GPLv3 或 MIT（双许可）
- 使用位置：
  - `vendor/cstimer-scramble/lib/min2phase.js`（三子阶段 Phase 3 收尾）
- 说明：本项目整体按 GPLv3 分发；min2phase 的 MIT 选项不改变
  csTimer 部分的 GPLv3 义务。

## cubing.js

- 来源：https://github.com/cubing/cubing.js
- 许可：MPL-2.0 OR GPL-3.0-or-later
- 使用方式：
  - `src/scramble.js`、`src/competitionScramble.js`、`src/twistyView.js`、
    `src/sq1Thumb.js` 从 `https://cdn.cubing.net/v0/` 按需动态加载；
  - M5 离线打包如果内置 cubing.js，需要保留其许可证和版权声明，
    并按所选许可履行源码提供义务。
- 说明：本项目整体选择 GPLv3，与 cubing.js 的 GPL-3.0-or-later 选项兼容。

## three.js

- 来源：https://threejs.org/
- 许可：MIT
- 使用方式：cubing.js 的依赖；当前通过 cubing.js CDN 间接加载。
- 如果离线打包 cubing.js，需要同时保留 three.js 的 MIT 声明。

## Cubing Icons（WCA 官方项目图标）

- 来源：https://github.com/cubing/icons / https://icons.cubing.net
- 版权：Copyright (c) 2015 Devin Corr-Robinett
- 许可：MIT
- 使用方式：`src/twistyView.js` 在首次加载 3D 时从
  `https://cdn.cubing.net/v0/css/@cubing/icons/css` 加载图标字体；公式库顶部
  切换按钮和项目选择卡片使用其中的
  WCA 官方比赛项目平面图标（`event-333`、`event-222` 等）。
- 说明：该图标集与 WCA 官网使用的项目图标一致。MIT 许可允许随项目分发；
  如果后续改为离线内置，需要保留上述版权与许可声明。

## cube48opt / CubeRoot H48 原生剪枝表（实验用 Opt1–Opt5）

- 表生成器来源：https://github.com/cs0x7f/cubeopt-wasm（提交 `1733d1f1…`）
- 作者：Chen Shuang（cs0x7f）
- 许可：MIT（见上游 `LICENSE`；版权声明 Copyright (c) 2026 Chen Shuang）
- 数据位置：`data/333-native-opt/opt1/` … `opt5/`
  （`h48prun*.dat` 剪枝表 + `small-memory.bin` 坐标快照 + `manifest.json`）
- 使用位置：`src/solver/optimal/nativeH48Pdb.js`；仅 `solver.html` 最优模式实验勾选按需加载
  （Opt1–Opt5）
- 说明：
  - 表体由上述 MIT WASM 生成器**本机**离线 `init` 产出，本仓库以纯 JS 解码/坐标查询接入，
    **不**嵌入或运行上游 WASM / cube48opt-rust 求解器。
  - 容量预算上限 Opt5（≈928 MiB）；大 `.dat` 不入库、不走 Git LFS，按
    `data/333-native-opt/README.md` 本地生成或拷贝。重新生成见
    `tools/generate-333-native-opt.mjs` / `npm run data:opt-budget`。
  - 坐标/格式还原亦参考公开仓库 `2017YANR02/cuberoot.me` 中 GPL 研究移植的文档与
    校验数字（XOR、分布）；本站未 vendoring 其 Rust 源码。
  - 项目作者确认可将本表用于本项目分发；引用时保留 MIT 版权与许可声明。
  - 这是实验增强下界，不是产品默认路径；加载失败自动降级到其余可用层。

## CubeRoot 公式数据

- 来源：https://cuberoot.me / `https://api.cuberoot.me`
- 数据位置：`data/cuberoot/cuberoot.js`、`data/cuberoot/cuberoot-bld.js`、`data/cuberoot/lsll.js`、`data/cuberoot/lsll-one-step/*.js`（目录内附 `data/cuberoot/LICENSE.md`）
- 生成脚本：`tools/fetch-cuberoot.ps1`、`tools/build-cuberoot-bld.mjs`、`tools/fetch-lsll.ps1`
- 三盲三循环公式库（`data/cuberoot/cuberoot-bld.js`）：取自 CubeRoot `/v1/alg/sets/3x3/comm-corner`
  与 `/v1/alg/sets/3x3/comm-edge`；每条公式在本项目面片模型上逐条验证并换算为
  彳亍编码（角块缓冲 J(URF)、棱块缓冲 A(UF)），验证与推导由生成脚本和
  `tests/bld-cuberoot-data.test.mjs` 双重回归。
- LSLL 说明：
  - 两步列表由 ZBLS 第一眼公式和 ZBLL/PLL 第二眼公式组成；
  - 一步列表为全量 579,368 条最优解，按 41 个大类拆分存放；
  - 每条一步公式取 CubeRoot `/v1/alg/lsll/case/:key` 的最优解；
    后端尚未回填的大类，按镜像对称从已计算的对侧大类生成；
  - 一步大类卡片的 LS 状态 facelets 按 CubeRoot `categoryCardFacelets` 的规则生成；
  - `tools/lsll-zbls-keys.json` 是 CubeRoot 开源的 ZBLS/LSLL case 对应表
    （`core/packages/client/lib/lsll/zbls_algs.json`），用于两步列表和 case 定位。
- FTO 说明：`data/cuberoot/cuberoot.js` 的 `fto` 分组收录 CubeRoot FTO 八套公式
  （L2C 50 / LBT 79 / 1LP 11 / TCP 18 / 1L3T 179 / PF 10 / TL 5 / LT 3，共 355 题、
  493 条公式；1L3T 的 `1.E.1` 为还原参考、无公式）。同题多公式保存为
  `[题名, 主公式, 全部公式]`，主公式用于状态缩略图与训练出题。原表出处
  （LowCubes / Raul Low、《FTO后二中心公式》、《FTO-LBT-2026-beta4》、《FTO-COLBT》、
  《一图流速通FTO-1LP-4.0》、《一图流速通FTO-TCP-5.0》、Hakuken's TCP、L3T 2.8、
  FTO-1L3T-2026-beta6.2 等）按 CubeRoot 登记。
- 转载与授权说明：
  - 按 CubeRoot Pro 的会员特权说明，本人以 CubeRoot Pro 年度会员身份，
    从 CubeRoot 处转载公式库至本站。
  - CubeRoot Pro 仅允许会员转载，本站无二次下发的权利；该限制仅针对
    CubeRoot 公式库内容（已独立隔离在 `data/cuberoot/`，详见 `data/cuberoot/LICENSE.md`，
    fork 时须删除整个 `data/cuberoot/` 目录），项目自有代码仍按 GPL-3.0-only 分发。
  - 了解具体公式与 CubeRoot 官方说明，请查看
    https://cuberoot.me/zh/membership
- 说明：`data/cuberoot/cuberoot.js` 是从 CubeRoot API 导入的公式数据；
  `formulas.js` 中另有项目作者手工校对的公式。

## TNoodle

- 来源：https://github.com/thewca/tnoodle
- 许可：GPLv3
- 使用方式：当前仅作为规则/算法参考，未直接随包分发 TNoodle 代码。
- 如果后续接入 TNoodle 代码，需要补充对应的 GPLv3 声明和源码说明。

## blddb（三盲公式库）

- 来源：https://github.com/nbwzx/blddb
- 许可：GPL-3.0
- 使用位置：`src/bld/letterScheme.js` 中彳亍编码的位置 → 字母对照。
- 说明：彳亍编码是社区通用约定；本项目只使用位置与字母的对照事实，
  未复制其公式数据或程序代码。

## 其他

- `data/cuberoot/cuberoot.js`、`formulas.js` 中的公式文本可能包含第三方作者提交的算法；
  如后续发现需要单独署名的来源，请补充到本文件。

## 项目版权

Copyright (C) 2026 TDtimer contributors.

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, version 3.

This program is distributed in the hope that it will be useful, but WITHOUT
ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with
this program. If not, see <https://www.gnu.org/licenses/>.
