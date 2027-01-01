# TDtimer

一个支持 WCA 全项目的本地打乱计时器，纯静态页面，手机触控优先。

## 功能

- **深浅主题**：全站默认深色（紫色强调），首页 hero 右侧与计时页设置弹窗可切回浅色并记住选择；主题偏好只存本机 localStorage，不进入全量备份。
- **手机端适配**：全站带安全区与防竖屏横向溢出；计时页竖屏单列（打乱 / 计时 / 平面图 / 历史 / 统计卡片），横屏左右两栏（打乱与计时 | 平面图与历史最近 3 条，统计在折叠线以下），比赛页横屏首屏完整。
- **计时与成绩**：计时页为单屏仪表盘（打乱通栏、计时数字与平面展开图并排，下方历史与 6 张统计卡片同时显示）；WCA 18 个官方项目（含 FTO）的打乱与计时，FTO 打乱支持面转 / `2X` 切片 / 小写宽层记法，本地生成的打乱会写出切片与小写宽层，并展示为本地自渲染的八面展开图；支持 15 秒观察、单次 / mo3 / ao5–ao100；成绩历史支持 +2、DNF、备注、删除、补录和当前分组导出 / 导入；统计区含最近成绩曲线、次数与罚时占比、近窗均值与 σ、最佳 / 最差、趋势折线、近 100 把分布与按日汇总。成绩按分组存入 IndexedDB，首次访问自动迁移旧数组并保留迁移前备份。设置只在计时页，可导出 / 导入计时、训练、模拟比赛、双面 ZBLL、AUF 自定义公式与计时偏好的全量 JSON 备份；蓝牙入口当前仅显示暂不可用提示。
- **首页十一模块**：上层 `计时`、`公式`，下层 `训练`、`教程`、`ZB编码`、`模拟比赛`、`赛事辅助`、`盲拧`、`FMC 训练`、`桥式`、`架构与依赖`。各功能页独立加载，`架构与依赖` 固定排在最后。
- **公式库**：CubeRoot 公式覆盖三阶 / 二阶 / 四阶 / 五阶 / 六阶 / FTO（Bencisco 8 套 355 题、493 条公式，含同题备选）/ 五魔方 / 金字塔 / 斜转 / SQ1。按「状态 → 公式」浏览，状态配 3D 演示或平面缩略图，详情页只保留一个 3D 演示、公式在右侧竖列切换，3D 加载失败时降级为平面图；PLL / ZBLL 详情可保存本机自定义公式并设为该 case 默认使用原公式或自定义，普通公式训练、提前观察 AUF 与双面 ZBLL 训练统一遵循；一步 LSLL 按大类按需加载。绘制细节见 [`docs/formula-thumbnails.md`](./docs/formula-thumbnails.md)。
- **训练广场**：训练项目卡片直接排列在 `training.html`，含公式训练与六格观察训练、角块识别、双面 ZBLL 训练、提前观察 AUF（PLL / ZBLL）、四阶 Yau、五阶 Redux / Freeslice 等专项训练。公式训练的分组 / 套复用公式库分类与计时记录，覆盖层先（社区通用七步入门）、CFOP 入门（2-Look OLL / PLL）、CFOP、CFOP 进阶以及各高阶与异形项目；支持两步 LSLL（ZBLS + ZBLL/PLL）和一步 LSLL（579,368 条最优解）。
- **教程**：独立 `tutorial.html`，五条路线：层先、CFOP、桥式、NxN（二阶 / 四阶 / 五阶 / 六阶，二阶覆盖 Ortega / CLL / EG / TEG / LS1–LS9）、异形（五魔方 / 金字塔 / 斜转 / SQ1 / FTO，FTO 含入门九节课：块型记号、白色中心、两组白角、侧中心、最后白角、顶层三对、两步收尾、层先法与进阶选式）；NxN、异形可按具体项目筛选（全部 / 各项目），选中后目录只列该项目的课程并自动打开第一课。每节课包含目标、要点、步骤、常见错误与可操作公式演示（3D 拖动旋转 + 上一步 / 下一步 / 自动播放，3D 不可用时降级平面图），底部「对应训练」按钮跳到训练广场或桥式页并自动预选分类开始训练。
- **ZB 编码**：472 条 ZBLL 状态的三位短码表（类 + 角码 + 棱码）、动作读法（白话 + 箭头图）和四步出码向导；规则见 [`docs/zb-encoding.md`](./docs/zb-encoding.md)。
- **模拟比赛**：WCA 18 个官方项目（含 FTO），按项目使用 ao5 / mo3 / bo3 / bo1；多盲可选 2–66 颗，最少步填写步数。可选线下计时器或页内计时，成绩按项目单独保存，不写入普通计时记录。
- **赛事辅助**：默认生成非官方近官方练习打乱，覆盖官方 18 项（含 FTO，本地启发式随机状态）；可打开 TNoodle 导出的 ZIP、Interchange JSON 或展示用 PDF 核对，支持按项目 / 轮次 / 组别筛选、方向键翻页、平面展开图、状态核对、打印当前组、复制本条与下载当前包。正式 WCA 比赛仍须使用官网 TNoodle JAR；本页不是官方 scramble program。
- **盲拧**：彳亍编码表（黄顶红前，角块缓冲 URF、棱块缓冲 UF）与编码练习（可只练角 / 只练棱 / 角+棱）；公式查询覆盖 CubeRoot 三循环公式角 378 / 棱 440，支持字母对直查、反向与 setup 回退，3D 预览按需加载。
- **FMC 训练**：独立 `fmc.html`，按 EO → DR → HTR 三步练状态识别；3D 魔方使用 cubing.js `twisty-player`，失败时降级为六面完整平面展开图；状态由本地三阶块模型生成与判定，页面内累计正确率与连对，不写入成绩或 localStorage。
- **桥式**：独立 `bridge.html`，分「公式 / 训练」。公式区顶部按「基础 / 进阶」两行分组：基础含 `per state` 下拉（FL / BL / FR / BR 四个槽位逐状态公式，点开四选一）、2-Look CMLL、EO4A 与底棱；进阶含左桥 / 右桥归组分类、`E-LS` / `C-LS` 两个下拉（各分前 F / 后 B 两项，每组 48 状态；E = 棱在槽、C = 角在槽，F = 前 FL / FR，B = 后 BL / BR；名称按位置类型 + 朝向字母编号，E-LS 为 `TH-*`、C-LS 为 `HT-*`）、2 个非标分类 `非标-F` / `非标-B`（标准态与 LS 之外的 776 个可达状态，前组 478、后组 298；名称按位置类型 + 朝向字母编号，如 `TS-a01`，T/H/S 分别表示顶层 / 本位 / 错误槽），以及 CMLL、OH CMLL、SBLS、LSE-EOLR、LSE-1（182 个规范类中 181 条非平凡基准公式，`H=<M,U2>` 短 setup 共轭 + 逆 + 镜像覆盖 11,520 个 LSE 状态；按 EO 家族分组，状态名 = EO 家族 · 错棱位置 · 置换环）。逐状态分类每状态一张卡，最多 5 条备选公式。训练复用计时、成绩与平面展开图。通用公式库与训练不再展示桥式分类。
- **架构与依赖**：板块连线导图、模块 import 依赖清单与外部依赖说明；数据由 `tools/build-arch-map.mjs` 从源码生成，快照漂移由测试守护。

开发工具页（无首页入口）：`roux.html` 用于桥式解法分段量化与双桥逐槽公式（默认可背诵成套公式，可切覆盖 1,884 个状态的最短公式表）；`solver.html` 用于公式候选、任意起止完整解、DR 与三阶 HTM 最优搜索实验；`sq1-preview.html` 用于 SQ1 缩略图调试。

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

本地服务是单线程串行模型，不用于并发性能基准。Windows PowerShell 5.1 没有原生
`BrotliStream` 时默认使用进程内 gzip，只有加 `?enc=br` 才显式调用 Node Brotli 后备；
Linux / macOS 用 Node 版 `tools/serve.mjs`，原生 brotli + gzip。

开发环境 Node.js 需满足 `^20.19.0 || ^22.13.0 || >=24`（本机固定版本见 `.nvmrc`），
用 `npm ci` 按 `package-lock.json` 安装开发依赖（仅开发期，不影响 `index.html` 直接运行）：

```bash
npm ci
npm run lint          # ESLint
npm run knip          # 未引用文件 / 依赖 / 漏声明检查
npm run docs:check    # 架构快照、能力索引、页面登记与文档同步检查
npm test              # node --test tests/*.test.mjs
```

改 `src/` 后重跑 `npm run arch:map` 更新 `data/arch-map.js`；文档或页面标题调整可用
`npm run docs:sync` 同步。定位单个失败用例时直接跑
`node --test tests/<文件>.test.mjs`。

刷新一步 LSLL 全量数据（从 CubeRoot case API 拉取，按镜像补齐未回填大类）：

```bash
node tools/fetch-lsll-full.mjs
# 只重建指定大类
node tools/fetch-lsll-full.mjs ap am f
```

两步 LSLL 数据和分类元数据由 `tools/fetch-lsll.ps1` 生成；一步大类文件从
CubeRoot case API 生成并随仓库提供，每类单独存放，避免首屏加载全部公式。

3x3 引擎坐标级统计：

```bash
node tools/analyze-333.mjs
node --test tests/wca-333-analyze.test.mjs
```

与原生 cube48opt 表交叉验证见 `tools/native-333.mjs` 头部注释。

## 归档与参考资料

**仅供查阅**的参考材料不在本仓，统一放在私有知识库
[`tdtimer知识参考`](https://gitee.com/td-18/tdtimer-zhishi-cankao)
（`td-18/tdtimer-zhishi-cankao`）的 `references/`：

| 材料 | 知识库路径 |
| --- | --- |
| CubeRoot 三阶最优解调研档案 | `references/cuberoot-333opt-reference.md` |
| CubeRoot CFOP 多阶段求解器存档 | `references/cuberoot-cfop-std-solver/` |
| WCA M0 / M1 里程碑代码归档 | `references/wca-m0-code.md`、`references/wca-m1-code.md` |

对应的 `wca-m0.zip`、`wca-m1.zip` 已从当前工作区移除，可从 Git 历史还原。

## 目录

```text
index.html         功能板块首页（无外部脚本，纯 SVG 图标）
timer.html         计时页（计时、统计、成绩、设置）
formula.html       公式库
training.html      训练广场（公式训练与专项训练项目入口）
tutorial.html      教程页（层先 / CFOP / 桥式 / NxN / 异形理论、演示与训练入口）
bridge.html        桥式板块页（公式与训练）
competition.html   模拟比赛页
event-assist.html  赛事辅助页
zbll.html          ZB 编码页
zbll-guide.html    ZB 编码说明页
bld.html           盲拧页
fmc.html           FMC 分步识别训练页
arch.html          架构与依赖（分层导图 / 模块依赖 / 技术栈与分工 / 外部依赖）
solver.html        求解器开发工具
roux.html          桥式量化开发工具
sq1-preview.html   SQ1 缩略图调试预览
tokens.css / styles.css / arch-map.css / tutorial.css   全站样式、架构页与教程页专用样式
formulas.js        公式数据入口，挂到 window.FormulaDB
src/               模块入口、页面逻辑与本地打乱求解器
data/              公式、打乱池与求解器数据
docs/              分类与缩略图细节、项目 AI 文档（docs/ai/）与实验记录
tests/             Node 测试
tools/             本地静态服务器、数据抓取与浏览器冒烟检查页
vendor/            第三方打乱源码
licenses/          第三方许可证文本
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
  从 CubeRoot 处转载公式库至本站；CubeRoot 公式内容仅限本站展示，不可二次分发，
  已隔离在 [`data/cuberoot/`](./data/cuberoot/LICENSE.md)（不适用 GPL-3.0-only，
  fork 时请先删除该目录）。该限制仅针对公式库内容，项目自有代码仍按 GPL-3.0-only
  分发。具体公式与 CubeRoot 官方说明见
  <https://cuberoot.me/zh/membership>。

## 四阶打乱说明

四阶使用本地三子阶段随机状态求解器。首把在求解器建表完成前读取 200 条
约 9 KB 的离线兜底池，之后由本地 worker 生成；求解器失败时回退 10,000 条
离线池，再失败交给 cubing.js。打乱仅供个人计时训练，不适合正式 WCA 比赛。

Copyright (C) 2026 TDtimer contributors.
