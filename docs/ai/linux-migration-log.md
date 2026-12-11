# TDtimer Linux 迁移与补全日志

> 历史记录：2026-12-06 迁移日志，测试数量与状态为当时口径。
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
| 13:22–13:34 | 轮询等待 KESU 重连：每 30 秒 `lsblk -o NAME,MOUNTPOINT \| grep sda`，共 24 次检测（05:22:40Z–05:34:11Z） | **硬盘未重连**，`/dev/sda` 始终不存在；`/media/lingdang/` 目录为空（挂载点已随拔出消失） |
| 13:34 | 复查 `journalctl -k --since 13:19`：ntfs3 I/O error 全部集中在 13:19:58 拔出瞬间，此后无任何新增记录 | 无新错误＝设备已离线、内核不再触碰该卷；非"静默恢复"。卷仍处 dirty 标记状态 |
| 13:34 | ai-docs 同步待办保留，未执行任何硬盘侧读写 | `/home/lingdang/ai-docs` 未创建；`docs/ai/ai-docs-inventory.md` 未生成 |
| 13:36 | 日志补登重连后自动流程（runbook）并提交 `fc75582`；建立定时监视任务 | 硬盘插回即自动同步 ai-docs，无需人工触发 |

## 监视结果

**结论：硬盘未重连，ai-docs 同步待办保留。**

- 等待窗口：13:22 – 13:34（UTC+8），约 12 分钟，符合上限。
- 检测方式：单次 sleep ≤ 30 秒的循环 + `lsblk` 过滤 `sda1`，共 24 轮，全部为 "not present"。
- 设备层面：`lsblk` 无 `sda`／`sda1`；`/media/lingdang/` 下无 `KESU` 子目录（原挂载点已随 USB disconnect 移除）。因此既无"已挂载"也无"出现但未挂载"两种可继续分支，第 3 步（复制 / 盘点）整体跳过——**没有对硬盘做任何写入**。
- NTFS 卷健康备注（重要）：
  - 13:19:58 拔出瞬间内核记录链：`device offline error, dev sda, sector 6293504 op 0x1:(WRITE)` → `Buffer I/O error on dev sda1, logical block 786432, lost sync page write` → `ntfs3(sda1): ino=3, ntfs_set_state failed, -5` → `ntfs3(sda1): Mark volume as dirty due to NTFS errors` → `ntfs3_write_inode failed, -5` → `Synchronize Cache(10) failed: hostbyte=DID_ERROR`。
  - 含义：脏元数据（`$MFT`/`$Bitmap` 一类，ino=3）在 flush 时遭遇掉线，属热拔未安全弹出；卷被标记为 **dirty**，且最后一次 cache 同步失败，说明有已提交但未落盘的写回。
  - 13:19:58 之后至今无新的 ntfs3 I/O error —— 这是因为设备已不在总线上，而非卷自愈。
  - 风险与建议：重连后**先不要直接写入**。建议以只读方式挂载确认文件可读，再在 Windows 下执行 `chkdsk X: /f`（或 Linux `ntfsfix -d /dev/sda1`）清除 dirty 位；修复完成后再做 ai-docs 全量复制与校验（`rsync -c` 或逐文件 sha256 对比）。
- 后续动作：本条目仅本机 git 提交，不 push。硬盘重连后需重新触发第 3 步（复制 → 盘点 → 提交）。

## 当前状态

- tdtimer 补全：**已完成**（`a402014` + `f5f3817`，本地 main，未 push）。
- 硬盘数据抢救：bundle 完整克隆保留在 `/tmp/tddrive/repo`（含 `ab570c4` 全历史）。
- ai-docs 资料库：Windows 版仍在盘上；Linux 侧已备好合并草稿
  [`project-profile-draft.md`](./project-profile-draft.md)（提交 `6e8987d`），
  硬盘重连后按下方流程并入 `~/ai-docs`。
- 待办（等硬盘重连）：
  1. ai-docs 私有资料库同步到本机（已获完全权限，直接读写本机侧，硬盘侧仍只读）——**13:34 监视超时未完成，保留为待办**；
  2. 校验硬盘重连后 NTFS 卷是否需要 `ntfsfix` / Windows chkdsk（本次非正常卸载）——**优先执行，先修卷再复制**。

| 15:30 | 定时轮询（每 5 分钟，累计 12 次）：硬盘未重连，待办保留 | ai-docs 同步继续等待插盘 |
| 15:35–16:15 | 定时轮询继续 10 次（至 16:15），均无 USB 存储设备接入 | 监视任务保留；下次记录将在累计满 30 分钟或插盘时更新 |
| 16:20–16:30 | 定时轮询继续 3 次，硬盘仍未接入 | 距拔出已约 3 小时 10 分；待办与监视任务不变 |
| 16:35–16:45 | 定时轮询继续 3 次，硬盘仍未接入 | 距拔出已约 3 小时 25 分；监视持续 |
| 16:50–17:00 | 定时轮询继续 3 次，硬盘仍未接入 | 距拔出已约 3 小时 40 分；监视持续 |
| 17:05–17:15 | 定时轮询继续 3 次，硬盘仍未接入 | 距拔出已约 3 小时 55 分；监视持续 |
| 17:20–17:30 | 定时轮询继续 3 次，硬盘仍未接入 | 距拔出已约 4 小时 10 分；监视持续 |
| 17:35–17:45 | 定时轮询继续 3 次，硬盘仍未接入 | 距拔出已约 4 小时 25 分；监视持续 |
| 17:50–17:55 | 定时轮询继续 2 次（累计约 27 次），硬盘仍未接入 | — |
| 17:59 | **用户决定：硬盘无法连接就算了，停止等待** | 定时监视任务已删除；ai-docs 同步转为手动待办 |

## 收尾说明（17:59）

- 本次迁移的核心目标（tdtimer 文档归纳 + Linux 补全）**已全部完成且与硬盘解耦**：
  bundle 完整克隆保留在 `/tmp/tddrive/repo`，本地仓库提交链 `a402014 → cdf26fc`
  不依赖 KESU 盘。
- ai-docs 资料库同步取消自动等待。日后若硬盘再次可用，直接执行上文
  「硬盘重连后的自动流程」即可（合并草稿仍是 `docs/ai/project-profile-draft.md`）。
- ⚠️ 提醒：KESU 卷仍处 NTFS dirty 状态（13:19:58 热拔所致）。下次接任何设备前
  建议先在 Windows 下 `chkdsk X: /f` 修复，避免文件损坏扩大。
- 推送 gitee/github 仍待用户发话；本地 main 领先远端 7 个提交。
## 硬盘重连后的自动流程（已授权，无需再确认）
## 硬盘重连后的自动流程（已授权，无需再确认）

用户已在会话内授权：ai-docs 完全权限、日志实时更新。插回硬盘并检测到
`/media/*/KESU/Documents/默认项目/ai-docs` 后，按以下顺序自动执行：

1. **只读验证**：`ls -R ai-docs | head` 确认可读；不要先写入。
2. **卷健康检查**：`sudo ntfsfix -d /dev/sda1` 清 dirty 位（或提示用户在
   Windows 下 `chkdsk X: /f`）。此步需 root，若无法 sudo 则跳过并在日志标注。
3. **同步**：`cp -a "/media/.../默认项目/ai-docs" ~/ai-docs`（含 .git/.obsidian，
   跳过 `.playwright-cli`）。
4. **合并 Linux 草稿**：把 `docs/ai/project-profile-draft.md` 并入
   `~/ai-docs/项目/tdtimer.md`（保留双方内容，时间戳新者优先），并删除仓库内草稿。
5. **盘点入库**：生成 `docs/ai/ai-docs-inventory.md`（文件树 + 每文件行数）。
6. **更新本日志并提交**：追加条目（UTC+8）、`git add docs/ai && git commit`，
   不 push。
7. 顺带把 `~/ai-docs` 的 git remote 状态报告给用户（资料库是否配置了远端）。

注意：ai-docs 是私有资料库，`.gitignore` 已排除，**永远不要把其内容或路径写进
公开仓库文档**；本日志与 windows-backfill.md 中仅允许出现"位置在硬盘上"这类
不含敏感内容的描述。
| 19:43 | 收到 Gitee 私人令牌，配置 credential store（~600 权限）；fetch+merge gitee/main（盲拧等 5 提交），仅 README 双方改动、自动合并无冲突 | 全量测试 **259 项通过**（含 bld 17 项） |
| 19:43 | **git push gitee main 成功**：ba0ad22..5683549，本地与 Gitee 完全同步 | Cloudflare Worker tdtimer-gitee 下次拉取即生效 |
| 19:43 | GitHub 推送仍缺 PAT（gitee 令牌不适用 github.com） | 待用户提供或从 Windows 侧推 |
| 19:50 | GitHub PAT 验证：api.github.com 认证通过（td-18/tdtimer, main=5943c22）；但 github.com 直连被网络阻断（Empty reply），git push 不可达 | 本机网络仅 API 通道可用 |
| 19:50 | 树级核对 ba0ad22 vs HEAD：Windows 侧盲拧等改动全部包含，README 差异为本地新增段落（无损），无遗漏 | 备用镜像方案可行 |
| 20:05 | Clash Verge 已在运行（mihomo, 混合端口 7897），git 走代理推送 GitHub 成功：5943c22..ff6612d；补推 gitee 日志提交 | 三端一致 ff6612d；Pages building |
| 20:06 | Pages build ff6612d errored（GitHub 侧偶发），三端已同步至 15eaf19；重触发构建观察 |
