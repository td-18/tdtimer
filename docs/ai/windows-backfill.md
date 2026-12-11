# Windows 硬盘内容盘点与 Linux 补全记录

生成时间：2026-12-06（Linux / Ubuntu 24.04，KESU 移动硬盘只读盘点）

> 历史记录：本文为当时的硬盘盘点与补全记录，不代表当前仓库状态。

## 1. 硬盘上的 tdtimer 相关位置（均未改动，仅读取）

| 位置 | 性质 | 状态 |
| --- | --- | --- |
| `openclaw/workspace/tdtimer-main.bundle` | Git bundle，单提交 `ab570c4`（2026-11-25，156 文件） | 已克隆到临时目录比对并补全 |
| `openclaw/workspace/tdtimer-push-handoff.md` | 推送交接单（提交清单、远端、备用通道） | 已通读，信息并入本报告 |
| `Documents/默认项目/` | 主工作仓库，HEAD=`b1468f0`（角块识别），含分支 `蓝牙尝试`、`预加载重排` 等与 `ai-docs/` 私有资料库 | 与本地 HEAD 同源同提交 |
| `Documents/deepseek-harness/default-workspace/repos/tdtimer/` | Gitee 快照（180 文件，含 `edgeone.json` EdgeOne 部署配置） | 较旧分叉，见 §4 |
| `AppData/Local/ms-playwright/daemon/.../tdtimer*.err` | 15 个浏览器冒烟测试 stderr 日志 | 全部为 0 字节空文件，无信息量 |
| `Documents/cuberoot-native/` | CubeRoot 原生求解器研究仓库（Rust + WASM + 表数据） | 是 native-333 交叉验证的依赖，见 §3 |

## 2. 版本结论

- 本地 Linux 仓库（`~/Documents/Codex/2026-12-06/new-chat/outputs/tdtimer`）
  HEAD = `b1468f0`，比 bundle 的 `ab570c4` **更新**；bundle 独有的只是
  3x3 分析工具 4 件套和 M0/M1 归档。
- 硬盘主仓库工作区与本地内容一致，差异仅为 CRLF 换行；且硬盘工作区
  **没有** `tools/serve.mjs`——Linux 版静态服务器是本地移植新增的
  （提交 `8242af3`），方向相反（Windows → Linux 适配已完成）。
- 硬盘上不存在任何 Linux 版 tdtimer 工程；本次即按"硬盘有、本地缺"
  的方向补齐。

## 3. 本次补全清单（提交 a402014）

| 文件 | 来源 | Linux 处理 | 验证 |
| --- | --- | --- | --- |
| `src/scramble/wca/puzzles/333/analyze.js` | bundle | 纯 JS，跨平台直接可用 | 通过 |
| `tests/wca-333-analyze.test.mjs` | bundle | 同上 | `node --test` 3 项通过 |
| `tools/analyze-333.mjs` | bundle | 同上 | 实跑输出四表统计正常 |
| `tools/native-333.mjs` | bundle | **移植**：原硬编码 `C:/Users/Administrator/...` 改为跨平台探测——Windows 路径存在则用之；否则按 glob 探测 `/media/*/KESU/Documents/cuberoot-native/solver/tables/cubeopt/opt6` 等挂载点；`--bin` 支持 `"wine <exe>"` 形式并校验执行器存在 | 语法检查通过；无 wine 时报错清晰、退出码 2 |
| `wca-m0-code.md` / `wca-m1-code.md` | bundle | 文本归档，直接补入 | — |
| `README.md` 增补 | 本次撰写 | 记录 3x3 统计工具用法与归档说明 | 全量测试后提交 |

回归验证：`node --test tests/*.test.mjs` 共 **242 项全部通过**。

## 4. 无法（或不宜）补全清单

| 项目 | 原因 | 建议 |
| --- | --- | --- |
| `wca-m0.zip` / `wca-m1.zip` | 历史交付归档包，内容与 `wca-m*-code.md` 及 Git 历史重复；zip 内为 Windows 反斜杠路径 | 不入库；如需原件可从 bundle `git show ab570c4:wca-m0.zip` 导出 |
| `native-333.mjs` 的原生对照运行 | 硬盘只有 Windows `.exe`（cube48opt-rust，AVX2/AVX-512 专用 SIMD）；本机未装 Rust 工具链也未装 wine | 三选一：① `sudo apt install wine` 后用 `--bin "wine <exe路径>"`；② 装 Rust ≥1.89 在 Linux 重编译（需 x86-64-v3+ CPU）；③ 只用纯 JS 的 `analyze-333.mjs`（已可用） |
| Opt6 原生剪枝表（约 1.9 GB，`h48prun31h6.dat` 等） | 体积大且属 cuberoot-native 研究仓，不是 tdtimer 仓库内容 | 保持在硬盘原位，脚本运行时直接引用挂载路径即可 |
| `ai-docs/`（硬盘主仓库内私有 AI 资料库） | `.gitignore` 明确排除、标注"仅本机使用，不入库" | 若要在 Linux 沿用，手动复制到本地 AI 资料库约定位置，勿提交 |
| `edgeone.json`（repos 快照副本独有） | 属腾讯云 EdgeOne 部署实验，非当前 Cloudflare Pages 部署链路，且不在 bundle 提交内 | 需要时从该快照单独取回评审 |
| `蓝牙尝试` 分支（`f0ada35`，基于 ab570c4） | 其 GAN 蓝牙内容已经由 main 演进吸收（`src/hardware/*` 已在本地） | 无需补；分支本身留在硬盘仓库可查 |
| `.openclaw-acp-batch.json`、`_dbg.mjs`、`_run222.mjs`、`tools/analyze-222.mjs` | 交接单第 3 节明确的临时/废弃产物（222 分析器草稿结果有误，标注"不要推送"） | 有意不补 |

## 5. 硬盘侧遗留观察

- `Documents/deepseek-harness/default-workspace/tdtimer`（另一副本）Git 对象
  损坏（`您的当前分支似乎已损坏`），无法读出有效历史；其内容可由主仓库覆盖，
  不必抢救。
- 交接单中 GitHub 远端账号当时"待定"，本地仓库现已配置
  `github → https://github.com/td-18/tdtimer.git`，该项已闭环。
