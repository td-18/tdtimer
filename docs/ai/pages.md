# 页面登记表

本表登记仓库根目录与 `tools/` 的每个 HTML 页面。`tests/pages-metadata.test.mjs` 校验：
页面必须登记、登记的文件必须存在、`<title>` 必须与本表逐字一致、标题不得重复。

`tools/*.html` 是开发检查页，没有站内入口，但同样纳入标题与登记校验。

| 页面 | 标题 | 类型 | 说明 |
| --- | --- | --- | --- |
| `index.html` | `TDtimer` | 生产 | 首页：上下两组功能入口 |
| `timer.html` | `TDtimer · 计时` | 生产 | 计时、蓝牙、设置 |
| `training.html` | `TDtimer · 训练广场` | 生产 | 训练广场：公式训练与专项训练项目入口 |
| `tutorial.html` | `TDtimer · 教程` | 生产 | 四条学习路线：理论、交互演示与对应训练入口 |
| `fmc.html` | `TDtimer · FMC 训练` | 生产 | FMC 分步识别与训练：EO 找坏棱、DR 条件判断、HTR / 假 HTR 分类 |
| `competition.html` | `TDtimer · 模拟比赛` | 生产 | 全 WCA（含 FTO）模拟比赛；多盲 bo1 |
| `event-assist.html` | `TDtimer · 赛事辅助` | 生产 | 近官方练习打乱大字展示；可打开 TNoodle ZIP / JSON / PDF 核对 |
| `formula.html` | `TDtimer · 公式` | 生产 | 公式库 |
| `bld.html` | `TDtimer · 盲拧` | 生产 | 盲拧编码与公式 |
| `zbll.html` | `TDtimer · ZB 编码` | 生产 | ZB 编码页 |
| `zbll-guide.html` | `TDtimer · ZB 编码逻辑` | 生产 | ZB 编码逻辑说明 |
| `arch.html` | `TDtimer · 架构与依赖` | 生产 | 分层架构导图、依赖清单与技术栈分工，首页固定排最后 |
| `bridge.html` | `TDtimer · 桥式` | 生产 | 桥式板块：公式（顶部选择双桥四槽与基础 / 进阶分类）与训练 |
| `solver.html` | `求解 · TDtimer` | 生产 | 求解板块：三阶（HTM 最优 / 完整解 / DR / 候选）与二阶（多解 / 方法向） |
| `roux.html` | `桥式量化 · TDtimer` | 开发 | 桥式解法分段量化与双桥逐槽公式生成 |
| `sq1-preview.html` | `SQ1 3D 缩略图预览` | 开发 | SQ1 3D 调试预览 |
| `tools/alg-search-check.html` | `求解器自检` | 开发 | 求解器冒烟检查 |
| `tools/sq1-ref-check.html` | `SQ1 参考：twisty-player` | 开发 | SQ1 参考实现对照 |
| `tools/sq1-thumb-check.html` | `SQ1 缩略图渲染检查` | 开发 | SQ1 缩略图渲染检查 |
| `tools/wca-m0-check.html` | `WCA M0 check` | 开发 | WCA M0 打乱检查 |
| `tools/wca-m1-check.html` | `WCA M1 3x3 check` | 开发 | WCA M1 3x3 打乱检查 |
| `tools/wca-m1-more-check.html` | `WCA M1/M2/M3/M4 · 2x2 / Pyra / Skewb / Clock / SQ1 / 5-7 / Megaminx check` | 开发 | WCA M1/M2/M3/M4 多项打乱检查 |
