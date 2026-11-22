# TDtimer

一个支持 WCA 全项目的本地打乱计时器。

## 功能

- 计时、观察、统计、成绩历史
- WCA 17 个官方项目
- 本地 worker 打乱：
  - 3x3 / 2x2 / 4x4
  - 5x5 / 6x6 / 7x7
  - Pyraminx / Skewb / Clock / Square-1 / Megaminx
- cubing.js 作为 legacy 兜底和 3D 展示
- 公式库（CubeRoot）：三阶 / 二阶 / 四阶 / 五阶 / 六阶 / FTO / 五魔方 /
  金字塔 / 斜转 / SQ1；盲拧、魔表、单手项目暂不接入
- 公式库所有项目/分类统一为「状态 → 公式」两层：先按 case 展示 2D 状态卡片，
  点击状态后查看该 case 的公式和 3D 演示；每页 50 个状态，在原位翻页。
- LSLL 分类：两步（ZBLS + ZBLL/PLL）与一步（全量 579,368 条最优解）可切换；
  两种模式都先按 41 个大类展示 LS 状态卡片。一步点进去按需加载该大类，
  两步则依次展示 ZBLS 状态和全部 493 个 ZBLL/PLL 名称，点击名称跳到
  ZBLL / PLL 分类查看公式。
- LSLL 状态缩略图统一使用平面色块：仅顶面需要还原、底层不动时画成
  顶面 3x3 + 周围一圈；涉及底层时按等距投影折成 3D 立方体，不另做美术设计。
  两步数据和分类元数据由 `tools/fetch-lsll.ps1` 生成；一步大类文件从
  CubeRoot case API 生成并随仓库提供，每类单独存放，避免首屏加载全部公式

## 开发

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903
# 打开 http://127.0.0.1:8903/index.html
```

纯逻辑测试：

```bash
node --test tests/*.test.mjs
```

刷新一步 LSLL 全量数据（从 CubeRoot case API 拉取，按镜像补齐未回填大类）：

```bash
node tools/fetch-lsll-full.mjs
# 只重建指定大类
node tools/fetch-lsll-full.mjs ap am f
```

## 目录

```text
src/          主应用与本地打乱求解器
data/         公式数据（data/lsll-one-step/ 为一步 LSLL 的 41 个大类文件）
tests/        Node 测试
tools/        本地静态服务器和浏览器冒烟页
```

## 许可

本项目以 **GPL-3.0-only** 分发。完整许可证见 [`LICENSE`](./LICENSE)。

第三方组件、来源和授权状态见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

特别注意：

- 4x4 求解器来自 csTimer（GPLv3）。
- cubing.js 通过 CDN 动态加载（MPL-2.0 OR GPL-3.0-or-later）。
- CubeRoot / 魔方根公式数据已获得口头公开许可，书面许可待补。

Copyright (C) 2026 TDtimer contributors.
