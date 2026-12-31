# 决策记录

只追加，不改写历史记录。每条写清背景、决定和影响，方便后来者理解“为什么”。

本文件只记录 TDtimer 专属决策。通用决策（建立资料库、提交与回退策略、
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

## 2026-12-31 FTO 公式状态卡片改用八面平面图

- 状态：已采纳
- 背景：计时和训练的 FTO 平面图已能绘制切片 / 宽层，但公式库状态卡片仍用 3D 缩略图，3D 降级也不画 FTO 平面图。用户要求把记法应用到平面图。
- 决定：
  - `src/formula.js` 的 FTO 状态卡片改为 `ftoScrambleSVG(公式逆序)`，不再为每张卡片创建 3D 场景。
  - `src/twistyView.js` 的 3D 降级对 FTO 改画同一张八面图；详情初始状态用 setup，避免画成公式做完后的状态。
  - 复用检索「fto」「平面」命中 cube-views；只扩展既有平面图与公式卡片，不新建模块。
- 影响：公式库 FTO 状态卡显示八面展开图，含 `2X` 与小写宽层；详情演示仍是 3D。
- 验证：`node --test tests/fto-flat-view.test.mjs tests/puzzle-image-fallback-guard.test.mjs` 22/22；`npm run lint`、`npm run knip`、`npm run docs:check` 通过。浏览器实测 L2C 50 张与 1L3T 179 张状态卡都画出八面图，42-02 含宽层 `f'`，390px 宽度无横向溢出，控制台无报错。
- 相关文件：`src/formula.js`、`src/twistyView.js`、`styles.css`、`tests/puzzle-image-fallback-guard.test.mjs`、`tests/fto-flat-view.test.mjs`、`docs/formula-thumbnails.md`、`docs/ai/architecture.md`、`data/arch-map.js`。

## 2026-12-31 FTO 本地打乱输出切片 / 宽层

- 状态：已采纳
- 背景：记法校验、状态模型与平面图已接受 `2U` 与小写宽层，但本地随机状态打乱仍只输出 8 面转。用户确认生成结果也要写出切片 / 宽层。
- 决定：
  - 继续用现有三阶段面转求解器求随机状态，不改求解器动作集。
  - `src/scramble/wca/puzzles/fto/fto.js` 在输出前用同一随机源挑选 3 个面转，按 `U = u 2U'`、`U' = u' 2U` 改写成宽层 + 切片，并复核改写前后状态一致。
  - 复用检索关键词「fto」「scramble」命中 scramble-engine；只扩展既有 FTO provider 辅助函数，不新建模块。
- 影响：计时页、模拟比赛、赛事辅助的本地 FTO 打乱文本会出现 `2X` 与小写宽层；成绩键与状态模型不变。打乱大约比改写前长 3 步。
- 验证：`node --test tests/*.test.mjs` 724 通过、0 失败、11 跳过；`npm run lint`、`npm run knip`、`npm run docs:check` 通过。浏览器实测计时页与赛事辅助生成的 FTO 打乱含 `2X` 与小写宽层，八面展开图正常，控制台无报错。
- 相关文件：`src/scramble/wca/puzzles/fto/fto.js`、`src/scramble/wca/puzzles/fto/README.md`、`tests/wca-fto.test.mjs`、`README.md`、`docs/ai/architecture.md`、`data/arch-map.js`。

## 2026-12-31 FTO 打乱支持切片 / 宽层记法

- 状态：已采纳
- 背景：参考 cubing.js FTO 口径，社区 `Uw / Us / Blw / Bls` 不在其支持范围；TDtimer 原先 FTO 记法校验、状态模型与平面图只吃 8 面转，无法直接处理含 `2U` 切片与小写宽层的打乱。
- 决定：
  - 统一采用 cubing.js 口径：切片 `2X`（如 `2U`）、小写宽层 `x`（如 `u`、`bl`）；`u = U 2U`，`2U = u U'`，两者同向 120°，宽层 = 面转 + 中层切片。
  - `src/scramble/wca/puzzles/fto/fto.js` 从求解器已有宽层与整颗转向对称共轭补齐 8 面宽层，再由「宽层 + 面对应逆」得到 8 面切片，状态模型支持 48 个 token（含逆）并可复算。
  - `src/ftoFlatView.js` 按 σ·p 的 ±1/3 切平面划分帽层 / 中层：面转只转帽层、`2X` 只转中层、小写宽层转帽层 + 中层；社区旧写法仍抛错降级占位。
  - `src/scramble/wca/notation.js` 的 FTO 记法校验接受 `2X` 与小写宽层；随机状态打乱输出仍为 8 面转。
- 影响：FTO 赛事辅助 / 计时打乱状态核对、平面图与训练公式求逆可使用 cubing.js 口径切片 / 宽层；不改成绩键与现有打乱生成结果。
- 验证：`node --test tests/fto-flat-view.test.mjs tests/wca-fto.test.mjs tests/fto-notation.test.mjs tests/event-assist-state.test.mjs tests/event-assist-model.test.mjs` 39/39；`npm run lint`、`npm run knip`、`npm run docs:check` 通过。
- 相关文件：`src/scramble/wca/puzzles/fto/fto.js`、`src/ftoFlatView.js`、`src/scramble/wca/notation.js`、`tests/fto-flat-view.test.mjs`、`tests/wca-fto.test.mjs`、`README.md`、`docs/ai/architecture.md`、`data/arch-map.js`。

## 2026-12-31 FTO 启用：本地启发式随机状态与模拟比赛 / 赛事辅助

- 状态：已采纳
- 背景：用户要求先建两阶段启发式与支持 FTO，并把 FTO 加入模拟比赛、赛事辅助与
  TNoodle Interchange 支持。
- 决定：
  - `src/scramble/wca/puzzles/fto/` 新增 FTO 本地 provider，移植 csTimer 的
    `ftocta.js` 三阶段启发式求解器与最小 mathlib 子集（GPLv3，已登记
    `THIRD_PARTY_NOTICES.md`）；随机合法状态采样后求逆输出，非最优求解。
  - `events.js` 将 FTO 改为官方 READY，`state.pList` 加入 FTO（计时 / 模拟比赛共用），
    `competitionModel.js` 增加 FTO ao5；赛事辅助 / TNoodle 导入导出复用现有路径。
  - 赛事辅助状态核对加入 FTO；保留 4x4 三子阶段与既有降级不改。
  - 复用检索：`fto` / `scramble` → 命中 scramble-engine 与 event-assist，复用
    现有 provider / worker / Interchange / 状态核对，不新建平行调度。
- 影响：计时页与模拟比赛增加 FTO 项目；赛事辅助近官方生成 / TNoodle 导入支持 `fto`；
  新增历史键 `td_competition_fto`；不触碰既有成绩键。
- 相关文件：`src/scramble/wca/events.js`、`src/scramble/wca/puzzles/index.js`、
  `src/scramble/wca/puzzles/fto/*`、`src/state.js`、`src/competitionModel.js`、
  `src/competition.js`、`src/eventAssistGenerate.js`、`src/eventAssistModel.js`、
  `src/eventAssistState.js`、`src/scramble/wca/README.md`、`THIRD_PARTY_NOTICES.md`、
  `tests/wca-fto.test.mjs` 等。

## 2026-12-22 赛事辅助补齐核对、生成与展示

- 状态：已采纳
- 背景：用户要求把展开图、深度校验、打印、更多生成项目和 PDF 展示都做上。
- 决定：
  - 复用 `flatCubeView` 显示当前打乱展开图。
  - 新增 `eventAssistState.js`，复用 cubeThumb 与各项目已有状态模型做还原核对。
  - 打印当前筛选组的大字清单。
  - 近官方生成扩到官方 17 项；盲拧 / 多盲走既有 cubing.js 随机朝向；
    四阶只保留三子阶段结果，丢弃公开池。
  - 从 TNoodle ZIP 抽出电脑展示 PDF，交给浏览器阅读器，口令由阅读器处理。
  - 复用检索：展开图 / 深度校验 / 打印 / 盲拧 / pdf。
- 影响：仍标明非正式 scramble program；计时主路径不动。
- 相关文件：`event-assist.html`、`src/eventAssist.js`、`src/eventAssistState.js`、
  `src/eventAssistGenerate.js`、`src/eventAssistZip.js`、`src/eventAssistModel.js`、
  `styles.css`、`tests/event-assist-state.test.mjs`、`docs/ai/capabilities.json`。

## 2026-12-22 赛事辅助补齐整场包筛选与翻页

- 状态：已采纳
- 背景：ZIP 导入后，正式赛包通常含多个项目 / 轮次 / 组别；原先只能逐条翻页，
  导入的四阶 / 盲拧也会显示成项目代号。
- 决定：
  - 核对页按项目 / 轮次 / 组别筛选；左右方向键翻页。
  - 可复制本条打乱、下载当前 Interchange JSON。
  - 展示名复用 `events.js` 的中文项目名，不另建对照表。
  - 复用检索：`筛选` / `event-assist` → 命中赛事辅助，筛选纯逻辑写入
    `eventAssistModel.js`。
- 影响：生成路径与计时主路径不动；仍不解析 PDF。
- 相关文件：`event-assist.html`、`src/eventAssist.js`、`src/eventAssistModel.js`、
  `styles.css`、`tests/event-assist-model.test.mjs`、`docs/ai/architecture.md`、
  `docs/ai/pages.md`、`README.md`。

## 2026-12-22 赛事辅助支持 TNoodle ZIP 并更新官方版本

- 状态：已采纳
- 背景：正式 TNoodle 导出是 ZIP，不是单个 JSON；官网当前官方程序已是
  `TNoodle-WCA-1.3.1`，页面仍按 `1.2.3` 判断。
- 决定：
  - 「打开导出文件」接受 ZIP / JSON；ZIP 只抽取 Interchange JSON（缺则 JSONP）。
  - 有密码时按 TNoodle ZipCrypto 解锁；不解析 PDF，不打开电脑展示 PDF 压缩包。
  - `OFFICIAL_TNOODLE_VERSION` 更新为 `TNoodle-WCA-1.3.1`。
  - 复用检索：`zip` / `interchange` / `event-assist` / `tnoodle` → 命中赛事辅助，
    现有模块无 ZIP 读取，故新增 `eventAssistZip.js` 并认领到该能力。
- 影响：仍标明非正式 scramble program；模拟比赛与计时主路径不动。
- 相关文件：`event-assist.html`、`src/eventAssist.js`、`src/eventAssistZip.js`、
  `src/eventAssistModel.js`、`styles.css`、`tests/event-assist-zip.test.mjs`、
  `tests/event-assist-model.test.mjs`、`docs/ai/capabilities.json`、
  `docs/ai/architecture.md`、`docs/ai/pages.md`、`README.md`、`data/arch-map.js`。

## 2026-12-22 计时页补齐备份、备注、曲线与偏好

- 状态：已采纳
- 背景：计时设置只有观察开关，成绩不能带走，也没有备注和曲线。
- 决定：
  - 导出 / 导入只覆盖当前 `recordsKey()`，格式 `tdtimer-records-v1`；导入去重后追加。
  - 成绩增加可选 `comment`，旧记录缺字段仍可读。
  - 统计区用本地 SVG 画最近成绩，不改平均规则。
  - 偏好 key `td_timer_prefs_v1`：记住观察、隐藏计时数字、提示音；默认同旧行为。
  - 补录使用当前打乱，不改自动计时与罚时规则。
  - 复用检索：`成绩 备份 导出` 命中 timer-records，无现成备份实现，故新增
    `recordBackup.js` / `recordChart.js` / `timerPrefs.js` 并认领到该能力。
- 影响：计时页与训练页共用成绩 UI；模拟比赛与双面 ZBLL 不动。
- 相关文件：`src/records.js`、`src/recordBackup.js`、`src/recordChart.js`、
  `src/timerPrefs.js`、`src/timer.js`、`src/storage.js`、`timer.html`、`training.html`。

## 2026-12-17 赛事辅助页改为客户端向交互

- 状态：已采纳
- 背景：首版页面突出 JSON 文本框与文件导入，观感像组委会后台，不像客户端用品。
- 决定：默认以「生成打乱 → 大字翻页」为主路径；打开 TNoodle 导出为次要按钮；
  粘贴 / 复制 JSON 收进「高级」；状态条用人话概括校验，细节折叠在「本条说明」。
  底层模型与能力 A+B 不变。
- 影响：仅 UI / 文案与首页卡片描述；解析 / 生成逻辑复用原模块。
- 相关文件：`event-assist.html`、`src/eventAssist.js`、`styles.css`、`index.html`、
  `README.md`、`docs/ai/pages.md`、`docs/ai/architecture.md`。

## 2026-12-17 新增赛事辅助页：Interchange JSON 核对 + 近官方生成

- 状态：已采纳
- 背景：需要打乱员 / 裁判侧工具导入 TNoodle 打乱包做大字核对与校验，并希望
  页内有「近官方」生成源；不能覆盖计时主路径打乱，也不能把本站称为 WCA 官方
  scramble program。内容曾先记入知识库 backlog，用户确认首版做 A+B、仅 JSON。
- 决定：
  - 新建 `event-assist.html`，首页插在「模拟比赛」与「盲拧」之间；`arch.html`
    仍固定最后。
  - A：导入 / 粘贴 Interchange JSON，展平 `wcif` 打乱，大字翻页 + 记法校验 +
    程序版本判定（官网当前官方版常量 vs 近官方标记）。
  - B：页内近官方生成，只读调用 `scramble/wca`，导出带 `TDtimer-near-*` /
    `tdtimer.nearOfficial` 的 JSON，可再送回 A 核对；盲拧朝向项目首版不做。
  - 文案固定「非 WCA 官方 scramble program」；不改 `src/scramble.js`。
  - 2026-12-24 按用户要求删除页面说明性注释；导出数据仍保留 disclaimer 字段。
  - 复用检索关键词：`event-assist` / `interchange` / `赛事辅助` → 无命中，新建
    能力 `event-assist`。
- 影响：首页板块 +1；新增能力与页面登记；ZIP / 深度状态证明 / 盲拧近官方生成
  留待后续。
- 相关文件：`event-assist.html`、`src/eventAssist*.js`、`index.html`、
  `styles.css`、`knip-entry.mjs`、`docs/ai/pages.md`、`docs/ai/capabilities.json`、
  `docs/ai/architecture.md`、`tests/event-assist-model.test.mjs`、`README.md`、
  `data/arch-map.js`。

## 2026-12-17 模拟比赛改用近官方打乱

- 状态：已采纳
- 背景：用户要求模拟比赛使用赛事辅助这套打乱（近官方生成）。
- 决定：`competitionScramble.js` 改为调用 `generateNearOfficialPack`
  （三阶、`format: "a"`、1 组、无加赛）；页面文案标明近官方 / 非 WCA 官方；
  去掉本路径的 cubing.js 回退。计时主路径 `scramble.js` 不动。
- 影响：模拟比赛与赛事辅助共享出乱实现；比赛页依赖 event-assist 能力模块。
- 相关文件：`src/competitionScramble.js`、`src/eventAssistGenerate.js`、
  `competition.html`、`src/competition.js`、`docs/ai/capabilities.json`、
  `docs/ai/architecture.md`。

## 2026-11-26 蓝牙解码分层与 fixture 回放

- 状态：已采纳（P1）
- 背景：GAN 计时器 / 魔方的连接、解密、位解析和状态汇总都挤在 `session.js`，
  新增品牌要改会话层；真机日志只有弹窗 40 行，逆向结论无法固化成测试。
- 决定：
  - 新增 `profiles.js` 设备画像，集中服务 UUID、特征、编解码器工厂和初始命令；
    `session.js` 只按画像流程走。
  - 新增 `codec/bit-reader.js`、`codec/crc.js`，驱动复用通用位读取与校验。
  - 新增 `replay.js`，fixture 走与真机相同的解密 / 驱动路径；
    补 `tests/hardware-replay.test.mjs`。
  - 逆向流程和 fixture 契约写入 `docs/ai/bluetooth-decode.md`。
- 影响：GAN 行为、公开常量、MAC 策略和计时联动不变；现有测试导入路径保持兼容
  （`gan.js` 仍导出 `BitReader`，`gan-timer.js` 仍导出 `crc16ccitt`）。
  本轮不新增品牌、不做浏览器抓包工作台。
- 相关文件：`src/hardware/profiles.js`、`codec/*`、`replay.js`、`registry.js`、
  `session.js`、`protocols/gan.js`、`protocols/gan-timer.js`、
  `tests/hardware-replay.test.mjs`、`docs/ai/bluetooth-decode.md`。

## 2026-11-25 MAC 自动解析与错误自愈

- 状态：已采纳
- 背景：手输 12 位 MAC 门槛高，用户通常只在魔方卡片 / 官方 App 里见过；
  Web Bluetooth 又不暴露适配器 MAC，而 GAN 密钥必须用 MAC 派生。
- 决定：按 `手输 > 广播包 > 设备名（仅完整 12 位）> 本地缓存` 解析。
  广播监听必须在 `gatt.connect()` 之前启动（连上后设备通常不再广播）；
  首次解码成功后才写缓存，避免错误 MAC 被记住；
  连续 40 帧解不出事件且地址来自缓存 / 设备名时，清掉该设备缓存并提示重输。
- 影响：`requestDevice` 增加 `optionalManufacturerData`（CIC `0x??01` 全段）；
  拿不到广播数据的平台会静默回落到下一级，不阻塞连接；仍然全程本地处理，
  MAC 不上传服务端。
- 相关文件：`src/hardware/transport.js`、`mac.js`、`registry.js`、`session.js`、
  `ui.js`、`docs/ai/bluetooth.md`。

## 2026-11-25 蓝牙 M1：GAN 计时器闭环 + 手输 MAC

- 状态：已采纳（M1，分支 `蓝牙尝试`，验证后合入）
- 背景：智能魔方 / 计时器资料已核对，需要最小可用版本验证协议与交互；
  Web Bluetooth 拿不到设备 MAC，而 GAN 魔方密钥必须用 MAC 参与派生。
- 决定：
  - M1 先打通 GAN 智能计时器（只读 `fff5`，无密钥），同时把手输 MAC 的
    GAN 魔方连通探测做出来；广播包反推 MAC 留到 M2。
  - 继续零依赖：协议改写为原生 ES Module，AES 用同步实现，避开
    WebCrypto 异步队列导致的通知乱序。
  - 计时器连上即接管（手放上 ready / 手离开开始 / 停止帧停表），
    但仍只调用新加的 `timer.external` 钩子，键盘与触控路径不变。
  - 成绩时间继续取本机 `performance.now()`，设备上报时间只显示；
    改用设备时间属于计时规则变更，需要单独确认。
- 影响：新增 `src/hardware/` 与蓝牙弹窗；不连接时行为与原来一致；
  新增 `localStorage["td_hw_mac_v1"]`，不影响既有成绩 / 设置 key。
  未做真机联调，帧格式以公开实现和源码核对为准。
- 相关文件：`src/hardware/*`、`src/timer.js`、`src/main.js`、`index.html`、
  `styles.css`、`tests/hardware-*.test.mjs`、`docs/ai/bluetooth.md`、
  `THIRD_PARTY_NOTICES.md`。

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

## 2026-11-28 三模块入口与 3D 异步降级

- 状态：已采纳
- 背景：单页入口会同时加载公式数据、计时、蓝牙和 cubing.js；实测 CDN 延迟
  2 秒会把首屏可用时间从约 3 秒拉到约 6.7 秒，持续卡住时页面超过 13 秒仍为空白。
- 决定：拆成首页、计时、公式、训练四个静态页面；首页只保留纯 SVG 六面展开图，
  不依赖 cubing.js。三个功能页使用普通链接互相跳转，进入后才加载对应数据。
  训练页复用现有分组 / 套训练、计时与成绩规则，不再加载 WCA worker。
  `twisty-player` 统一异步加载并设置 5 秒超时；失败时显示平面状态图与降级提示。
- 影响：首页和计时页不再请求公式数据；公式页不再加载计时、成绩或蓝牙；训练页
  不再加载本地 WCA 打乱模块。计时器改为通过 `onStart` / `onStop` 回调接入普通
  打乱或训练题生成，统计和 localStorage key 不变。
- 相关文件：`index.html`、`timer.html`、`formula.html`、`training.html`、
  `src/timer-entry.js`、`src/formula-entry.js`、`src/training-entry.js`、
  `src/training.js`、`src/twistyView.js`、`src/loadGuard.js`、`src/timer.js`、
  `src/formula.js`、`src/scramble.js`、`src/lsllLoader.js`。

## 2026-11-28 取消模块互跳与 3D 状态图

- 状态：已采纳
- 背景：三个模块入口已经由首页负责，功能页内部再放互相跳转按钮会重复导航；
  cubing.js 3D 在部分网络环境下无法显示，用户看到的打乱状态区域会为空。
- 决定：首页只保留计时、公式、训练三个入口板块；计时、公式、训练页不提供互相跳转
  按钮。所有可见魔方状态改为本地平面图，不再创建或加载 `twisty-player`。
  2x2–7x7 使用完整六面展开图，按实际打乱或公式状态更新六个面。
- 影响：计时和训练当前打乱会完整显示 U/L/F/R/B/D；公式卡和详情统一使用平面状态。
  cubing.js 只保留部分非本地项目的打乱兜底和 SQ1 状态计算，不再影响 3D 展示可用性。
- 相关文件：`index.html`、`timer.html`、`formula.html`、`training.html`、
  `src/cubeThumb.js`、`src/flatCubeView.js`、`src/scramble.js`、`src/training.js`、
  `src/formula.js`、`src/timer-entry.js`、`src/training-entry.js`、`styles.css`。

## 2026-11-28 公式库恢复 3D 并修正高阶宽层平面状态

- 状态：已采纳，替代上一条中“公式页也取消 3D”的部分。
- 背景：计时页的 3D 会因 CDN 不可用而空白，但公式库原本的异步 3D 仍有价值；
  同时 6×6 / 7×7 的 `3Rw` 等三层宽转被错误当成从第 3 层开始。
- 决定：计时和训练继续使用完整六面平面图；公式库恢复原有 3D 状态和平面降级。
  宽层记号中的数字统一表示从外层开始包含的层数，`3Rw` 必须作用于外三层；
  `3R`（无 w）仍表示第 3 个单层。
- 影响：6×6 / 7×7 的平面状态与宽层打乱一致；公式库重新异步加载
  `twisty-player`，失败时仍显示平面图，不影响页面入口。
- 相关文件：`src/cubeThumb.js`、`src/formula.js`、`src/twistyView.js`、
  `tests/cube-net.test.mjs`、`styles.css`、`README.md`、`docs/ai/architecture.md`。

## 2026-11-29 增加六格 PLL 观察专项训练

- 状态：已采纳
- 背景：现有分组训练是执行公式；需要增加只看顶层侧面贴纸识别 PLL 的题型，
  从完整信息逐步降低到二面六格。
- 决定：在训练选择旁增加“专项训练”入口，目前只提供“六格观察训练”。
  题库来自三阶 PLL 的 21 个位次；每题随机应用 U / U' / U2 改变方向，
  按 4 / 3 / 2 个相邻侧面显示顶行，二面严格为 6 格。
  答案使用四选一，选择后立即显示正确 / 错误并锁定选项；“下一题”生成新题。
- 影响：专项训练不使用计时成绩，不改动普通分组训练和 localStorage 数据结构。
- 相关文件：`training.html`、`src/training-entry.js`、`src/training.js`、
  `src/sixStickerTraining.js`、`styles.css`、`tests/six-sticker-training.test.mjs`。

## 2026-11-29 六格训练改为顶面中心外圈并扩展八选一

- 状态：已采纳
- 背景：分面并排显示与常见 PLL 识别视图不一致；四选一也容易靠排除猜中。
- 决定：图形改为黄色 3×3 顶面居中，只在四周绘制可见侧面顶行。四面全显示；
  三面随机隐藏一面；二面只保留相邻两面。方向继续在 U / U' / U2 中随机。
  答案扩展为 8 个唯一 PLL 名称，包含 1 个正确项和 7 个干扰项。
- 影响：二面仍严格为 6 个外圈贴纸，但中心顶面固定显示 9 格作为方向参照；
  选择题密度增加，训练反馈和“下一题”流程不变。
- 相关文件：`src/sixStickerTraining.js`、`training.html`、`styles.css`、
  `tests/six-sticker-training.test.mjs`、`README.md`、`docs/ai/architecture.md`。

## 2026-11-29 六格训练状态改为直接取自 PLL 公式

- 状态：已采纳
- 背景：自行组合面行会得到不符合 PLL 公式卡片的状态；方向也应按整层顺时针旋转，
  而不是混用 U、U'、U2 字符串。
- 决定：先由 PLL 公式反推并规范化到黄顶绿前，再从公式卡对应的四个侧面抽取
  顶层贴纸；随机执行 0–3 次 U 顺时针旋转，最后按 4/3/2 面难度随机遮盖。
- 影响：四面模式保持中心 9 格黄色、外圈 12 格且红橙蓝绿各 3；二面仍为相邻
  两面 6 格。选项和反馈流程不变。
- 相关文件：`src/sixStickerTraining.js`、`tests/six-sticker-training.test.mjs`、
  `training.html`、`docs/ai/architecture.md`。

## 2026-11-29 六格训练增加 21 题轮次统计

- 状态：已采纳
- 背景：逐题练习没有固定回合和结果反馈，无法衡量本轮识别正确率。
- 决定：每轮将三阶 PLL 的 21 个位次洗牌，每个恰好出现一次；训练界面持续
  显示当前题号和本轮正确率。最后一题点击“查看本轮结果”后弹出正确率卡片，
  显示答对数 / 21 和百分比，并支持再来一轮或返回普通训练。
- 影响：只增加专项训练的统计状态，不写入成绩或 localStorage；普通分组训练
  不受影响。
- 相关文件：`src/sixStickerTraining.js`、`training.html`、`styles.css`、
  `tests/six-sticker-training.test.mjs`、`docs/ai/architecture.md`。

## 2026-11-30 计时页蓝牙模块改为点击后加载，worker 启动包首屏预下载

- 状态：已采纳
- 背景：首屏静态加载了 `src/hardware/` 约 72 KB 原始体积，但多数用户不会
  使用蓝牙；打乱 worker 启动包原先要等主模块执行完才创建 worker 下载。
- 决定：`src/timer-entry.js` 不再静态导入 `hardware/ui.js`，首次点击蓝牙按钮、
  卡片打开时动态加载；加载期间显示“蓝牙模块加载中…”，失败后可再次点击重试。
  `timer.html` 用 `rel="modulepreload"` 低优先级预下载 `worker.js` 及其静态依赖，
  worker 创建时复用 HTTP 缓存；项目 provider 仍按选中项目懒加载。
- 影响：计时页首屏少 11 个模块请求，主线程模块原始体积约从 172 KB 降至
  100 KB；本地模拟 4G 网络下 DOMContentLoaded 中位数约 626 ms → 467 ms，
  首次加载传输量约 250 KB → 188 KB（未压缩、未计 worker provider 与 CDN）。
  蓝牙弹窗首次打开会多一次模块加载等待，已用状态文案提示。
- 相关文件：`src/timer-entry.js`、`src/hardware/ui.js`、`timer.html`、
  `docs/ai/architecture.md`。
## 2026-11-30 四阶运行时改为个人计时随机状态池

- 状态：已采纳
- 背景：中心安全宏与有界 Beam 在真实随机状态上只能稳定配对 3–4/12，
  扩大搜索深度仍不能覆盖完整棱翼配对。
- 决定：运行时改为读取离线随机状态池；原本的 csTimer 拼接求解器只用于
  开发期生成数据，不再被 provider 导入。四阶每把只按需加载一个二进制分片，
  池失败时交给 cubing.js。
- 影响：运行时四阶代码约 20 KB，最大分片约 45 KB；100 次池命中 median
  约 1.6 ms、p95 约 5.5 ms，GC 后 heap 约 7.3 MB。分片缓存使用最多 4 片
  LRU，避免长会话把整池留在内存。池是公开静态数据，因此四阶打乱仅供个人
  计时训练，不适合正式 WCA 比赛。
- 相关文件：`src/scramble/wca/puzzles/444/provider.js`、`pool.js`、
  `pool-format.js`、`tools/generate-444-pool.mjs`、`data/scramble-pools/444/`、
  `src/ui.js`、`timer.html`。

## 2026-12-01 四阶池发布校验、确定性生成与压缩传输

- 状态：已采纳（P0/P1）
- 背景：现有 version=1 池可运行，但缺少真实发布测试、manifest 证据链和可复现
  生成；41 个 LSLL 文件在本地静态服务中也没有压缩传输。生成器每片重初始化浪费
  大量时间，跨片重复会直接丢弃整轮。
- 决定：
  - 保持 TD44 version=1 分片格式与旧 manifest 兼容；新 manifest 增加
    `alphabetHash`、`generatorVersion`、`nodeVersion`、`seed`、`moveCount`。
  - 运行时校验条目数、manifest 参数、SHA-256 和字母表指纹；缺字段只告警，
    SHA/指纹不匹配才拒绝并委托 legacy。动作名字唯一来源迁移到 `alphabet.js`。
  - 池抽样默认无放回，索引在异步加载前同步占用；已用超过 90% 后重置。
  - 生成器改为常驻 worker，每个 worker 只初始化一次；在模块加载前替换随机源，
    按固定分片分配和顺序提交保证同 seed 的分片产物一致。
  - 本地静态服务按 `Accept-Encoding` 提供 brotli/gzip；旧 Windows PowerShell
    缺少 `BrotliStream` 时使用 `tools/serve-brotli.mjs` 的 Node 内置 zlib 流式后备。
- 影响：20,000 条全模型发布校验实测 48.92 s；500 条快检 1.44 s。运行时替换层
  不再加载 `model.js`，四文件总量实测 19.0 KB，其中 `pool.js` 11.6 KB。
  新增校验逻辑抵消了部分拆包收益，当前没有为追求约 11 KB 而压缩源码。
- 相关文件：`src/scramble/wca/puzzles/444/alphabet.js`、`model.js`、`pool.js`、
  生成/校验/基准工具、`tools/serve.ps1`、`tools/serve-brotli.mjs`、4x4 测试、
  项目 README 与 `docs/ai/architecture.md`。

## 2026-12-01 四阶长会话抽样与本地服务实测修复

- 状态：已采纳（P1/P2）
- 背景：旧无放回抽样在已用比例升高后仍随机重抽三次，模拟 40,000 次调用时
  首次在第 2,574 次抛错，抛错率 19.8%；本地服务端口冲突时会让未监听的
  accept 循环热刷异常。PS 5.1 的 Brotli 后备每请求 spawn Node，`hp.js`
  gzip 116 ms，而 Brotli 需 1,659 ms。已提交池还缺 `alphabetHash`，
  首次 manifest 失败会永久关闭证据链。
- 决定：
  - 无放回抽样改为每轮 `Uint16Array` Fisher–Yates 顺序和同步游标；同一轮
    不重复，跨轮重新洗牌，标准池约 40 KB。带放回模式最多避重三次后接受。
  - `next()` 先等待 manifest 确定池尺寸，再同步推进游标；必需字段、版本或
    指纹矛盾保持拒绝，fetch / JSON / 可选字段瞬时失败限流重试，不永久缓存。
  - manifest 缺指纹只告警一次。已提交旧池只补
    `alphabetHash: "e31003fd"` 和值为 `null` 的历史元数据，所有 `.bin` 不动。
  - 本地服务绑定失败立即退出；PS 5.1 默认进程内 gzip，只有 `?enc=br` 才走
    Node Brotli 后备。压缩产物原子缓存到系统临时目录，ETag 带编码标识，
    所有可压缩响应都发 `Vary: Accept-Encoding`，相同请求异常按次数节流。
- 影响：25,000 次连续抽样测试无抛错；真实池 500 条快检通过，三片加载的
  `alphabetHash` 告警为 0。`hp.js` 默认 gzip 首次 122.5 ms（209,177 B），
  同文件缓存命中 7.1 ms。固定 seed `20261201` 的满池生成按命令使用 8 workers，
  墙钟 792.9 s、峰值 RSS 1843.3 MB、每个 worker 初始化 1 次；全量 20,000 条
  独立模型校验 38.25 s。旧基线 489 s 使用不同 worker 数，不能直接比较。
- 相关文件：`src/scramble/wca/puzzles/444/pool.js`、444 README、
  `data/scramble-pools/444/manifest.json`、`tools/serve.ps1`、4x4 池 / 服务测试、
  `docs/ai/architecture.md`。

## 2026-12-01 四阶池细粒度静态任务与最终性能口径

- 状态：已采纳（P0/P1）
- 背景：上一轮按整分片分配，20 个分片除以 8 worker 会形成
  3/3/3/3/2 的尾部不均衡；worker 多于任务时还会白初始化。实测 792.9 s
  明显高于只用单条耗时外推的 488 s，需要分清负载不均、并发求解成本、
  父进程串行处理和 worker 空等各自的影响。
- 决定：
  - 生成任务改为 entry 批次，默认 `--task-size 250`；最后不满一批时自动缩短。
  - 使用 `taskId % workers` 静态分配，任务 ID 按分片和 offset 固定；不采用
    work stealing，同 seed / workers / pool-size / chunk-size / task-size /
    Node 版本 / alphabetHash 下 `.bin` 逐字节一致。
  - worker 数先由 `min(12, availableParallelism())` 得到默认值，再收口为
    `min(请求 workers, taskCount)`；manifest 记录 `taskSize` 与 `workers`。
  - 父进程在所有 task 完成后按分片组装、跨任务去重、补齐、编码、写盘和算
    SHA-256；worker 提前 `exit` 时 ready 也 reject，不再有永久挂起分支。
  - 每个 worker 输出 busy / idle / task 数 / init 次数 / 采样峰值 RSS；
    父进程输出生成墙钟、总墙钟、吞吐和进程峰值 RSS。
- 影响：
  - 4000 条、8 worker、250 task：140.4 s，28.49 条/秒，峰值 2238.6 MB。
  - 20,000 条、8 worker、250 task：652.8 s，30.64 条/秒，峰值 2200.9 MB；
    80 个 task 精确均分，每 worker 10 个，并行利用率 97.7%。
  - 20,000 条、12 worker、250 task：616.1 s，32.46 条/秒，峰值 2826.3 MB；
    80 个 task 分为 7×8 + 6×4，较 8 worker 仅快 5.6%，多占 625.4 MB。
  - 相对理想值 488 s / 325 s，8 / 12 worker 分别多 164.8 s / 291.1 s。
    全量生成后 20 片父进程组装每片约 4–8 ms，合计不到 0.2 s；8 worker
    累计 idle 102.2 s（约 2.0%），因此缺口主要是并发求解把单位成本从约
    195 ms 拉到约 255 ms，不是 GC 累积、去重落盘或边界空等。
  - 12 worker 在本机约 5.5 GB 可用内存下未进入危险区，因此默认仍使用
    `min(12, availableParallelism(), taskCount)`；内存紧张或不希望长期占满
    SMT 时可显式选 8 worker。
  - 旧 489 s / 40.9 条·秒是从首个分片开始落盘后的下界；旧完整满池约
    11.6 分钟。运行时体积口径统一为 26.4 KB，包含共享 `rng.js`。
- 相关文件：`tools/generate-444-pool.mjs`、`tools/generate-444-pool-worker.mjs`、
  `src/scramble/wca/puzzles/444/pool.js`、`provider.js`、`tools/serve.ps1`、
  `tools/verify-444-pool.mjs`、`tools/bench-444.mjs`、444 / WCA README、
  4x4 生成器 / 池 / 服务 / provider 测试。

## 2026-12-01 四阶池失败回退与生成服务收尾

- 状态：已采纳（P1/P2）
- 背景：manifest 晚到并缩小池尺寸时，旧失败队列可反复取出越界索引；永久坏片也会
  被无限重试，导致 4x4 provider 直到刷新页面才恢复。生成器补齐分支、worker
  生命周期、seed 范围、本地服务缓存清理和非法路径响应也缺少回归保护。
- 决定：
  - `pool.js` 在 manifest 尺寸变化时清空失败队列；失败索引最多重试 2 次，之后丢弃并
    通过 `droppedIndexCount()` 观测，累计超过池尺寸 5% 时告警一次。
  - 缓存条目记录 manifest 校验状态；manifest 恢复后补验限流期间缓存的分片，失败仍抛错
    并交给 `DELEGATE_LEGACY`。
  - 无放回模式支持注入 `shuffleSource(bound)`；`randomIndex` 明确只影响带放回模式。
  - 生成器导出纯装配入口，测试可直接注入重复 entries / runner，覆盖补齐、熔断和
    manifest `attempts`；worker 逐个构造并在失败时终止已创建实例，单任务默认 120 秒
    超时，`--task-timeout 0` 可关闭。
  - `--seed` 收紧为 uint32；负数和 `>= 2^32` 明确拒绝。同一 seed 与同参数保证同产物，
    不同 seed 应当产生不同产物。
  - 本地服务启动时清理超过 24 小时且可删除的旧压缩缓存会话；路径解析异常返回规范
    404，`/%00` 不再断连接。
- 影响：
  - 本轮完整 4x4 测试 72/72 通过，用时 8.80 s；新增两条 P1 回归分别覆盖 manifest
    恢复缩小池和永久坏片绕开。
  - 500 条快检 1.10 s；20,000 条全模型发布校验 37.47 s。lead 上一轮记录的 45.99 s
    作为当时实测保留，差异按机器负载记录。
  - Chromium 冷服务为 import 74.6 ms、首次 `next()` 73.1 ms、后续 8.0 / 10.4 ms；
    服务预热并重载页面后为 import 41.1 ms、首次 `next()` 72.4 ms、后续 11.9 / 10.6 ms。
    控制台 0 error / 0 warning，provider 实跑未请求 `solver.js`。
  - `hp.js` gzip 首次 85.7 ms，缓存命中 11.6 ms，压缩后 209,177 B；显式 `?enc=br`
    后备 1,466.7 ms。ETag 区分 `-gzip` / `-br`，所有分支带 `Vary: Accept-Encoding`。
  - 运行时替换层增至 28.5 KB；`node tools/bench-444.mjs` 在线池 median 1.5 ms、
    p95 3.0 ms，20/20 通过校验。TD44 v1 格式与 `data/scramble-pools/444/*.bin` 未改动。
- 相关文件：`src/scramble/wca/puzzles/444/pool.js`、`pool` / 生成器 / 服务测试、
  `tools/generate-444-pool.mjs`、`tools/serve.ps1`、WCA / 444 README、
  `docs/ai/architecture.md`。

## 2026-12-01 LSLL 一步训练改为按条目数加权的两级抽样

- 状态：已采纳
- 背景：训练页选择“LSLL 一步”或覆盖到它的“整个分组”时，原流程会加载
  41 个族、579,368 条公式。41 族条目数并非等量：2 族各 3,916 条，
  5 族各 3,888 条，其余 34 族各 15,552 条。若先族间均匀、再族内均匀，
  15,552 条的大族会被显著高估，与原来的全局 case 均匀抽样不等价。
- 决定：
  - 每次选题先按 `count_i / 579368` 抽族，只调用
    `loadLsllOneStepFamily(family)` 加载该族，再在族内均匀抽 case。
  - 语义等价证明：`P(第 i 族的某 case) = (count_i / total) * (1 / count_i)
    = 1 / total`，因此每条 case 的概率仍逐点等于 `1 / 579368`。
    只有各族条目数相等时，才可以先族间均匀再族内均匀。
  - 继续使用现有 `Math.random`；测试通过参数注入固定随机序列，生产路径
    没有更换 seed 或 RNG 实现。
  - 保留 `loadAllLsllOneStep()`，因为公式库等入口仍可能显式请求全量；
    本次只移除训练选题对它的依赖。
  - 未增加 idle 全量预热：它会最终重新加载并常驻约 30 MB 原始数据，
    与本次降低首题传输和内存峰值的目标冲突。需要全量时仍可显式调用
    保留的 `loadAllLsllOneStep()`。
- 影响：41 个文件原始总量 30,032,129 B；单族原始体积最小 201,428 B、
  中位 807,848 B、最大 817,764 B、平均 732,491 B。全部文件逐字节压缩实测：
  gzip 平均 181,361 B（范围 50,199–206,322 B），Brotli q11 平均
  146,072 B（范围 42,221–165,109 B）。首题从全量 41 族变为只传输 1 族，
  case 抽样分布不变；训练首题现在可能有单族脚本加载等待，界面会显示加载文案。
- 相关文件：`src/lsllLoader.js`、`src/training.js`、`tests/lsll-loader.test.mjs`、
  `docs/ai/architecture.md`。

## 2026-12-01 LSLL 一步默认恢复族间均匀，全 case 均匀改为显式模式

- 状态：待用户拍板；本轮代码默认保持既有统计语义
- 背景：既有训练选题在 `training.js` 先用 `randomOf(categories)` 等概率抽族，
  再在族内等概率抽 case。实测 41 个族中，34 族各 15,552 条、2 族各 3,916 条、
  5 族各 3,888 条，共 579,368 条；因此小族单条 case 的概率约为大族的 4 倍。
  上一轮惰性加载实现擅自改成按 `count` 加权，改变了训练统计规则。
- 决定：
  - 现状是族间均匀，因此小族 case 被过度抽样约 4 倍；本轮默认 `"family"`
    保持这一既有行为，不在未获用户确认时改变训练分布。
  - 全 case 均匀在统计上更合理，任意 case 的概率都应为
    `P(case) = 1 / 579368`；该行为保留为显式 `distribution: "case"`。
  - 两者是不同的训练出题规则，切换需用户拍板。调用点可从
    `distribution: "family"` 一行改为 `"case"`，但默认不得自行修改。
  - 惰性加载必须从 `window.LSLLDB.families` 元数据构造候选，未加载族也参与
    选族。同题避免的 8 次重抽只在已选中的族内进行，不跨族重抽。
- 影响：默认训练出题分布恢复为原行为；加载体积仍只包含命中的一个族。
  若用户决定采用统计更合理的全 case 均匀，需要单独确认并切换调用参数。
- 相关文件：`src/lsllLoader.js`、`src/training.js`、`tests/lsll-loader.test.mjs`、
  `docs/ai/architecture.md`。

## 2026-12-01 四阶中心 isRedundant 受控穷举审计

- 状态：已审计，未改算法
- 背景：担心 `isRedundant()` 把同面外层与宽层一律剪掉，可能漏掉中心最优解。
  该求解器的目标不是保留面内块方位，而是让每个面拥有正确的 4 个中心颜色：
  外层单转只在同一面内换位，不改变各面的颜色集合；宽层会增加相邻面的内行换位。
- 决定：保持现有 `isRedundant()`。一次性审计脚本从复原态用完整 36 动作、
  不做动作剪枝 BFS 到深度 4：
  - 唯一状态 228,945 个；深度新增依次为 18 / 459 / 10,272 / 218,195。
  - 对全部深度 1–4 状态比较“旧剪枝 BFS”：丢失状态 0、最短距离变长 0、
    最大增量 0。说明所测范围内旧剪枝没有删掉中心目标的最短路径。
  - 抽样 800 个状态调用默认 `solveCenters()`：解答失败 0，但与 BFS 长度
    失配 113 个，最大偏差 14。最小样本为 BFS 3 步、A* 5 步。
    这是加权 A*（`f = g + 3 * h.score`）的近似搜索早停，不是剪枝距离问题；
    强制 `weight=1` 仍有 43 个失配，因为 `h.score` 也不等于可采纳的
    `h.max`。因此不能用“默认 A* 长度不等于 BFS”单独判定 `isRedundant` 漏解。
- 局限：只证明了中心颜色集合目标、深度 1–4 的范围；完整 24 槽中心空间和更深
  距离未证明。该规则不能外推给需要保留面内方位的通用 4x4 动作化简。
  深度 5 无剪枝 BFS 已生成 4,384,602 个新增状态，但继续保留全量比较时发生
  内存不足，未纳入结论。
- 相关文件：`src/scramble/wca/puzzles/444/centers.js`。审计脚本为仓库外
  一次性文件，不纳入项目。

## 2026-12-01 四阶打乱池全量原始分片缓存与并发去重

- 状态：已采纳
- 背景：默认 4 片 LRU 与洗牌游标不匹配。20 片池连续出题时大多数索引会命中
  已被淘汰的分片，导致整片重复下载并反复 `Array.from` 解码；调小缓存反而
  增加垃圾和堆占用。并发请求同一分片时也缺少 in-flight 去重。
- 决定：
  - TD44 version=1 格式不变，新增 `parseScrambleShard()` 返回原始字节视图、
    条目数和 `Uint32Array` 偏移 / 长度；`decodeScrambleShard()` 保留并基于新入口
    实现，magic、version、块序号、条目数、动作下标、截断和尾字节校验不放宽。
  - `pool.js` 默认缓存全部 `CHUNK_COUNT=20` 片，仍允许
    `options.maxCachedChunks` 覆盖，下限为 1。实际读取时只对目标条目解码动作名。
  - 缓存值改为 promise；同片并发只加载一次，失败从 Map 删除，后续可重试。
    manifest 限流重试、补验一次、SHA-256、alphabetHash 和失败索引丢弃语义不变。
  - 每轮洗牌仍生成完整排列；新轮第一条若等于上一把实际展示的索引，与另一个
    随机位置交换，避免跨轮直接相邻重复。
- 影响：21,000 题实测对比如下；浏览器 LRU=4 的 50 题口径为 41 次分片请求、
  18 个不同分片、0.82 次加载 / 题、逐题 median 10 ms、max 109.8 ms。

| 指标 | LRU=4 | 缓存 20 片 |
|---|---:|---:|
| 分片加载 / 题 | 0.80 | 0.001 |
| 缓存命中率 | 20% | 99.9% |
| 每题传输 | 36,757 B | 44 B |
| Node 堆（21,000 题） | 65.3 MB | 21.1 MB |
| 每题平均耗时 | 2.38 ms | 0.013 ms |

  本轮复测 `probe3.mjs 21000 20` 为 17.2 MB、平均 0.013 ms；
  `probe4.mjs 20260` 为 `distinct=20000`、`firstGlobalRepeatAt=20001`、
  `adjacentEqual=0`。运行时替换层由 28.5 KB 增至 31.9 KB。
  不增加预取、降级开关或限制内存模式；继续依赖原有 `DELEGATE_LEGACY` 路径。
- 相关文件：`src/scramble/wca/puzzles/444/pool.js`、`pool-format.js`、
  `tests/wca-444-pool-format.test.mjs`、`tests/wca-444-pool.test.mjs`、
  `tests/wca-444-pool-real.test.mjs`、444 README、`docs/ai/architecture.md`。

## 2026-12-01 四阶池性能口径更正：新默认与显式传上限分开记录

- 状态：已采纳
- 背景：此前性能表和 README 把显式传 `20` 的旧探针结果当成了当前新默认；
  新默认已由 `DEFAULT_CACHE_LIMIT = CHUNK_COUNT` 提供，探针不需要再传上限。
- 更正：21.1 MB / 17.2 MB、平均 0.013 ms 都属“探针显式传上限”的旧口径，
  保留为历史事实但不代表当前默认。新默认跑 `probe3.mjs 21000` 为
  堆 16.9 MB、平均 0.010 ms、median 0.003 ms，其余主口径为
  0.001 分片加载 / 题、99.9% 命中、每题传输 44 B。
- 影响：默认缓存上限不再由探针参数隐式决定；后续性能对比必须区分“改前默认
  4 片”“显式传 20 的旧探针”和“新默认不传上限”，避免再次产生文档漂移。
- 相关文件：444 README、`docs/ai/architecture.md`、
  `src/scramble/wca/puzzles/444/pool.js`。

## 2026-12-05 增加角块识别专项训练

- 状态：已采纳
- 背景：现有专项训练只有六格 PLL 观察；需要一项只看单个角块颜色、判断角块身份的训练。
- 决定：
  - 在专项训练弹窗增加“角块识别”，与六格观察并列。
  - 用 cubing.js 的 `twisty-player` 渲染三阶 3D 魔方，禁止拖拽旋转；
    加载失败或未就绪时显示平面角块图标降级。
  - 魔方保持复原状态；高亮角位在 8 个角位间轮换，答案就是该角位上的本位块。
    除 DBL 外相机保持默认顶前右视角，不为了看背面而转面；DBL 才把整颗魔方
    转到顶前左，改用 U / F / L 视角查看。
  - 只有显示角位应用冷却：URF 出现后接下来 20 次排除 URF；其余 7 个角位
    连续出现 2 次后，接下来 10 次排除该角位。答案角块随角位完全随机，
    不做额外冷却。冷却逻辑放在可注入随机源的纯函数里。
  - 只保留目标角块（和可选中心块）的贴纸。中心块颜色可开关，默认开启；
    切换时只更新掩码，不重建播放器；同一题内复用同一个 `twisty-player`。
  - 修正 cubing.js 掩码角块顺序：实测顶层为 URF、UBR、ULB、UFL，
    与 Kociemba 顺序不同；新增 `cornerMaskIndex()` 做
    `[0, 3, 2, 1, 4, 5, 6, 7]` 映射，避免 UFL / UBR 高亮错位。
  - 下方 8 个角块选项只画单个角块，顺序和展示方向都随机；
    答题即锁定并显示反馈。
  - 无限练习，累计已答题数和正确率，不写成绩与 localStorage。
- 影响：只新增独立面板与模块，不改普通分组训练、计时、成绩和存储结构。
- 相关文件：`src/cornerRecognitionTraining.js`、`src/training-entry.js`、
  `training.html`、`styles.css`、`tests/corner-recognition.test.mjs`、
  `README.md`、`docs/ai/architecture.md`。

## 2026-12-05 项目代码改为自动本地提交

- 状态：已采纳
- 背景：改动只留在工作区会长期未提交，对比和回退都麻烦；推送又会触发
  GitHub Pages 部署，需要用户把关。
- 决定：每次实质改动完成后由 AI 自动本地 `git commit`，只提交本次涉及文件，
  不 `git push`；交付时报告提交 hash 和回退命令。推送和回退提交都必须等
  用户确认，已推送的提交只用 `git revert`，不改写远端历史。
- 影响：取代 2026-11-24「AI 不自动提交与推送」；改完工作区保持干净，
  用户可先检查提交，再决定推送或回退。
- 相关文件：`AGENTS.md`、`docs/ai/README.md`。

## 2026-12-06 新增盲拧入口：编码块 + 公式块

- 状态：已采纳（2026-12-18 起「按编码生成公式」已接入，见下条）
- 背景：训练页已有专项训练，但缺少独立的盲拧入口；用户需要集中查看编码表、
  练编码，并查阅盲拧常用公式。
- 决定：
  - 首页新增第 5 个入口 `盲拧`，新建 `bld.html`，页内分「编码块」和「公式块」。
  - 编码方案采用彳亍编码（黄顶红前），角块缓冲 ULB、棱块缓冲 UF；角块与棱块
    各自独立使用 A–Z（去掉 U、V）的 24 个字母。
  - 编码表用本地 SVG 六面展开图直接标注字母，虚线框标出缓冲贴纸；
    可切换角块 / 棱块，未选中的块型字母以浅色保留。
  - 编码练习只生成不含翻角 / 翻棱的合法排列状态，按缓冲区优先、按位置顺序
    破循环；分别提交角块、棱块字母串后给出参考答案与循环拆分。
  - 公式块先放已验证作用范围的奇偶、翻棱、翻角、角 / 棱三循环基础公式；
    “按编码生成公式”依赖 3-style 字母对公式表，留到后续阶段。
  - 本阶段不写成绩或 localStorage，不接入计时、WCA worker 与 cubing.js。
- 影响：只新增独立页面、模块、样式和测试，不改计时、训练、成绩与存储结构。
- 相关文件：`bld.html`、`index.html`、`src/bld/letterScheme.js`、
  `src/bld/formulas.js`、`src/bld-entry.js`、`styles.css`、
  `tests/bld-letter-scheme.test.mjs`、`README.md`、`docs/ai/architecture.md`。

## 2026-12-18 盲拧练习挂三循环公式与块型模式

- 状态：已采纳
- 背景：CubeRoot 三循环库已接入公式查询，但编码练习对完答案后不显示公式；
  无法只练角 / 只练棱；架构里「按编码生成公式」仍写暂未接入。
- 决定：
  - 在 `commFormulas.js` 增加 `findCommByPair` / `formulasForSequence`：直查 →
    反向取逆 → 缓冲位置不变的短 setup 共轭；合法异块目标对库内已齐全
    （角 378 / 棱 440），同块或缓冲块其他贴纸直接拒绝。
  - 编码练习增加「角+棱 / 只练角 / 只练棱」；只练时另一块型复原且保持偶排列。
  - 显示答案时按双字母拆对挂接公式；公式查询两字母时展示解析横幅。
  - 复用检索关键词：盲拧 / bld / setup / 三循环；复用 `commFormulas` 与
    `algInverse`，不新建数据表。
- 影响：只改盲拧页与 `commFormulas` / `letterScheme` 及文档测试，不改存储与计时。
- 相关文件：`src/bld/commFormulas.js`、`src/bld/letterScheme.js`、`src/bld-entry.js`、
  `bld.html`、`styles.css`、`tests/bld-comm-lookup.test.mjs`、
  `docs/ai/architecture.md`。

## 2026-12-07 设计令牌与候选缓存策略

- 状态：已采纳
- 背景：UI 颜色长期硬编码，`styles.css` 与页面各写一份，改色容易漏改；
  但直接为每个颜色建令牌会产生大量只用一次的令牌。
- 决定：
  - 新建 `tokens.css` 作为 `:root` 唯一事实来源，加载 `styles.css` 的页面
    必须在它之前引入；`solver.html` 这类独立页单独引入。
  - 颜色采用“先缓存、再升级”：第一次出现的颜色只登记到
    `docs/ai/token-candidates.json`，不建令牌；同一颜色第二次出现（命中缓存）
    才升级为语义令牌，并从缓存移除。
  - 现有 HTML 中可复用的颜色一次性升级为令牌：surface、dim、subtle、
    danger、ok、panel；`styles.css` 里同值字面量同步替换。
  - `tests/tokens-drift.test.mjs` 校验令牌与文档双向一致、禁止字面量回流、
    页面必须引入 `tokens.css`、候选缓存单次出现且不过期。
  - `sq1-preview.html`（魔方贴纸配色调试页）与 `tools/*.html`（开发检查页）
    不在 UI 令牌范围。
- 影响：新增颜色必须先进缓存；重复使用会自动要求升级为令牌，避免一次性
  令牌膨胀，同时保证设计令牌只有一个事实来源。
- 相关文件：`tokens.css`、`styles.css`、`docs/ai/tokens.md`、
  `docs/ai/token-candidates.json`、`tests/tokens-drift.test.mjs`、
  `docs/ai/guards.md`、各入口 HTML。

## 2026-12-07 styles.css 重复色批量升级

- 状态：已采纳
- 背景：`styles.css` 还有 88 种非令牌色，其中 51 种出现 2 次以上，
  按“命中缓存即升级”的规则应全部令牌化。
- 决定：
  - 51 个重复色按色系批量升级为 `--color-{neutral,blue,amber,red,green}-NN`，
    编号按亮度从浅到深；保留原有语义令牌，语义优先。
  - 37 个 `styles.css` 单次色与 6 个页面单次色进入候选缓存，共 43 条。
  - 守卫扫描范围从页面扩展到 `styles.css` + 入口页面，重复即要求升级。
  - `sq1-preview.html` 继续排除：它的 `#555555` 是魔方贴纸配色，
    与 UI 令牌同名只是数值巧合。
- 影响：令牌总数 12 → 63；`styles.css` 中不再有重复色字面量，
  视觉值未改，所有替换都是同值 `var()`。
- 相关文件：`tokens.css`、`styles.css`、`docs/ai/tokens.md`、
  `docs/ai/token-candidates.json`、`tests/tokens-drift.test.mjs`、
  `docs/ai/guards.md`。

## 2026-12-07 页面标题与入口引用守卫

- 状态：已采纳
- 背景：静态站没有构建期路由校验，新增页面漏 `<title>` 是静默的；
  HTML 引用的脚本改名、`src/` 模块失去入口也不会报错。
- 决定：
  - 新增 `docs/ai/pages.md` 登记根目录每个页面及其标题，
    `tests/pages-metadata.test.mjs` 双向校验文件、标题逐字一致、标题唯一。
  - 新增 `tests/module-references.test.mjs`：HTML 引用的本地脚本 / 样式 /
    modulepreload / 图标必须存在；`src/` 模块必须能从 HTML 入口或
    `tools/*.mjs` 到达，不可达的写入 `docs/ai/module-allowlist.json`
    并说明原因。
  - 白名单一旦变为可达会被守卫要求移除，避免长期豁免。
  - `tools/*.html` 是开发检查页，不纳入页面标题守卫；但它们的引用与
    模块导入参与可达性计算。
- 影响：新增页面必须同步登记；模块改名或删除会在测试期直接失败。
- 相关文件：`docs/ai/pages.md`、`docs/ai/module-allowlist.json`、
  `tests/pages-metadata.test.mjs`、`tests/module-references.test.mjs`、
  `docs/ai/guards.md`、`docs/ai/README.md`。

## 2026-12-07 近色合并：63 → 47 个令牌

- 状态：已采纳
- 背景：机械升级后色系令牌里有大量近乎相同的颜色（例如 `#eef5ff` /
  `#eef5fc` / `#eef4fb`），继续保留会让令牌表失真。
- 决定：
  - 在 CIELAB 空间用完全链接（complete-linkage）聚类，阈值 ΔE ≤ 3；
    完全链接避免单链接把一串近似色连成整个色域。
  - 只合并色系令牌；语义令牌（ink / bg-start / panel 等）保持不动，
    避免丢失语义。
  - 每个簇选使用次数最多的成员作为代表，其余成员的所有 `var()` 引用
    改为代表令牌，并从 `tokens.css` / `tokens.md` 删除。
  - 新增守卫：`var()` 引用的令牌必须在 `:root` 中定义，防止合并后残留
    悬空引用。
- 影响：令牌 63 → 47，删除 16 个近色；合并簇内最大色差 ΔE 3，
  属于肉眼接近难辨范围，浏览器逐页校验无异常。
- 相关文件：`tokens.css`、`styles.css`、`docs/ai/tokens.md`、
  `tests/tokens-drift.test.mjs`、`docs/ai/guards.md`。

## 2026-12-07 架构目录树对账守卫

- 状态：已采纳
- 背景：`docs/ai/architecture.md` 的目录树是手工维护的，新增模块或改名后
  容易漏更；首次接入时已发现 `solver.html`、`sq1-preview.html`、
  `zbll-codes.js`、两个专项训练模块未登记。
- 决定：
  - 新增 `tests/architecture-tree.test.mjs`：解析目录树代码块，按缩进还原
    层级；树上列出的路径必须存在（标注“暂缓 / 计划中”的除外）。
  - 反向要求：根目录 `.html/.css/.js/.svg`、`src/` 顶层模块与目录、
    `data/*.js` 必须出现在树上。
  - 目录覆盖允许用子路径代表：列出 `src/zbll/code.js` 即视为登记了
    `src/zbll/` 目录。
  - 补齐目录树中缺失的 6 项。
- 影响：新增或改名文件时必须同步目录树；`tools/worker/` 仍标注暂缓，
  守卫跳过存在性检查，创建后应去掉标注。
- 相关文件：`docs/ai/architecture.md`、`tests/architecture-tree.test.mjs`、
  `docs/ai/guards.md`。

## 2026-12-07 数据台账对账守卫

- 状态：已采纳
- 背景：4x4 随机状态池由 `manifest.json` 记录分片大小与 SHA-256，但只有手动
  `tools/verify-444-pool.mjs` 会核对，`node --test` 不拦截；LSLL 一步数据虽有
  `tests/lsll-data.test.mjs` 校验声明文件的内容与条目数，但台账外的孤儿
  `data/lsll-one-step/*.js` 不会报错。两类“台账改了、文件没跟上”的漂移都
  可能在测试期静默通过。
- 决定：
  - 新增 `tests/data-ledger-drift.test.mjs`，只做台账与文件的对账，不重复
    解码、记法或全模型校验。
  - 444：校验 manifest 自洽（version、尺寸、分片顺序、count 之和）、
    声明文件与目录 `*.bin` 双向一致、每个分片的大小和 SHA-256 与磁盘一致。
  - LSLL：校验 `families[].file` 与 `data/lsll-one-step/*.js` 文件集合双向一致，
    防止孤儿文件；内容与 count 仍归 `tests/lsll-data.test.mjs`。
  - 内容级验证继续由 `tools/verify-444-pool.mjs` 承担，避免把大计算塞进
    常规测试。
- 影响：重新生成 4x4 池或增删 LSLL 一步文件时必须同步更新台账，否则测试
  直接失败；常规测试读取量约 1 MB，只读不写。
- 相关文件：`tests/data-ledger-drift.test.mjs`、`docs/ai/guards.md`。

## 2026-12-07 tools 页面纳入标题登记

- 状态：已采纳
- 背景：原 `tests/pages-metadata.test.mjs` 只覆盖根目录，`tools/*.html` 以
  “开发检查页、不对外发布”为由口头豁免。实际 6 个 tools 页都有 `<title>`，
  豁免只是降低覆盖面；新增 tools 页漏标题或标题被改都不会被发现。
- 决定：
  - 页面范围扩为根目录 `*.html` + `tools/*.html`，继续双向登记、标题逐字
    一致、标题唯一、登记表不留孤儿。
  - 不引入 allowlist：tools 页能产生标题，不需要豁免；改成显式 allowlist
    反而会让这些页面绕过标题校验。
  - `docs/ai/pages.md` 补登 6 个 tools 页面。
- 影响：新增 / 改名 tools 页或改标题必须在测试期同步登记；不影响运行时与部署。
- 相关文件：`tests/pages-metadata.test.mjs`、`docs/ai/pages.md`、
  `docs/ai/guards.md`。

## 2026-12-07 首页新增「架构与依赖」且固定排最后

- 状态：已采纳。
- 背景：用户要求把架构与依赖导图做进站点，作为首页板块；并明确无论以后
  新增多少板块，它都必须一直排在最后。
- 决定：
  - 新增 `arch.html`，标题 `TDtimer · 架构与依赖`，数据取自
    `data/arch-map.js`，由 `tools/build-arch-map.mjs` 从源码生成。
  - 首页板块顺序固定为 01–05 现有功能，`06 架构与依赖` 永远最后；
    新增板块只能插在它前面并顺延编号。
  - 新增 `tests/home-order-guard.test.mjs` 守卫：最后一个板块必须是
    `arch.html`，名称必须是「架构与依赖」，序号必须与顺序连续一致。
  - 页面只加载自身快照，不加载公式、计时、成绩、WCA worker 或 cubing.js。
- 影响：以后调整首页板块顺序会直接让守卫失败；改导图数据需重跑生成脚本。
- 相关文件：`arch.html`、`arch-map.css`、`src/archMap.js`、
  `data/arch-map.js`、`tools/build-arch-map.mjs`、
  `tests/home-order-guard.test.mjs`、`docs/ai/pages.md`、`docs/ai/guards.md`。

## 2026-12-07 架构与依赖数据必须与源码同步

- 状态：已采纳。
- 背景：`data/arch-map.js` 是生成出来的快照，源码改了它不会自动变；
  不拦的话页面会展示过期的模块依赖。
- 决定：
  - 生成逻辑收敛到 `tools/build-arch-map.mjs` 的 `buildArchMapData()`，
    脚本只负责写文件，测试直接复用同一份生成逻辑。
  - 新增 `tests/arch-map-drift.test.mjs`：快照与重新生成结果不一致、
    `src/` 模块没进导图树、树里引用了不存在的文件，都会失败。
  - 改完 `src/` 模块后重跑 `node tools/build-arch-map.mjs`，
    或 `npm run arch:map`；新增模块需先在生成脚本里补分组。
- 影响：常规测试会多跑一次轻量源码扫描；数据不再靠人工记得更新。
- 相关文件：`tools/build-arch-map.mjs`、`tests/arch-map-drift.test.mjs`、
  `data/arch-map.js`、`package.json`、`docs/ai/guards.md`。

## 2026-12-08 四阶运行时改为三子阶段 + 200 条首把兜底池

- 状态：已采纳（分支 `feat/444-three-phase`，未推送）
- 背景：4x4 改用三子阶段求解器后，首次建表约 1.8–1.9 s，直接放在首把
  路径上会明显卡顿；实测建表后堆 +45 MB、RSS +82 MB。现有 20,000 条
  离线池首把虽快，但用户希望运行时使用本地随机状态求解器。
- 决定：
  - 正常路径改为三子阶段求解器：在现有打乱 worker 内嵌套 classic worker，
    `importScripts` 加载 `vendor/cstimer-scramble/`；建表完成后缓存一条
    warmup 打乱。
  - 新增 200 条首把兜底池 `data/scramble-pools/444-first/`，沿用 TD44 v1
    单分片格式，由三阶段求解器离线生成并逐条独立校验；运行时把同一分片
    以 base64 内嵌到 `first-pool-data.js`，避免首把再发分片请求。
  - 首把只在求解器未就绪时读 200 池；求解器已就绪则直接生成。后续请求
    一律走求解器；失败或超时回退 20,000 条池，再失败交给 cubing.js。
  - provider `init()` 只预取首把池，不启动建表；计时页首屏后 600 ms
    预加载四阶 provider 模块和首把池，不启动三阶段建表，避免为没玩四阶
    的用户常驻求解器内存。建表在首次生成后后台完成。
  - 首把池只覆盖首次，不参与后续出乱。20k 池保留为故障兜底，正常路径
    不再下载其分片。
- 影响：
  - 首把从约 1.8 s 建表变成约 9 KB 单分片读取；后续由本地 worker 生成，
    通常 0.2–0.6 s，并会在第一把计时期间预取。
  - 打乱 worker 内多一个求解器 worker，运行内存增加约 45–80 MB；嵌套
    worker 与移动端内存需要在目标浏览器实测。
  - vendor 代码进入运行时，GPLv3 声明同步更新；三阶段 worker 不参与
    Node 测试，由本地服务浏览器实测覆盖。
- 相关文件：`src/scramble/wca/puzzles/444/provider.js`、
  `three-phase-worker.js`、`three-phase-client.js`、`first-pool.js`、
  `first-pool-data.js`、`pool.js`、`src/timer-entry.js`、
  `tools/generate-444-first-pool.mjs`、`tests/wca-444-first-pool.test.mjs`、
  `tests/wca-444-provider.test.mjs`、`tests/wca-444-three-phase-client.test.mjs`、
  `tests/data-ledger-drift.test.mjs`、`data/scramble-pools/444-first/*`、
  `docs/ai/architecture.md`、`THIRD_PARTY_NOTICES.md`、`README.md`。

## 2026-12-08 删除旧四阶求解器，改用三阶段生成 10k 兜底池

- 状态：已采纳（分支 `feat/444-three-phase`，未推送）
- 背景：运行时已经改用三阶段求解器，旧 `puzzles/444/solver.js` 只服务
  20,000 条离线池生成，继续保留会维持一份 202 KB 的重复实现；用户要求
  去掉旧求解器，并用当前三阶段求解器生成备用池，池规模缩到 10,000 条。
- 决定：
  - 删除 `src/scramble/wca/puzzles/444/solver.js` 和依赖它的
    `tools/bench-444.mjs`；池生成 worker 改为导入
    `three-phase-solver.js`。
  - 删除只服务旧求解器 / 测试的 `444/model.js`、`pieces.js`、`centers.js`、
    `random.js` 及对应三个测试；`verify.js` 独立保留。
  - 备用池从 20,000 条 / 20 片缩为 10,000 条 / 10 片，仍保持 TD44 v1、
    每片 1,000 条和现有 manifest / SHA / 字母表指纹校验。
  - 生成器默认改为 10,000 条、task size 100、task timeout 300 秒、
    workers 最多 8；manifest 的 `generatorVersion` 改为
    `tdtimer-444-three-phase-v1`。
  - 200 条首把池保持不变；运行时路径仍是首把池 → 三阶段 → 10k 池 →
    cubing.js。
  - 生成 10k 池时同步删除旧 010–019 分片，避免台账外孤儿文件。
- 影响：
  - 仓库去掉旧求解器 202 KB，池数据从约 919 KB 降到约 459 KB。
  - 10k 池生成实测 1035.4 s（17 分 15 秒）、9.66 条/秒、峰值 RSS
    1058.9 MB；8 workers / 100 tasks 并行利用率 96.1%。
  - 全量发布校验 10,000 条唯一、10 片、最大 46,041 B，用时 30.68 s；
    `bench-444-pool.mjs 1000` 为 median 0.03 ms、p95 0.06 ms、heap 15 MB。
  - 10k 池的缓存、抽样和故障兜底语义不变；默认缓存片数由 20 变 10。
  - `tools/bench-444.mjs` 删除，池性能改看 `bench-444-pool.mjs`，
    求解器性能看 `bench-444-three-phase.mjs`。
- 相关文件：`src/scramble/wca/puzzles/444/solver.js`（删除）、
  `model.js`、`pieces.js`、`centers.js`、`random.js`（删除）、
  `tests/wca-444-model.test.mjs`、`tests/wca-444-pieces.test.mjs`、
  `tests/wca-444-centers.test.mjs`（删除）、
  `tools/bench-444.mjs`（删除）、`tools/generate-444-pool-worker.mjs`、
  `tools/generate-444-pool.mjs`、`src/scramble/wca/puzzles/444/pool.js`、
  `tools/verify-444-pool.mjs`、`data/scramble-pools/444/*`、
  `tests/wca-444-verify.test.mjs`、`tests/wca-444-pool.test.mjs`、
  `tests/wca-444-pool-real.test.mjs`、`tests/wca-444-pool-generator.test.mjs`、
  444 / WCA README、`docs/ai/architecture.md`、`THIRD_PARTY_NOTICES.md`。

## 2026-12-09 双面 ZBLL 训练改为进入即计时、按 case 记成绩

- 状态：已采纳
- 背景：原面板把顶层图、底层图、整把网图和打乱公式平铺，计时区是「顶层公式 /
  底层公式 / 整条打乱」三行小按钮，要手动选槽才开始。用户要求排版重做：进入即
  计时，上层只给打乱，下层给图与编码；进入前先选练法（单状态 / 整条打乱 / 只看
  公式不计时）；结束后给「查看成绩」和「退出」，点查看才展示成绩，成绩按状态给
  并可标 +2 / DNF；标记要影响后面的出题频率。
- 决定：
  - 面板拆成三屏：模式选择（含大类范围）→ 训练（上层打乱、下层图 + 编码、单个
    大数字计时）→ 结算（查看成绩 / 退出）。
  - 进入训练只是待命，不自动读秒：沿用主计时器的启动规则（按住 0.48 s 变绿、
    松开才开始），空格与按住数字等价；运行中按下即停表。
  - 三种模式：`formula` 一把两题（先第 1 题、再第 2 题，各记一笔到各自 case；
    第 2 题停表后自动进下一把，结算只在「结束训练」时给）；`scramble` 一把一笔；
    `none` 不计时、不记录成绩，只给打乱和状态。
  - 成绩记录改成「一条成绩只归属一个 case」：`{ts, mode, name, pattern, ms,
    penalty}`；`scramble` 模式的一笔同时记到这把里的两个 case，统计时按 case 汇总。
  - 单条成绩可标 `+2` / `DNF`：+2 计入 2 秒，DNF 不参与最佳但保留次数。
  - 出题权重：出现过 DNF 的 case 权重 +3，最近一次比该 case 最佳慢 25% 以上的
    再 +1；只改 `scheduleDualPick` 的抽取顺序，不改「抽完一轮再重洗」的覆盖性质。
  - 旧 `slot / top / bottom` 结构在读取时迁移成新结构（`normalizeRecords`），
    不改 localStorage key。
  - 打乱改成「合成状态 → 求解器解回还原 → 取逆」：输出只含 `URFDLB` 面转，
    不再出现宽动作、中层 `M/S/E` 和整体转体 `x/y/z`；求解器（cstimer 同款
    min2phase）按需注入，加载失败时退回原公式打乱。
  - 单状态模式的两题都直接画编码表里的标准状态平面图（`cubeThumbSVG(...,
    { forceFlat: true })`），和公式库 / ZBLL 页同一张图；底层题不再画翻面视角
    的整颗魔方。
  - 面板可见时主计时器忽略空格与点击，避免两套计时抢事件。
- 影响：普通训练、计时页、成绩与旧 key 不变；旧双面成绩读入后自动转换。
  `none` 模式不写成绩，但仍计入「已出」与已练集合。
- 相关文件：`training.html`、`src/dualZbllTraining.js`、`src/timer.js`、
  `styles.css`、`tests/dual-zbll-training.test.mjs`、`data/arch-map.js`。

## 2026-12-10 补齐仓库配置：行尾、缩进、Node 版本与 ESLint 覆盖

- 状态：已采纳
- 背景：用户要求一次性配好全部技术栈与要求，之后不再因配置问题反复询问。盘点后
  发现四个实际缺口，且其中两个已经造成测试失败，不是纯粹的"预防性配置"：
  1. **没有 `.gitattributes`**：行尾完全取决于各机器的 `core.autocrlf`。
     `data/arch-map.js` 的模块 `size` 是在 CRLF 工作区生成的，导致 LF 机器上
     `tests/arch-map-drift.test.mjs` 必然失败——62 个模块 size 不符，其中 61 个
     差值恰好等于该文件行数（CRLF 多出的字节），`src/sq1Thumb.js` 差 410 则是
     混合行尾。去掉 `size` / `generated` 后两边完全一致，证明是行尾而非内容漂移。
  2. **`knip-entry.mjs` 没有任何 ESLint 配置块匹配**：`eslint .` 静默跳过它，
     等于没检查（已用注入未使用变量的方式验证修复前不报错、修复后报错）。
  3. **`package.json` 没有 `engines`**：文档只写"Node.js ≥ 20"，但 eslint 10.15.0
     要求 `^20.19.0 || ^22.13.0 || >=24`，20.0–20.18 装得上却跑不了。
  4. **Git 身份未配置**：历史提交全部是 `td-18 <td-18@users.noreply.github.com>`，
     但全局和仓库都没有 `user.name` / `user.email`，每次提交都会失败。
- 决定：
  - 新增 `.gitattributes`：`* text=auto eol=lf` 把文本钉死为 LF，检出不再依赖
    嗅探；`*.bin / *.wasm / *.dat` 标 `binary`；`vendor/**` 只钉 `eol=lf` 而
    **不写 `-text`**，避免 vendored `.js` 变二进制后无法在 `git diff` 里审阅。
    复核时把 vendor 规则放到 binary 规则之前，避免 `text=auto` 反过来覆盖
    vendor 内二进制扩展名的 `-text`。
  - 新增 `.editorconfig`：只描述仓库现有主流风格与已知例外——JS / MJS / CSS / HTML /
    PS1 为 4 空格，JSON 与 Markdown 列表为 2 空格，LF、末尾换行、去行尾空白；Markdown
    的 `trim_trailing_whitespace = false` 保留两空格硬换行；`vendor/**` 不约束
    缩进与末尾换行并保留行尾空白，二进制类型不约束字符集与行尾，两者对末尾
    换行不做规定。不引入 Prettier / Biome，不批量改写已有文件。复核时为
    `data/cuberoot.js`、`data/lsll.js`、`data/scramble-pools/444-first/manifest.json`
    这 3 个既有无末尾换行文件加了 `insert_final_newline = false` 例外。
  - 新增 `.nvmrc` 固定 `24.23.0`（当前本机版本）；`package.json` 补
    `engines.node = "^20.19.0 || ^22.13.0 || >=24"`，与 eslint 的实际要求对齐，
    同步更新 `package-lock.json` 根条目，`npm ci` 已验证通过。
  - `eslint.config.mjs` 增加 `files: ["*.mjs"]` 块，覆盖根目录 Node 侧 `.mjs`。
  - 仓库级（`--local`）写入 `user.name` / `user.email` 与
    `http.https://github.com.proxy = http://127.0.0.1:7897`；只对 github.com 生效，
    不动全局 `~/.gitconfig`，Gitee 保持直连。
  - 重跑 `npm run arch:map` 重新生成 `data/arch-map.js`：62 处 `size` 全部减小，
    合计 583,777 → 568,429 字节，差异仅限 `size` 字段；连续两次生成哈希一致，
    确认幂等。
  - `AGENTS.md` 的开发环境条目改为写明 `engines` 区间、`npm ci`、行尾与快照维护
    约定，以及"全量 `npm test` 会并发起本地服务，定位单点失败要单独跑该文件"。
- 影响：`npm test` 由 349 通过 / 2 失败变为 351 通过 / 0 失败；`npm run lint`、
  `npm run knip`、`npm ci` 均通过。接入前有 314 个 `i/lf`；本次新增 3 个文本文件
  后为 317 个 `i/lf` + 11 个 `i/-text`，说明既有内容未被 renormalize，
  `.gitattributes` 只是把 LF 事实钉住。`core.autocrlf=true` 模拟下检出仍为
  `w/lf`，跨平台一致。已是 CRLF 的旧克隆不会被属性自动改写，首选重新克隆；
  若原地修复，先提交或备份未提交改动，再执行
  `git rm -r --cached . && git reset --hard`（会丢弃未提交改动）。修复前不要运行
  `npm run arch:map`，否则会按 CRLF 字节生成错误快照；修复后再跑该命令，其中
  `tests/arch-map-drift.test.mjs` 才能按 LF 快照校验。
- 未纳入：CI（项目当前无 `.github/`，且"不引入构建步骤"是硬约束，故不新增
  workflow）；`data/cuberoot.js`、`data/lsll.js` 与
  `data/scramble-pools/444-first/manifest.json` 都没有末尾换行。其中，
  `cuberoot.js` 与 `manifest.json` 整份不含 CR / LF，所以在 `--eol` 显示
  `i/none`；`lsll.js` 有内部 LF 但无末尾换行，因此显示 `i/lf`。三者都不是
  被判成二进制，无需特殊处理。
- 相关文件：`.gitattributes`、`.editorconfig`、`.nvmrc`、`package.json`、
  `package-lock.json`、`eslint.config.mjs`、`data/arch-map.js`、`AGENTS.md`、
  `docs/ai/decisions.md`。

## 2026-12-11 新增模拟比赛页：三阶 5 次平均与双计时模式

- 状态：已采纳
- 背景：现有计时页是无限练习，没有固定轮次、赛制成绩卡和线下比赛流程；
  用户要求首页新增「模拟比赛」板块，放在第 5 个位置。
- 决定：
  - 新建 `competition.html`，固定三阶、每轮 5 次；开始前先选「线下计时器」
    或「网站在线计时」。
  - 打乱由 `competitionScramble.js` 一次请求 5 条本地三阶随机状态；本地失败
    才回退 cubing.js，不使用 `fData` 短打乱。
  - 打乱图默认隐藏，用无边框、带下划线的文字按钮「核对打乱」展开。
  - 点击「打乱完成」进入 15 秒观察；15 秒后 +2、17 秒 DNF。
    线下模式按空格或点「结束观察」后用自备计时器计时，再填写成绩与判罚；
    线上模式长按计时区或空格 0.48 秒，变绿后松开开始，停表自动记录。
    观察罚时自动计入且不可修改。
  - 成绩卡只在每次录入后弹出：按 1–5 次列出，最快和最慢加括号，下方计算
    WCA ao5；第 5 次按钮改为「完成本轮」，随后显示本轮总结。
  - 完整轮次写入独立 key `td_competition_3x3x3`，最多 30 轮，只保存日期、
    计时方式、5 次 `{time, penalty}` 和重算平均；不写入 `td_records_*`。
  - `competitionModel.js` 保存时间解析、ao5、括号标记和历史归一化等纯逻辑，
    由 `tests/competition-model.test.mjs` 覆盖。
- 影响：首页由 6 个板块变为 7 个，「模拟比赛」为第 5 个，盲拧顺延到 6，
  架构与依赖仍为 7 且固定最后。普通计时、训练、成绩和旧 localStorage key
  不变；模拟比赛页不加载公式、训练、普通成绩或蓝牙。
- 相关文件：`competition.html`、`src/competition-entry.js`、`src/competition.js`、
  `src/competitionModel.js`、`src/competitionScramble.js`、`index.html`、
  `styles.css`、`knip-entry.mjs`、`tests/competition-model.test.mjs`、
  `docs/ai/pages.md`、`docs/ai/architecture.md`、`README.md`、`data/arch-map.js`。

## 2026-12-11 四阶池生成默认参数对齐当前实现

- 状态：已采纳（替代 2026-12-01「四阶池细粒度静态任务与最终性能口径」中的默认参数）
- 背景：该决策记录的默认 `--task-size 250`、`workers = min(12, ...)` 已与当前代码不一致；
  代码实际默认是 `--task-size 100`、`workers = min(8, availableParallelism())`，
  标准池为 10,000 条。
- 决定：以当前代码为准，生成默认 `pool-size 10000`、`chunk-size 1000`、
  `task-size 100`、`workers = min(8, availableParallelism(), taskCount)`；
  历史实验需要其他参数时显式传入。
- 影响：不改变 TD44 v1 格式和运行时；旧决策保留为历史记录，不再作为默认参数依据。
- 相关文件：`tools/generate-444-pool.mjs`、
  `src/scramble/wca/puzzles/444/README.md`、`docs/ai/architecture.md`。

## 2026-12-11 重复实现归一

- 状态：已采纳
- 背景：审计发现计时阈值、+2/DNF、WCA 平均、`bytesToHex`、`randomOf`、
  `safeRandom` / `shuffle`、`isFormControl`、`permutationParity` 与
  `DEFAULT_CACHE_LIMIT` 多处重复，容易因只改一边产生规则漂移。
- 决定：
  - WCA 时间规则、去最好最差平均和长按 / 观察阈值统一放在 `src/stats.js`；
  - `randomOf`、`safeRandom`、`shuffle`、`isFormControl` 统一放在 `src/state.js`；
  - `bytesToHex` 保留 `src/hardware/transport.js` 单一实现，`replay.js` 复用；
  - `permutationParity` 统一使用 `src/scramble/wca/puzzles/lib/perm.js`；
  - 删除重复导出 `DEFAULT_CACHE_LIMIT`，默认缓存上限直接使用 `CHUNK_COUNT`。
- 保留：各魔方项目的 `applyMove` / `randomCube` / `simplifyMoves` 等按不同块模型
  保留；`algInverse.js` 与 `scramble/wca/notation.js` 的 `invertAlg` 面向不同
  记号域，暂不合并。
- 影响：行为不变；`node --test` 396 项通过，`knip:all` 未使用导出 7 个、
  重复导出 0；浏览器烟测 9 个页面控制台 0 error。
- 相关文件：`src/stats.js`、`src/state.js`、`src/timer.js`、`src/competition.js`、
  `src/competitionModel.js`、`src/records.js`、`src/dualZbllTraining.js`、
  `src/sixStickerTraining.js`、`src/cornerRecognitionTraining.js`、
  `src/hardware/transport.js`、`src/hardware/replay.js`、
  `src/scramble/wca/puzzles/333/cubie.js`、`src/bld/letterScheme.js`、
  `src/scramble/wca/puzzles/444/pool.js`、`src/scramble.js`、`src/training.js`。

## 2026-12-12 参考三表进入 solver 实验勾选

- 状态：已采纳（推翻先前「不做实验开关」成本决策）
- 背景：Gitee 已上传 `data/333-reference-pdb/`（~166 MiB）是仓内最强自研下界，但此前因浏览器
  常驻未测而保持离线。用户定调本轮目标是**补强下界能力**，不是胶水重构或双底题库。
- 决定：
  - 仅在 `solver.html` 最优模式增加独立勾选「参考三表」，默认不勾选，带 ~166 MiB 体积警示；
  - Worker 按需 fetch + manifest/SHA 校验；失败只降级该层，不错误剪枝；
  - 与对称压缩角表可叠加，经 `layeredBound` 取 max；不进 `index.html` 计时主链路；
  - 小投影 UI、双底题库仍默认不做；Opt1/Opt2 见下条。
- 影响：实验页可采纳更强剪枝；新口径既有数字：60 例节点 −92.8%、完成 60/60；均匀随机
  2000 例下界均值 7.1785→8.881。大表驻留仍依赖用户显式勾选与设备能力。
- 相关文件：`solver.html`、`src/solver/optimal/worker.js`、`referencePdbData.js`、
  `layeredBound.js`、`symmetryCornerPdb.js`、`docs/ai/architecture.md`、
  `tests/solver-reference-pdb.test.mjs`、`tests/solver-optimal-upper-bound.test.mjs`。

## 2026-12-13 原生 Opt1 / Opt2 进入 solver 实验勾选

- 状态：已采纳（容量上限随后一条预算决策上调，见「任意状态最优：目标与设备预算」）
- 背景：用户确认 CubeRoot H48 / cube48opt 表可用于本项目分发；Opt1≈29 MiB、Opt2≈116 MiB
  纯 JS 可解码，收益实测显著；当时 Opt3+ 因体积/RSS 仍不进站。
- 决定：
  - `data/333-native-opt/` vendoring Opt1/Opt2（`.dat` 走 Git LFS）+ small-memory + manifest；
  - `solver.html` 最优模式独立勾选，默认关，Opt1/Opt2 互斥；Worker 按需加载，失败降级；
  - `deviceMemory` 门禁 + XOR/长度校验；`THIRD_PARTY_NOTICES.md` 登记 MIT 生成器来源；
  - 不引入上游 WASM 求解器本体（只用其 MIT 生成器产出的表）。
- 影响：实验搜索可叠加原生可采纳下界；浅层抽样相对基础节点可降一个数量级以上。
- 相关文件：`nativeH48Pdb.js`、`worker.js`、`solver.html`、`tools/generate-333-native-opt.mjs`、
  `tests/solver-native-h48.test.mjs`、`THIRD_PARTY_NOTICES.md`。

## 2026-12-13 原生 Opt1 / Opt2 表改为不入库、不用 Git LFS

- 状态：已采纳（替代上一条中 `.dat` 走 Git LFS 的做法）
- 背景：Gitee 免费仓库不支持 LFS，GitHub LFS 在当前网络下不可达，新克隆只能拿到
  133 字节指针；两个表又是可选实验数据，不应阻塞默认克隆与测试。
- 决定：
  - 当前树移除 `data/333-native-opt/opt1/h48prun01.dat` 与 `opt2/h48prun31h2.dat`，
    去掉 `.gitattributes` 的 LFS 规则，`.gitignore` 忽略 `data/333-native-opt/**/*.dat`；
  - 需要实验时按 `data/333-native-opt/README.md` 本地生成或从其他机器拷贝，并用
    manifest 的 `bytes` / `sha256` 核对；
  - `tests/solver-native-h48.test.mjs` 检测到缺表时跳过依赖表体的 8 个用例，
    解码、坐标、门禁等纯逻辑用例照常运行；
  - Runtime 行为不变：页面勾选后加载失败只标记该层不可用并降级。
- 影响：默认克隆不再需要 LFS，`npm test` 不再因缺表失败；Opt1/Opt2 基准需先自行放置表。
- 相关文件：`.gitattributes`、`.gitignore`、`data/333-native-opt/README.md`、
  `tests/solver-native-h48.test.mjs`、`docs/ai/architecture.md`、`THIRD_PARTY_NOTICES.md`、
  `tools/generate-333-native-opt.mjs`、`tools/benchmark-333-joint-pdb.mjs`。

## 2026-12-13 参考三表分片采用「Range 虚拟分片」而非复制分片文件

- 状态：已采纳（阶段 B 框架）
- 背景：阶段 A 后参考三表 165.3 MiB 已入库，整表加载在内存受限设备上不可接受。
  若按阶段 B 字面生成独立分片目录，会在仓库里再复制一份 165 MiB，且 Gitee 配额
  与克隆体积都不可接受。
- 决定：
  - 分片清单只记录现有 `.bin` 的 1 MiB 字节区间与每片 SHA-256，浏览器用 HTTP Range、
    Node 用文件偏移读取，不复制数据；
  - 读取器统一放在 `shardedTable.js`：Promise 去重、并发上限、字节预算 LRU、
    长度 / SHA-256 校验、缺片 / 坏片 / 超预算降级、abort / dispose、失败重试；
  - 未加载分片返回 `null`，由 `layeredBound` 跳过；至少成功加载一片的表才进入
    `boundLayers`，不把缺片当剪枝依据；
  - Worker 通过可选 `referencePdbShards` 启用（默认关闭，页面暂不发送）；Range 不可用
    自动回退整表；搜索结束释放缓存；
  - 同步 IDA* 只做搜索前按预算预载，节点内异步等待留待后续；部分预算覆盖是固定前缀，
    不按搜索前沿预取。
- 影响：完整分片预算与整表节点数逐例一致（58,442）；8 / 32 MiB 预算只增加节点，
  证明数与解长不变。真机浏览器 / 移动端预算仍未测。
- 相关文件：`src/solver/optimal/shardedTable.js`、`referencePdbShards.js`、`worker.js`、
  `tools/build-333-shard-manifests.mjs`、`tools/benchmark-333-shards.mjs`、
  `data/333-reference-pdb/shards.json`、`tools/serve.mjs`、`tools/serve.ps1`、
  `tests/solver-sharded-pdb.test.mjs`、`tests/solver-sharded-http.test.mjs`。

## 2026-12-13 六棱表不按轴对称重分组

- 状态：已采纳（阶段 D 测量结论）
- 背景：现有六棱 A/B 分组各只被 2 个立方体对称固定；曾考虑改成轴对称分组
  （对照组 E：4 个对称、约 4×）以获得更小距离表。
- 决定：
  - 枚举全部 `C(12,6)=924` 个六棱分组后，保留 U/D 轴的可用对称群阶上限是 4，
    最高压缩 3.9991×，没有任何候选超过 4×；E 的 3.9977× 已是这一档代表；
  - 3000 个均匀随机状态下 `max(E,O)` 平均 7.984，`max(A,B)` 7.999，E/O 没有更强；
  - 4× 压缩只省内存，建表规范化工作量约为完整表的 1.001×、实测约 2× 慢，
    现有 A/B 数据 / manifest / 测试 / 页面路径迁移成本大于收益；
  - 不重生成 `data/333-reference-pdb/`。若阶段 B 分片后内存仍是瓶颈，再把 E/O
    作为分片布局单独评估。
- 影响：参考三表数据与查询路径不变；阶段 D 只新增测量脚本与报告。
- 相关文件：`tools/analyze-333-six-edge-groups.mjs`、
  `docs/superpowers/data/2026-12-13-six-edge-symmetry/`、`docs/ai/architecture.md`、
  `docs/superpowers/specs/2026-12-13-333-optimal-next-phases.md`。

## 2026-12-13 联合表与对称角表接入分片读取器

- 状态：已采纳（阶段 B 补齐）
- 背景：阶段 B 只覆盖参考三表；联合表 `cperm × slice` 已入库但没有进入 Worker，
  对称角表只能整表加载 13.1 MiB。两者都与参考三表共用同一套 Range / 预算 /
  校验 / 降级契约，缺口属于接线而不是新数据。
- 决定：
  - `shardedTable.js` 抽出字节缓存内核：`createShardedTable` 保持 1 字节/状态与
    `get(index)` 原 API，新增 `createShardedBlob`（字节块，支持 `rangeAt`）与
    `createShardedDistanceFacade`；清单 encoding 增加 `byte-range`，可选 `ranks`
    元数据。
  - 联合表新增 `data/333-joint-pdb/shards.json`（20 片）与 `jointPdbShards.js`。
    `solver.html` 新增「联合表 cperm×slice」勾选，Worker 走分片预载；
    Range 不可用、清单坏或一片未装时回退整表，仍失败只记录错误并降级该层。
  - 对称角表新增 `data/333-symmetry-pdb/shards.json` 与 `corner.ranks.bin`
    （每 256 bit 块前缀，1.31 MiB，Uint32 LE）。`symmetryCornerShards.js` 按
    canonical key → 块前缀 + 块内 popcount → rank → 4-bit 距离查询；位图块或距离
    字节未加载时返回 `null`。页面默认仍整表加载，分片开关留给基准与低内存设备。
  - 两个生成器 `tools/build-333-symmetry-shards.mjs` 与
    `tools/build-333-shard-manifests.mjs --kind` 都支持 `--check`，只读现有 `.bin`，
    不复制数据。
- 影响：
  - 联合表进入页面实验路径；19 MiB 按需取用，不再要求整表常驻。
  - 对称角表 13.1 MiB 可不整表常驻，代价是覆盖率外状态退回较弱下界。
  - 本地 HTTP 基准（300 例，seed `20261270`）：联合表 8 MiB 覆盖 120/300、
    19 MiB 覆盖 299/300；对称角表 8 MiB / 13 MiB 覆盖 113/300、300/300；
    覆盖率外全部返回 `null`，错值 0。
  - 同步 IDA* 仍只能搜索前按固定前缀预载，节点内异步等待与按搜索前沿预取未做；
    移动端真机内存 / 首片往返仍未测。
- 相关文件：`src/solver/optimal/shardedTable.js`、`jointPdbShards.js`、
  `symmetryCornerShards.js`、`jointPdb.js`、`worker.js`、`solver.html`、
  `tools/build-333-shard-manifests.mjs`、`tools/build-333-symmetry-shards.mjs`、
  `tools/benchmark-333-joint-symmetry-shards.mjs`、
  `tests/solver-joint-pdb-shards.test.mjs`、`tests/solver-symmetry-shards.test.mjs`、
  `data/333-joint-pdb/shards.json`、`data/333-symmetry-pdb/{shards.json,corner.ranks.bin}`、
  `docs/ai/architecture.md`、`docs/superpowers/data/2026-12-13-joint-symmetry-shards/`。

## 2026-12-13 IDA* 节点内等待与搜索前沿预取

- 状态：已采纳（阶段 B 补齐，能力保留、默认不启用）
- 背景：同步 IDA* 只能在搜索前按固定前缀预载分片，搜索前沿真正需要的分片可能没装，
  只能退回较弱下界。需要在不破坏可采纳性与最优性判定的前提下，按节点补齐分片。
- 决定：
  - `layeredBound` 聚合各层可选的 `prefetch(state)` / `whenIdle()`；
  分片层按索引或字节偏移请求缺失片。
  - `search.js` 新增 `searchHtmOptimalAsync`：节点先预取，命中 in-flight 时等待
  `whenIdle()` 并重算下界；等待有总预算（默认时间上限 1/4、最多 5 秒），超预算后
  只退回较弱下界。无缺口时保持同步快路径，只有等待的子树转成 Promise。
  - 读取器记录“曾加载成功”的分片，被 LRU 驱逐后不再触发前沿预取，避免预算小于
  工作集时反复装载；新增 `maxShardLoads` 作为总装载次数上限。
  - Worker 只有检测到分片未全部加载时才走异步搜索；全量预算仍走同步路径。
- 影响（实测，12 例，seed `20261280`，500k 节点/例，深度 10，等待上限 1.5 s）：
  - 4 / 8 / 19 MiB：fixed 与 frontier 证明数相同（5/12、5/12、6/12）。
  - 节点 −1.1% / +1.6% / +13.7%，墙钟 +55%～+71%；前沿预取最多装载 20 片、
    等待约 20 次 / 160 ms。
  - 结论：节点等待没有性能收益，收益 0；仅作为分片预算不足时的能力保留，
    不进入默认路径。全量预算下仍走同步搜索。
- 相关文件：`src/solver/optimal/search.js`、`layeredBound.js`、`shardedTable.js`、
  `jointPdb.js`、`cornerPermutationOrientationPdb.js`、`sixEdgePermutationOrientationPdb.js`、
  `symmetryCornerPdb.js`、`symmetryCornerShards.js`、`worker.js`、`solver.html`、
  `tools/benchmark-333-frontier-prefetch.mjs`、`tests/solver-joint-pdb-shards.test.mjs`、
  `tests/solver-symmetry-shards.test.mjs`、`docs/superpowers/data/2026-12-13-frontier-prefetch/`。

## 2026-12-14 数据资产复用闸门（已实现）

- 状态：三层均已实现（2026-12-14）：`docs/ai/data-assets.json` +
  `tests/data-asset-guard.test.mjs`、`docs/ai/capabilities.json` +
  `docs/ai/capability-allowlist.json` + `tests/capability-index-guard.test.mjs`、
  `tools/find-reuse.mjs`。
- 背景：现有守卫覆盖「文件没人引用」（`tests/module-references.test.mjs`、`knip`）、
  「快照过期」（`tests/arch-map-drift.test.mjs`）、「某个具体台账对不上」
  （`tests/data-ledger-drift.test.mjs` 只管 444 池与 `data/lsll.js`）。这些都不拦
  「同一个东西又生成了一遍」：新增数据文件只要被入口引用、或新模块只要进了架构
  快照，现有守卫全部放行。本轮求解器工作已经出现过多张投影表、多套分片清单、
  多个池，后续再加项目时同一风险会重复出现。
- 决定：补三层，按成本从低到高，落地顺序 1 → 3 → 2。
  1. 数据资产台账 `docs/ai/data-assets.json`：**按领域登记，不按文件登记**——领域是
     「打乱引擎」「公式表」「盲拧三循环公式库」「ZBLL 编码表」「最优求解下界表」
     「架构与依赖快照」这类大概念，每条领域带 `title`、`summary`、`keywords`、
     `entry`（该复用的代码入口）、`reuseWhen`、`doNotRebuild`，具体产物放在
     `variants[]` 里细分（`path` 可含 glob、`purpose`、`source`、`generator`、
     `size` / `sha256`、`note`）。检索先按领域定位，再落到具体 variant，避免拿
     文件名找东西却看不出它属于哪套资产。没入库的本地产物（如 Opt1/Opt2 `.dat`）
     进 `unmanaged` 并写原因。
     守卫 `tests/data-asset-guard.test.mjs` 校验：`data/` 下每个文件被唯一领域
     variant 覆盖或进 `unmanaged`；`entry` / `generator` 必须存在；单文件产物的
     `size` / `sha256` 与磁盘一致；超过 256 KB 必须有生成器；两份产物文件名 + 大小
     指纹相同即失败（「换个目录又生成一遍」）；大文件用同目录 manifest 记哈希，
     测试不重算 230 MiB。
     首批登记的领域：`scramble-engine`、`formula-library`、`bld-comm-formulas`、
     `zbll-code-table`、`optimal-lower-bounds`、`arch-map-snapshot`。
  2. 能力索引 `docs/ai/capabilities.json`：把 127 个 `src/` 模块划进 11 个能力
     （计时与成绩、模拟比赛、打乱引擎、公式与训练、魔方视图、盲拧、ZB 编码、
     求解器、最优搜索与下界、蓝牙、页面装配与架构页）。每个能力写 `title` /
     `summary` / `modules`（可 glob）/ `dataDomains`（引用数据资产领域）/
     `singleSource` / `reuseWhen` / `doNotRebuild`。守卫
     `tests/capability-index-guard.test.mjs` 要求每个模块被**恰好一个**能力认领
     （未归属须进 `capability-allowlist.json` 写原因），数据领域必须被能力引用，
     模块数超过 3 的能力必须写单一来源。
     同名导出也只放行存量：本地定义的导出名重复时必须命中
     `capability-allowlist.json` 的规则（导入后再导出的转发不计入），规则失效
     也会失败。现有 31 组同名导出收敛成 6 条规则：26 个按项目保留的块模型 API
     （范围 `src/scramble/wca/puzzles/**`）加 `encodeCube`、`invertAlg`、
     `FACE_ORDER`、`createSolvedState`、`SOLVED_FACELETS` 五组跨模块同名。
  3. 复用检索入口 `tools/find-reuse.mjs <关键词>`（`npm run reuse -- <关键词>`）：
      先查 `capabilities.json` 的能力（归属模块、单一来源、复用场景、关联数据领域），
      再查 `data-assets.json` 领域（`entry` / `variants` / `reuseWhen` /
      `doNotRebuild`），最后给 `data/arch-map.js` 的模块与 `src/` 内容命中；
      支持 `--limit`、`--json`、`--list`。守卫只能事后报错，AI 真正需要的是动手前
      查得到。`AGENTS.md` 默认流程已加硬规则：新增数据文件 / 大表 / 公式库 / 新模块
      或疑似重复实现前必须先跑一次复用检索，提交信息写明检索结果；确认不能复用才新建。
- 不做：全局 ignore 掩盖、自写 ESLint 规则判重、要求每条台账手写完整元数据
  （会漂移；应由生成脚本从现有 manifest 推导 `assets.json` 初稿，再补人工字段）。
- 影响：三层都不改变运行时行为与既有数据。第 1 层新增数据领域台账与覆盖守卫；
  第 2 层把 127 个模块划进 11 个能力，31 组存量同名导出登记为 6 条规则；
  第 3 层给 AI 一个动手前的检索入口。守卫失败信息会直接指向「补哪个领域 variant」
  「哪两份指纹重复」「哪个模块没认领能力」「哪条豁免规则过期」。
- 相关文件：`docs/ai/data-assets.json`、`tests/data-asset-guard.test.mjs`、
  `docs/ai/capabilities.json`、`docs/ai/capability-allowlist.json`、
  `tests/capability-index-guard.test.mjs`、`tools/find-reuse.mjs`、`AGENTS.md`、
  `docs/ai/architecture.md`、`docs/ai/guards.md`、`docs/ai/README.md`、
  `tests/data-ledger-drift.test.mjs`、`tests/arch-map-drift.test.mjs`、
  `tools/build-arch-map.mjs`。

## 2026-12-14 Gitee 主仓；点名同步才部署 GitHub

- 状态：已采纳
- 背景：双远端易漂移；曾误在 GitHub 镜像功能分支、未点名却全量同步，又曾在
  用户要部署时去建分支或只问是否合并，不符合「GitHub 用来部署」的用法。
- 决定：
  - Gitee 主仓，开发分支只在 Gitee；GitHub 只承担部署（Pages）。
  - 用户点名要把某 Gitee 分支内容同步到 GitHub / 要部署时：将该内容直接部署到
    GitHub `main`，不在 GitHub 新建或镜像开发分支。
  - 用户未点名 Gitee 分支时：不同步、不镜像、不清理那些分支。
  - 未要求部署时不推 `github`；确认推送默认只推 `gitee`。
- 影响：`AGENTS.md` / 架构说明写明上述规则；不改变 Pages / Worker 线上 URL。
- 相关文件：`AGENTS.md`、`docs/ai/architecture.md`、`arch.html`。

## 2026-12-15 明确参考/归档材料迁出主仓
- 状态：已采纳
- 背景：主仓混入了仅供查阅的调研档案与里程碑代码快照，与产品代码无关，且后续还
  会继续积累参考材料。
- 决定：在 Gitee 新建私有知识库 `td-18/tdtimer-zhishi-cankao`（显示名
  `tdtimer知识参考`），把明确「仅参考 / 资料存档 / 里程碑归档」的文件迁入该库的
  `references/`，主仓删除副本。本次迁出：
  `docs/cuberoot-333opt-reference.md`、`docs/cuberoot-cfop-std-solver/`、
  `wca-m0-code.md`、`wca-m1-code.md`。不迁：`docs/zb-encoding.md`、
  `docs/formula-thumbnails.md`、`docs/superpowers/`（项目规格与实验产物）、
  以及运行时数据如 `data/333-reference-pdb/`。
- 影响：主仓体积与噪音下降；查阅参考材料改走知识库。历史决策日志中的旧路径保留
  不改写。
- 相关文件：`README.md`、知识库 `references/*`、
  `docs/superpowers/specs/2026-12-09-333-htm-layered-pdb-framework.md`。
## 2026-12-13 任意状态最优：目标（9）与设备预算（6）

- 状态：已采纳（拍板；实现与验收未完成）
- 背景：硬状态下界统计（2000 例 `randomCube`）显示 Opt2 均值约 10.19、参考三表约 8.88、
  Opt2+参考仅再 +0.03；试探搜索（2 例 × 500 万节点）全部未证最优，完成层最高约 14。
  用户确认要走「任意状态可证最优」，并给出成功率与设备约束。
- 决定（9 · 目标）：
  - 交付目标：**任意合法三阶状态的 HTM 可证最优**（不是仅离线题库）。
  - 实验验收口径：固定 seed 抽 **20** 个 `randomCube()` 状态；**20/20 必须
    `provenOptimal`**；**单次搜索墙钟 ≤ 10 s**（表已加载后起算）。
  - 未达预算时不得报最优；返回已证明区间 `[provenLowerBound, upperBound]`（失败语义 = 区间）。
- 决定（6 · 设备预算）：
  - 目标环境：桌面浏览器 **+ 手机浏览器**（Chrome / Safari 常见机型）。
  - 表容量：**Opt2 必须整表常驻可用**；路线上保留加到「全原生」更高档的空间；
    **当前容量按 Opt4 走**——剪枝表 **486,420,480 B（≈464 MiB / 标称 486 MB）**，
    另加 small-memory LUT（~0.8 MiB）与基础 F2B 小表。
  - 首载：进入最优求解路径时 **默认加载** 目标档表；**不在计时首页 / 首屏**拉取。
  - 节点上限：验收以 **10 s 墙钟** 为主闸；节点只作防失控软顶（实现时默认
    `nodeLimit = 1e8`，不作为成功标准）。用户侧文案不强调节点。
  - 失败语义：超时 / 触顶 → 保留上界解（若有）+ 区间，不宣称最优。
- 与前序决策的关系：
  - 推翻「Opt3+ 不进站」的容量冻结；改为 **预算上限 Opt4**，Opt5+ 仍不进站，除非另拍板。
  - 参考三表叠 Opt2 收益极薄，**不占用 Opt4 预算**；手机路径优先原生档，不默认叠加 166 MiB 自研三表。
- 已知缺口（验收前必须闭合，否则 20/20@10s 无法承诺）：
  1. 仓库目前只有 Opt1/Opt2 解码与数据；**Opt3/Opt4 生成、解码、门禁、LFS 分发**未做。
  2. 上游 WASM 求解器 Opt4 标称约 **4.8 s/例**（其完整搜索）；本仓库是纯 JS IDA*，
     **同等表下墙钟可能明显更慢**——若 Opt4 表 + 现搜索仍达不到 10 s，需要搜索侧加速
     （转置 / 对称 / 多 Worker）或评估引入上游 WASM 搜索（许可与包体另议）。
  3. 手机整表 ~464 MiB：中低端可能 OOM；需 `deviceMemory` / 实机门禁，不达标机型降到
     Opt2 并仍走区间语义。
- 相关文件（待改）：`nativeH48Pdb.js`、`tools/generate-333-native-opt.mjs`、
  `data/333-native-opt/`、`solver.html`、`worker.js`、硬状态基准
  `tools/benchmark-333-hard-state.mjs`、`docs/ai/architecture.md`。

## 2026-12-17 容量预算上调至 Opt5；Opt8 硬件清单（规划）

- 状态：已采纳（拍板；Opt5 数据 / 解码 / 门禁仍未落地）
- 背景：用户确认把站内容量上限从 Opt4 扩到 Opt5，并要求单独列出 Opt8
  所需硬件，供后续「全原生更高档」评估，不表示 Opt8 现在进站。
- 决定（容量预算）：
  - **当前容量按 Opt5 走**——剪枝表 **972,840,960 B（≈928 MiB / 标称 973 MB）**，
    另加 small-memory LUT（~0.8 MiB）与基础 F2B 小表。
  - 精确体积来自上游 `cube48opt5.wasm` 的 `get_table_size()`（pin
    `1733d1f1…`），等于 **2× Opt4**。
  - **Opt6+ 仍不进站**，除非另拍板；Opt8 仅作硬件规划，不改默认产品路径。
  - 目标环境仍写「桌面 + 手机」：桌面以 Opt5 整表为容量目标；手机用
    `deviceMemory` / 实机门禁，不达标时降到 Opt2（或已落地的中间档）并走区间语义，
    **不承诺**中低端手机常驻 ~928 MiB。
  - 参考三表仍不占用 Opt5 预算；手机路径优先原生档。
- 与前序决策的关系：
  - 覆写「预算上限 Opt4 / Opt5+ 不进站」中的容量上限条款；目标（9）与失败区间语义不变。
- 已知缺口（相对前条追加）：
  1. 生成 / 解码 / 门禁需覆盖 **Opt3–Opt5**（此前缺口只写到 Opt4）。
  2. 上游 WASM Opt5 标称约 **2.4 s/例**；纯 JS IDA* 同等表可能更慢，仍可能需要
     搜索加速或评估上游 WASM 搜索。
  3. 首载约 **928 MiB**：桌面可接受但需进度与取消；手机默认不得强拉。
- Opt 档体积速查（同一上游 pin，Opt1–Opt7 由 `get_table_size()` 实测；
  Opt8/Opt9 按 ×2 序列外推，与上游 README 标称 MB 一致）：

  | 档位 | 字节 | ≈MiB | 标称 MB | 上游 s/例 |
  | --- | ---: | ---: | ---: | ---: |
  | Opt4 | 486,420,480 | 464 | 486 | 4.8 |
  | Opt5 | 972,840,960 | 928 | 973 | 2.4 |
  | Opt6 | 1,945,681,920 | 1856 | 1946 | 1.2 |
  | Opt7 | 3,891,363,840 | 3711 | 3891 | 0.6 |
  | Opt8 | 7,782,727,680 | 7423 | 7783 | 0.4 |
  | Opt9 | 15,565,455,360 | 14844 | 15565 | 0.2 |

- **Opt8 硬件清单**（规划用，非整机采购规格；假设浏览器常驻整表 + 上游 WASM 搜索路径）：
  - **表体磁盘**：`h48prun31h8.dat` **7,782,727,680 B（≈7.25 GiB）**；建议预留
    **≥16 GiB** 可用磁盘（表 + 生成缓存 + 浏览器下载临时文件）。
  - **系统内存**：表常驻 ≈7.25 GiB；上游 Opt8 glue 的 Wasm `maximum` 为
    **262144 页 × 64 KiB = 16 GiB**。加上浏览器进程、OS 与其它标签页，
    **最低 16 GiB 物理内存（紧张）**，**推荐 32 GiB**；**64 GiB** 才适合并行多实例
    或与重 IDE / 其它大表并存。
  - **CPU**：上游标称约 **0.4 s/例**（环境相关；README 称 Wasm 约原生一半）。
    建议 **≥8 性能核**、支持多线程 Wasm；核少会拉长单次搜索与建表。
  - **浏览器 / 运行时**：桌面 **最新 Chrome**（上游推荐）；需能分配接近 **16 GiB**
    的 Wasm 线性内存（Opt8 glue 使用 `BigInt` 页数）。本环境 Node 22 直接
    `new WebAssembly.Memory({ initial: BigInt(...) })` 会失败，说明 Opt8 不适合
    默认 Node 探针路径，应以桌面 Chrome 实机为准。
  - **网络首载**：整表下载约 **7.78 GB**（十进制标称）；不适合移动网络默认拉取，
    应本地生成或旁路镜像 + 校验。
  - **明确不支持**：**手机 / 平板**、≤8 GiB 笔记本、32-bit 浏览器、无大内存 Wasm
    的运行时。Opt8 只可能是高端桌面实验档。
  - **建表耗时**：上游称 Opt4–Opt7 初始化「数分钟」量级；Opt8 只会更久，需可断电
    续跑或落盘复用 `.dat`，不要每次冷启动重建。
- 相关文件（待改）：同前条，外加本决策同步的 `docs/ai/architecture.md`、
  `docs/ai/data-assets.json`、硬状态 README。
- 补充（同日 · 本地建表）：用户确认 **Opt 表体在本地生成**，不入库、不默认走镜像
  首载。`tools/generate-333-native-opt.mjs` 支持 `--variant budget`（Opt1–Opt5）；
  `npm run data:opt-budget` 为入口。仓内只提交各档 `manifest.json` 与
  `small-memory.bin`；`.dat` 仍 gitignore。
- 补充（同日 · 解码连接）：`nativeH48Pdb.js` / Worker / `solver.html` 已接 Opt3–Opt5。
  参数：`orientationBits = 档位`（≥2），坐标偏移同 Opt2（96），`maxBound` 为
  Opt3=11、Opt4/Opt5=12（由表内 exact 码最大值 + 3 标定）。

## 2026-12-17 架构与依赖导图改为板块级连线画布

- 状态：已采纳。
- 背景：原「架构导图」是可折叠树，131 个模块节点只能逐级展开，
  看不出板块之间的依赖关系，也不便于快速查看某个板块包含什么。
- 决定：
  - 架构导图改为 4 列分栏画布（访问入口 / 产品功能 / 引擎与数据 /
    工程与外部），按 root 分支渲染 13 张板块级卡片，不在画布上铺开 131 个模块。
  - 卡片间连线由 `DATA.modules` 的 import 关系统计跨板块依赖，并补充页面节点
    说明中指向入口模块的挂载关系；选中或悬停板块时只强调相关连线。
  - 右侧详情栏显示板块说明、依赖 / 被依赖板块与包含模块；点击关联板块直接
    切换选中；搜索匹配板块名、说明、模块名与文件路径，回车定位首个命中。
  - 页面仍只加载现有 `data/arch-map.js` 快照，不改快照字段；原树的展开 / 收起、
    缩放平移与悬浮提示移除，保留重置视图、全屏与其他三个页签。
- 影响：只影响 `arch.html` 的「架构导图」视图；移动端画布横向滚动，详情落到下方。
- 相关文件：`arch.html`、`arch-map.css`、`src/archMap.js`、`data/arch-map.js`、
  `README.md`、`docs/ai/architecture.md`、`docs/ai/pages.md`。

## 2026-12-17 模拟比赛扩展到全 WCA（除 FTO / 多盲）

- 背景：模拟比赛原先固定三阶 ao5；用户要求覆盖全 WCA，并先加入 FMC、暂不加多盲。
- 决定：
  - 设置页可选 `pList` 中除多盲外的 16 个官方项目（FTO 本就不在列表）。
  - 赛制按 WCA 常规轮次：多数 ao5；666 / 777 / 333fm 为 mo3；333bf / 444bf / 555bf 为 bo3。
  - FMC 仅手动填写 HTM 步数（1–80），禁用线上计时；开始计时前不提供打乱，
    开始后打乱与平面图常显（60 分钟）；盲拧无单独 15 秒观察。
  - 历史按 `td_competition_<puzzle.key>` 分项目保存；三阶 key 保持 `td_competition_3x3x3`。
  - 复用现有 competition* 模块与 `flatCubeView`，不新建平行实现（检索关键词 competition）。
- 影响：模拟比赛页与相关测试 / 文档；不计时页成绩键，不改 WCA 打乱引擎规则。
- 相关文件：`competition.html`、`src/competition.js`、`src/competitionModel.js`、
  `src/competitionScramble.js`、`styles.css`、`tests/competition-model.test.mjs`、
  `docs/ai/architecture.md`、`docs/ai/pages.md`、`docs/ai/capabilities.json`。

## 2026-12-18 补正 ZBLL U 10 / U 21 公式并回填编码

- 背景：CubeRoot 原表里 `ZBLL U 10` / `U 21` 的公式会破坏前两层，编码生成时被跳过，
  全表只剩 470 条；用户从 CubeRoot 页面另选合法公式要求更换，并用站点状态图渲染跟进。
- 决定：
  - `ZBLL U 10` 换成 `U R2 U F' R2 U' R2 U' R2 U2 R2 U' F U' R2`（编码 `U-M-V`）。
  - `ZBLL U 21` 换成 `R2 D' R U2 R' U' D R' U' R2 U R U R2`（由带 ↑ / 粘连记法的源式清洗；编码 `U-U-T`）。
  - 只改 `data/cuberoot.js` 对应条目，再跑 `node tools/build-zbll-codes.mjs` 重生编码表与贴纸状态；
    状态图继续走 `cubeThumbSVG`（zbll 页同一套渲染），不新造渲染路径。
  - 检索关键词：ZBLL / 公式；复用 `formula-library` 与 `zbll-code-table`。
- 影响：公式库与 ZB 编码页覆盖完整 472 条；相关测试与 `docs/zb-encoding.md` 同步。
- 相关文件：`data/cuberoot.js`、`data/zbll-codes.js`、`tests/zbll-codes.test.mjs`、
  `docs/zb-encoding.md`。

## 2026-12-18 模拟比赛开放三阶多盲（bo1）

- 状态：已采纳
- 背景：全 WCA 扩展时故意跳过多盲；用户确认蓝牙真机与求解器扩档暂缓，FTO 等 WCA
  消息，多盲先做最小可用。
- 决定：
  - `COMPETITION_PUZZLES` 含 `333mbf`；赛制 `bo1`，单位 `mbf`。
  - 设置页选 2–66 颗；时限 `min(60min, 10min×颗数)`；一次尝试生成全部打乱（去重），
    可上一颗 / 下一颗核对；无单独观察。
  - 成绩填时间 + 复原数；分 = 复原 − 未复原；分 ≤ 0 或超时为 DNF；同分比时间。
  - 线上停表后补填复原数；线下手填时间与复原数。历史键 `td_competition_333mbf`。
  - 复用 competition*（检索：多盲 / mbf / 333mbf）；不新建平行模块。FTO 仍不做。
- 影响：模拟比赛页与相关测试 / 文档；不改计时页项目列表行为以外的打乱规则。
- 相关文件：`competition.html`、`src/competition.js`、`src/competitionModel.js`、
  `src/competitionScramble.js`、`styles.css`、`tests/competition-model.test.mjs`、
  `README.md`、`docs/ai/architecture.md`、`docs/ai/pages.md`、`docs/ai/capabilities.json`。

## 2026-12-18 成绩备份与统计面板补全

- 状态：已采纳
- 背景：成绩只活在本机浏览器，清站点 / 换机即丢；统计面板仅有当前 / 最佳平均，
  缺少次数、罚时占比与趋势。用户确认优先做「可带走」再补统计；导入冲突选整包覆盖，
  备份含双面 ZBLL，统计含按日汇总。
- 决定：
  - 新增 `src/backup.js`（`tdtimer-backup` v1）与 `storage.readBackupPayload` /
    `writeBackupPayload`；只动 `td_records_*` / `td_competition_*` / `td_dualzbll_*`。
  - 计时页设置提供导出下载与导入；导入前确认，成功后刷新。不上云。
  - `stats.js` 增加次数 / DNF·+2 占比、近窗均值（12 / 50 / 100）、折线点与按日汇总；
    不改 mo3 / aoN 语义。UI 挂在统计面板下方。
  - 检索关键词：导出 / 备份 / 统计；复用 timer-records 能力，不另起存储栈。
- 影响：计时页设置与统计面板；新增测试；文档与能力索引认领 `backup.js`。
- 相关文件：`src/backup.js`、`src/storage.js`、`src/stats.js`、`src/records.js`、
  `src/timer-entry.js`、`timer.html`、`styles.css`、`tests/backup.test.mjs`、
  `tests/stats-extras.test.mjs`、`README.md`、`docs/ai/architecture.md`、
  `docs/ai/capabilities.json`。

## 2026-12-18 统计加深：σ / 最佳最差 / 近 100 分布

- 状态：已采纳
- 背景：首轮统计补全后，用户确认再加深：有效标准差、近窗最佳/最差、近 100 把直方图。
- 决定：
  - 近窗（与均值同一 12 / 50 / 100）算总体 σ（÷n，≥2 有效）及最佳 / 最差；DNF 不计。
  - 近 100 条记录中的有效成绩做 8 桶等宽直方图；无图表库，SVG 自绘。
  - 仍不改 mo3 / aoN；只读当前项目历史。
- 影响：`stats.js` / 计时统计面板 / 测试与 README、architecture。
- 相关文件：`src/stats.js`、`timer.html`、`styles.css`、`tests/stats-extras.test.mjs`、
  `README.md`、`docs/ai/architecture.md`。

## 2026-12-24 ZB 编码叠加动作读法层（码与数据不变）

- 状态：已采纳
- 背景：三位码里的角码、棱码是排列的 Lehmer 序号，字母不带信息，读码要查表、出码要数排列。
  用户确认在码不变的前提下叠加一层「动作」读法，并要求「出码」区可折叠、位置可切换官方字母。
- 决定：
  - 新增 `src/zbll/actions.js`：循环分解、动作类型（不动 / 邻换 / 对换 / 三换 / 四换 / 双换）、
    顺逆方向、白话与动作箭头图；只管显示，不改状态与编码。
  - `src/zbll/code.js` 增补 `buildFacelets` / `stateOfCode` / `classRepFacelets` /
    `cornerPermOf` / `edgePermsFor` / `permutationParity` / `classOfLetter`；编码规则与
    `data/zbll-codes.js` 不变。
  - `zbll.html`：结果区加白话、箭头图和「位置显示」开关（中文 / 官方字母，按钮切换 `<main>` 上的
    `data-pos`，两套标签由 CSS 切换）；
    新增「编码」输入（表内码、细码、任意合法码）；新增可折叠的出码向导（选类 → 摆正 → 认角 → 认棱）；
    编码表角、棱两列改为动作类型加白话，并加状态缩略图。
  - 位置显示开关放在箭头图旁，默认中文；两套写法只是显示不同。效果图里用的是页面顶部的原生单选，
    实际点下去焦点会被带到页面顶部、整页跳回开头，所以正式实现改成按钮。
  - 箭头图里角块用蓝色实线、棱块用橙色虚线：角、棱箭头交叉时原先分不清是哪一类。
  - 检索关键词：编码 / 排列 / 缩略图；复用 `src/zbll/code.js` 与 `src/cubeThumb.js`，
    循环分解现有模块没有，所以新建 `actions.js`。
- 影响：ZB 编码页与说明页；新增 `tests/zbll-actions.test.mjs`；双面 ZBLL 训练与已存记录不受影响。
- 相关文件：`zbll.html`、`zbll-guide.html`、`src/zbll/code.js`、`src/zbll/actions.js`、
  `src/zbll/main.js`、`styles.css`、`tests/zbll-actions.test.mjs`、`docs/zb-encoding.md`、
  `README.md`、`docs/ai/architecture.md`、`docs/ai/capabilities.json`。

## 2026-12-24 新增 FMC 分步识别训练页

- 状态：已采纳
- 背景：用户确认新增 FMC 训练板块，先做分步的识别与训练；当前 TDtimer 只有
  333fm 模拟比赛赛制与 DR 求解器，没有 FMC 专项训练页。识别与训练先覆盖
  EO → DR → HTR 三步，后续再考虑整轮模拟、插入器与切片工具。
- 决定：
  - 新建独立 `fmc.html`（首页第 08 个入口，架构与依赖顺延为 09），挂
    `src/fmc-entry.js`；不并入 `training.html` 的分组训练/计时器路径。
  - `src/fmc/stages.js` 负责纯逻辑：EO 坏棱取三阶块模型 `eo`；DR 判 `co`、`eo`
    全 0 且 E-slice 四棱在中层；HTR 在 DR 基础上检查半转群（角 96 种 × 棱 6,912 种
    = 663,552 状态）。出题用洗牌牌堆平衡 DR / HTR 类别，随机源可注入。
  - `src/fmcTraining.js` 负责 UI：六面展开图（白顶绿前）可点击选坏棱，提交后标出
    选对 / 选错 / 漏选；DR 做三项条件多选，HTR 做三分类；只记页面内正确率与连对，
    不写成绩或 localStorage。
  - 不引入 333.fm 数据、外部教程或 cubing.js；新增测试
    `tests/fmc-training.test.mjs` 覆盖 EO 视觉规则、DR/HTR 判定、出题平衡与展开图标记。
  - 检索关键词：FMC / 最少步 / EO / DR / HTR；复用三阶块模型、`cubeThumb` 配色与
    `PHASE2_MOVES`，新建 `fmc/` 能力，不改求解器与打乱引擎。
- 影响：首页入口、新增训练页与样式、能力索引、架构快照、页面登记；不影响既有
  训练、计时、模拟比赛与成绩数据。
- 相关文件：`fmc.html`、`src/fmc-entry.js`、`src/fmcTraining.js`、`src/fmc/stages.js`、
  `tests/fmc-training.test.mjs`、`index.html`、`styles.css`、`knip-entry.mjs`、
  `tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`、`docs/ai/architecture.md`、
  `docs/ai/pages.md`、`docs/ai/capabilities.json`。

## 2026-12-24 FMC 训练页改用可切视角的 3D 视图

- 状态：已采纳
- 背景：用户要求「平面图换成3D图，空白区域可以切视角，不转体」。
- 决定：
  - FMC 页不再画六面平面展开图，改为本地 SVG 正交投影的 3D 魔方，复用
    `cubeThumb` 贴纸坐标与配色；默认 yaw -35° / pitch 25° 看到 U / F / R，
    只绘制朝向观察者的三个面。
  - 拖动视图空白区域只更新 yaw / pitch 相机角度，不调用任何面转或 x / y / z
    转体动作，不改题目状态；被遮住的棱转到可见面后可继续点击。增加「复位视角」。
  - `renderFmcCube3D` 替代 `renderFmcCubeNet`；测试改为验证可见面 27 格、
    不同视角合起来覆盖 12 条棱、标记高亮与切视角不改状态。仍不引入 cubing.js。
- 影响：`fmc.html`、`src/fmcTraining.js`、`styles.css`、`tests/fmc-training.test.mjs`
  与 FMC 相关文档；不改 `fmc/stages.js` 判定、出题逻辑与成绩存储。
- 相关文件：`fmc.html`、`src/fmcTraining.js`、`styles.css`、`tests/fmc-training.test.mjs`、
  `README.md`、`docs/ai/architecture.md`、`docs/ai/capabilities.json`。

## 2026-12-24 FMC 训练页 3D 视图改用 cubing.js

- 状态：已采纳（取代同日自绘 SVG 正交投影方案）
- 背景：用户要求「用cubing的3D图吧」。
- 决定：
  - FMC 页 3D 视图改用 `src/twistyView.js` 的 `loadTwisty()` + cubing.js
    `twisty-player`（`visualization=3D`、`control-panel=none`、
    `experimental-drag-input=auto`、`experimental-move-press-input=none`）。
  - 拖动视图空白区域由 cubing 内置 drag tracker 旋转相机 `orbitCoordinates`，
    只改观察角度，不触发面转或转体；默认 camera latitude 35.264 / longitude 45，
    「复位视角」重新设置这两个值。
  - CDN 加载中或失败时继续用 `fallbackSVGFor` 显示平面降级图与提示（复用现有
    `twistyView` 5 秒超时降级契约，不弱化降级逻辑）。
  - EO 改为观察 3D 视图后用 12 个位置按钮选择坏棱并给出选对 / 选错 / 漏选反馈；
    移除自绘 SVG 渲染器与自定义拖动逻辑，判定与出题仍在 `fmc/stages.js` 未改。
- 影响：`fmc.html`、`src/fmcTraining.js`、`src/fmc/stages.js`（文案）、`styles.css`、
  `tests/fmc-training.test.mjs` 与 FMC 相关文档；不改计时、成绩与其他训练页。
- 相关文件：`fmc.html`、`src/fmcTraining.js`、`src/fmc/stages.js`、`styles.css`、
  `tests/fmc-training.test.mjs`、`README.md`、`docs/ai/architecture.md`、
  `docs/ai/capabilities.json`。

## 2026-12-24 FMC 3D 降级改为六面完整平面展开图

- 状态：已采纳
- 背景：用户要求「降级需要六面的完整平面图保底」；原先 `fallbackSVGFor` 对 3x3
  使用 `flatTopSVG`，只画顶面 + 相邻一圈，不是六面完整状态。
- 决定：
  - FMC 页面新增 `renderFmcFallbackSVG(alg, size)`：用 `applyAlgToFaceletsForPuzzle`
    算出当前打乱的面片，再用 `cubeNetSVG(facelets, size, { colors: WCA_NET_COLORS })`
    画 U/L/F/R/B/D 六个面共 54 格；加载中和 CDN 失败都显示该完整展开图与提示。
  - 不改 `twistyView.fallbackSVGFor` 的全局行为，避免影响公式卡片等其他页面；
    `tests/fmc-training.test.mjs` 增加降级图 54 格、6 个面、cube-net 布局与打乱后
    状态变化断言。
- 影响：仅 FMC 训练页降级显示、对应测试与文档；不改判定、出题和 3D 主路径。

## 2026-12-24 新增桥式量化 P0 与双桥逐槽 P1

- 状态：已采纳
- 背景：用户询问桥式量化解法需要补什么支持，确认先完成 P0（记号、阶段判定、
  解法分段与步数统计），P1 先做逐槽公式化且只到双桥搭完，CMLL / LSE 以后直接接
  社区资料。
- 决定：
  - 新增 `src/roux/moves.js`：在 18 面转外补 `M / E / S`（共 27 基础动作），
    展开宽层与 `x / y / z` 转体；STM 中面转 / 中层 / 宽层各 1 步、转体 0 步。
    不改 `cubie.js` 的 18 动作表。
  - 新增 `src/roux/stages.js`：按块模型判定 FB / SB / 双桥 / 顶层四角（CMLL）/
    LSE 六棱 / 整颗复原，并按累积阶段对已有解法自动分段、统计各段 STM 与占比。
  - 新增 `src/roux/slots.js`：双桥拆成左后、左前、右后、右前四槽；第一桥用
    18 面转，第二桥只用 `<R, U, M>`；槽内双向 BFS 生成并复核公式，只解到双桥。
    `options.formulas` 预留 `${slot.id}:${caseKey}` 公式表入口，命中且复核通过
    时优先于搜索，后续可逐步增加公式体量。
  - 新增开发工具页 `roux.html` 与 `src/roux-entry.js`，不加入首页板块、不写成绩
    或 localStorage；README / 架构 / 能力索引 / 页面登记 / 架构快照同步更新。
  - 复用检索：桥式 / Roux / CMLL；公式库现有桥式分组和 `cubeThumb` 可复用，
    但求解侧没有 M / 宽层解析与桥式阶段判定，故新增 `roux` 能力模块。
- 影响：新增页面与 `roux` 能力；不改计时、成绩、训练、打乱与既有两个求解器入口。
- 相关文件：`roux.html`、`src/roux-entry.js`、`src/roux/moves.js`、
  `src/roux/stages.js`、`src/roux/slots.js`、`tests/roux-*.test.mjs`、
  `docs/ai/architecture.md`、`docs/ai/capabilities.json`、`docs/ai/pages.md`、
  `knip-entry.mjs`、`tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`。

## 2026-12-24 桥式双桥逐槽改为预计算公式表

- 状态：已采纳（取代同日“槽内双向 BFS”作为运行时默认路径）
- 背景：用户明确要求 P1 需要公式化；首版运行时现场做槽内双向 BFS，虽输出公式，
  但属于搜索而非查公式表。
- 决定：
  - 新增 `tools/build-roux-slot-formulas.mjs` 离线生成 `data/roux-slot-formulas.js`：
    四槽共覆盖 18,486 个可达状态（fb-back 12,672 / fb-front 420 / sb-back 5,184 /
    sb-front 210；已就位态为空公式，非空公式 18,482 条），用单字符紧凑动作编码按槽位
    ownPieces 状态码索引；三块槽用反向 BFS，两块槽逐状态用跟踪前槽块的双向 BFS。
    文件约 132 KB，低于 256 KB 阈值。
  - 槽位定义拆到 `src/roux/slotDefs.js`，区分完成块 `pieces` 与 case 索引块
    `ownPieces`；`src/roux/slots.js` 运行时只做状态码 → 查表 → 解码 → 块模型复核，
    不再现场搜索，公式表缺项或复核失败会明确报错。
  - `options.formulas` 补充 / 替换公式入口保留，按 `${slot.id}:${caseKey}` 注入，
    命中且复核通过优先于默认表，坏公式回退默认表；后续可逐步替换社区或更顺手公式。
  - `roux-entry.js` 文案改为公式表查得；数据资产台账新增 `roux-slot-formulas` 领域。
  - 复用检索：桥式 / Roux / 槽位公式表；复用原有 `moves.js` / `stages.js` 与槽位定义，
    公式表由生成器产出，不另建运行时搜索实现。
- 影响：`roux.html` 首次加载多约 132 KB 公式表；200 例随机 22 步打乱平均 23.61 STM、
  最长 31 STM、最慢 4 ms、0 失败，不改量化口径与 CMLL / LSE 范围。
- 相关文件：`tools/build-roux-slot-formulas.mjs`、`data/roux-slot-formulas.js`、
  `src/roux/slotDefs.js`、`src/roux/slots.js`、`src/roux/moves.js`、
  `src/roux-entry.js`、`tests/roux-slots.test.mjs`、`tests/roux-moves.test.mjs`、
  `docs/ai/data-assets.json`、`docs/ai/capabilities.json`、`docs/ai/architecture.md`、
  `knip-entry.mjs`、`tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`。

## 2026-12-24 桥式双桥槽位改为底棱 + FL / LB / FR / RB 五槽

- 状态：已采纳（取代同日四槽：fb-back / fb-front / sb-back / sb-front）
- 背景：用户明确要求先完成 LD、RD 两条底棱，再给出 FL 入槽公式，随后推 LB 槽；
  右桥同理两个槽位。
- 决定：
  - `src/roux/slotDefs.js` 改为五槽：base-edges（DL + DR 底棱）→ fb-fl（DLF 角 +
    FL 棱，保持底棱）→ fb-lb（DBL 角 + BL 棱，保持底棱与 FL 槽）→ sb-fr
    （DFR 角 + FR 棱，保持底棱与左桥）→ sb-rb（DRB 角 + BR 棱，保持前序与 FR 槽）。
  - 所有槽的 ownPieces 都是两块，公式表按 24^2 状态码索引；生成器对每个合法状态
    用跟踪 `slot.pieces`（含前序保留块）的双向 BFS 生成公式并复核。第二桥两槽只用
    `<R, U, M>` 并排除左桥占用的位置。
  - 公式表更新为 12,600 bytes：覆盖 1,884 个可达状态（base-edges 528 / fb-fl 480 /
    fb-lb 378 / sb-fr 288 / sb-rb 210），非空公式 1,879 条；单槽最长
    5 / 6 / 7 / 10 / 10 STM，平均 3.39 / 4.65 / 4.98 / 6.73 / 6.83 STM。
  - 运行时查表、复核、`options.formulas` 补充公式入口与量化口径不变；页面提示文案
    改为「底棱 LD / RD → FL → LB → FR → RB」五槽。
- 影响：`data/roux-slot-formulas.js` 从约 132 KB 降到 12.6 KB；200 例随机 22 步
  打乱平均 26.43 STM、最长 33 STM、最慢 6 ms、0 失败；减少的公式体量换来更符合
  用户指定的逐槽顺序，后续可继续补 / 替换公式。
- 相关文件：`src/roux/slotDefs.js`、`tools/build-roux-slot-formulas.mjs`、
  `data/roux-slot-formulas.js`、`tests/roux-slots.test.mjs`、`roux.html`、`README.md`、
  `docs/ai/architecture.md`、`docs/ai/capabilities.json`、`docs/ai/data-assets.json`、
  `tools/build-arch-map.mjs`、`data/arch-map.js`。

## 2026-12-24 桥式四槽新增可背诵成套公式（F2L 41 + 抽块触发 + AUF）

- 状态：已采纳
- 背景：用户要求公式“可使用背诵的成套公式”；最短公式表虽覆盖全状态，但 1,879 条
  零散最短解不适合记忆。
- 决定：
  - 新增 `tools/build-roux-slot-alg-sets.mjs` 生成 `data/roux-slot-alg-sets.js`：
    复用 `data/cuberoot.js` 的 CubeRoot F2L 41 条（CubeRoot 公式库），按绕 y 轴转体
    映射到 FL / LB / FR / RB 四槽；另登记底层/异槽块的抽块触发公式
    （左槽 R U R' / L U L' / B U B' / M' U M / M U M'；右槽 R U R' / R' U R /
    M' U M / M U M'）。
  - 新增 `src/roux/algSets.js`：`solveRouxSlotWithSet()` 按「抽块 → AUF → 41 条标准
    公式」执行并逐条用块模型复核，输出可读步骤与公式；`getRouxSlotAlgSet()` 给页面
    提供 41 条公式和抽块触发清单。
  - `solveRouxBlocks()` 默认 `strategy: "set"` 使用成套公式（底棱槽仍用最短表），
    保留 `strategy: "table"` 最短公式表和 `options.formulas` 补充入口。
  - 页面新增“成套公式（可背诵）”面板：按槽位切换查看抽块触发与 41 条标准公式；
    求解策略下拉可选成套公式 / 最短公式表，槽位结果展示「抽块 → AUF → 公式」步骤。
  - 验证：`tests/roux-alg-sets.test.mjs` 用最短表反推全部 1,352 个非已就位槽状态，
    成套公式全部解出并复核通过；200 例随机 22 步打乱默认成套策略 0 失败，平均
    44.25 STM、最长 67 STM、最慢 12 ms。
  - 复用检索：F2L / 成套公式 / 背诵；复用 `data/cuberoot.js` F2L 41 与 `moves.js`
    转体共轭、`slotDefs.js` 槽位定义，不另写一套基础公式。
- 影响：`roux.html` 增加约 18 KB 成套公式数据；默认双桥解法变长但每步来自可背诵
  公式；最短公式表与量化口径不变。
- 相关文件：`tools/build-roux-slot-alg-sets.mjs`、`data/roux-slot-alg-sets.js`、
  `src/roux/algSets.js`、`src/roux/slots.js`、`src/roux-entry.js`、`roux.html`、
  `tests/roux-alg-sets.test.mjs`、`tests/roux-slots.test.mjs`、`knip-entry.mjs`、
  `docs/ai/data-assets.json`、`docs/ai/capabilities.json`、`docs/ai/architecture.md`、
  `tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`。

## 2026-12-24 新增桥式独立板块（基础 / 进阶公式与训练）

- 状态：已采纳
- 背景：用户要求桥式单独成板块，包含公式与训练，板块内分基础与进阶，并把 CMLL、LSE
  等桥式公式拉进桥式板块。
- 决定：
  - 新增生产页 `bridge.html`（标题 `TDtimer · 桥式`），首页训练与工具组第 09 个入口
    （架构与依赖顺延为 10），装配 `src/roux-board-entry.js` + `src/roux/board.js`。
  - 板块顶部切「公式 / 训练」与「基础 / 进阶」。基础：双桥成套公式（四槽 F2L 41 +
    抽块触发 + AUF，可切槽位查看）、2-Look CMLL、EO4A；进阶：CMLL、OH CMLL、SBLS、
    LSE-EOLR（按家族分组）。公式区带「训练此分类」入口。
  - 训练复用计时、成绩与平面展开图，打乱为公式逆序加随机 AUF，记录键沿用
    `td_records_3x3x3_桥式_<分类>`；训练分类由当前基础 / 进阶切换，包含「双桥成套公式」。
  - `src/formulaSets.js` 新增 `ROUX_CATEGORY_GROUPS` / `ROUX_CATS`；桥式分类从三阶
    通用分组移除，`normalizeCategories("3x3", data)` 默认过滤，`includeRoux: true` 才包含，
    因此通用公式库和通用训练不再展示桥式分类，统一进桥式板块；桥式分类数据仍在
    `data/cuberoot.js`。
  - 新增 `tests/roux-board-catalog.test.mjs` 校验分类覆盖、数据存在与通用视图隐藏；
    浏览器验证桥式页公式切换、分类切换与训练流程。
- 影响：首页新增桥式板块，通用公式 / 训练页不再出现桥式分组；开发工具 `roux.html`
  保持不变；旧桥式训练记录键兼容。
- 相关文件：`bridge.html`、`index.html`、`src/roux-board-entry.js`、`src/roux/board.js`、
  `src/formulaSets.js`、`knip-entry.mjs`、`tests/roux-board-catalog.test.mjs`、
  `docs/ai/pages.md`、`docs/ai/capabilities.json`、`docs/ai/architecture.md`、
  `tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`。

## 2026-12-24 桥式板块公式区改用公式库排版（上下分基础 / 进阶）

- 状态：已采纳
- 背景：用户要求桥式板块公式区与公式库同一排版，上下区分基础公式与进阶公式，
  每个情况与公式都配平面图或 3D 图，处理方式沿用原公式板块。
- 决定：
  - `src/formula.js` 导出 `renderFormulaList`，桥式板块 `src/roux/board.js` 直接复用；
    公式区按「状态卡片 / 家族 → 点击状态看公式 + 3D 演示」展示，缩略图沿用公式库的
    分类规则（CMLL / 2-Look CMLL / OH CMLL 平面图，LSE-EOLR、SBLS、EO4A 与双桥 3D）。
  - 页面不再用「基础 / 进阶」页签，公式区按「成套公式」「基础公式」「进阶公式」三块
    纵向展示，其中双桥成套公式单列并可切换四槽，抽块触发与标准公式各自按状态卡片展示。
  - 训练分类下拉改用「成套公式 / 基础 / 进阶」optgroup 分组，公式区「训练此分类」可跨分区直接定位；
    训练计时、成绩与记录键保持不变。
  - 新增样式只复用 `tokens.css` 现有设计令牌（颜色、边框、阴影均走 `var(--color-*)`），不新增令牌或硬编码色值。
  - 公式区不显示说明性注释（页首说明、分区说明、分类说明、槽位说明等），只保留分区 / 分类
    标题、数量、状态图和公式，保证各类视觉上独立分区。
  - 浏览器验证公式区上下分区、卡片 / 家族 / 槽位切换、公式详情 3D 与控制台无报错。
- 影响：桥式页公式浏览与原公式库排版一致；`formula.js` 增加一个复用的导出；
  训练逻辑与旧记录键不变。
- 相关文件：`bridge.html`、`src/formula.js`、`src/roux/board.js`、
  `docs/ai/capabilities.json`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、
  `data/arch-map.js`、`README.md`。

## 2026-12-24 桥式公式区改为顶部一排选择 + 单个内容区

- 状态：已采纳（取代同日「上下三块分区」排版）
- 背景：用户要求桥式板块「简洁干净、清楚」，指出四个槽位挤在一个下拉里、顶部没有板块选择、
  全部内容挤在一列；在三个方案里选定「顶部一排选择」。
- 决定：
  - 公式区顶部按「双桥 / 基础 / 进阶」一排列出四个槽位与六个分类，按钮带数量并复用公式库
    `.subTab` 样式；点哪个下面只显示哪个，四个槽位各自独立，不再用槽位下拉。
  - 内容区标题行由板块页自绘（标题 + 数量 + 「训练此分类」），进入家族 / 状态后由 renderer
    自己的返回栏接管；槽位内容分「抽块触发」「标准公式」两块，槽位的训练入口进「双桥成套公式」。
  - `renderFormulaList` 新增 `options` 透传（`introTitle` / `introNote` / `intro: false`），
    公式库原有调用不带 `options`，行为不变。
  - 训练区、训练分类下拉与记录键不变。
- 影响：`bridge.html`（样式）、`src/roux/board.js`（公式区渲染）、`src/formula.js`（可选参数）；
  文档与架构快照同步。
- 相关文件：`bridge.html`、`src/roux/board.js`、`src/formula.js`、`README.md`、
  `docs/ai/architecture.md`、`docs/ai/capabilities.json`、`docs/ai/pages.md`、
  `tools/build-arch-map.mjs`、`data/arch-map.js`。

## 2026-12-24 桥式槽位卡片只显示本槽角棱并取消抽块分类

- 状态：已采纳
- 背景：用户指出槽位卡片看不出角棱和槽的位置关系，并问「抽块是什么意思」；在三个方案里选了
  「只显示本槽的角和棱」，并要求取消抽块分类。
- 决定：
  - 桥式公式区的槽位只列 41 条标准公式，不再展示「抽块触发」；顶部按钮数量相应改为 41。
  - 标题行写明「本槽 = DLF 角 + FL 棱」；缩略图与点开的 3D 演示只给本槽的角和棱上色
    （其余灰色），相机转到槽位所在一侧（FL −45° / LB −135° / FR 45° / RB 135°）。
  - `src/formula.js` 导出 `createPairMask(cornerIndex, edgeIndex)`；`renderFormulaList` 的
    `options` 新增 `mask` / `cameraLongitude`，在 twisty-player 升级完成后再写入（升级前写入会被
    自定义元素覆盖）。公式库原有调用与 F2L 遮罩路径不变。
  - 训练区、训练分类下拉与记录键不变；`roux.html` 的抽块触发与求解逻辑不变。
- 待确认：公式库 F2L / 非标 / 伪槽 / FRUF 的缩略图在 twisty-player 加载完成前创建时遮罩会丢失
  （首屏是整颗魔方，往下滚才变成只看角棱）；本次未改，是否一并修复等用户确认。
- 影响：`bridge.html`、`src/roux/board.js`、`src/formula.js`；文档同步。
- 相关文件：`bridge.html`、`src/roux/board.js`、`src/formula.js`、`README.md`、
  `docs/ai/architecture.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-26 确认后推 GitHub 才更新网站

- 状态：已采纳
- 背景：用户确认网站交由 AI 维护，并要求把推送和网站更新绑在一起：推到
  GitHub 默认更新网站；只推 Gitee 不更新。
- 决定：
  - 推送仍须用户确认。
  - 确认后只做双推 Gitee 与 GitHub，或仅推 GitHub，然后更新网站内容。
  - 仅推 Gitee 时不更新网站。
  - 网站更新包括 GitHub `main` 的 Pages，以及云主机 `/var/www/tdtimer`。
- 影响：`AGENTS.md`、`docs/ai/architecture.md` 的推送与部署规则改按此执行。
- 相关文件：`AGENTS.md`、`docs/ai/architecture.md`、`docs/ai/decisions.md`。

## 2026-12-27 数据库被浏览器拒绝时的降级

- 状态：已采纳
- 背景：外部评审指出隐私模式下 `window.indexedDB` 存在但 `open()` 抛 `SecurityError`，
  成绩永久滞留 `pending`；而“打开失败就回写 localStorage”会违反“已启用数据库不回写旧快照”。
- 决定：
  - 仅当本机没有 `td_history_indexeddb_v1` 标记（从未启用过）且错误为 `SecurityError` 时，
    `storage.js` 把 `useDatabase` 置为 false，页面内降级回 localStorage 数组，之后不再打开数据库。
  - `records.js` 在写入失败后发现已降级，自动把滞留成绩改走旧路径；读取失败提示随之撤销。
  - 已启用过数据库的页面保持原行为：提示失败、等待重试，不写回旧数组。
- 影响：`src/storage.js`、`src/records.js`、`tests/storage-degrade.test.mjs`、`docs/ai/architecture.md`。
- 相关文件：`src/storage.js`、`src/records.js`、`tests/storage-degrade.test.mjs`。

## 2026-12-28 桥式五槽新增高 TPS 多备选公式表（仅数据，未接界面）

- 状态：已采纳
- 背景：用户要求给桥式量化提供全量公式，「满足可高 TPS 且步数在 10 步内的都显示，
  没有 10 步内的就延伸到 12 步内」。实测不设上限时规模不可行（第二桥每状态中位数约 250 条，
  第一桥约 29 万条，底棱约 60 万条），硬性砍动作集又会让大量状态无解
  （底棱去掉 L / B 后 88/527 无解，去掉 L / B / D 后 508/527 无解）。
- 决定：
  - 可高 TPS 判定：保留现有动作集（底棱 / 第一桥 18 面转，第二桥 `<R, U, M>`），
    不用转体与宽层，剔除对跟踪块无变化的动作、可交换层重复顺序与可删冗余子序列；
    每条公式 D / L / B 别扭动作不超过 3。
  - 每状态最多 5 条，排序：步数升序 → 别扭动作数升序 → 紧凑编码字典序。
  - 档位：1 = ≤10 STM 且别扭动作 ≤3；2 = ≤12 STM 且别扭动作 ≤3；3 = ≤12 STM 且不限别扭动作。
  - 覆盖状态与 `data/roux-slot-formulas.js` 完全一致（1,879 个非已就位状态），
    表按 ownPieces 状态码索引，每条公式首字符是档位、其后是紧凑动作编码。
  - 本次只出生成器、数据与逐条复核测试，不改 `bridge.html` 与运行时。
- 验证：`node tools/build-roux-slot-fast-formulas.mjs` 约 4 秒生成，73,227 bytes；
  1,879 个状态全部落在档位 1（各槽最长 6 / 7 / 8 / 10 / 10 STM），共 9,395 条公式，
  0 截断、0 缺公式；`node --test tests/roux-slot-fast-formulas.test.mjs` 4 项全过。
- 待确认：是否接入 `bridge.html` 公式区与训练；档位 2 / 3 目前没有状态命中，
  只有调高别扭动作上限或收紧动作集时才会出现。
- 影响：新增数据与工具，`docs/ai/data-assets.json` 在 `roux-slot-formulas` 领域登记新 variant。
- 相关文件：`tools/build-roux-slot-fast-formulas.mjs`、`data/roux-slot-fast-formulas.js`、
  `tests/roux-slot-fast-formulas.test.mjs`、`docs/ai/data-assets.json`、
  `docs/ai/architecture.md`、`docs/ai/decisions.md`、`knip-entry.mjs`。

## 2026-12-29 全量备份纳入计时偏好并补齐架构登记

- 状态：已采纳
- 背景：V1.0 差距审视发现全量备份不含计时偏好 `td_timer_prefs_v1`，且
  `src/rouxCategories.js` 未登记进架构导图树，导致守卫测试与文档检查失败。
- 决定：
  - 将 `td_timer_prefs_v1` 纳入 `tdtimer-backup` v1 的 `arrays`，随全量备份导出 / 导入；
    偏好只存 localStorage，不写入 IndexedDB。
  - 旧版备份不含该键时仍可导入，并保留本机现有计时偏好。
  - `src/rouxCategories.js` 登记进 `tools/build-arch-map.mjs` 与 `docs/ai/architecture.md`；
    README / 架构文档的桥式公式区与备份范围说明同步到当前实现。
- 影响：只扩展备份托管键与文档登记；既有成绩、比赛、双 ZBLL 数据格式与旧备份兼容。
- 相关文件：`src/backup.js`、`src/storage.js`、`src/timer-entry.js`、
  `tests/backup.test.mjs`、`tests/backup-storage.test.mjs`、
  `tools/build-arch-map.mjs`、`data/arch-map.js`、`docs/ai/architecture.md`、`README.md`。

## 2026-12-29 合并桥式与 AUF 分支：统一备份托管

- 状态：已采纳
- 背景：本地桥式提交与 Gitee 的 AUF 训练提交分叉，两者同时改动备份、存储、公式详情与架构快照；
  合并时发现 AUF 对象键走 `safeLS.get(key, {})` 时被数组语义挡回，导致自定义公式 / 偏好无法持久化
  且导出不进 `objects`。
- 决定：
  - `safeLS.get` 在 fallback 为普通对象时按对象读取，数组与 null 调用保持原语义。
  - 备份同时托管 `arrays`（含 `td_timer_prefs_v1`）与 `objects`（`td_auf_*`）；两类都只存
    localStorage，不写入 IndexedDB。
  - 旧版备份缺少计时偏好或 AUF 对象键时，导入保留本机现有值。
  - 公式详情保留桥式多备选循环，同时只为第一条公式挂载 PLL / ZBLL 自定义公式编辑区。
- 影响：合并两条分支后备份、AUF 自定义公式与桥式多备选行为都保持；相关测试与实测已补。
- 相关文件：`src/storage.js`、`src/formula.js`、`src/backup.js`、`tests/backup-storage.test.mjs`、
  `docs/ai/architecture.md`、`README.md`。

## 2026-12-29 桥式新增伪槽·棱定位 / 伪槽·角定位逐状态分类

- 状态：已采纳
- 背景：用户要求按 CFOP 伪槽的棱 / 角定位思路，给桥式做一套类似公式集，并确认是否适合背诵练习。
  先比对现有高 TPS 多备选表：四槽「槽内一块 + 另一块在顶层」各有 24 + 24 个状态，
  主解 ≤9 STM（第二桥全 `<R, U, M>` 5–9 STM，第一桥 3–6 STM），每状态已有 1–5 条备选，
  无需新搜公式，规模适合背诵练习。
- 决定：
  - 复用现有高 TPS 表筛选，不新增数据文件与生成器；`src/roux/slots.js` 新增
    `classifyRouxPseudoSlot` / `listRouxPseudoSlotFastCases`，`src/roux/board.js` 接入两个分类：
    - 伪槽·棱定位（`伪槽棱定位公式`）：棱在槽位（含翻转）+ 角在顶层，四槽 96 状态；
      棱完全定位（位置 + 朝向正确）12/槽为其子集。
    - 伪槽·角定位（`伪槽角定位公式`）：角在槽位（含扭转）+ 棱在顶层，四槽 96 状态；
      角完全定位 8/槽为角在槽内的子集。
  - 两个分类合并四槽展示（行名带槽位前缀）、复用同一套状态卡与训练出题，不新增槽位遮罩；
    状态卡最多 5 条备选与逐槽分类一致。
- 验证：`node --test tests/roux-pseudo-slots.test.mjs` 3 项（计数 / 互斥 / 192 状态公式还原）；
  lint / knip / docs:check 与 8903 端口浏览器实测见当日日记。
- 影响：`bridge.html` 公式区与训练下拉新增两个逐状态分类，记录键
  `td_records_3x3x3_桥式_伪槽棱定位公式` / `td_records_3x3x3_桥式_伪槽角定位公式`；
  不改公式表数据、槽位定义、既有分类与成绩结构。
- 相关文件：`src/roux/slots.js`、`src/roux/board.js`、`tests/roux-pseudo-slots.test.mjs`、
  `docs/ai/architecture.md`、`docs/ai/decisions.md`、`README.md`。

## 2026-12-29 伪槽分类按前后镜像方向拆分并重排序号

- 状态：已采纳
- 背景：用户指出四槽合并展示时仍沿用原槽 stateIndex（如 FL 槽 #360），镜像方向（如 FLD 完全定位
  对应 FRD 完全定位）没有独立方向编号；要求只按 FL/FR 与 LB/RB 两组前后方向拆分。
- 决定：
  - 原「伪槽·棱定位」「伪槽·角定位」两个合并分类改为四个方向分类：
    `伪槽棱定位前公式`（FL/FR）、`伪槽棱定位后公式`（LB/RB）、`伪槽角定位前公式`（FL/FR）、
    `伪槽角定位后公式`（LB/RB）；每方向两槽共 48 状态。
  - 每槽 24 条在原槽内按 stateIndex 升序重新编号 `#001`–`#024`，不沿用原槽 stateIndex；
    公式与备选仍直接筛自高 TPS 表，不新增数据文件。
  - `listRouxPseudoSlotFastCases(kind, slotIds)` 增加可选槽位过滤，供方向分类复用。
- 验证：`node --test tests/roux-pseudo-slots.test.mjs` 4 项通过（新增前后方向 48 条 / 每槽 24 条）；
  桥式相关 16 项通过；lint / knip / docs:check 与浏览器实测见当日日记。
- 影响：按钮由 2 个变 4 个（各 48 条），训练记录键改为
  `td_records_3x3x3_桥式_伪槽棱定位前公式` 等四个键；不改公式数据与既有分类。
- 相关文件：`src/roux/slots.js`、`src/roux/board.js`、`tests/roux-pseudo-slots.test.mjs`、
  `docs/ai/architecture.md`、`docs/ai/decisions.md`、`README.md`。

## 2026-12-29 公式详情统一为单个 3D 演示 + 右侧公式竖列

- 状态：已采纳（全量公式库与桥式板块统一，后续新增公式排版沿用）
- 背景：用户要求「公式库每个公式状态均只显示一个 3D 图，公式在右侧竖列，
  点击哪个公式就只显示哪个公式的演示」，随后确认「全量应用，以后公式都这么排版」。
- 决定：
  - 所有公式浏览统一走 `src/formula.js` 的 `renderFormulaList` → 状态详情：
    左侧只保留一个 3D 舞台，右侧竖列公式按钮；点击公式只替换当前 3D 演示，
    不再为多备选状态同时创建多个 twisty-player。
  - 桥式多备选、PLL / ZBLL 自定义公式区、槽位遮罩 / 相机视角与其他项目分类
    全部沿用同一排版；公式库与桥式板块不另写一套详情实现。
  - 后续新增公式页面或分类直接复用 `renderFormulaList`，保持「单 3D + 右侧公式竖列」
    与移动端上下堆叠布局。
- 验证：lint / knip / docs:check 通过；浏览器遍历公式库 9 个项目 65 个分类与桥式
  15 个分类，详情均仅 1 个 3D 舞台、公式在右列，控制台 0 报错。
- 相关文件：`src/formula.js`、`styles.css`、`docs/formula-thumbnails.md`、
  `docs/ai/architecture.md`、`docs/ai/decisions.md`、`README.md`、`data/arch-map.js`。

## 2026-12-29 桥式槽位改用左桥 / 右桥与 LS 分组重排基础 / 进阶

- 状态：已采纳
- 背景：用户确认桥式官方称法为左桥 / 右桥、底棱不加后缀；桥式槽内单块状态属于 LS（Last Slot）类，
  与 CFOP 伪槽分开，弃用「伪槽」一词；按 `E/C-槽位-LS` 简称命名，并把常用分类收进基础、其余换行进阶。
- 决定：
  - 槽位显示统一为 FL / BL / FR / BR（左桥 FL+BL、右桥 FR+BR），底棱只叫「底棱」；
    训练记录键沿用旧 `LB 槽公式` / `RB 槽公式` / `第一桥公式` / `第二桥公式` / `底棱公式` 兼容旧成绩。
  - `roux/slots.js` 的伪槽 API 更名为 `ROUX_LS_KINDS` / `classifyRouxLsSlot` /
    `listRouxLsFastCases`；LS 分类按单槽拆成 8 组，每组 24 状态：
    `E-FL-LS` / `E-BL-LS` / `E-FR-LS` / `E-BR-LS` / `C-FL-LS` / `C-BL-LS` / `C-FR-LS` / `C-BR-LS`
    （E = 棱在槽 + 角在顶层，C = 角在槽 + 棱在顶层），沿用槽位遮罩与相机视角，面板说明留空。
  - 公式区顶部改为「基础 / 进阶」两行：基础 = FL / BL / FR / BR 四槽逐状态公式、2-Look CMLL、EO4A、
    底棱；进阶 = 左桥 / 右桥归组、8 个 LS 分类、CMLL、OH CMLL、SBLS、LSE-EOLR。
    训练下拉同步按基础 / 进阶分组。
- 验证：`node --test tests/roux-ls-slots.test.mjs tests/roux-board-catalog.test.mjs tests/roux-slots.test.mjs tests/roux-stages.test.mjs`
  17 项通过；lint / knip / docs:check 通过；8906 端口浏览器实测 `bridge.html` 基础 7 项、进阶 14 项，
  8 个 LS 分类各 24 张状态卡、标题与槽位遮罩正常，控制台 0 报错。
- 相关文件：`src/roux/slots.js`、`src/roux/slotDefs.js`、`src/roux/stages.js`、`src/roux/board.js`、
  `bridge.html`、`roux.html`、`tests/roux-ls-slots.test.mjs`、`docs/ai/architecture.md`、
  `docs/ai/decisions.md`、`README.md`、`data/arch-map.js`。

## 2026-12-29 LS 分类按 E-LS / C-LS 与前后合并为四组

- 状态：已采纳
- 背景：用户要求 LS 分类不要按单槽拆成 8 个按钮，先分 E-LS / C-LS，再区分前后：
  前两个槽合并一个按钮，后 B 两个槽合并一个按钮。
- 决定：
  - 8 个单槽分类合并为 4 个：`E-LS-F`（FL / FR）、`E-LS-B`（BL / BR）、
    `C-LS-F`（FL / FR）、`C-LS-B`（BL / BR）；每组 48 状态，每槽 24 条仍按原状态顺序重编
    001–024，面板无单一槽位遮罩。
  - 公式区按钮、训练下拉与记录键同步为这四个键；原 8 个单槽键不再生成。
- 验证：桥式相关测试、lint / knip / docs:check 与 8906 端口浏览器实测通过（4 个 LS 按钮各 48 张卡）。
- 相关文件：`src/roux/board.js`、`tests/roux-ls-slots.test.mjs`、`docs/ai/architecture.md`、
  `docs/ai/decisions.md`、`README.md`、`data/arch-map.js`。

## 2026-12-29 桥式 LS 状态遮罩只保留已还原部分与 LS 块

- 状态：已采纳
- 背景：用户要求 LS 分类中本次还原不需要的色块不显示，只显示已还原的槽和要还原的 LS 块。
- 决定：
  - `src/formula.js` 新增 `createPiecesMask(cornerIndices, edgeIndices)`，`createPairMask` /
    `createEdgesMask` 复用同一实现；状态列表新增 `options.rowView(row, index)`，
    单条状态可按行返回各自的 `{ mask, cameraLongitude }`，缩略图、详情 3D 演示与相机视角共用。
  - `src/roux/board.js` 为每个 LS 槽位生成遮罩：保留本槽完成时已还原的块（含底棱、前序槽、
    右桥槽位补齐左桥）与 `ownPieces` 两块的 LS 角棱，隐藏其余块；同一按钮内 FL / FR 或 BL / BR
    两槽的行各用自己的遮罩与槽位相机经度。
- 验证：lint / knip / docs:check 与桥式相关测试；8906 端口浏览器实测四个 LS 按钮状态卡与详情
  只显示对应已还原部分 + LS 两块，控制台 0 报错。
- 相关文件：`src/formula.js`、`src/roux/board.js`、`docs/ai/architecture.md`、
  `docs/formula-thumbnails.md`、`data/arch-map.js`。

## 2026-12-29 架构与依赖改为参考图式分层展示

- 状态：已采纳。
- 背景：用户贴出「响应式网页 → 业务模块 + 本地数据层 → 用户自己的设备（无账号 / 无云端数据库）」架构图，要求按这种形式再细分化展示。
- 决定：
  - 「架构导图」从 4 列平铺改为自上而下分层：接入层（响应式网页）→ 业务模块 / 本地数据层并排 → 用户自己的设备 → 工程与外部；层间用向下箭头，卡片上展示细分模块名。
  - 顶层板块节点增加 `layer` 字段；`tools/build-arch-map.mjs` 将 `storage.js` / `backup.js` / `timerPrefs.js` 从计时成绩拆到「本机存储与备份」，外部依赖拆为「外部运行时」与「开发依赖」；数据快照由 `npm run arch:map` 重新生成。
  - 保留板块点击详情、搜索、全屏与板块级 import 连线；`src/archMap.js` 仍只读 `data/arch-map.js`。
  - 「技术栈与分工」改用同一套分层卡片与细分条目，原「关键技术」「守卫」折叠区保留。
- 影响：只影响 `arch.html` 的「架构导图」与「技术栈与分工」两个视图；模块依赖、外部依赖与工具链视图不变。
- 相关文件：`arch.html`、`arch-map.css`、`src/archMap.js`、`tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`、`docs/ai/architecture.md`、`docs/ai/pages.md`、`docs/ai/capabilities.json`。

## 2026-12-29 全站深色主题与浅色切换（阶段 1 主题部分）

- 状态：已采纳
- 背景：按已确认的深色主题 + 计时页仪表盘方案，先完成全站主题颜色与切换机制，计时页仪表盘布局留到后续阶段。
- 决定：
  - 保留 `tokens.css` 的 `:root` 浅色值，新增 `:root[data-theme="dark"]` 覆盖块（深色底、紫色强调 `#a78bfa`、绿色计时 go、重调计时 go / 观察状态色）；`html` 也设深色底，`color-scheme: dark` 管原生下拉与输入框。
  - `styles.css`、`arch-map.css`、`roux.html`、`solver.html` 的硬编码浅色 / 半透明白底 / 黑色分隔线改为令牌（新增 `--color-surface-veil*`、`--color-overlay`、`--color-hover*`、`--color-line*`、`--color-accent-ring`、`--color-switch-off`、`--color-timer-go`、`--color-timer-observe`），不在深色层做全局反色。
  - 新增 `src/theme.js`：默认深色、`td_theme_v1` 本机偏好（不进 `tdtimer-backup`）、切换按钮绑定与文案、存储不可用时才用系统浅色偏好兜底；14 个引入 `tokens.css` 的页面在 head 加同步内联脚本写 `html[data-theme]` 防首屏闪白。
  - 切换入口只在首页 hero 右侧与计时页设置弹窗内；`tests/tokens-drift.test.mjs` 扩展为浅色 / 深色双向校验并与 `docs/ai/tokens.md` 四列表对齐；`tests/theme.test.mjs` 覆盖纯逻辑。
- 验证：`node --test tests/*.test.mjs` 656 项 = 645 通过 / 0 失败 / 11 跳过（Opt 表缺失）；lint、knip、docs:check 通过；8903 端口浏览器实测 14 页深色控制台无业务报错，深浅切换与刷新记忆正常，计时页 / 盲拧页深色卡片与输入框正常。
- 相关文件：`tokens.css`、`styles.css`、`arch-map.css`、14 个 `.html`、`src/theme.js`、`src/timer-entry.js`、`tests/tokens-drift.test.mjs`、`tests/theme.test.mjs`、`docs/ai/tokens.md`、`docs/ai/token-candidates.json`、`docs/ai/capabilities.json`、`docs/ai/architecture.md`、`knip-entry.mjs`、`tools/build-arch-map.mjs`、`data/arch-map.js`、`README.md`。

## 2026-12-29 计时页改为单屏仪表盘

- 状态：已采纳
- 背景：按深色主题与计时页仪表盘方案，主题颜色完成后继续阶段 1 的计时页桌面仪表盘改造；同时把主题切换按钮改为太阳 / 月亮图标。
- 决定：
  - 计时页结构改为：打乱通栏 → 计时数字与平面展开图并排 → 下方「历史 | 统计卡片」两栏；取消统计 / 成绩页签，两块同时显示。
  - 统计表改 6 张卡片（单次 / mo3 / ao5 / ao12 / ao50 / ao100 × 当前 / 最佳），保留折线、有效成绩趋势、近 100 把分布、近窗、离散度与近几日。
  - `#historyPanel` 用 `data-always-show="true"` 标记常显；`records.js` 仅在常显或原页签显示历史时兼渲染两块，训练 / 桥式页页签逻辑不变；页签绑定加空值保护。
  - `timer.js` 的 `isInteractive()` 白名单新增 `.tdb-panels` / `#historyPanel` / `#statPanel`，点击统计或历史不起表；空格与计时区起表路径不变。
  - 主题切换按钮改为太阳 / 月亮 SVG 图标（深色显示太阳、浅色显示月亮），`theme.js` 只更新 `aria-label` / `title` / `aria-pressed`，不覆盖图标。
- 验证：`node --test tests/*.test.mjs` 全量通过（含新增仪表盘误触与图标切换用例）；lint、knip、docs:check 通过；浏览器实测桌面与 390px 宽度布局、长按起表 / 停表 / 入列 / 改判、空格起表、点统计与历史不起表、深浅主题切换与图标显示、训练页页签仍正常，控制台 0 报错。
- 相关文件：`timer.html`、`styles.css`、`src/records.js`、`src/timer.js`、`src/theme.js`、`index.html`、`tests/theme.test.mjs`、`tests/timer-flow.test.mjs`、`docs/ai/architecture.md`、`README.md`。

## 2026-12-29 手机端竖屏 / 横屏适配

- 状态：已采纳
- 背景：按深色主题与计时页仪表盘方案完成电脑端后，继续阶段 2 手机竖屏与阶段 3 手机横屏。
- 决定：
  - 14 个 UI 页 viewport 加 `viewport-fit=cover`；base / 手机竖屏 / 横屏 body 与 `arch-map.css`、`roux.html`、`solver.html` 内联样式补 `env(safe-area-inset-*)`；`html` 保持主题底色防 iOS 橡皮筋露白，深色 `color-scheme: dark` 覆盖原生表单控件。
  - 计时页改用 `.tdb-stage` 包 `.tdb-left`（打乱 + 计时）与 `.tdb-right`（平面图 + 历史），`#statPanel` 并列在 stage 内；桌面与竖屏用 display: contents 展平，竖屏单列顺序为打乱（≤3 行等宽绿字，next 右下）→ 计时数字 → 200px 平面图 → 历史 → 2 列统计卡片。
  - 横屏断点 `(orientation: landscape) and (max-height: 500px)`：计时页左右两栏（左栏打乱 ≤2 行 + 计时数字 `clamp(56px, 18vh, 96px)`，右栏平面图 `min(200px, 42vh)` + 历史最近 3 条，整块垂直居中），统计卡片在折叠线以下；比赛页压缩打乱 / 计时 / 提示 / 操作到首屏，setup 同步紧凑。
  - 全站固定高度块按 vh / dvh 收敛（公式详情 / twisty / 状态缩略图、FMC、盲拧预览、训练专项、赛事辅助、双面 ZBLL 列表、ZBLL 表格），弹窗与下拉用 `calc(100dvh - 24px)` / `calc(100dvh - 60px)`，`arch-page` 高度用 `100dvh`；`timer.js` 白名单移除已不存在的 `.tdb-panels`。
- 验证：`node --test tests/*.test.mjs` 全量通过；lint、knip、docs:check 通过；CDP 设备尺寸与 iframe 实测 360×640 / 390×844 / 667×375 / 844×390 / 932×430 计时页首屏与无横向溢出，比赛横屏首屏完整，14 页横屏巡检无页面级溢出；触控长按起表 / 停表 / 入列、点统计与平面图不起表、设置弹窗与表单控件深色正常。
- 相关文件：`styles.css`、`arch-map.css`、14 个 `.html`、`roux.html`、`solver.html`、`src/timer.js`、`tests/timer-flow.test.mjs`、`docs/ai/architecture.md`。

## 2026-12-30 新增教程板块并与训练直接联动

- 状态：已采纳
- 背景：用户希望把项目涉及训练的理论集中成教程（层先、CFOP、桥式、高阶异形），学习后直接进入对应训练实战。
- 决定：
  - 新增独立 `tutorial.html` 教程页，覆盖层先、CFOP、桥式、高阶异形四条路线；课程数据在 `data/tutorial-lessons.js`。
  - 教程公式不复制现有题库：引用 `FormulaDB` 分类；层先新增 `data/lbl.js` 七步小题库并注册「层先」分组；CFOP 两步 OLL 新增 `data/cfop-2look.js` 从 OLL 21–27 派生 `2-Look OLL 角`，并开放 `2-Look OLL/PLL` 组成「CFOP 入门」分组。
  - 每节课嵌入可操作演示（`twisty-player` 3D + 平面图降级，支持逐步播放、复位与拖动旋转）；进入视口才加载 3D。
  - 训练按钮跳转 `training.html`（URL 预选 `puzzle/group/cat` 并可 autostart）或 `bridge.html?view=training&cat=`，不在教程页重复计时与训练逻辑。
  - 复用检索关键词：教程 / 层先 / CFOP / 桥式 / 高阶 / 异形 / tutorial / 2-Look → 命中 formula-training / roux / cube-views，新增教程能力复用现有公式、训练与视图模块。
- 影响：首页新增「教程」卡片并顺延后续卡片序号；公式库与训练页新增层先、CFOP 入门分组；不改计时规则、成绩存储、打乱与训练出题分布。
- 相关文件：`tutorial.html`、`tutorial.css`、`src/tutorial-entry.js`、`src/tutorialModel.js`、`src/tutorialDemo.js`、`data/tutorial-lessons.js`、`data/lbl.js`、`data/cfop-2look.js`、`src/formulaSets.js`、`src/training.js`、`src/roux/board.js`、测试与架构文档。


## 2026-12-30 ???????????
- ??????
- ????????????????????????????
- ?????????????? / CFOP / ?? / ????? / ?? / ?? / ???/ ?????? / ??? / ?? / SQ1???? id ????????
- ??????????????????????????
- ?????data/tutorial-lessons.js?tests/tutorial-model.test.mjs?docs/ai/data-assets.json?docs/ai/capabilities.json?docs/ai/architecture.md?README.md?


## 2026-12-30 桥式新增非标-F / 非标-B 逐状态分类

- 状态：已采纳
- 背景：用户要求按 E/C-LS 思路把 CFOP 的「非标」也加入桥式板块；确认采用筛选高 TPS 表、按前后两组合并展示。
- 决定：
  - `src/roux/slots.js` 新增 `classifyRouxNonStandardSlot` / `listRouxNonStandardFastCases`：筛选标准态（角棱都在顶层）、E/C-LS 与已还原之外的可达状态，共 776 条（FL 335 / BL 233 / FR 143 / BR 65），包含块在本位但扭转/翻转的状态。
  - `src/roux/board.js` 进阶区新增 `非标-F`（FL+FR，478 条）与 `非标-B`（BL+BR，298 条），每槽按原状态顺序重编 001–N，复用 `lsSlotView` 槽位遮罩与相机视角，训练同步支持；记录键 `td_records_3x3x3_桥式_非标-F` / `非标-B`。
  - 复用检索关键词「非标 / LS」命中 roux 与 formula-training 能力，复用 `src/roux/slots.js`、`src/roux/board.js` 与现有高 TPS 表，不新增数据文件、生成器或模块。
- 验证：`node --test tests/roux-non-standard.test.mjs tests/roux-ls-slots.test.mjs tests/roux-board-catalog.test.mjs tests/roux-slots.test.mjs tests/roux-stages.test.mjs` 20 项通过；lint / knip / docs:check 与 bridge.html 浏览器实测通过。
- 相关文件：`src/roux/slots.js`、`src/roux/board.js`、`tests/roux-non-standard.test.mjs`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`README.md`、`data/arch-map.js`。

## 2026-12-30 桥式公式区下拉合并四槽与 E/C-LS

- 状态：已采纳
- 背景：公式区基础四槽与进阶 E-LS / C-LS 的 F / B 按钮平铺占位过多，用户要求合并成可点开选择的按钮。
- 决定：
  - 基础四槽合并为一个 `per state` 下拉按钮（计数 1352），点开后四选一：FL 槽 / BL 槽 / FR 槽 / BR 槽。
  - 进阶 `E-LS-F` / `E-LS-B` 合并为 `E-LS` 下拉，`C-LS-F` / `C-LS-B` 合并为 `C-LS` 下拉，各点开后二选一前 / 后。
  - 下拉按钮显示子项合计数量；选中子项时父按钮高亮，点击外部或按 Esc 收起；训练下拉、分类键与既有成绩记录键不变。
  - 复用检索关键词「桥式 / 分类按钮 / 下拉」命中 roux 能力与 `src/roux/board.js`，只改选择栏展示与样式，不新增模块或数据。
- 验证：`node --test tests/roux-*.test.mjs`、lint / knip / docs:check；8915 端口浏览器实测 `bridge.html` 三个下拉四选一 / 二选一、标题切换、外部与 Esc 关闭，控制台 0 报错。
- 相关文件：`src/roux/board.js`、`bridge.html`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`README.md`、`data/arch-map.js`。


## 2026-12-30 非标逐状态改按位置类型 + 朝向字母编号

- 状态：已采纳
- 背景：用户希望非标状态编号带规律并用字母，确认选用「位置类型 + 朝向字母 + 序号」。
- 决定：`classifyRouxNonStandardSlot` 补充位置类型与朝向字段；位置类型两位为角 + 棱（`T` 顶层 / `H` 本位 / `S` 错误槽），朝向字母 `a`–`f` 依次对应角朝向 0/1/2 × 棱翻转 0/1；`src/roux/board.js` 的非标行名改为 `FL 槽 TS-a01` 形式，同槽同组内按原 `stateIndex` 顺序从 01 递增。排序、公式、训练键与其余分类不变。
- 验证：桥式相关测试 20 项、lint / knip / docs:check 通过；浏览器实测 `非标-F` 前 12 张卡名如 `FL 槽 TS-a01`–`FL 槽 TS-d01`，控制台无报错。
- 相关文件：`src/roux/slots.js`、`src/roux/board.js`、`tests/roux-non-standard.test.mjs`、`README.md`、`docs/ai/decisions.md`、`data/arch-map.js`。


## 2026-12-30 E/C-LS 同步改用位置类型 + 朝向字母编号

- 状态：已采纳
- 背景：用户确认 E/C-LS 分类也沿用非标的字母编号规则。
- 决定：`classifyRouxLsSlot` 补充位置类型与朝向字段（E-LS 为 `TH`、C-LS 为 `HT`，朝向 `a`–`f` 同非标）；`src/roux/board.js` 的 `slotCasesToRows` 合并为 `letteredSlotRows`，LS 与非标共用命名逻辑，同槽同组内从 01 递增。排序、公式、训练键不变。
- 验证：桥式相关测试 20 项、lint / knip / docs:check 通过；浏览器实测 `E-LS-F` 行名如 `FL 槽 TH-a01`、`C-LS-F` 行名如 `FL 槽 HT-a01`，控制台无报错。
- 相关文件：`src/roux/slots.js`、`src/roux/board.js`、`tests/roux-ls-slots.test.mjs`、`README.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-30 桥式进阶新增 LSE-1

- 状态：已采纳
- 背景：用户要求把一步 LSE 加入桥式进阶，并定名为 `LSE-1`。
- 决定：
  - `src/formulaSets.js` 的 `ROUX_CATEGORY_GROUPS.advanced` 追加 `LSE-1`。
  - 新增 `data/roux-lse-1.js`：从 `H=<M,U2>` 共轭 + 逆 + 镜像的 182 个规范类中取 181 条非平凡基准公式（已还原类不列），每类取最短 BFS 最优状态为基准，公式只用 M / U，行名 `LSE-1 001`–`LSE-1 181`。
  - `src/roux/board.js` 初始化时把表注册为 `FormulaDB["3x3"]["LSE-1"]`，不写入 `data/cuberoot.js`；公式区与训练下拉随进阶分类自动出现。
  - 训练打乱对 `LSE-1` 不加随机 AUF（公式本身含 U，且要求顶层角块保持复原），其余分类行为不变。
- 验证：`node --test tests/roux-board-catalog.test.mjs tests/tutorial-model.test.mjs` 通过；lint / knip / docs:check 与 `bridge.html` 浏览器实测见交付记录。
- 相关文件：`src/formulaSets.js`、`src/roux/board.js`、`data/roux-lse-1.js`、`tests/roux-board-catalog.test.mjs`、`README.md`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-30 LSE-1 改按 EO 家族与状态命名

- 状态：已采纳
- 背景：用户要求把 `LSE-1 001` 这类编号换成可读命名：先按 EO 状态分家族，再具体命名到状态。
- 决定：
  - 家族按 EO 错棱分布划分 10 组：`EO0`、`0 / 2`、`1 / 1`、`2 Adj / 0`、`2 Opp / 0`、`2 Adj / 2`、`2 Opp / 2`、`3 / 1`、`4 / 0`、`All 6`（`0 / 2` 等沿用 EOLR 风格；3/1、4/0 为全量覆盖补充分组）。
  - 状态名格式：`EO 家族 · 错棱位置 · 置换环`；`EO0` 省去错棱位置，置换环用 UF / UR / UB / UL / DF / DB 表示，恒等写作「恒等」，保证 181 条名称唯一。
  - `src/formulaFamilies.js` 新增 `LSE-1` 规则，按上述 10 个家族顺序分组；公式区先展示家族卡，再展示家族内的状态卡，训练仍用平铺行。
  - 进入家族后的状态卡不再重复显示 `家族 · ` 前缀（`src/formula.js` 的家族详情渲染统一剥离开头 `family.key · `）。
  - LSE-1 的 3D 统一只保留待还原六棱 UR / UF / UL / UB / DF / DB（`createEdgesMask([0,1,2,3,5,7])`），隐藏全部角块、E 层棱与底棱；家族卡、状态卡与公式详情共用该遮罩。
- 验证：LSE-1 / 家族测试通过；lint / knip / docs:check 与 `bridge.html` 浏览器实测见交付记录。
- 相关文件：`data/roux-lse-1.js`、`src/formulaFamilies.js`、`tests/roux-board-catalog.test.mjs`、`README.md`、`docs/ai/architecture.md`、`docs/ai/data-assets.json`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-30 左桥 / 右桥与 SBLS 精简 3D 显示

- 状态：已采纳
- 背景：用户要求左桥 / 右桥去掉 M 棱与顶层显示，SBLS 去掉 M 棱和 LSE。
- 决定：
  - 左桥 / 右桥公式 3D 只保留底层四角与桥块六棱（DR / DL / FR / FL / BL / BR），隐藏 M 棱与全部顶层块：`createPiecesMask([4,5,6,7], [4,6,8,9,10,11])`。
  - SBLS 3D 保留全部角块与桥块六棱，隐藏全部 LSE 六棱（含 M 棱）：`createPiecesMask([0,1,2,3,4,5,6,7], [4,6,8,9,10,11])`。
  - 只改公式区 3D 遮罩，不改公式、分类、训练打乱与成绩记录。
- 验证：桥式相关测试、lint / knip / docs:check 通过；浏览器实测左桥与 SBLS 状态卡只显示对应块。
- 相关文件：`src/roux/board.js`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-31 教程二阶路线补充 EG / TEG / LS1–LS9

- 状态：已采纳
- 背景：教程 NxN 路线筛选到二阶时只有 Ortega 与 CLL/EG 两节课，用户要求加入 EG、TEG、LS1–LS9。
- 决定：
  - `data/tutorial-lessons.js` 在 NxN 二阶课程下新增 `var-222-eg`（EG1 / EG2 / LEG1）、`var-222-teg`（TCLL+ / TCLL- / TEG2+）与 `var-222-ls`（LS1–LS9）三节课，公式演示与训练入口直接引用现有 `FormulaDB` 分类与训练分组，不新增公式数据或模块。
  - 复用检索关键词「二阶 / EG」命中 formula-training 能力与公式表领域；只扩展教程数据，不改公式库、训练、计时与分类规则。
  - 同步 `tests/tutorial-model.test.mjs` 的 2x2 课程顺序断言、`docs/ai/data-assets.json` 体积 / SHA-256、`README.md` 与 `docs/ai/architecture.md`。
- 验证：`node --test tests/tutorial-model.test.mjs tests/data-asset-guard.test.mjs` 15/15 通过；`npm run lint` 通过；浏览器实测 2x2 筛选下三节新课展示、公式演示与训练入口正常，`training.html?puzzle=2x2&group=LS&cat=LS9&autostart=1` 预选成功，控制台 0 报错；`npm run docs:check` 因并行未提交的 `src/formulaSets.js` / `src/puzzleIcons.js` 导致 `data/arch-map.js` 快照漂移而未通过，本次未改 `src/` 与 `arch-map.js`。
- 相关文件：`data/tutorial-lessons.js`、`tests/tutorial-model.test.mjs`、`docs/ai/data-assets.json`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`README.md`。

## 2026-12-30 EO4A 精简 3D 显示

- 状态：已采纳
- 背景：用户要求 EO 也按同样方式处理 3D 显示。
- 决定：EO4A 与 LSE-1 共用 `createEdgesMask([0,1,2,3,5,7])`，只显示 LSE 六棱（UR / UF / UL / UB / DF / DB），隐藏全部角块、E 层棱与底棱；不改公式、分类与训练。
- 验证：桥式相关测试、lint / knip / docs:check 通过；浏览器实测 EO4A 状态卡只显示六棱。
- 相关文件：`src/roux/board.js`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-25 桥式 FL 槽视角再偏向正面

- 状态：已采纳
- 背景：用户确认当前看的是 FL 槽后，要求视角再偏一点，让绿色更接近画面中心。
- 决定：
  - `src/roux/board.js` 的 FL 槽相机经度由 −45° 改为 −30°；LB / FR / RB 不变。
  - 缩略图与点开的 3D 演示共用这一经度。
- 影响：只改 FL 槽 3D 视角，公式、遮罩与训练不变。
- 相关文件：`src/roux/board.js`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、
  `data/arch-map.js`。

## 2026-12-25 桥式其余三槽视角同样偏向起手面

- 状态：已采纳
- 背景：用户确认 FL 槽偏转后，要求其余槽位也按同样方式改视角。
- 决定：
  - 四槽都从原来的正对角视角再偏 15°，让外侧主色更靠近画面中心：
    FL −30°、LB −120°、FR 30°、RB 150°。
  - 缩略图与点开的 3D 演示共用这一经度。
- 影响：只改四槽 3D 视角，公式、遮罩与训练不变。
- 相关文件：`src/roux/board.js`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、
  `data/arch-map.js`。

## 2026-12-31 公式库恢复 FTO 入口

- 状态：已采纳
- 原因：用户要求把此前已抓取并隐藏的 FTO 公式数据重新放出来。
- 决定：
  - `src/formulaSets.js` 的 `HIDDEN_PUZZLES` 清空，公式库与公式训练重新展示 FTO（Bencisco：1L3T / TCP / PF / TL / LT，共 215 条）。
  - `src/puzzleIcons.js` 恢复 FTO 的 `unofficial-fto` 图标映射。
  - `src/algNotation.js` 新增旧版 Bencisco 记法 → cubing.js FTO 记法换算：处理 Rt / Lt / Ft / Ro / Uo / Fo / Lo 转体、Rw / Brw / Blw 宽层、Rs / Ls / Us / Fs 中层与 S / H 宏；原始 `data/cuberoot.js` 保持只读。
  - `tests/fto-notation.test.mjs` 覆盖换算样例与全部 215 条公式只输出 cubing.js 支持的 token。
- 验证：`node --test tests/fto-notation.test.mjs`；`npm run lint`、`npm run knip`、`npm run docs:check` 通过；浏览器实测公式页 FTO 选择、1L3T 详情与 TL 1 详情 3D 播放、训练页 FTO 预选可开始，控制台无报错。
- 相关文件：`src/formulaSets.js`、`src/puzzleIcons.js`、`src/algNotation.js`、`tests/fto-notation.test.mjs`、`README.md`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-31 FTO 公式库扩充为 Bencisco 八套

- 状态：已采纳
- 背景：用户要求根据本地 AI 资料库的 FTO 公式转录把完整公式引用到网站。
- 决定：
  - `data/cuberoot.js` 的 `fto` 分组更新为 CubeRoot FTO 八套：L2C 50 / LBT 79 / 1LP 11 / TCP 18 / 1L3T 179 / PF 10 / TL 5 / LT 3，共 355 题、493 条公式（1L3T 的 `1.E.1` 为还原参考、无公式）。
  - 同题多公式按现有公式库行格式存为 `[题名, 主公式, 全部公式]`，主公式用于状态缩略图与训练出题，详情页右侧竖列可切换全部备选；`src/formulaSets.js` 的 FTO「Bencisco」分类顺序更新为八套。
  - `tools/fetch-cuberoot.ps1` 同步新增 L2C / LBT / 1LP，并为 FTO 保留接口顺序与同题备选公式；复用现有 `data/cuberoot.js` 入口、`algNotation.js` 记法换算与 `formula.js` 公式排版，不新建数据文件或渲染模块。
  - 复用检索关键词「FTO」「公式」命中 formula-training 与 formula-library；只扩展既有数据与分类元数据。
  - 同步 `tests/fto-notation.test.mjs`（校验 8 分类题量、355 题 493 条公式全部可换算与求逆）、`docs/ai/data-assets.json` 体积 / SHA-256、`THIRD_PARTY_NOTICES.md`、`README.md` 与 `docs/ai/architecture.md`。
- 验证：`node --test tests/fto-notation.test.mjs tests/formula-families.test.mjs tests/data-asset-guard.test.mjs tests/tutorial-model.test.mjs` 23/23 通过（另并行未提交改动导致 `arch-map-drift` 的 FTO 打乱模块分组检查失败）；浏览器实测公式页 FTO 八套 8 个分类标签正常，1LP「2」详情显示 3 条备选并切换 3D 演示，训练页 `training.html?puzzle=fto&group=Bencisco&cat=LBT&autostart=1` 预选出题正常，控制台 0 报错。
- 相关文件：`data/cuberoot.js`、`src/formulaSets.js`、`tools/fetch-cuberoot.ps1`、`tests/fto-notation.test.mjs`、`docs/ai/data-assets.json`、`THIRD_PARTY_NOTICES.md`、`README.md`、`docs/ai/architecture.md`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-31 FTO 自渲染本地平面打乱图

- 状态：已采纳
- 背景：计时页 FTO 已有本地随机状态打乱，但打乱展示位一直显示「暂无本地平面状态模拟」；用户要求参考 cstimer / CubeRoot 的外观自建平面图，用于计时时的打乱展示。
- 决定：
  - 新增 `src/ftoFlatView.js`：正八面体贴纸级 3D 几何模拟（每面 9 张贴纸，合计 72 张：3 角 / 3 棱 / 3 中心）+ 八面展开 SVG，全程离线、不依赖 cubing.js。
  - 面标签、贴纸编号与动作口径沿用本地 FTO 模型（`src/scramble/wca/puzzles/fto`，面序 U F BR BL D B R L，每面位置 0..8），一致性由 `tests/fto-flat-view.test.mjs` 逐位置比对 `toFaceCube()`。
  - 展开图外观按用户给的 cstimer 样式：两个并排正方形，各放绕一个顶点的四个面（左簇 U / L / R / F，右簇 B / BR / BL / D），每面画成直角在正方形中心的等腰直角三角形并按同一重心坐标细分成 9 个小三角形；配色沿用 WCA 朝向六色，BR / BL 补紫、灰两色。
  - 只支持 8 个面动作（顺 / 逆 120°）；切片 / 宽层记法抛错，由 `flatCubeView` 降级为占位，不影响计时。
  - 复用检索关键词「fto / 平面 / 打乱」命中 cube-views 能力与本地 FTO provider；运行时不自加载 `solver.js`（避免把求解器带进计时页），状态一致性改由测试保证。
- 验证：`node --test tests/fto-flat-view.test.mjs` 14/14 通过（16 个面动作 + 4 条多步打乱与本地模型逐位置一致、展开图两簇公共角对齐）；另用一次性脚本核对 200 组随机打乱与逆序列复算，全部一致（脚本未入库）；`npm run lint` / `npm run knip` / `npm run docs:check` 通过；浏览器实测 8903 端口计时页选 FTO 出打乱并显示两个并排正方形的八面展开图，控制台 0 报错。
- 相关文件：`src/ftoFlatView.js`、`src/flatCubeView.js`、`tests/fto-flat-view.test.mjs`、`docs/ai/architecture.md`、`docs/ai/capabilities.json`、`docs/ai/decisions.md`、`data/arch-map.js`。

## 2026-12-31 教程引入 FTO 入门路线

- 状态：已采纳
- 背景：用户要求把 CubeRoot「转面八面体（FTO）入门教程」（`/zh/tutorial/fto-beginner?step=speed`）
  引入项目教程页，补上现有异形路线缺失的 FTO 项目。
- 决定：
  - 复用现有教程路线与课程结构，在 `data/tutorial-lessons.js` 的「异形」路线新增
    `fto` 项目筛选与 9 节课（块型记号、白色中心、前两组白角、灰橙绿侧中心、
    最后白角、顶层三对、两步收尾、另学层先法、进阶识别与选式）。
  - 课程文字按 CubeRoot 教程各章要点改写为现有「目标 / 要点 / 步骤 / 常见错误」结构；
    早期直觉步骤用源站示例动作，进阶阶段按分类引用现有 `FormulaDB.fto`
    （L2C / LBT / 1LP / TCP / 1L3T）与训练入口（含 PF / TL / LT），不复制新公式库。
  - 复用检索：`教程` / `FTO` / `异形` 命中 tutorial 能力与 tutorial-content 数据领域，
    仅扩现有课程数据与测试，不新建页面或平行渲染模块。
- 影响：教程页异形路线新增 FTO 筛选与 9 节课；公式演示沿用 `tutorialDemo`
  3D / 平面降级，训练按钮复用现有 `training.html` 预选链接；不改存储键与其他路线。
- 相关文件：`data/tutorial-lessons.js`、`tests/tutorial-model.test.mjs`、
  `docs/ai/data-assets.json`、`docs/ai/architecture.md`、`README.md`、`docs/ai/decisions.md`。

## 2026-12-31 FTO 平面图专用样式与手机端放大验证

- 状态：已采纳
- 背景：FTO 八面展开图约 2.3:1，沿用其他项目的方形展示位（桌面 240px、竖屏 200px、横屏 `min(200px, 42vh)`）时图很小；用户要求给 FTO 单独设计样式并放大，同时手机端不能出问题。
- 决定：
  - `src/flatCubeView.js` 在实际渲染出 FTO 平面图时给展示容器打 `data-flat-layout="fto-net"`，其他项目与占位态不打，切回别的项目时清除，避免影响现有展示位。
  - `styles.css` 末尾新增 FTO 专用样式块，只作用于 `#timer .tdb-viewer:has(.flatCubeStage[data-flat-layout="fto-net"])`：桌面 `min(100%, 460px)`、竖屏（≤768px）占满列宽并封顶 460px、横屏（landscape 且 max-height 500px）按 `min(100%, 96vh)` 封顶（图高约为宽度的 0.44 倍，不把历史挤出首屏）。
  - 不改其他项目展示位、模拟比赛页与赛事辅助页。
- 验证：`node --test tests/fto-flat-view.test.mjs` 15/15（新增 `data-flat-layout` 标记与清除用例）；本地 8903 端口用 iframe 视口矩阵 360×640 / 390×844 / 768×1024 / 844×390 / 667×375 / 568×320 / 1280×800 实测：全部无横向溢出、平面图不与计时数字和打乱重叠、计时数字在首屏、平面图完整落在视口宽度内（FTO 图宽 206–460px，此前为 137–200px）；切回三阶后展示位恢复 200×200 且标记清除；横屏 844×390 / 568×320 截图复查无裁切。
- 未验证：真机触控与安全区；未推送 TDtimer 远端。
- 相关文件：`src/flatCubeView.js`、`styles.css`、`tests/fto-flat-view.test.mjs`、`docs/ai/architecture.md`、`docs/ai/decisions.md`。
