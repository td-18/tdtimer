# TDtimer AI 文档

通用习惯、协作流程和多 agent 规则在本地 AI 资料库维护
（私有，仅 AI 使用；位置见本机全局 AI 配置，不要写入公开文档）。

本目录只保留项目专属内容：

| 文件 | 内容 |
| --- | --- |
| `architecture.md` | 技术栈、模块职责、数据流、边界、术语 |
| `bluetooth.md` | 蓝牙设备：协议、MAC 策略、计时联动、M1 范围与验证 |
| `bluetooth-decode.md` | 蓝牙解码分层、逆向流程、fixture 契约与回放 |
| `decisions.md` | TDtimer 的项目决策，只追加 |
| `guards.md` | 守卫 / 对账测试登记表，与 `@guard-registry` 标记双向校验 |
| `tokens.md` | 设计令牌登记表，与 `tokens.css` 的 `:root` 双向校验；候选缓存见 `token-candidates.json` |
| `pages.md` | 页面登记表，与根目录 HTML 的 `<title>` 双向校验 |
| `module-allowlist.json` | 从入口不可达、但由测试 / 工具使用或保留的模块，每条带原因 |
| `data-assets.json` | 数据资产按领域（打乱引擎、公式表、下界表等）登记；新增数据前先查这里，再进 variants 看具体产物 |
| `capabilities.json` | 能力索引：每个 `src/` 模块归属哪个能力、单一来源在哪、复用与不要重造什么 |
| `capability-allowlist.json` | 能力索引的存量豁免：未归属模块与已存在的同名导出，每条带原因，过期会被守卫要求删除 |
| `preferences.md` | 已迁移到资料库，仅保留入口 |
| `workflow.md` | 已迁移到资料库，仅保留入口 |

### 历史 / 归档

以下文件保留为历史记录，不代表当前实现；当前事实以 `AGENTS.md`、
`architecture.md` 和代码为准。

| 文件 | 说明 |
| --- | --- |
| `lazy-providers.md` | 打乱 provider 按需加载的分支设计记录，已合并到 `main` |
| `linux-migration-log.md` | 2026-12-06 Linux 迁移日志，测试数量为当时口径 |
| `windows-backfill.md` | 2026-12-06 硬盘盘点与补全记录 |
| `project-profile-draft.md` | Linux 迁移草稿，未合并；权威信息见 `AGENTS.md` |

公式缩略图和分类细节见 [`../formula-thumbnails.md`](../formula-thumbnails.md)。
三阶 HTM 最优搜索的实验数据见
[`../superpowers/specs/2026-12-09-333-htm-pdb-experiments.md`](../superpowers/specs/2026-12-09-333-htm-pdb-experiments.md)，
下一阶段的分片、联合表与搜索增强方案见
[`../superpowers/specs/2026-12-13-333-optimal-next-phases.md`](../superpowers/specs/2026-12-13-333-optimal-next-phases.md)。

### 参考资料（已迁出主仓）

调研档案、里程碑代码归档等**仅供查阅**的材料不在本目录，统一在私有知识库：

- 仓库：<https://gitee.com/td-18/tdtimer-zhishi-cankao>（显示名 `tdtimer知识参考`）
- 目录：`references/`（如 `cuberoot-333opt-reference.md`、`cuberoot-cfop-std-solver/`、
  `wca-m0-code.md`、`wca-m1-code.md`）

本仓的 `docs/superpowers/` 仍是项目规格与实验产物，不是上述参考库。

## 权威顺序

1. 用户当前指令
2. 本项目 `AGENTS.md`
3. 本地 AI 资料库的通用规则
4. 本目录的 `architecture.md` / `decisions.md`
5. `README.md`、代码注释、提交历史

冲突时按更高优先级执行，并把差异回写到对应位置。

## 维护规则

- 通用习惯、流程、验证方式 → 改本地 AI 资料库，不在本项目复制。
- 项目架构、数据格式、验收路径、项目取舍 → 改本目录。
- 项目里出现通用规则的旧副本时，以资料库为准并删除副本。
- 不把资料库的地址、路径或存在写进本仓库的公开文档。
- 项目代码改动自动本地提交、不自动推送；推送和回退提交需用户确认。
