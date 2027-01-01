# AGENTS.md — TDtimer AI 协作入口

本文件是 TDtimer 的协作入口。通用习惯、流程和多 agent 规则在本地 AI 资料库
（私有，仅 AI 使用；位置见本机全局 AI 配置，不要写入公开文档）。

开工前：读本文件 → 读本地 AI 资料库的 `preferences.md` / `workflow.md` →
读 `docs/ai/architecture.md`；需要历史取舍时读 `docs/ai/decisions.md`。

## 一句话

现状是纯静态、无构建的 WCA 魔方计时器（HTML + CSS + 原生 ES Module），
**Gitee 是主仓库**，GitHub 主要用于部署（GitHub Pages）；另有 Cloudflare Worker
`tdtimer-gitee` 作为备用入口。用户是唯一决策者，AI 每次改完自动本地提交、
不自动推送，推送与回退需用户确认。

## 仓库与线上入口

- Gitee 仓库（主仓）：https://gitee.com/td-18/tdtimer.git
- GitHub 仓库（部署）：https://github.com/td-18/tdtimer.git
- GitHub Pages：https://td-18.github.io/tdtimer/
- Cloudflare Worker 生产服务名：`tdtimer-gitee`（从 Gitee 拉取）
- 两个 Git 远端名分别为 `gitee`、`github`，默认分支为 `main`。
- 本地默认跟踪 `gitee/main`；日常开发分支只在 Gitee。
- **参考资料（私有知识库）**：https://gitee.com/td-18/tdtimer-zhishi-cankao
  （显示名 `tdtimer知识参考`）。调研档案、里程碑代码归档等仅供查阅的材料在该库
  `references/`，本仓不保留副本。

### Gitee ↔ GitHub 同步规则

- 推送必须等用户确认。确认后只做两种：双推 Gitee 与 GitHub，或仅推 GitHub。
- 推到 GitHub 后，默认更新网站内容：GitHub `main` 用于 Pages，并同步云主机
  `/var/www/tdtimer`。
- 仅推 Gitee 时，不更新网站内容。
- 把内容部署到 GitHub 时，直接落到 GitHub `main`，不在 GitHub 新建或镜像开发分支。
- 用户未点名的 Gitee 分支：不要去同步、镜像或清理；只做当前任务。

## 本项目硬性约束

- 不引入框架、打包器或构建步骤（前端），保持 `index.html` 直接可跑。
- 不新增 npm 运行时依赖；测试只用 `node --test`。
- 云端化落地前，前端继续满足"无构建、`index.html` 直接可跑"。
- 只存账号必需的最小信息；用户未开启同步时不上传成绩明细。
- 不破坏 localStorage 既有 key 与数据结构（成绩、设置）。
- 不擅自修改计时 / 统计规则，规则问题先确认。
- 不删除或弱化 cubing.js CDN 的降级逻辑。
- 不删除第三方许可证与 `THIRD_PARTY_NOTICES.md` 记录。
- 每次实质改动后自动在本地 `git commit`（只提交本次涉及文件），不 `git push`；
  交付时报提交 hash 与回退方式，推送和回退提交等用户确认。用户确认后双推
  Gitee 与 GitHub，或仅推 GitHub，然后更新网站；仅推 Gitee 时不更新网站。
- 多文件或较大改动，先列文件清单与影响范围，等确认再动手。
- 不做与任务无关的批量格式化、重命名或文件搬迁。
- 不擅自把 Gitee 功能分支合进 `main`；不在 GitHub 建开发分支。

## 默认流程

读文档 → 查现有资产 → 定位文件 → 大改动先给方案 → 小步修改 → 按范围验证 → 汇报。

新增数据文件 / 大表 / 公式库，或看起来像「再实现一个」的模块之前，先跑
`node tools/find-reuse.mjs <关键词>`（`--list` 看全部领域）。命中就先改现有实现或
产物；确认不能复用时才新建，并在提交信息里写明检索关键词与结论。数据类改动同步
登记 `docs/ai/data-assets.json` 的领域 / variants 与 `docs/ai/architecture.md`
目录树；新增 `src/` 模块同步在 `docs/ai/capabilities.json` 认领能力（尚未接入
HTML 入口或 `tools/*.mjs` 时同步写入 `docs/ai/module-allowlist.json` 并写明
原因）。每次提交前必跑 `npm run docs:sync && npm run docs:check`（< 1 秒，
统一拦截目录树漏录、模块不可达、能力索引、数据台账与架构快照漂移）。

验证要求：

- 纯逻辑 / 数据：`node --test tests/*.test.mjs`
- 未引用检查：`npm run knip`（只拦未引用文件 / 依赖 / 漏声明 / 命令行工具）；
  清理死代码时用 `npm run knip:all` 看导出清单。页面入口变动要同步
  `knip-entry.mjs`，否则页面模块会被误报；有意保留但暂无生产调用方的公共 API
  登记在 `knip-public-api.mjs`，不要用全局 ignore 掩盖。
- 界面 / 交互 / 3D / 打乱：本地起服务并用浏览器实测，控制台无报错
  ```bash
  # Linux / macOS（Node 版，行为与 Windows 的 serve.ps1 对齐）
  node tools/serve.mjs --port 8903
  ```
  ```powershell
  # Windows PowerShell 5.1
  powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903
  ```
- 开发环境：Node.js 需满足 `^20.19.0 || ^22.13.0 || >=24`（写在 `package.json` 的
  `engines`，本机固定版本见 `.nvmrc`），测试用 `node --test`。开发依赖为
  eslint、@eslint/js、globals 与 knip，用 `npm ci` 按 `package-lock.json` 安装；
  前端本身无构建、无运行时依赖。
- 行尾由 `.gitattributes` 钉死为 LF，编辑器缩进约定见 `.editorconfig`。改 `src/` 模块
  后重跑 `npm run arch:map`，否则 `data/arch-map.js` 的 size 快照会漂移。已是
  CRLF 的旧克隆首选重新克隆；若原地修复，先提交或备份未提交改动，再执行
  `git rm -r --cached . && git reset --hard`（会丢弃未提交改动）。修复前不要运行
  `npm run arch:map`，否则会按 CRLF 字节生成错误快照。
- `npm test` 会在 `tests/` 下并发起本地服务；定位单个失败时用
  `node --test tests/<文件>.test.mjs` 单独跑，避免端口与缓存目录互相干扰。

## 文档分层

| 内容 | 位置 |
| --- | --- |
| 通用习惯、流程、多 agent 规则 | 本地 AI 资料库（私有，仅 AI 使用） |
| 项目入口 | 本文件 |
| 技术栈、模块、数据流、边界、术语 | `docs/ai/architecture.md` |
| 项目决策记录 | `docs/ai/decisions.md` |
| 公式缩略图细节 | `docs/formula-thumbnails.md` |
| 文档索引 | `docs/ai/README.md` |
| 调研档案 / 代码归档等参考材料 | 私有知识库 `tdtimer知识参考`（见上文链接，`references/`） |

通用规则不在本仓库复制，项目里只写本项目的事实和约束。

## 多 agent 协作

- 通用并发规则见资料库的 `workflow.md`，这里只补充项目要求。
- 本文件是反重力（Antigravity）、DeepSeek Harness（DSH）、OpenCode 的唯一共享
  项目入口。编排方每次派发任务时同步本文件、当前 Git 分支/远端和工作区状态；
  子代理不得自行改写仓库地址、远端命名或角色模型。
- 固定模型链路（2026-12-31 起）：反重力 Gemini Neon 负责编排与复核；
  DSH 使用 MiniMax 订阅的 `minimax-plan/DeepSeek-Flash` 执行工作，MiniMax
  订阅无额度时改用官方 DeepSeek Flash 兜底；需要配置环境或下载软件时使用
  OpenCode 的 DeepSeek Free。不临时切换角色模型。
- 共享文件（本文件、`README.md`、`docs/ai/*`）尽量由一个人最后统一改。
- 交接时给出：改动文件、验证结果、未完成项、下一步建议。

## 文档更新

- 通用习惯 / 流程：更新本地 AI 资料库（AI 可直接提交并推送，不要把地址写入本项目）。
- 项目架构、数据格式、验收路径：更新本仓库的 `docs/ai/`。
- 面向用户的能力变化：同步 README，但只写主要能力。
- 项目代码改动自动本地提交、不自动推送；推送和回退提交等用户确认。
  确认后双推 Gitee 与 GitHub，或仅推 GitHub，然后更新网站；仅推 Gitee
  时不更新网站。

> 如果本地还存在 `.opencode/agents/tdtimer.md`，它是同一套约定的本地副本；
> 内容冲突时以 `AGENTS.md`、AI 资料库和 `docs/ai/` 为准。
