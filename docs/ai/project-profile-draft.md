# TDtimer — 项目档案（Linux 侧）

> 历史草稿：本文件是 AI 资料库「项目/tdtimer.md」的 Linux 迁移草稿，尚未合并；
> 当前权威信息见仓库 `AGENTS.md` 和资料库的项目档案。硬盘回来后与
> Windows 版 `ai-docs/项目/tdtimer.md` 合并，冲突以双方最新时间戳为准。
> 通用规则见资料库 `preferences.md` / `workflow.md`；项目硬性约束以仓库
> `AGENTS.md` 为唯一入口，此处只记事实与位置。

## 基本信息

- 性质：纯静态、无构建的 WCA 魔方计时器（HTML + CSS + 原生 ES Module）
- 许可：GPL-3.0-only；公式库内容受 CubeRoot Pro 转载限制（见 THIRD_PARTY_NOTICES.md）
- 远端：`gitee → https://gitee.com/td-18/tdtimer.git`、`github → https://github.com/td-18/tdtimer.git`，默认分支 `main`
- 线上：GitHub Pages `https://td-18.github.io/tdtimer/`；Cloudflare Worker 生产服务名 `tdtimer-gitee`

## Linux 工作副本

- 路径：`~/Documents/Codex/2026-12-06/new-chat/outputs/tdtimer`
- 来源：Windows `C:\Users\Administrator\Documents\默认项目`（HEAD `b1468f0`），
  2026-12-06 迁移；差异仅 CRLF。
- 开发环境：Ubuntu 24.04 / Node v24.23.0；本地服务 `node tools/serve.mjs --port 8903`
  （Windows 用 `tools/serve.ps1`，行为对齐）。
- 验证口径：`node --test tests/*.test.mjs`（当前 242 项全过）。

## 硬盘（KESU）上的相关位置

| 位置 | 内容 |
| --- | --- |
| `openclaw/workspace/tdtimer-main.bundle` | 2026-11-25 历史备份（`ab570c4`，156 文件） |
| `openclaw/workspace/tdtimer-push-handoff.md` | 推送交接单 |
| `Documents/默认项目/` | Windows 主仓库 + `ai-docs/` 私有资料库 |
| `Documents/deepseek-harness/default-workspace/repos/tdtimer/` | Gitee 旧快照（含 edgeone.json） |
| `Documents/cuberoot-native/` | 原生求解器研究仓（Rust/WASM/Opt6 表 1.9GB），native-333 交叉验证依赖 |

## 本次迁移完成的关键事项（2026-12-06）

1. bundle 独有 8 文件中 6 个已补入（zip×2 有意不入库，见 windows-backfill.md §4）。
2. `tools/native-333.mjs` 完成 Linux 移植：自动探测 KESU 挂载点上的 cuberoot-native
   表目录；`.exe` 需 wine（`--bin "wine <exe>"` 或 `CUBE48OPT_BIN`）。
3. 提交链：`a402014`（补全+移植）→ `f5f3817`（盘点报告）→ 日志提交（实时）。
4. 全程硬盘只读；13:19:58 硬盘被物理拔出且 NTFS 标记脏，重连后建议先做卷检查。

## 待办

- [ ] ai-docs 资料库整体同步到本机（授权已获得，等硬盘重连）
- [ ] 推送 `a402014..HEAD` 到 gitee/github（等用户确认）
- [ ] 安装 wine 或 Rust ≥1.89 后跑通 native-333 交叉验证
- [ ] KESU NTFS 健康检查（非正常卸载一次）
