# 决策记录

只追加，不改写历史记录。每条写清背景、决定和影响，方便后来者理解“为什么”。

本文件只记录 TDtimer 专属决策。通用决策（建立资料库、AI 不自动提交、
习惯归纳授权等）见本地 AI 资料库的 `decisions.md`
（私有，仅 AI 使用；位置见本机全局 AI 配置，不要写入公开文档）。
早期通用决策保留为历史记录；最新范围以资料库为准。

格式：

```text
## YYYY-MM-DD 标题
- 状态：已采纳 / 已废弃
- 背景：
- 决定：
- 影响：
- 相关文件：
```

## 2026-11-25 引入 ESLint 开发期检查

- 状态：已采纳
- 背景：手写模块多，语法、拼写和未用变量目前靠人工检查；`node --test`
  只覆盖纯逻辑，不覆盖静态错误。试扫时核心 `src/` 只有 3 个 warning，
  第三方 444 求解器有 124 个历史错误。
- 决定：新增 ESLint 10 flat config 和 `npm run lint`，只检查 `src/`、
  `tests/`、`tools/`；忽略 `data/`、`licenses/` 和 444 求解器；只开
  正确性规则，不做格式化；不接入构建或部署。
- 影响：新增开发依赖和 `package-lock.json`，前端仍无构建；Cloudflare Pages
  需确认构建命令为空，避免根 `package.json` 触发自动构建。
- 相关文件：`package.json`、`eslint.config.mjs`、`.gitignore`、`README.md`、
  `docs/ai/architecture.md`。

## 2026-11-24 建立 AI 文档库

- 状态：已采纳
- 背景：项目会更换模型、也可能多个 agent 并行；约定只存在于对话和本地
  agent 配置里，换环境就丢，容易各改各的。
- 决定：在仓库内建立 `AGENTS.md` + `docs/ai/` 作为单一入口；区分
  “已确认 / 证据 / 待确认”，决策单独记录。
- 影响：新 agent 先读入口；共享文档改动需要说明；文档成为验收的一部分。
- 相关文件：`AGENTS.md`、`docs/ai/*`、`CLAUDE.md`。

## 2026-11-24 README 功能精简

- 状态：已采纳
- 背景：Gitee / GitHub 首页的“功能”一节堆了大量实现细节，主要能力反而不突出。
- 决定：README 只保留计时统计、WCA 全项目、公式库、状态缩略图、LSLL 训练
  五条主要能力；分类和缩略图细节移到 `docs/formula-thumbnails.md`，
  数据生成说明放进“开发”。
- 影响：首页更短；细节仍有归属，不再往 README 回堆。
- 相关文件：`README.md`、`docs/formula-thumbnails.md`。

## 2026-11-24 AI 不自动提交与推送

- 状态：已采纳
- 背景：推送会触发 Cloudflare Pages 自动部署，等于直接上线；需要用户把关。
- 决定：AI 只改工作区文件，不执行 `git commit` / `git push`；多文件或较大
  改动先列文件清单和影响范围，确认后再改。
- 影响：交付以“可检查的改动”为单位，而不是“已提交的结果”。
- 相关文件：`AGENTS.md`、`docs/ai/preferences.md`、`docs/ai/workflow.md`。

## 2026-11-24 通用文档迁出到独立资料库

- 状态：已采纳
- 背景：通用习惯和流程与项目内容混在一起，换项目要复制，容易出现多份
  不一致的副本。
- 决定：AI 资料库独立成私有仓库，所有项目共用；TDtimer 只保留
  `AGENTS.md`、`docs/ai/architecture.md`、`docs/ai/decisions.md`，
  以及两份指向资料库的迁移入口。资料库地址只放在本机全局 AI 配置中，
  不写入本项目公开文档。
- 影响：通用规则只维护一处；项目文档聚焦本项目的事实、数据格式和验收路径。
  项目代码仍不自动提交、不自动推送；资料库文档由 AI 直接维护并推送。
- 相关文件：`AGENTS.md`、`docs/ai/README.md`、`docs/ai/preferences.md`、
  `docs/ai/workflow.md`、`README.md`。

## 2026-11-24 任意起止复用二阶段完整解

- 背景：公式候选生成只在动作族和长度内做双向 BFS，两个相距较远的状态
  （例如两条 20 步打乱）在限长内本来就不相交，不能算“任意起止”。
- 决定：新增 `src/solver/complete.js`，把任意 A→B 转成相对状态 `B⁻¹·A`，
  复用 `src/scramble/wca/puzzles/333/` 的二阶段求解器，再用块模型复核。
  候选生成与完整解分开：前者保持族内、限长；后者不保证短，也不受筛选限制。
- 影响：`solver.html` 增加“产出类型”切换；二阶段表首次调用才构建，
  约 1–2 秒、约 10 MB，之后复用。
- 相关文件：`src/solver/complete.js`、`src/solver/index.js`、`solver.html`、
  `docs/ai/architecture.md`。

## 2026-11-24 先做 DR 完整求解

- 背景：FMC 流程先要把任意状态降到 DR（Domino Reduction / G1），
  之后再在 `<U, D, R2, L2, F2, B2>` 内求解；直接复用完整解不够用。
- 决定：新增 `src/solver/dr.js`，复用二阶段 Phase 1，从启发式下界逐层加深，
  返回最短 DR 解和同长候选。DR 判定用 `twist / flip / slice` 全 0，
  每条候选都写回块模型复核。上限 13 步，节点 / 时间预算可调。
- 影响：`solver.html` 的“产出类型”增加 DR 模式；DR 模式只读取起点，
  不使用目标状态。完整解与 DR 解分开，不把“到 DR”误当成“已解完”。
- 相关文件：`src/solver/dr.js`、`src/solver/index.js`、
  `src/scramble/wca/puzzles/333/search.js`、`solver.html`、
  `docs/ai/architecture.md`。
