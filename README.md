# TDtimer

一个支持 WCA 全项目的本地打乱计时器。

## 功能

- **成绩保存**：成绩、比赛和双面 ZBLL 进度在浏览器本地保存。首次访问时按组迁移至 IndexedDB，旧数组仅保留为迁移前备份。若提示保存失败，请在离开页面前重试。历史列表每批显示 50 条，统计包含全部记录。计时页设置可导出 / 导入 JSON 备份（导入整包覆盖本机同类数据）。

- **十模块入口**：首页按上下两组排列，组间用横线分隔：上层 `计时`、`公式`，
  下层 `训练`、`ZB编码`、`模拟比赛`、`赛事辅助`、`盲拧`、`FMC 训练`、`桥式`、`架构与依赖`；
  各功能页独立加载，进入后才加载对应数据。`架构与依赖` 固定排在最后，
  新增板块只能插在它前面；设置只在计时页，蓝牙入口目前仅显示暂不可用提示。
- **桥式板块**：独立 `bridge.html`，分「公式 / 训练」。公式区沿用公式库排版，顶部一排
  按「双桥 / 基础 / 进阶」列出四个槽位（FL / LB / FR / RB，各 41 条标准公式，缩略图只显示
  本槽的角和棱）与六个分类（基础：2-Look CMLL、EO4A；进阶：CMLL、OH CMLL、SBLS、LSE-EOLR），
  点哪个下面只显示哪个；每个情况配平面图或 3D 图并可点开看公式演示。
  通用公式库与训练不再展示这些桥式分类。训练复用计时、成绩和平面展开图。
- **赛事辅助**：默认生成**非官方**近官方练习打乱并大字翻页；可打开 TNoodle
  导出的 ZIP 或 Interchange JSON 做核对（ZIP 有密码时需输入）。整场包可按项目 / 轮次 / 组别筛选，并支持方向键翻页、展开图、状态核对、打印当前组、复制本条和下载当前包。也可打开电脑展示 PDF。近官方生成覆盖官方 17 项。JSON 粘贴 / 复制收在高级区。正式 WCA 比赛仍须使用官网
  TNoodle JAR；本页不是官方 scramble program。
- **架构与依赖**：分栏连线架构导图（板块卡片 + 依赖连线 + 右侧详情）、
  模块 import 依赖清单和外部依赖说明；
  数据由 `tools/build-arch-map.mjs` 从源码生成，页面本身不加载公式或计时模块；
  快照与源码不同步时 `tests/arch-map-drift.test.mjs` 会失败。
- **ZB 编码**：首页 `ZB编码` 入口，提供 472 条 ZBLL 状态的三位短码表
  （类 + 角码 + 棱码）和状态出码工具；每条码配一句动作白话和箭头图，位置可切换
  中文或官方字母，并可按四步向导看着魔方读码。公式库里的 ZBLL 保持原样。
  规则见 [`docs/zb-encoding.md`](./docs/zb-encoding.md)。
- **计时与统计**：15 秒观察、单次 / mo3 / ao5 / ao12 / ao50 / ao100，
  成绩历史支持 +2、DNF、备注、删除、当前分组导出 / 导入和补录；统计区显示最近成绩曲线，
  以及次数 / 罚时占比、近窗均值与 σ / 最佳最差、趋势折线、近 100 把分布与近几日汇总。
  设置里可导出 / 导入计时、训练、模拟比赛与双面 ZBLL 的全量备份。
- **模拟比赛**：首页第 5 个入口，可选全 WCA 项目（除 FTO），按项目使用
  ao5 / mo3 / bo3；多盲为 bo1，可选 2–66 颗并按「复原 − 未复原」计分；最少步
  填写步数。可生成项目的打乱与「赛事辅助」共用近官方路径（非正式 WCA scramble
  program）。进入前选择线下计时器或网站在线计时；打乱图默认隐藏，用「核对打乱」
  展开。每轮成绩按项目保存在 `td_competition_<项目>`，不写入普通计时记录。
- **WCA 全项目**：覆盖 17 个官方项目，打乱在本地 worker 中生成
  （3x3–7x7、金字塔、斜转、魔表、SQ1、五魔方）；盲拧项目由 cubing.js
  提供随机朝向打乱，本地不可用时也由 cubing.js 兜底。计时和训练状态使用
  本地六面平面展开图（SQ1 为上下两层俯视图，Skewb / Pyraminx / 五魔方
  为本地离线状态模拟的展开图）。
- **公式库**：CubeRoot 公式覆盖三阶 / 二阶 / 四阶 / 五阶 / 六阶 / 五魔方 /
  金字塔 / 斜转 / SQ1；FTO 数据保留但入口暂时隐藏。统一按「状态 → 公式」浏览，
  点状态看公式和 3D 状态；三阶 / 二阶支持家族二级分类，状态卡进入视口才渲染。
  盲拧、魔表、单手暂不接入。
- **状态缩略图**：计时 / 训练使用完整六面平面图；公式库保留原有 3D，
  3D 加载失败时降级为平面图。绘制细节见
  [`docs/formula-thumbnails.md`](./docs/formula-thumbnails.md)。
- **公式训练**：独立训练页复用现有分组与套训练；一步 LSLL（579,368 条
  最优解）和两步（ZBLS + ZBLL/PLL）均可选择，公式按需加载。
- **专项训练**：提供“六格观察训练”“角块识别”和“双面 ZBLL 训练”。六格观察从三阶 PLL
  随机出题，按 4 / 3 / 2 个相邻侧面显示顶行并做八选一，21 个位次为一轮；
  角块识别用 cubing.js 渲染复原态 3D 三阶魔方，高亮角位带防重复冷却，
  除 DBL 外保持默认视角，只有 DBL 转到顶前左查看；从 8 个方向随机的角块中
  选出该角位上的角块。两者都即时校验答案。双面 ZBLL 一把打乱同时装顶层与
  底层各一个 case，进入即待命计时，可按单个状态或整条打乱计时、也可只看公式
  不计时；打乱由状态求解取逆生成，只含面转；成绩按 case 记录，可标 +2 / DNF，
  DNF 与偏慢的 case 会提高出题频率。
- **FMC 分步训练**：独立 `fmc.html` 页，按 EO → DR → HTR 三步练状态识别：
  3D 魔方使用 cubing.js `twisty-player`（CDN 加载失败时降级为六面完整平面展开图）；EO 用下方
  12 个位置按钮多选坏棱，提交后标出选对 / 选错 / 漏选；拖动 3D 视图空白区域可
  切换观察视角（只改相机角度，不转体），也可复位视角；DR 选出三项条件（角朝向、
  棱朝向、E-slice 棱居中）；HTR 区分 HTR / 假 HTR / 尚未 DR。状态由本地三阶块模型
  生成与判定，页面内累计正确率与连对，不写入成绩或 localStorage。
- **桥式量化（`roux.html` 开发工具）**：支持桥式记号（M / E / S、宽层、转体），
  可把已有解法按 FB / SB / CMLL / LSE 自动分段并统计 STM；P1 在底棱 LD / RD
  完成后，按 FL → LB → FR → RB 四槽搭完双桥：默认使用可背诵成套公式（CubeRoot
  F2L 41 条按转体映射到四槽 + 底层/异槽抽块触发 + AUF），也可切最短公式表
  （覆盖 1,884 个可达状态、1,879 条非空公式）；只到双桥搭完，CMLL / LSE 待接社区公式。
- **盲拧**：首页 `盲拧` 入口，页内分「编码块」和「公式块」。编码块提供彳亍编码表
  （黄顶红前，角块缓冲 URF、棱块缓冲 UF）和编码练习（可只练角 / 只练棱 / 角+棱；
  对完答案后按字母对挂接三循环公式）；公式查询覆盖 CubeRoot 角 378 / 棱 440，
  并支持字母对直查与反向 / setup 回退。

## 开发

```bash
# Linux / macOS
node tools/serve.mjs --port 8903
```

```powershell
# Windows PowerShell 5.1
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903
# 打开 http://127.0.0.1:8903/index.html
```

本地服务是单线程串行模型，不用于并发性能基准。Windows PowerShell 5.1
没有原生 `BrotliStream` 时默认使用进程内 gzip；只有加 `?enc=br` 才显式调用
Node Brotli 后备。Linux / macOS 用 Node 版 `tools/serve.mjs`，原生 brotli + gzip。
压缩结果缓存在系统临时目录，第二次请求通常可低于 30 ms。

安装开发依赖并做静态检查（仅开发期，不影响 `index.html` 直接运行）：

```bash
npm install
npm run lint
```

静态检查需要 Node 20.19+（22.13+ 或 24+）。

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

两步 LSLL 数据和分类元数据由 `tools/fetch-lsll.ps1` 生成；一步大类文件从
CubeRoot case API 生成并随仓库提供，每类单独存放，避免首屏加载全部公式。

3x3 引擎坐标级统计（本机 JS 引擎，跨平台）：

```bash
node tools/analyze-333.mjs          # 四张剪枝表的状态数 / 覆盖率 / 深度直方图
node --test tests/wca-333-analyze.test.mjs
```

与原生 cube48opt Opt6 表交叉验证用 `tools/native-333.mjs`：Windows 直接跑
`cube48opt-research.exe`；Linux 会自动探测移动硬盘上的 cuberoot-native 目录
（表为平台无关二进制，可直接读），但 .exe 需要 wine，并用
`--bin "wine <路径>"` 或 `CUBE48OPT_BIN` 指定，详见脚本头部注释。

## 归档与参考资料

**仅供查阅**的参考材料不在本仓，统一放在私有知识库
[`tdtimer知识参考`](https://gitee.com/td-18/tdtimer-zhishi-cankao)
（`td-18/tdtimer-zhishi-cankao`）的 `references/`：

| 材料 | 知识库路径 |
| --- | --- |
| CubeRoot 三阶最优解调研档案 | `references/cuberoot-333opt-reference.md` |
| CubeRoot CFOP 多阶段求解器存档 | `references/cuberoot-cfop-std-solver/` |
| WCA M0 / M1 里程碑代码归档 | `references/wca-m0-code.md`、`references/wca-m1-code.md` |

对应的 `wca-m0.zip`、`wca-m1.zip` 只存在于 Windows 机器的历史提交中，
内容可由 Git 历史还原。

## 目录

```text
index.html         功能板块首页（无外部脚本，纯 SVG 平面展开图）
timer.html         计时页
formula.html       公式浏览页
training.html      公式训练页
fmc.html           FMC 分步识别训练页
bridge.html        桥式板块页（基础 / 进阶公式与训练）
competition.html   模拟比赛页
zbll.html          ZB 编码页
zbll-guide.html    ZB 编码说明页
bld.html           盲拧页
arch.html          架构与依赖（板块导图 / 模块依赖 / 外部依赖）
solver.html        求解器开发工具
roux.html          桥式量化开发工具
sq1-preview.html   SQ1 缩略图调试预览
src/               模块入口、页面逻辑与本地打乱求解器
data/              公式、打乱池与求解器数据
docs/              分类与缩略图细节、项目 AI 文档（docs/ai/）
tests/             Node 测试
tools/             本地静态服务器、数据抓取与浏览器冒烟页
```

AI / 多 agent 协作约定见 [`AGENTS.md`](./AGENTS.md)，
项目专属文档在 [`docs/ai/`](./docs/ai/README.md)。

## 许可

本项目以 **GPL-3.0-only** 分发。完整许可证见 [`LICENSE`](./LICENSE)。

第三方组件、来源和授权状态见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

特别注意：

- 4x4 求解器来自 csTimer（GPLv3）。
- cubing.js 通过 CDN 动态加载（MPL-2.0 OR GPL-3.0-or-later）。
- CubeRoot / 魔方根公式库按 CubeRoot Pro 会员特权转载：本人以年度会员身份
  从 CubeRoot 处转载公式库至本站；CubeRoot Pro 仅允许会员转载，本站无二次
  下发公式库的权利。该限制仅针对公式库内容，项目自有代码仍按 GPL-3.0-only
  分发。具体公式与 CubeRoot 官方说明见
  <https://cuberoot.me/zh/membership>。

## 四阶打乱说明

四阶使用本地三子阶段随机状态求解器。首把在求解器建表完成前读取 200 条
约 9 KB 的离线兜底池，之后由本地 worker 生成；求解器失败时回退 10,000 条
离线池，再失败交给 cubing.js。打乱仅供个人计时训练，不适合正式 WCA 比赛。

Copyright (C) 2026 TDtimer contributors.
