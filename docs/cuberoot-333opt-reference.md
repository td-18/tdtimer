# CubeRoot 三阶最优解求解器：开源信息与引用档案

> 调研日期：2026-12-08。信息源：公开仓库 `2017YANR02/cuberoot.me` 本地克隆
> （HEAD `f0c18f09b0cf4c480d68e5a49e866a80bcaec5dc`）内的文档与源码，以及文中
> 所列公开链接。本文是调研/引用档案，**不代表 TDtimer 已引入其中任何代码或数据**。

## 结论摘要

- 「CubeRoot 的三阶最优解」= 其仓库内 `solver/experiments/cube48opt-rust/` 的
  独立 Rust/WASM 研究移植；移植对象是 cs0x7f（陈爽）的 cube48opt——原版只
  公开了 WASM 产物，核心源码未公开。
- 两者都以 HTM 全局最短解为目标（IDA* + 模式数据库，H48 谱系）。
- 可用性现实：剪枝表巨大（原版 Opt1 约 30.4 MB → Opt9 约 15,565 MB；Rust
  Opt10 主表约 29 GB），静态站不可内嵌；CubeRoot 的浏览器对照中，仅加载
  Opt8 主表就触发了约 9.8 GB 的 RSS 上限保护。
- CubeRoot 自身没有把求解器上线给用户求解，而是**离线**用它预计算双底 ZBLL
  配对打乱题库（243,049 条），线上只发数据。
- 对 TDtimer：不引入求解器本体；若未来要"最优化的双面 ZBLL 打乱"，可行路径
  与 CubeRoot 相同——离线生成数据文件再引用，届时在 `THIRD_PARTY_NOTICES.md`
  **新增**条目（AGENTS.md 第 31 行仅禁止删除该文件的既有记录，新增允许）。

## 原版：cs0x7f cubeopt-wasm

| 项 | 内容 |
| --- | --- |
| 仓库 | https://github.com/cs0x7f/cubeopt-wasm |
| 演示 | https://cstimer.net/cubeopt/ |
| 作者 | 陈爽（cs0x7f，同为 csTimer / min2phase 作者） |
| 算法 | IDA* + 模式数据库；cube48opt1–9 求解 HTM 全局最短，表约 30.4 MB → 15,565 MB |
| 开源程度 | 部署仓库（固定 `1733d1f1…`）仅含网页、Worker、Emscripten `.mjs` 与编译后 `.wasm`，无 C/C++ 搜索 / 坐标 / 建表源码；其 `cs0x7f/cubeopt` 核心源码链接核对时 404。作者另有 C++ 基准仓 `cs0x7f/cube_solver_test`。**核心不完整公开，不能当作常规开源依赖引入。** |

依据：cuberoot.me 仓库 `docs/data/solvers/h48-algorithm-research.md`（L154–162）。

## CubeRoot 的 Rust 移植（solver/experiments/cube48opt-rust）

- 位置：公开仓库 `https://github.com/2017YANR02/cuberoot.me` 内
  `solver/experiments/cube48opt-rust/`（Opt1–10、H10 融合、泛化 H0–H10）。
  仓库整体 **GPL v3**（README 注明 vendored 组件沿用各自许可）；其研究文档
  自述"组合程序采用 GPL-3.0-or-later，原 MIT 来源与许可单独保留"。
- 性质：对闭源原版 WASM 的**逆向研究移植**。CubeRoot 文档明确"这里的最优性
  是项目契约，尚未对其闭源核心作独立完整性审计"——引用时应保留该免责表述，
  不得宣称"验证过的官方实现"。
- 表体积：Rust Opt10 主表 `cuberoot-opt10.dat` 31,130,911,744 字节（约 29 GB）；
  H10 表 30,336,314,216 字节。
- 公开基准（同语料、Node 单轮不预热，节点数口径两侧不同义，不能直接换算为
  "搜索减少百分比"）：
  - Opt8 / WCA100 / 4 线程：Rust 1,717,133,808 vs 原版 2,384,839,394
  - Opt9 / WCA1000 / 16 线程：Rust 9,983,318,127 vs 原版 13,926,702,773

依据：`docs/data/solvers/h48-algorithm-research.md`、
`docs/data/solvers/optimal-solver-benchmark.md`、`docs/contributing/compute.md`、
`solver/README.md`。

## CubeRoot 双底 ZBLL 训练器的实际用法（与 TDtimer 双面 ZBLL 最直接相关）

- 离线用 Opt10 求解器计算 7,555,446 个规范状态，导出 **243,049 条**双底配对
  打乱（本地版本 `dbb361143e883990`：493 case = 472 ZBLL + 21 PLL；数据约
  5.1 MB）。
- 纯 ZBLL 的 222,784 对平均 16.423437 → 15.088916 HTM（205,903 对变短，最多
  省 3 步）。
- 线上页面（`/timer` 双底模式、`/alg/double-zbll-about` 统计页）只消费预计算
  题库，不加载求解表；出题时再按 8 种握持方向择优并做无转体旋转。

依据：`docs/product/timer/double-zbll-trainer.md`。

## 与 TDtimer 的关系、引用与许可落点

- TDtimer 仓库现状：实验路径可按需加载 **Opt1 / Opt2** 剪枝表字节
  （`data/333-native-opt/`，MIT 生成器产出；纯 JS 解码，见 `nativeH48Pdb.js`），
  **未引入** cubeopt / cube48opt 求解器代码或 WASM 运行时。
  `vendor/cstimer-scramble/lib/min2phase.js` 是 csTimer 两阶段 3x3 求解组件，
  随四阶 Threephase vendor 原样提取，与 cubeopt 无关；csTimer / min2phase 的
  许可已在 `THIRD_PARTY_NOTICES.md` 登记；Opt 表许可同文件另条。
- TDtimer 双面 ZBLL 打乱现为「合成状态 → cstimer 同款 min2phase 解回还原态
  → 取逆」，输出只含 URFDLB 面转；求解器按需注入，失败时回退原代数构造
  （两段逆公式 + 朝向补偿）。min2phase 是两阶段近似解，不是全局最优——若
  日后想对标 CubeRoot 的"平均 15.09 HTM"水平，路径是离线预计算 + 数据文件，
  而不是把求解器搬进站。
- 许可落点约定：
  1. **仅调研/参考（现状）**：本文档即可，不动 `THIRD_PARTY_NOTICES.md`。
  2. **引入 CubeRoot 的 GPL 代码**：TDtimer 同为 GPL-3.0-only，许可兼容；在
     `THIRD_PARTY_NOTICES.md` 新增条目并保留其许可文件。
  3. **引入其预计算题库数据**：CubeRoot Pro「仅会员转载、无二次下发」的限制
     只针对其公式库内容（见 `licenses/README.md`）；双底题库是否可转载未在
     文档中授权，需另行向作者确认，勿默认沿用现有公式库转载授权。
  4. **直接用原版 cubeopt-wasm 的 WASM**：许可不明（部署仓未见 LICENSE），
     核心未开源，不建议线上依赖。

## 引用速查

- CubeRoot 仓库：https://github.com/2017YANR02/cuberoot.me （GPL v3，
  调研时 HEAD `f0c18f09b0cf4c480d68e5a49e866a80bcaec5dc`）
- 原版 WASM：https://github.com/cs0x7f/cubeopt-wasm ；演示
  https://cstimer.net/cubeopt/
- 关键路径：`solver/experiments/cube48opt-rust/`（移植）、
  `docs/data/solvers/h48-algorithm-research.md`（算法与上游考据）、
  `docs/data/solvers/optimal-solver-benchmark.md`（公开基准）、
  `docs/product/timer/double-zbll-trainer.md`（双底题库用法）
- CubeRoot 公式库转载授权说明（TDtimer 既有引用）：
  https://cuberoot.me/zh/membership ，见 `licenses/README.md` 与
  `THIRD_PARTY_NOTICES.md`
