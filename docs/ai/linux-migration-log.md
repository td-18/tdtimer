# TDtimer Linux 迁移与补全日志

> 实时更新：每完成一步立即追加条目（UTC+8）。只读硬盘，所有写入都在本机。

## 2026-12-06

| 时间 | 事件 | 结果 / 证据 |
| --- | --- | --- |
| 13:04 | 开始盘点 KESU 移动硬盘 tdtimer 内容 | 定位 4 处副本 + bundle + 交接单 |
| 13:05 | `git clone` bundle → `/tmp/tddrive/repo`（临时目录，不动硬盘） | 156 文件，HEAD=`ab570c4` |
| 13:06 | 集合比对：bundle vs 本地 HEAD | bundle 独有 8 个文件；本地领先 118 个 |
| 13:06 | 硬盘主仓库 `Documents/默认项目` 对比 | 同 HEAD=`b1468f0`，仅 CRLF 差异；硬盘侧无 `tools/serve.mjs` |
| 13:06 | 补入 analyze.js / wca-333-analyze.test.mjs / analyze-333.mjs / native-333.mjs / wca-m0-code.md / wca-m1-code.md | 复制完成 |
| 13:07 | `node --test tests/wca-333-analyze.test.mjs` | 3 项通过（建表 783ms） |
| 13:08 | 实跑 `node tools/analyze-333.mjs --quiet` | 四张剪枝表输出正常，覆盖率 100% |
| 13:10–13:14 | `native-333.mjs` Linux 移植：KESU 挂载点 glob 探测、`--bin "wine <exe>"` argv 拆分、执行器缺失时报错退出 | 修一处 TDZ（nativeBin 先声明后使用）；无 wine 时提示清晰，exit 2 |
| 13:15 | README 增补 3x3 统计工具用法 + M0/M1 归档说明 | — |
| 13:16 | 全量回归 `node --test tests/*.test.mjs` | **242 项全部通过**，9.97s |
| 13:17 | 提交 `a402014`（补全 + 移植），工作区干净 | 未推送（待用户确认） |
| 13:18 | 撰写归纳报告 docs/ai/windows-backfill.md | 含无法补全清单 5 项 |
| 13:18 | 提交 `f5f3817`（docs） | 未推送 |
| 13:19 | 用户授权：ai-docs 完全权限、无需确认、日志实时更新 | — |
| 13:19:58 | **KESU 盘被物理拔出**（kernel: USB disconnect, device sda offline） | ntfs3 报 I/O error 并标记卷脏，属热拔未安全弹出 |
| 13:20–13:22 | 复查：设备节点消失，重插检测 2 次均无响应 | ai-docs 同步任务受阻 |
| 13:24 | 启动后台监视任务（约 12 分钟轮询），硬盘回来后自动只读复制 ai-docs → `~/ai-docs` 并盘点入库 | 见下方"监视结果" |

## 监视结果

（后台任务完成后自动更新）

## 当前状态

- tdtimer 补全：**已完成**（`a402014` + `f5f3817`，本地 main，未 push）。
- 硬盘数据抢救：bundle 完整克隆保留在 `/tmp/tddrive/repo`（含 `ab570c4` 全历史）。
- 待办（等硬盘重连）：
  1. ai-docs 私有资料库同步到本机（已获完全权限，直接读写本机侧，硬盘侧仍只读）；
  2. 校验硬盘重连后 NTFS 卷是否需要 `ntfsfix` / Windows chkdsk（本次非正常卸载）。
