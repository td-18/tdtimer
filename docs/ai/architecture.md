# 技术结构与边界

## 技术栈

- 纯静态站点：入口 HTML + `tokens.css` + `styles.css` + 原生 ES Module，无打包、无构建。
- 仓库角色：Gitee 主仓；GitHub 只部署。
- 部署：推送等用户确认。确认后双推 Gitee 与 GitHub，或仅推 GitHub，然后更新
  网站内容；仅推 Gitee 时不更新网站。GitHub 部署直接落到 `main`（Pages 构建），
  不在 GitHub 建开发分支；未点名的 Gitee 分支不同步。云主机
  `/var/www/tdtimer` 在 GitHub 推送后一并更新。
  另有 Cloudflare Worker `tdtimer-gitee` 备用（从 Gitee 拉取）。
- 外部能力：cubing.js 通过 CDN 提供盲拧随机朝向打乱、部分项目兜底、公式 3D
  和 SQ1 状态计算；
  打乱和 3D 加载均有 5 秒超时，公式 3D 失败时降级为平面图。
- 目标环境：手机 Chrome / Safari，触控优先；桌面可用。
- 测试：Node 内置 `node --test`，不安装额外测试框架。
- 静态检查：ESLint（仅开发期，`npm run lint`），只做正确性检查，不参与
  前端构建。
- 未引用检查：Knip（仅 devDependency，`npm run knip` 只拦未引用文件 / 依赖 /
  漏声明 / 命令行工具；`npm run knip:all` 额外列出导出技术债）。页面入口
  由根目录 `knip-entry.mjs` 镜像各 `.html` 的 script 与内联 import，
  改页面入口时同步更新；有意保留但暂无生产调用方的公共 API 在
  `knip-public-api.mjs` 登记，避免全局 ignore。
- 能力索引：`docs/ai/capabilities.json` 把 `src/` 模块划进 12 个能力，每个模块
  必须归属恰好一个能力，并写清单一来源、复用场景与不要重造的东西；存量同名
  导出在 `docs/ai/capability-allowlist.json` 按规则登记。新增模块前先跑
  `node tools/find-reuse.mjs <关键词>` 查能力与数据领域，守卫与流程见
  `tests/capability-index-guard.test.mjs`、`docs/ai/guards.md`。

## 目录与模块

```text
index.html            首页：上下两组功能入口，组间横线分隔
timer.html            计时入口：计时、蓝牙、设置
formula.html          公式入口：公式库浏览
training.html         训练广场：公式训练 + 专项训练项目卡片，进入后计时 / 记录
tutorial.html         教程入口：层先 / CFOP / 桥式 / NxN / 异形理论、交互演示与训练入口
fmc.html              FMC 训练：EO / DR / HTR 分步识别与即时正确率
competition.html      模拟比赛：全 WCA（含 FTO），线下 / 线上计时；多盲 bo1
event-assist.html     赛事辅助：近官方生成大字展示与导出核对
zbll.html             ZB 编码页：状态出码 + 出码向导 + 全量编码表
zbll-guide.html       ZB 编码逻辑说明页（静态）
arch.html             架构与依赖：分层架构导图（接入 / 业务 / 本地数据 / 设备运行时 / 工程）、依赖清单与技术栈分工
bld.html              盲拧页：编码块（编码表 / 编码练习）+ 公式块
bridge.html           桥式板块：公式浏览（顶部按基础 / 进阶选择逐状态槽位与 LS 分类）与训练
solver.html           开发工具：公式候选生成与自检
roux.html             开发工具：桥式解法分段量化与双桥逐槽公式生成
sq1-preview.html      开发工具：SQ1 3D 缩略图调试预览
favicon.svg           本地图标
tokens.css            设计令牌 :root，页面需在 styles.css 之前引入
styles.css            全站样式
arch-map.css          架构与依赖页专用样式，只被 arch.html 引用
tutorial.css          教程页专用样式，只被 tutorial.html 引用
formulas.js           公式数据，挂到 window.FormulaDB
data/
  cuberoot/           CubeRoot 版权隔离目录（不适用 GPL，详见 data/cuberoot/LICENSE.md；fork 须删除）
    cuberoot.js       CubeRoot 公式数据（三阶 / 二阶 / FTO Bencisco 8 套）
    cuberoot-bld.js   CubeRoot 三盲三循环公式库（角 378 / 棱 440，tools/build-cuberoot-bld.mjs 生成）
    lsll.js           LSLL 两步数据与分类元数据
    lsll-one-step/    一步 LSLL 的 41 个大类文件，按需加载
    LICENSE.md        CubeRoot 公式数据独立许可与禁止二次分发声明
  lbl.js              层先法七步基础公式，挂进 FormulaDB["3x3"] 的「层先」分组
  cfop-2look.js       从 OLL 21–27 派生的 2-Look OLL 角朝向分类
  tutorial-lessons.js 教程四条路线的课程内容、公式引用与训练目标
  zbll-codes.js       ZBLL 编码表数据
  roux-slot-formulas.js 桥式双桥五槽最短公式表（1,884 个可达状态；tools/build-roux-slot-formulas.mjs 生成）
  roux-slot-fast-formulas.js 桥式五槽高 TPS 多备选公式表（每状态最多 5 条；tools/build-roux-slot-fast-formulas.mjs 生成）
  roux-slot-alg-sets.js 桥式四槽可背诵成套公式（F2L 41 按转体映射 + 抽块触发；tools/build-roux-slot-alg-sets.mjs 生成）
  roux-lse-1.js       桥式 LSE-1 的 181 条非平凡基准公式（182 规范类去掉已还原类，仅 M/U）
  roux-cmll-eo.js     桥式 CMLL 控 EO / 保 EO 公式数据（覆盖全部 42 个 CMLL 态）
  arch-map.js         「架构与依赖」数据快照，由 tools/build-arch-map.mjs 生成
  333-reference-pdb/  参考口径三张投影表（角排列+朝向 88,179,840；双六棱+朝向各 42,577,920）
  333-symmetry-pdb/   对称压缩角表（位图 + 4-bit 距离 + manifest / SHA-256）
  333-native-opt/     cube48opt H48 Opt1–Opt5（本地生成；`.dat` 不入库；页面已接 Opt1–Opt5）
  333-joint-pdb/      cperm × slice 联合投影表（19,958,400 状态，1 字节/状态 + manifest）
  222-distance-table/ 二阶全状态 4-bit 紧凑 gzip 距离表（约 0.89 MiB + manifest）
  scramble-pools/     四阶 200 条首把池与 10,000 条故障兜底池
src/
  timer-entry.js      计时页装配
  theme.js            全站深浅主题：默认深色，读写 td_theme_v1 偏好并绑定切换按钮
  offlineNotice.js    全站离线与 cubing.js CDN 失败页顶提示条（恢复联网自动隐藏）
  competition-entry.js 模拟比赛页装配
  competition.js      模拟比赛状态机、观察、计时与成绩卡
  competitionModel.js 比赛赛制 / 时间与步数解析 / ao5·mo3·bo3·bo1 / 历史归一化
  competitionScramble.js 模拟比赛按项目生成一轮打乱
  eventAssist-entry.js 赛事辅助页装配
  eventAssist.js      赛事辅助 UI：近官方生成主路径 + 导出核对
  eventAssistModel.js Interchange 解析、版本判定与记法校验
  eventAssistGenerate.js 近官方打乱包生成（只读调用 scramble/wca）
  eventAssistZip.js   从 TNoodle 导出 ZIP 取出 Interchange JSON
  eventAssistState.js 打乱状态模型核对
  formula-entry.js    公式页装配
  training-entry.js   训练页装配
  main.js             旧入口兼容，转发到 timer-entry
  loadGuard.js        Promise 超时保护
  flatCubeView.js     本地六面平面展开图渲染
  twistyView.js       cubing.js 3D 异步加载与平面图降级
  algInverse.js       不依赖 CDN 的公式求逆
  lsllLoader.js       一步 LSLL 大类文件按需加载
  state.js            全局状态、18 个项目列表、常量、兜底公式
  storage.js          IndexedDB 事务、旧数组迁移、存储冲突检查、失败重试与备份读写
  backup.js           全量成绩备份 JSON 格式、校验、下载与导入编排
  rawExport.js        紧急排障导出：原样导出 localStorage / IndexedDB / pending（不可导入）
  stats.js            WCA 时间规则：+2 / DNF、mo3 / aoN、最佳成绩、近窗与按日汇总
  records.js          成绩存取、列表、详情、+2 / DNF / 删除、当前分组备份与补录
  recordBackup.js     当前成绩分组的备份校验、去重与补录时间解析
  recordChart.js      当前成绩序列折线
  timer.js            计时状态机、观察、触控 / 键盘输入
  timerPrefs.js       观察开关、隐藏计时数字与提示音偏好
  ui.js               页签与项目下拉
  scramble.js         计时页打乱调度、cubing.js 超时与本地降级
  formula.js          公式库浏览、状态卡与 3D 演示
  training.js         训练分组、套选择与训练题生成
  tutorial-entry.js   教程页装配：路线 / 课程目录、理论内容与训练入口
  tutorialModel.js    教程纯逻辑：课程校验、公式解析、演示步骤与训练链接
  tutorialDemo.js     教程交互演示：3D twisty-player + 平面图降级与逐步播放
  sixStickerTraining.js 六格 PLL 观察专项训练
  cornerRecognitionTraining.js 角块识别专项训练
  dualZbllTraining.js 双面 ZBLL 专项训练
  aufTraining.js    提前观察 AUF（PLL / ZBLL）纯逻辑与本地偏好
  aufTrainingUI.js  提前观察 AUF（PLL / ZBLL）界面
  fourTraining.js   四阶 Yau 训练纯逻辑（分段 / 阶段 / 奇偶）
  fourTrainingUI.js 四阶 Yau 训练界面
  fiveTraining.js   五阶 Redux / Freeslice 训练纯逻辑（分段 / 阶段 / 末棱奇偶）
  fiveTrainingUI.js 五阶 Redux / Freeslice 训练界面
  fmc-entry.js        FMC 训练页装配
  fmcTraining.js      FMC 分步识别 UI：cubing.js 3D 视图（拖空白切视角）、坏棱按钮、答题与判分
  fmc/stages.js       FMC 阶段判定与出题：EO / DR / HTR 与随机状态生成
  roux-entry.js       桥式量化开发工具页装配
  roux-board-entry.js 桥式板块页装配（公式 / 训练）
  formulaSets.js      项目分组 / 套的元数据
  formulaFamilies.js  家族分类规则（ZBLL、COLL 等）
  rouxCategories.js   桥式生成器公式表注册为公式库 / 训练页正式分类
  algNotation.js      公式记号、视角与项目映射
  zbll/code.js        ZBLL 编码：状态读取、类 / 角码 / 棱码、归一化与由码拼状态
  zbll/actions.js     ZBLL 动作读法：循环分解、动作类型、白话与箭头图
  zbll/main.js        ZBLL 页面装配：出码工具、出码向导、编码原因与编码表
  bld/letterScheme.js 盲拧彳亍编码：位置字母表、循环编码与练习出题
  bld/formulas.js     盲拧基础公式数据
  bld/commFormulas.js 三循环公式库：CubeRoot 角 378 / 棱 440 条目转换
  bld-entry.js        盲拧页装配：编码表、编码练习与公式块
  archMap.js          架构与依赖页装配：分层架构导图、详情面板、模块依赖与统计
  leaveGuard.js       训练 / 比赛进行中离开确认与 beforeunload
  cubeThumb.js        平面缩略图、六面展开图与贴纸模拟
  sq1Thumb.js         SQ1 自绘缩略图与黑白平面图
  sq1FlatView.js      SQ1 打乱平面图：上下两层俯视双色面板
  skewbFlatView.js    Skewb 打乱平面图：贴纸级几何模拟 + 六面展开
  pyraFlatView.js     Pyraminx 打乱平面图：四面展开（角尖/棱/菱形格）
  minxFlatView.js     Megaminx 打乱平面图：贴纸级几何模拟 + 十二面展开
  ftoFlatView.js      FTO 打乱平面图：贴纸级几何模拟 + 八面展开
  puzzleIcons.js      WCA 项目图标
  scramble/wca/       本地 WCA 打乱引擎
  solver/             求解器：公式候选生成 + 任意起止完整解
    index.js          候选生成入口、端点解析（公式 / 类别 / CubieCube）
    bidirectional.js  动作族内双向 BFS
    complete.js       任意 A→B 完整解，复用 333 二阶段求解器
    dr.js             任意状态 → DR（G1）的最短解
    capacity.js       搜索规模估算与长度上限
    moveset.js        动作集解析与化简
    filter.js         候选筛选（允许面 / 长度）
    cases.js          公式与状态互转
    llcases.js        顶层状态类别（OLL / PLL / COLL / ELL）
    selftest.js       solver.html 自检
    threeByThreeUI.js solver.html 三阶求解器面板交互（HTM 最优 / 完整解 / DR / 候选与 Worker 缓存）
    twoByTwo.js       二阶多解 IDA*、动作集限定与手感/公式特征筛选
    twoByTwoMethods.js 二阶分阶段/方法向求解（一面 / 一层 / Ortega / CLL / EG）
    twoByTwoUI.js     solver.html 二阶求解器面板交互
    optimal/          HTM 最优搜索、分层下界与参考 / 对称 PDB（实验工具）
  roux/               桥式量化：记号、阶段判定与双桥逐槽公式
    moves.js          27 个基础动作、M / E / S 与宽层 / 转体展开、STM 口径与紧凑动作编码
    stages.js         FB / SB / CMLL / LSE 判定与解法分段量化
    slotDefs.js       双桥五槽定义（完成块与自身 case 索引块）
    slots.js          双桥逐槽查表、补充公式入口与块级复核
    algSets.js        四槽可背诵成套公式：抽块 → AUF → F2L 41 执行与公式清单
    board.js          桥式板块：公式浏览（顶部选择 + 单内容区）与训练控制
  hardware/           蓝牙设备（M1：GAN 计时器 + GAN 魔方）
    transport.js      Web Bluetooth 封装：请求 / 连接 / 订阅 / 写队列
    profiles.js       设备画像：服务、特征、编解码器工厂、初始命令
    registry.js       名称前缀 + 服务 UUID → 设备画像
    session.js        连接流程、事件流、设备状态汇总
    replay.js         fixture → 与真机相同的解码路径
    codec/            通用位读取与校验（bit-reader.js、crc.js）
    mac.js            MAC 解析与 localStorage 缓存
    aes.js            同步 AES-128-CBC
    protocols/        gan-timer.js、gan.js
    ui.js             蓝牙弹窗与计时联动
tests/                node:test 纯逻辑测试
tools/                本地静态服务器、数据抓取、浏览器冒烟页
  build-arch-map.mjs    生成 data/arch-map.js 架构导图快照
  build-roux-slot-formulas.mjs 离线生成桥式双桥五槽最短公式表
  build-roux-slot-fast-formulas.mjs 离线生成桥式五槽高 TPS 多备选公式表
  build-roux-slot-alg-sets.mjs 离线生成桥式四槽可背诵成套公式
  find-reuse.mjs        按关键词检索能力索引、数据资产领域与现有模块，新增前先跑
docs/                 项目文档与 AI 文档库
```

### 源码目录索引

`npm run docs:sync` 同步源码目录、页面标题和架构快照。`npm run docs:check` 检查漂移与模块归属。

<!-- modules:start -->
```text
src/ (66)
  algInverse.js  algNotation.js  archMap.js  aufTraining.js  aufTrainingUI.js  backup.js  bld-entry.js  competition-entry.js  competition.js  competitionModel.js  competitionScramble.js  cornerRecognitionTraining.js  cubeThumb.js  dualZbllTraining.js  eventAssist-entry.js  eventAssist.js  eventAssistGenerate.js  eventAssistModel.js  eventAssistState.js  eventAssistZip.js  fiveTraining.js  fiveTrainingUI.js  flatCubeView.js  fmc-entry.js  fmcTraining.js  formula-entry.js  formula.js  formulaFamilies.js  formulaSets.js  fourTraining.js  fourTrainingUI.js  ftoFlatView.js  leaveGuard.js  loadGuard.js  lsllLoader.js  main.js  minxFlatView.js  offlineNotice.js  puzzleIcons.js  pyraFlatView.js  rawExport.js  recordBackup.js  recordChart.js  records.js  roux-board-entry.js  roux-entry.js  rouxCategories.js  scramble.js  sixStickerTraining.js  skewbFlatView.js  sq1FlatView.js  sq1Thumb.js  state.js  stats.js  storage.js  theme.js  timer-entry.js  timer.js  timerPrefs.js  training-entry.js  training.js  tutorial-entry.js  tutorialDemo.js  tutorialModel.js  twistyView.js  ui.js
src/bld/ (3)
  commFormulas.js  formulas.js  letterScheme.js
src/fmc/ (1)
  stages.js
src/hardware/ (8)
  aes.js  mac.js  profiles.js  registry.js  replay.js  session.js  transport.js  ui.js
src/hardware/codec/ (2)
  bit-reader.js  crc.js
src/hardware/protocols/ (2)
  gan-timer.js  gan.js
src/roux/ (6)
  algSets.js  board.js  moves.js  slotDefs.js  slots.js  stages.js
src/scramble/wca/ (10)
  client.js  events.js  index.js  legacy.js  notation.js  protocol.js  providers.js  rng.js  rules.js  worker.js
src/scramble/wca/puzzles/222/ (3)
  cubie.js  provider.js  tables.js
src/scramble/wca/puzzles/333/ (5)
  analyze.js  cubie.js  provider.js  search.js  tables.js
src/scramble/wca/puzzles/444/ (10)
  alphabet.js  first-pool-data.js  first-pool.js  pool-format.js  pool.js  provider.js  three-phase-client.js  three-phase-solver.js  three-phase-worker.js  verify.js
src/scramble/wca/puzzles/555/ (1)
  provider.js
src/scramble/wca/puzzles/666/ (1)
  provider.js
src/scramble/wca/puzzles/777/ (1)
  provider.js
src/scramble/wca/puzzles/bigcube/ (2)
  provider.js  random.js
src/scramble/wca/puzzles/clock/ (2)
  clock.js  provider.js
src/scramble/wca/puzzles/fto/ (4)
  fto.js  mathlib.js  provider.js  solver.js
src/scramble/wca/puzzles/ (2)
  index.js  scaffold.js
src/scramble/wca/puzzles/lib/ (1)
  perm.js
src/scramble/wca/puzzles/minx/ (2)
  provider.js  random.js
src/scramble/wca/puzzles/pyra/ (3)
  cubie.js  provider.js  tables.js
src/scramble/wca/puzzles/skewb/ (3)
  cubie.js  provider.js  tables.js
src/scramble/wca/puzzles/sq1/ (2)
  provider.js  sq1.js
src/solver/ (14)
  bidirectional.js  capacity.js  cases.js  complete.js  dr.js  filter.js  index.js  llcases.js  moveset.js  selftest.js  threeByThreeUI.js  twoByTwo.js  twoByTwoMethods.js  twoByTwoUI.js
src/solver/optimal/ (22)
  cornerPermutationOrientationPdb.js  cornerPermutationPdb.js  cornerThreePositionEoPdb.js  jointPdb.js  jointPdbShards.js  layeredBound.js  lowerBound.js  nativeH48Parallel.js  nativeH48ParallelWorker.js  nativeH48Pdb.js  nativeH48Search.js  referencePdbData.js  referencePdbShards.js  search.js  searchBudget.js  shardedTable.js  sixEdgePermutationOrientationPdb.js  sixEdgePermutationPdb.js  symmetryCornerPdb.js  symmetryCornerShards.js  upperBound.js  worker.js
src/zbll/ (3)
  actions.js  code.js  main.js
```
<!-- modules:end -->

### 页面加载边界

- 首页不加载 `data/`、业务模块或 cubing.js；六面展开图是内联 SVG；只加载主题切换模块
  `src/theme.js`（约 100 行，无依赖）。
- 主题默认深色，可通过首页 hero 右侧按钮与计时页设置弹窗切回浅色；偏好存本机
  localStorage `td_theme_v1`，不纳入全量备份。全部 14 个引入 `tokens.css` 的页面在
  head 内联同步脚本读取该键并写 `html[data-theme]`，避免首屏闪白；浅色值保留在
  `tokens.css` 的 `:root`，深色覆盖在 `:root[data-theme="dark"]`。
- 计时页仪表盘：桌面为打乱通栏 → 计时数字与平面展开图并排 → 下方「历史 | 统计卡片」；取消统计 / 成绩页签，两块同时显示；统计用 6 张卡片（单次 / mo3 / ao5 / ao12 / ao50 / ao100 × 当前 / 最佳）保留折线、趋势、直方图、近窗与近几日；`#historyPanel` 带 `data-always-show="true"`，`records.js` 据此同时渲染统计与历史，训练 / 桥式页仍保留原页签。`isInteractive()` 白名单含 `#historyPanel` / `#statPanel` / `#scrambleViewer`，点历史或统计卡片不起表。
- 计时页 DOM 用 `.tdb-stage` 包 `.tdb-left`（打乱 + 计时）与 `.tdb-right`（平面图 + 历史），`#statPanel` 并列在 stage 内；桌面 / 竖屏用 display: contents 展平，横屏用左右两栏 flex 居中。
- 移动端适配：14 页 viewport 带 `viewport-fit=cover`，body / roux / solver / arch 页用 `env(safe-area-inset-*)` 内边距，`html` 设主题底色防 iOS 回弹露白。≤768px 计时页单列：打乱 ≤3 行等宽绿字 → 计时数字 → 200px 平面图 → 历史 → 2 列统计卡片，mini charts 单列。横屏 `@media (orientation: landscape) and (max-height: 500px)`：计时页左栏打乱（≤2 行）+ 计时（`clamp(56px, 18vh, 96px)`）、右栏平面图 `min(200px, 42vh)` + 历史最近 3 条、统计卡片在折叠线以下；比赛页压缩打乱 / 计时 / 提示 / 操作到首屏；公式、训练、FMC、盲拧、赛事辅助、ZBLL、架构页固定高度块按 vh/dvh 收敛，弹窗 `max-height: calc(100dvh - 24px)`。
- 计时页只加载计时、成绩、打乱与平面状态图，不加载公式数据；蓝牙模块
  在首次点击蓝牙按钮、卡片打开时按需加载，不进入首屏主链路。
- 模拟比赛页只加载三阶打乱、比赛状态机与平面展开图，不加载公式、训练、
  普通成绩或蓝牙；线上计时使用独立状态机，不复用计时页的全局计时器。
- 赛事辅助页独立加载 Interchange 解析 / 校验、ZIP 抽取、状态核对、平面展开图与近官方生成；
  只读复用 `scramble/wca` 与现有平面图，不改计时主路径；导出数据保留非 WCA 官方
  disclaimer 字段，页面不展示说明性注释。
  盲拧 / 多盲生成会按打乱引擎既有路径回退 cubing.js。
- 计时页在 HTML 中低优先级 `modulepreload` 打乱 worker 启动包，首把打乱
  直接复用缓存；各项目 provider 仍在选中项目时按需加载。首屏后 600 ms
  额外预加载四阶 provider 模块和 200 条首把池，不加载 vendor 或建表。
- 公式页加载 `data/cuberoot/cuberoot.js`、`data/cuberoot/lsll.js`、`formulas.js`、`data/lbl.js`、
  `data/cfop-2look.js` 和公式浏览模块，不加载计时、成绩或蓝牙。
- 训练广场加载公式数据（含 `data/lbl.js`、`data/cfop-2look.js`）、训练、计时和成绩，
  不加载 WCA worker；训练题由公式求逆生成。首屏直接排列训练项目卡片（公式训练与各专项训练），
  选中后收起广场显示对应训练面板，返回时回到广场。
- 教程页加载 `data/cuberoot/cuberoot.js`、`formulas.js`、`data/lbl.js`、`data/cfop-2look.js`、
  `data/tutorial-lessons.js` 与 `src/tutorial-entry.js`（`tutorialModel.js` / `tutorialDemo.js`），
  不加载计时、成绩或 WCA worker；切换桥式路线时才按需加载 `rouxCategories.js` 注册逐槽分类，
  3D 演示进入视口后才加载 cubing.js（5 秒超时降级平面图）。
- FMC 训练页只加载 `src/fmc-entry.js`、`fmcTraining.js`、`fmc/stages.js` 与三阶块模型，不加载计时、成绩或 WCA worker；3D 视图按需加载 cubing.js `twisty-player`（CDN 超时 5 秒或失败时用 `cubeNetSVG` 降级为三阶六面完整平面展开图 54 格），出题在本地用随机转动生成状态，不写 localStorage。
- 盲拧页加载编码、公式数据（含 `data/cuberoot/cuberoot-bld.js`）与本地块模型，不加载
  计时、成绩或 WCA worker；公式查询的 3D 预览按需加载 cubing.js twisty（CDN
  5 秒超时降级平面图），未点击预览时不发起。
- 架构与依赖页只加载 `data/arch-map.js` 快照和 `src/archMap.js`，不加载公式、计时、
  成绩、WCA worker 或 cubing.js；首页固定把它排在所有板块之后。导图按参考分层展示：
  接入层（响应式网页）→ 业务模块 / 本地数据层 → 用户自己的设备 → 工程与外部，层内细分卡片
  并保留板块点击详情、搜索与依赖连线；「技术栈与分工」使用同一套分层卡片，不引入新数据字段。
- 六个功能页通过普通链接互相跳转，不保留旧的单页 Tab 状态。
- 桥式量化开发工具页 `roux.html` 只加载 `src/roux-entry.js`、`roux/stages.js`、
  `roux/slots.js`、`roux/algSets.js`、`roux/moves.js`、`roux/slotDefs.js`、
  `data/roux-slot-formulas.js`、`data/roux-slot-alg-sets.js` 与三阶块模型，不加载其他
  公式数据、计时、成绩、WCA worker 或 cubing.js；不写 localStorage。
- 桥式板块页 `bridge.html` 加载 `data/cuberoot/cuberoot.js`、`formulas.js`、`src/roux-board-entry.js`
  （`roux/board.js`、`roux/algSets.js`、`roux/slots.js`、`data/roux-slot-alg-sets.js`、
  `data/roux-slot-formulas.js`、`data/roux-slot-fast-formulas.js`、`data/roux-lse-1.js`）以及计时 / 成绩
  共用模块；公式视图按逐状态公式 / 基础 / 进阶切换（进阶含 E/C-LS 与 `非标-F` / `非标-B`
  两组非标逐状态分类，均由高 TPS 多备选表筛选、每槽重编号并复用槽位遮罩），训练视图复用计时、成绩与平面展开图，不加载
  WCA worker 或 cubing.js。通用公式库与训练分组不再展示桥式分类（由 `formulaSets.js`
  的 `ROUX_CATEGORY_GROUPS` 统一在桥式板块提供）。

## 关键数据流

### 计时与成绩

- mo3 使用三次算术平均，含 DNF 时无效。准备时锁定项目成绩键与打乱，打乱为空时禁止手动起表；观察期间短按或取消准备继续原倒计时，松手时复核罚时。停表显示含罚时的最终成绩。
- 普通计时和分组训练写入失败时按原键暂存在当前页面，点击提示可重试；刷新或离开会丢失未写入记录。历史读取异常时禁止覆盖。

- 状态机：`idle → readyCount（长按 0.48s）→ running`。
- 观察：开启后 15 秒，超过 15s 记 +2，超过 17s 判 DNF。
- 成绩存 IndexedDB `tdtimer-history`，分组 key 由 `recordsKey()` 生成：
  - 普通模式：`td_records_<puzzle.key>`，如 `td_records_3x3x3`
  - 训练模式：`td_records_<puzzle>_<group>[_<cat>]`
- 记录字段：`time`（毫秒）、`scramble`、`penalty`（`"+2"` / `"DNF"` / 空）、`date`；可选 `comment`（最多 200 字）。旧记录没有该字段时按空备注读取。
- 当前分组备份只导出 / 导入当前 `recordsKey()`。文件格式 `tdtimer-records-v1`；导入时 key 必须一致，按 `time + scramble + date + penalty` 去重后写入，并按日期从新到旧排列，不覆盖已有历史。确认导入后会重新读取当前分组，避免确认期间新写入的成绩被整组写回盖掉。历史尚未读出时拒绝导出 / 导入。设置里的全量备份另走 `tdtimer-backup`，覆盖计时、训练、模拟比赛、双面 ZBLL、AUF 自定义公式 / 偏好（`td_auf_*`）与计时偏好。
- 统计表下方用本地 SVG 画最近最多 100 次有效时间；DNF 断开折线。时间口径仍走 `stats.js`。
- 计时偏好存在 `td_timer_prefs_v1`（数组包一层）：记住观察开关、计时中隐藏数字、提示音。默认全关。补录走当前打乱，不改自动计时规则。该键随全量备份导出；旧版备份不含该键时导入保留本机现有偏好。
- 修改存储结构必须兼容读取旧数据，不能直接丢历史成绩。
- `groups` 保存分组序号、版本、比赛历史和训练数组，`records` 用 `[key, 序号]` 作为主键。
  首次访问按分组在事务内导入并回读校验，保留原 localStorage 数组作为迁移前备份。
  `td_history_indexeddb_v1` 标识已启用数据库。已启用却无法打开时提示失败，避免写回旧快照。
  从未启用过（无标记）且浏览器拒绝访问数据库（`SecurityError`，如隐私模式）时，页面内降级回
  localStorage 数组，滞留的成绩自动改走旧路径，之后不再尝试打开数据库。
  无 IndexedDB 且未启用过数据库的环境继续使用原数组。历史每批显示 50 条，统计包含全部记录。
- 成绩详情在修改前核对分组、序号与记录内容，发现冲突则刷新列表并要求重新选择。
- 统计以有效时间序列校验上次历史，只有旧序列完整保留在尾部时才增量更新最佳平均。
  统计面板额外展示次数 / DNF·+2 占比、近窗算术均值与总体 σ / 最佳 / 最差
  （12 / 50 / 100）、有效成绩折线、近 100 把等宽直方图与近几日汇总；不改 mo3 / aoN 规则。
- 成绩备份：`src/backup.js` 定义 `tdtimer-backup` v1 JSON；`storage.readBackupPayload` /
  `writeBackupPayload` 只动 `td_records_*`、`td_competition_*`、`td_dualzbll_*`、AUF 对象键
  `td_auf_*`（`objects`）与计时偏好 `td_timer_prefs_v1`（`arrays`）。对象键与计时偏好只存
  localStorage，不写入 IndexedDB；旧版备份缺对应键时保留本机现有值。
  计时页设置提供导出下载与整包覆盖导入（导入前确认）；导入成功后刷新页面。
- 模拟比赛保存失败时整轮保留在内存并可重试。双 ZBLL 使用事务保存多个数组，检测到
  其他页面修改时拒绝覆盖。重试前须保留当前页面。

### 赛事辅助

- 页面：`event-assist.html`，首页第 6 个入口（在「模拟比赛」之后、「盲拧」之前）。
- 交互：客户端向——默认「生成打乱」直达大字舞台；「打开导出文件」为次要入口；
  JSON 粘贴 / 复制整包收在「高级」。状态用人话（近官方 / 官方 · 记号正常或有问题）。
  多项目 / 多轮 / 多组时可筛选；左右方向键翻页；可复制本条打乱、下载当前包。
  当前条可显示平面展开图；可打印当前筛选组；可打开电脑展示 PDF。
- 能力 A：导入 TNoodle 导出 ZIP 或 Interchange `.json`（或粘贴 JSON），大字翻页展示打乱，并对
  每条做记法 / 结构校验；识别程序版本是否为官网当前官方版
  （`OFFICIAL_TNOODLE_VERSION`，当前 `TNoodle-WCA-1.3.1`）或本页近官方标记。
  ZIP 读取只抽取 `Interchange/*.json`（缺 JSON 时回退 JSONP）；有密码时按
  TNoodle 的 ZipCrypto 解锁。不解析 PDF，也不打开嵌套的电脑展示 PDF 压缩包。
- 能力 B：页内生成近官方打乱包（复用本地 WCA worker）；底层仍为 Interchange
  结构，默认可复制但不在主界面展示源码。覆盖官方 18 项（含 FTO）；盲拧 / 多盲走随机朝向；
  四阶只接受三子阶段求解器结果，不用公开池；FTO 走本地启发式随机状态。
- 有本地状态模型的项目会做还原核对（含 FTO）；五魔等无模型项目只做记法校验。
  电脑展示 PDF 用浏览器内置阅读器打开，加密 PDF 由阅读器索取口令。

### 模拟比赛

- 页面：`competition.html`，首页第 5 个入口；可选全 WCA 官方项目（含 FTO），
  先选项目与计时方式再开始。多盲另选魔方数量（2–66）。
- 赛制：速拧类 ao5；六阶 / 七阶 / 最少步 mo3；三 / 四 / 五阶盲拧 bo3；
  多盲 bo1。最少步只填 HTM 步数（1–80），禁用线上计时；开始计时前不提供打乱，
  开始后打乱与平面图常显，作答限时 60 分钟。盲拧 / 多盲无单独 15 秒观察，记忆
  计入成绩。多盲一次尝试生成全部打乱（可翻页核对），成绩填时间与复原数；分 =
  复原 − 未复原，分 ≤ 0 或超时（每颗 10 分钟、上限 60 分钟）为 DNF；同分比时间。
- 打乱：`competitionScramble.js` 对近官方可生成项目调用赛事辅助
  `generateNearOfficialPack`（与 `event-assist` 同一套）；多盲 / 盲拧 / 444 等
  仍走本地 worker，失败再回退 cubing.js，不使用 `fData` 短打乱兜底。生成
  完成后才显示第一把，页面不提供跳过或重新出乱。文案标明非 WCA 官方
  scramble program。
- 流程（有观察的项目）：`scramble → inspect → manual`（线下）或 `running`（线上）
  → 成绩卡。点击「打乱完成」进入 15 秒观察；15 秒后 +2，17 秒判 DNF。
  - 线下：观察结束按空格或点「结束观察」，自己用线下计时器计时，再填写
    原始时间和额外判罚；观察罚时自动计入且不可改。按 WCA A7b4 累计独立罚时，
    `penalty` 保存总罚时字符串（如 `+2`、`+4`），无罚时为空，DNF 优先。
    成绩卡和历史显示原始时间 + 总罚时 = 最终时间，按最终时间排名和计算平均。
  - 线上：观察中长按计时区或空格 0.48 秒，变绿后松开开始；停表自动记录，
    +2 / DNF 由观察时间自动判定，成绩卡不允许修改。
- 成绩显示：每次录入后弹出成绩卡；ao5 用括号标出剔除的最快 / 最慢，mo3 / bo3
  不剔除。结果标签随赛制为 ao5 / mo3 / best。
- 历史：完整轮次写入 `td_competition_<puzzle.key>`（三阶仍为
  `td_competition_3x3x3`），最多 30 轮；含日期、计时方式、`eventId` / `format` /
  `unit`、尝试列表和重算后的结果；不写入 `td_records_*`。历史区显示当前项目最近
  10 轮。
- 平面图：「核对打乱」是带下划线的文字按钮，默认隐藏展开图；点击后才用
  `flatCubeView` 渲染当前打乱。界面与纯逻辑分别在 `competition.js`、
  `competitionModel.js`，后者由 `tests/competition-model.test.mjs` 覆盖。

### 打乱

- `state.pList` 的 `local` 字段决定是否走本地引擎；没有 `local` 的项目
  （如三阶盲拧、多盲）走 cubing.js。
- 本地引擎：`src/scramble/wca/`，worker 中按项目 provider 求随机状态，
  超时或失败时回退 cubing.js。FTO provider 用 csTimer 三阶段启发式随机状态求解，
  非最优；首次建表约 1–2 s，单条约 0.4–4 s。求解结果仍是面转，输出前把 3 个面转
  改写成等价的宽层 + 切片（`U` → `u 2U'`），状态不变。
- 请求带序号（`genToken`），快速切项目 / 连点 next 时丢弃过期结果。
- 计时页的六面平面展开图按 WCA 朝向显示：白顶黄底、绿前蓝后、红右橙左。
  面字母和打乱状态不变，只把 U / D 的显示颜色对调；公式库和训练页仍为黄顶。
- FTO 打乱平面图由 `ftoFlatView.js` 自渲染：八面体每面 9 张贴纸（3 角 / 3 棱 /
  3 中心），状态口径与本地 FTO 模型一致（面序 U F BR BL D B R L）；支持 8 个面转、
  `2X` 切片与小写宽层（`u` / `bl` 等，宽层 = 面转 + 切片且同向 120°），与 cubing.js
  FTO 记法一致；社区 `Uw` / `Us` 等旧写法抛错降级为占位，不影响计时。外观参考 cstimer：
  两个并排正方形各放绕一个顶点的四个面，每面是直角在中心的等腰直角三角形。
  展示位由 `styles.css` 末尾的 FTO 专用样式放宽（桌面 `min(100%, 460px)`、竖屏占满
  列宽、横屏按 `min(100%, 96vh)` 封顶），只在渲染出 FTO 平面图时生效
  （`renderFlatCube` 打 `data-flat-layout="fto-net"`），其他项目不受影响。
- 训练题不由计时页的打乱模块生成，见下文“训练”。

### 公式库

- 数据来源：`window.FormulaDB`（`data/cuberoot/cuberoot.js`）、`data/cuberoot/lsll.js`、
  `data/cuberoot/lsll-one-step/*.js`。
- 浏览结构：状态卡 → 公式 + 3D 演示；详情页只显示一个 3D 图，公式在右侧竖列，
  点击哪条公式就只切到哪条公式的演示；三级 / 二阶部分分类多一层家族。
- 状态与缩略图：由公式反推状态，平面图 / 3D 按分类规则选择；
  SQ1 使用自绘缩略图；缩略图进入视口前不创建 3D 场景。
- cubing.js 的 `twisty-player` 异步加载；失败时显示平面状态图。
- FTO 公式来自 CubeRoot 的 Bencisco 八套（L2C / LBT / 1LP / TCP / 1L3T / PF / TL / LT，355 题 493 条公式）；同题多公式以第三列保存全部备选、主公式用于状态缩略图与训练出题，展示与训练前由 `algNotation.js` 把转体、宽层 / 中层与 S / H 宏换算成 cubing.js 可识别的固定朝向记法；原始数据保持只读。状态卡片用 `ftoFlatView.js` 画八面展开图，切片与小写宽层按换算后的 setup 绘制；详情 3D 失败时也降级到这张图。
- 分页只用于 LSLL；其他分类一次展示全部状态。
- 详细绘制规则见 [`../formula-thumbnails.md`](../formula-thumbnails.md)。

### 训练

- 训练页复用公式库的项目、分组与套元数据；一步 LSLL 默认先按族等概率抽族，
  只加载命中的一个族，再在族内均匀抽 case，保持原有训练统计语义。调用点可把
  `distribution` 显式改为 `"case"`，按族条目数加权，使全部 case 等概率；
  两者是不同的训练出题规则，切换需用户确认。候选族始终来自
  `window.LSLLDB.families` 元数据，未加载的族也参与选族。全量加载入口仍保留，
  供显式需要全部公式的路径使用。
- 训练题从当前分组 / 套随机公式生成，通过 `algInverse.js` 求逆作为打乱。
- 训练广场首屏直接排列「公式训练」与专项训练卡片；公式训练进入后选择分组 / 套、
  启动训练、计时和记录成绩，专项训练进入后收起广场，返回按钮回到广场；功能页之间不再提供跳转按钮。
- 训练成绩继续使用 `td_records_<puzzle>_<group>[_<cat>]`，计时规则与普通计时相同。
- 训练广场支持 URL 预选参数 `?puzzle=&group=&cat=&autostart=1`（由 `tutorialModel.js`
  的 `parseTrainingQuery` 解析，直接进入公式训练并预选 / 自动开始）；桥式页支持 `?view=training&cat=`（`parseBridgeQuery`），
  用于教程「对应训练」直达对应分组 / 分类。公式训练含「层先」与「CFOP 入门」分组，
  后者包含 `2-Look OLL`、`2-Look OLL 角`、`2-Look PLL`。
- 计时器通过回调接入下一步：计时页生成下一把 WCA 打乱，训练页生成下一道训练题。
- 专项训练包含“六格观察训练”“角块识别”“双面 ZBLL 训练”和“提前观察 AUF 训练”。
- “四阶 Yau 训练体系”与“五阶 Redux / Freeslice 训练体系”共用训练广场卡片入口与
  `.fourTraining` 布局样式，进入后与现有专项训练面板互斥。五阶纯逻辑在
  `src/fiveTraining.js`：复用 `bigcube/random.js` 的 555 配置生成 60 步完整打乱，
  提供 Redux / Freeslice 六阶段分段计时（`td_555_redux_splits_v1`，最多 50 条）、
  F2C / L4C / Freeslice-L4E / 3×3 四类阶段专项，以及 L2E 末棱 / 奇偶识别
  （none / flip / swap / combo，至少保留 1 类）与衔接计时；界面在
  `src/fiveTrainingUI.js`，平面图复用 `flatCubeView.js`，公式求逆复用 `algInverse.js`。
- 六格观察、角块识别、双面 ZBLL 与 AUF 等专项面板与公式训练互斥，退出后回到训练广场。
- “六格观察训练”从三阶 PLL 的 21 个位次生成状态，先规范化到 PLL 公式卡方向，
  再随机顺时针旋转 0–3 次；只显示 4、3 或 2 个相邻侧面的顶层贴纸。
- 图形以黄色 3×3 顶面为中心，只在外圈绘制可见侧面的顶行。
- 二面模式固定为 6 个贴纸；八个选项包含一个正确 PLL 名称和七个干扰项，
  答题后锁定选项、显示正确 / 错误反馈，再由“下一题”生成新状态。
- 一轮从 21 个 PLL 位次洗牌开始，每个位次只出现一次；界面显示题号和实时
  正确率，第 21 题后显示本轮正确率卡片，支持再来一轮或返回普通训练。
- “角块识别”用 cubing.js 的 `twisty-player` 渲染三阶 3D 魔方，只保留一个
  角块的三张贴纸和可选中心块，其余贴纸用贴纸掩码隐藏。
- cubing.js 贴纸掩码的角块顺序不是 Kociemba 顺序：实测顶层为
  URF、UBR、ULB、UFL（底层仍是 DFR、DLF、DBL、DRB）。`cornerMaskIndex()`
  用 `[0, 3, 2, 1, 4, 5, 6, 7]` 把 `CORNERS` 索引映射到掩码索引，避免
  UFL / UBR 高亮错位导致「显示绿色、答案却是白蓝红」。
- 魔方保持复原状态；高亮角位在 8 个角位间轮换，答案就是该角位上的本位块。
  除 DBL 外相机保持默认顶前右视角，不为了看背面而转面；DBL 才把整颗魔方
  转到顶前左，改用 U / F / L 视角查看。
- 只有显示角位应用伪随机冷却：URF 显示后，接下来 20 次排除 URF 角位；
  其余 7 个角位若连续出现 2 次，接下来 10 次排除该角位。答案角块随角位
  完全随机，不额外做冷却。冷却逻辑在纯函数
  `createCornerQuestionPicker()` 中，可注入随机源测试。
- 回答时从下方 8 个角块选项中选出目标角位上的角块；选项使用本地小 SVG
  角块图标，只画单个角块，展示方向和顺序都随机。
- 中心块颜色可开关；切换时只更新掩码。同一题内复用同一个 `twisty-player`，
  切题时更新 setup、相机和掩码，避免反复创建 3D 上下文。
- 无限练习，界面累计已答题数和正确率，不写入成绩或 localStorage；
  cubing.js 加载中或失败时显示平面角块图标作为降级。
- 角块识别逻辑与渲染在 `src/cornerRecognitionTraining.js`，纯函数部分由
  `tests/corner-recognition.test.mjs` 覆盖。
- “双面 ZBLL 训练”在 `src/dualZbllTraining.js`：一把打乱同时安装顶层与底层
  各一个 ZBLL case，进入即待命，支持按单个状态 / 整条打乱计时或只看公式；
  成绩写入独立的 `td_dualzbll_*` 键，不写 `td_records_*`；DNF 和偏慢 case
  会提高出题权重。
- “提前观察 AUF（PLL / ZBLL）训练”在 `src/aufTraining.js`（纯逻辑与本地偏好）与
  `src/aufTrainingUI.js`（界面），从训练广场卡片进入，不写计时成绩。
  提供 PLL 21 题与 ZBLL 7 大类 472 题（按大类折叠勾选题池）；三种模式为判断
  不动贴纸、前面顶排三贴纸 + 中心色判断 AUF、完整 3D 测速。每题的答案与分步
  出题后题干与来源栏只显示题型提示和当前使用原公式 / 自定义公式，不显示 case 名称与
  公式内容，答题后揭示；模式 1/2 先显示顶面九格外一圈状态图（`cubeThumbSVG` 的
  `forceFlat` 平面态，92px，按 `scrambleFacelets` 绘制），其下按顶面三列对齐显示
  前面顶排左角 / 中棱 / 右角三张贴纸，模式 2 再在中列下方显示前面中心块；
  模式 3 直接显示完整 3D；
  贴纸回放由当前公式实时算出（公式取逆后加随机 U^k 出题），答题后进入分步回放：
  显示当前公式（自定义时标注），步骤画面复用 cubing.js 3D 播放器逐步更新状态，
  加载失败或超时保留原 2D 正面贴纸跟踪图降级；答题后可选“下一题”。
  模式 3 等 cubing.js 就绪后显示 3D，加载失败或 5 秒超时降级为三阶平面图；
  反应时间从题目画面就绪开始计。
  公式库的 PLL / ZBLL 详情可保存本机自定义公式，已保存的自定义公式以「自定义」与原始公式并列显示在右侧公式竖列并可点击切换 3D 演示；详情里可按 case 设置训练默认使用原公式 / 自定义，普通公式训练、提前观察 AUF 与双面 ZBLL 训练统一按该喜好选用公式（双面 ZBLL 按自定义公式生成打乱并标注「自定义」）；
  配置存 localStorage 的 `td_auf_custom_algs` / `td_auf_alg_prefs`，随全量备份的
  `objects` 字段导出 / 导入。纯逻辑由 `tests/auf-training.test.mjs`、备份由
  `tests/backup*.test.mjs` 覆盖。

### 教程板块

- 页面：`tutorial.html`，首页「训练与工具」组第 04 个入口（紧接「训练」），
  只做理论、演示与训练跳转，不写成绩；课程进度存本机
  `td_tutorial_progress_v1`，不进全量备份。
- 内容：`data/tutorial-lessons.js` 定义层先 / CFOP / 桥式 / NxN / 异形五条路线
  （NxN 含二阶 / 四阶 / 五阶 / 六阶，异形含五魔方 / 金字塔 / 斜转 / SQ1 / FTO）；
  FTO 入门九节课按 Bencisco 流程（块型记号、白色中心、两组白角、侧中心、最后白角、
  顶层三对、两步收尾）、层先法与进阶识别选式（L2C / LBT / 1LP / TCP / 1L3T）组织，
  演示公式引用现有 `FormulaDB.fto` 分类或示例动作，训练入口跳到 Bencisco 分类；
  二阶课程覆盖 Ortega、CLL 与 EG、EG 进阶（EG1 / EG2 / LEG-1）、TEG（TCLL+ / TCLL- / TEG2+）
  与 LS1–LS9，公式演示和训练入口直接引用现有 `FormulaDB` 分类；
  每节课含目标、要点、步骤、常见错误、公式演示与对应训练目标。课程中的
  CFOP、桥式、高阶异形公式只按分类引用 `FormulaDB`，不复制公式；层先引用
  `data/lbl.js`，2-Look OLL 角朝向引用 `data/cfop-2look.js`。
- 项目筛选：NxN、异形两条路线在 `data/tutorial-lessons.js` 声明 `filters`
  （项目 id / 名称），每节课用 `project` 归属到具体项目；`tutorialModel.js` 的
  `resolveTutorialProject` / `filterTutorialLessons` 负责校验与过滤。页面在路线
  简介下方渲染「全部 + 各项目」筛选按钮，只列出当前项目课程并同步 `project`
  查询参数；目录进度按当前筛选后的课程统计。
- 演示：`src/tutorialDemo.js` 复用 `twistyView.js`（cubing.js `twisty-player`）
  与 `flatCubeView.js` 降级，支持拖动旋转、复位、上一步 / 下一步 / 自动播放；
  每步状态由 `tutorialModel.js` 的 `buildDemoSetupAlg` 计算为「公式求逆 + 前 k 步」。
  3D 进入视口后才加载，失败或超时显示平面图。
- 训练联动：每节课的训练按钮由 `buildTutorialTrainingUrl` 生成
  `training.html?puzzle=&group=&cat=&autostart=1` 或
  `bridge.html?view=training&cat=`；目标页自动预选并开始训练。
- 校验：`tests/tutorial-model.test.mjs` 校验课程结构、公式可解析、层先公式可逆、
  每个训练目标存在于实际分组与分类。

### FMC 训练

- 页面：`fmc.html`，首页「训练与工具」组第 08 个入口（在「架构与依赖」之前）；不写成绩或 localStorage，只在页面内按步骤累计已答、正确率与连对。
- 三步识别：EO 找坏棱（观察 3D 视图，用 12 个位置按钮多选）；DR 判定三项条件（角朝向归零、棱朝向归零、E 层棱在中层）；HTR 分类（HTR / DR 但非 HTR 假 HTR / 尚未 DR）。
- 判定与出题在 `src/fmc/stages.js`：EO 坏棱直接取块模型 `eo`；DR 为 `co`、`eo` 全 0 且 E-slice 四棱位于 8–11 位；HTR 在 DR 基础上检查角排列 96 种（两个四角 tetrad 保持且限制差一个 V4 置换）与棱排列 6,912 种（保持三个 4 元轨道且三轨道排列奇偶异或为 0），合计 663,552 个半转群状态。
- 出题：EO 用 20–24 步随机转动；DR 与 HTR 用洗牌牌堆平衡类别（DR 题含 DR / DR 加一步破坏 / 随机状态；HTR 题含半转群 / DR 非 HTR / 非 DR），保证正反样本都出现。
- 3D 视图使用 cubing.js `twisty-player`（`visualization=3D`、`control-panel=none`、`experimental-drag-input=auto`、`experimental-move-press-input=none`），拖动视图空白区域只旋转相机视角，不做面转或 x / y / z 转体，也不会改变题目状态；默认相机白顶绿前看 U / F / R，可复位。加载中或 CDN 失败时由 `renderFmcFallbackSVG`（`cubeNetSVG` + WCA 配色）降级为三阶六面完整平面展开图（U/L/F/R/B/D 共 54 格）并提示。EO 题提交后按钮标出选对（绿）、选错（红）与漏选（琥珀）的坏棱，并显示本题目打乱供复盘。
- 后续扩展优先保持本页纯本地状态生成与判定，不引入 333.fm 数据或外部教程内容。

### 盲拧

- 页面：`bld.html`，首页第 7 个入口；页内分「编码块」和「公式块」。
- 编码方案：彳亍编码（黄顶红前），角块缓冲 URF、棱块缓冲 UF（与 CubeRoot
  三盲公式库一致）；角块与棱块各自独立使用 A–Z（去掉 U、V）的 24 个字母。
- `src/bld/letterScheme.js` 保存位置 → 字母表与缓冲贴纸，负责把排列状态转成
  循环编码。编码只跟踪每个块的 U/D 面贴纸，避免把同一块的其他贴纸重复编码。
- 编码练习只生成不含翻角 / 翻棱的合法排列状态，随机后按缓冲区优先、
  按位置顺序破循环；可切换「角+棱 / 只练角 / 只练棱」（只练时另一块型保持复原且偶排列）。
  用户提交对应字母串后，参考答案除循环外按双字母拆对，挂接三循环公式。
- 公式块使用 `src/bld/formulas.js` 的静态数据，只放已验证作用范围的基础公式与
  缓冲 A(UF) 的棱块彳亍；角块彳亍（旧缓冲 D(ULB) 条目）已由三循环公式库取代。
  另接入 `data/cuberoot/cuberoot-bld.js` 的三循环公式库（CubeRoot `comm-corner` 378 组 +
  `comm-edge` 440 组），由 `tools/build-cuberoot-bld.mjs` 抓取并在面片模型上
  逐条验证、换算彳亍编码（角块缓冲 J(URF)、棱块缓冲 A(UF)），经
  `src/bld/commFormulas.js` 转成同构条目并入公式查询列表，筛选分类为 角 / 棱。
  `findCommByPair` 按「直查 → 反向取逆 → 缓冲不变 setup 共轭」解析字母对；合法异块
  目标对已全部收录，同块 / 缓冲块其他贴纸会明确拒绝。点公式卡片可用单个
  twisty-player 做 3D 预览（cubing.js CDN，超时降级平面图）。
- 不写入成绩或 localStorage；不加载计时、成绩或 WCA worker。

### 求解器

- 候选生成：`generateCandidates()` 在指定动作族和长度内做双向 BFS，
  结果用块模型逐条复核；端点支持动作串、状态类别和 CubieCube。
- 完整解：`solveBetween(A, B)` 面向任意两个合法状态。先求相对状态
  `B⁻¹·A`，交给 `src/scramble/wca/puzzles/333/` 的二阶段求解器，
  再把解作用到 A 上复核。首次调用会建表（约 1–2 秒），之后复用。
  传 `refine: true` 时再用全局 HTM 最优搜索复核（不传则完全保持原行为）：
  搜到更短解就采用并证明最优；把更浅的深度搜完仍无解就确认原解最优；
  预算用尽或只搜到封顶层 `REFINE_MAX_DEPTH = 13` 时，返回已证明下界
  `provenLowerBound`，页面据此标注“已证明至少 N 步 / 超出下界 X 步”。
  封顶时禁止把“搜完”误判成“原解最优”，只有真正穷尽 `0..total-1` 才允许报告最优。
- DR（Domino Reduction）：`solveToDR(A)` 复用二阶段 Phase 1，从启发式
  下界开始逐层加深，返回最短 DR 解和同长候选；判定标准是
  `twist / flip / slice` 全为 0，每条解都写回块模型复核。
- 三者职责分开：候选生成只回答“族内、限长能算出什么”；完整解不保证短，
  也不受动作族 / 筛选限制；DR 只负责到达 G1，不继续解完。
  `solver.html` 的“产出类型”用来切换。
- 全局 HTM 最优搜索通过 `src/solver/optimal/worker.js` 接入 `solver.html` 的实验模式。
  页面把初始公式和搜索预算传给 Worker。Worker 建表后按需加载增强层，再用
  二阶段 `solveCube()` 与最佳优先贪心（`upperBound.js`，`f = 深度 + 下界`，
  30 步 / 5 万节点 / 300ms）各求上界候选，化简并逐条复核后取最短的 U，
  然后只在 `[根下界, min(用户深度上限, U-1)]` 内执行带状态复用与对面动作顺序剪枝的
  `searchHtmOptimal()`：
  - 搜到 d < U：更浅深度已穷尽，d 即最优（`proof: "search"`）；
  - 穷尽 0..U-1 仍无解：U 就是最优，直接采用上界解（`proof: "upper-bound"`）；
  - 用户深度上限比 U-1 更浅、或节点 / 时间预算用尽：返回
    `[completedDepth + 1, U]` 区间并保留 U，不冒充最优。
  - 每完成一层，`searchBudget.js` 按已完成深度的节点 / 时间增长预测下一层成本；
    预估值超过剩余预算 3 倍且不是最后一层时提前停止（`reason: "budget-projection"`），
    返回已完成深度与上界解，仍不冒充最优。最后一层永远交给真实预算，避免误伤证明。
  U 本身始终是一条可用解；只有真正穷尽上界以下的全部深度时，上界才参与最优性判定。
  页面据此显示“已证明最优 / 已证明至少 N 步，已知一条 M 步解”。
  页面默认使用基础三阶下界；最优模式可独立勾选「对称压缩角表」（~13 MiB）、「参考三表」
  （~166 MiB）与「原生 Opt1–Opt5」（~29 / ~116 / ~232 / ~464 / ~928 MiB，互斥，含体积警示，默认不勾选）。
  Worker 按需 fetch + 校验，经 `layeredBound` 取 `max(基础, 已加载增强层)`；增强可叠加，
  任一层加载失败只降级该层并继续搜索。原生表解码见 `nativeH48Pdb.js`，数据在
  `data/333-native-opt/`（MIT 生成器产出，见 `THIRD_PARTY_NOTICES.md`）。明确的初始公式
  不从 OLL / PLL 类别随机抽取状态。已有实验显示，均匀随机完整状态在 2,000 万节点预算和
  10 秒墙钟预算内均未完成最优性证明，当前结果不能作为任意完整状态的性能承诺。下界表实验
  记录见
  [`../superpowers/specs/2026-12-09-333-htm-pdb-experiments.md`](../superpowers/specs/2026-12-09-333-htm-pdb-experiments.md)。
- 下界查询在搜索热路径内逐节点执行：`htmLowerBound` 只读 twist / flip / slice 坐标，
  投影查询（三角位置 + EO、六棱排列）必须无分配；`tests/solver-optimal-search.test.mjs`
  用独立参考排名核对查询结果。`tests/solver-lower-bound-exact.test.mjs` 用距复原 ≤5 步的
  全部 621,649 个状态核对五类下界（含 cperm × slice 联合表）都不超过真实距离（约 7.5 秒），比随机路径检查更能抓住整表偏移。实测合并查询 399 → 276 ns、同节点数搜索墙钟 -30%，
  记录见 [`../superpowers/specs/2026-12-09-333-htm-pdb-experiments.md`](../superpowers/specs/2026-12-09-333-htm-pdb-experiments.md)。
- 参考口径的三张大表（角排列 + 朝向 88,179,840 状态、双六棱位置 + 朝向各 42,577,920 状态）
  的距离数据落在 `data/333-reference-pdb/`（1 字节/状态，合计 165.3 MiB，含 manifest 与
  SHA-256），代码侧 `cornerPermutationOrientationPdb.js` / `sixEdgePermutationOrientationPdb.js`
  只保留坐标与查询，`referencePdbData.js` 负责按需加载与可选 manifest 校验；数据由
  `tools/build-333-reference-pdbs.mjs` 离线构建与核对。`solver.html` 实验勾选后 Worker
  按需接入；新口径 60 例相对基础节点 49.57M→3.57M（−92.8%）、完成 41→60/60（见实验规格）。
- 分片加载（阶段 B）：`data/333-reference-pdb/shards.json` 由
  `tools/build-333-shard-manifests.mjs` 按 1 MiB 字节区间生成，每片记录偏移、字节数、
  SHA-256，不复制 165.3 MiB 数据。`shardedTable.js` 管 Promise 去重、并发上限、
  字节预算 LRU、长度 / SHA-256 校验、abort / dispose 与失败重试；
  `referencePdbShards.js` 包装成现有 `distance[index]` 形态，未加载分片返回 `null`，
  `layeredBound` 只跳过该层、退回较弱下界。Worker 可选 `referencePdbShards`（默认关闭，
  页面未发送），Range 不可用时回退整表；至少加载成功一片的表才进入 `boundLayers`。
  本地 HTTP 基准（20 例，seed `20261213`，500k 节点/例）：完整分片预算与整表节点数
  都是 58,442；8 MiB / 32 MiB 预算节点升到 3.63M / 2.18M，但证明数与解长逐例一致。
  数据见
  [`../superpowers/data/2026-12-13-sharded-load/`](../superpowers/data/2026-12-13-sharded-load/)。
- 联合表 / 对称角表分片：`jointPdbShards.js` 与 `symmetryCornerShards.js` 复用同一读取器。
  联合表清单 `data/333-joint-pdb/shards.json` 把 19.0 MiB 切成 20 片；`solver.html`
  勾选「联合表 cperm×slice」时 Worker 走 Range 分片，Range 不可用或装片失败自动回退整表。
  对称角表清单 `data/333-symmetry-pdb/shards.json` 描述位图与距离文件，并新增
  `corner.ranks.bin`（每 256 bit 块前缀，1.31 MiB）以免分片模式扫描全量位图；
  查询缺块 / 缺距离字节时返回 `null` 并由 `layeredBound` 跳过。页面默认仍整表加载
  13.1 MiB，分片开关留给基准与低内存设备。本地 HTTP 基准（300 例，seed `20261270`）：
  联合表 8 MiB 预算覆盖 120/300、19 MiB 覆盖 299/300，对称角表 8 MiB / 13 MiB 预算
  覆盖 113/300、300/300，覆盖率外的状态全部返回 `null`，错值 0。数据见
  [`../superpowers/data/2026-12-13-joint-symmetry-shards/`](../superpowers/data/2026-12-13-joint-symmetry-shards/)。
- 节点等待与前沿预取：`layeredBound` 聚合分片层的 `prefetch(state)` / `whenIdle()`；
  `search.js` 新增 `searchHtmOptimalAsync`：每个节点先请求缺失分片，命中 in-flight 时
  在节点内等待并重算下界。等待有总预算（默认时间上限的 1/4、最多 5 秒），超预算后
  只退回较弱下界，绝不因此声称最优。没有缺口时保持同步快路径，只有真正等待的子树
  才转成 Promise。读取器记录“曾加载成功”的分片，被 LRU 驱逐后不再重复前沿预取，
  避免预算小于工作集时反复装载。Worker 只在校验到分片未全部加载时走异步搜索，
  全量预算仍走同步路径。
  本地 HTTP 基准（12 例，seed `20261280`，500k 节点/例，深度 10，等待上限 1.5 s）：
  4 / 8 / 19 MiB 预算下，fixed 前缀预载与 frontier 前沿预取证明数相同（5/12、5/12、
  6/12），节点 −1.1% / +1.6% / +13.7%，墙钟 +55%～+71%；前沿预取最多装载 20 片、
  等待约 20 次 / 160 ms。收益 0，不进入默认路径。数据见
  [`../superpowers/data/2026-12-13-frontier-prefetch/`](../superpowers/data/2026-12-13-frontier-prefetch/)。
  缺口：桌面 Chromium 已验证 Range 取片与 8 MiB 预算，移动端内存上限未测。
- 对称压缩：`tools/build-333-symmetry-pdb.mjs` 把角表用 16 个保留 U/D 轴的符号翻转对称
  压到 13.14 MiB（6.4×；轨道 4-bit 理论 32×），数据在 `data/333-symmetry-pdb/`
  （位图 + 4-bit 距离 + manifest / SHA-256）。`symmetryCornerPdb.js` 校验加载
  （长度 + SHA-256，重建秩索引），`solver.html` 最优模式勾选后 Worker 按需 fetch，
  与参考三表一并经 `layeredBound` 取 max，加载失败自动退回其余可用层并在结果标注。压缩查询
  约 +10%；60 例搜索（`tools/benchmark-333-corner-symmetry.mjs`）节点与解长和完整角表
  逐例一致，墙钟约为完整表的 1.5 倍（旧 8 例记录的 +16% 已更正）。
  `tests/solver-symmetry-pdb.test.mjs` 做逐例、邻接与篡改拦截回归。六棱 A 分组只被
  2 个对称固定；阶段 D 枚举了全部 924 个六棱分组，可用群阶上限为 4，最高压缩
  3.9991×（E 3.9977×，免掩码），没有更强候选；3000 例抽样 `max(E,O)` 均值 7.984
  与 `max(A,B)` 7.999 基本持平，结论是不重生成现有 A/B 表。48× 全量压缩需要对称
  坐标搜索或面片级规范化。数据见
  [`../superpowers/data/2026-12-10-symmetry-pdb/`](../superpowers/data/2026-12-10-symmetry-pdb/)
  与 [`../superpowers/data/2026-12-13-corner-symmetry-60/`](../superpowers/data/2026-12-13-corner-symmetry-60/)，
  六棱分组测量见
  [`../superpowers/data/2026-12-13-six-edge-symmetry/`](../superpowers/data/2026-12-13-six-edge-symmetry/)。
- 原生 Opt：`data/333-native-opt/` 由 `tools/generate-333-native-opt.mjs` 调用
  cs0x7f cubeopt-wasm **本机离线生成**（`npm run data:opt-budget` → Opt1–Opt5）；
  `.dat` 不入库，只提交 manifest 与 `small-memory.bin`。`nativeH48Pdb.js` 解码
  Opt1–Opt5（OptN≥2 的 `orientationBits=N`，坐标偏移同 Opt2 的 96；Opt3/4/5 的
  `maxBound` 为 11/12/12），`solver.html` 实验勾选互斥。缺表时测试自动跳过、页面加载
  失败只降级该层。浅层抽样中 Opt1 相对基础下界可把搜索节点压到约 1/10～1/20 量级。
  目标与设备预算（任意状态可证最优、实验 20/20@≤10s、容量按 Opt5≈928 MiB、桌面目标 /
  手机门禁降级、失败报区间）见 `decisions.md`；Opt6+ 仍不进站。Opt8 仅有硬件规划清单
  （≈7.25 GiB 表 / 推荐 32 GiB 内存），不进默认路径。硬状态实测见
  [`../superpowers/data/2026-12-13-hard-state/`](../superpowers/data/2026-12-13-hard-state/)。
- 联合表：`data/333-joint-pdb/cperm-slice.bin` 是 cperm × slice 投影的 19,958,400 状态
  距离表（1 字节/状态，19.0 MiB，最大距离 9），由 `tools/build-333-joint-pdbs.mjs` 全量
  BFS 生成，默认逐状态 × 18 动作做 3.59 亿次转移的可采纳性检查（0 超界）。`jointPdb.js`
  只保留坐标（`getCPerm * 495 + getSlice`）、查询与动作指纹；manifest 记录坐标版本、
  动作指纹、字节数与 SHA-256。联合表已接入实验下界与分片读取器：`solver.html` 最优模式
  独立勾选，Worker 经 `jointPdbShards.js` 按需取片，并与其余增强层取 max。
  `tests/solver-joint-pdb.test.mjs` 做离线 BFS 逐状态对比、邻接与 manifest 校验，
  `tests/solver-joint-pdb-shards.test.mjs` 覆盖分片装配、预算降级与 `boundLayers`，
  基准见 `tools/benchmark-333-joint-pdb.mjs` 与
  `tools/benchmark-333-joint-symmetry-shards.mjs`。
- 定位与生命周期：这套最优求解器是离线实验工具，用来产出最优解和核对下界；
  所需结果落盘后可以删除求解器与建表工具，产品侧只保留 `data/` 数据文件。
  参照 CubeRoot：离线预计算、线上按需发数据；原生表可实验默认加载，不在计时首屏拉取；
  不默认引入上游 WASM 求解器本体。

### 桥式板块与桥式量化（P0 / P1）

- 桥式板块页：`bridge.html`，首页「训练与工具」组第 09 个入口（架构与依赖顺延为 10），
  装配在 `src/roux-board-entry.js` + `src/roux/board.js`。顶部切「公式 / 训练」。
  - 公式区复用 `src/formula.js` 导出的 `renderFormulaList`，与公式库同一套排版：
    状态卡片（平面图 / 3D 图）或家族卡片 → 点击状态看公式与 3D 演示。
  - 公式区结构：顶部按「基础 / 进阶」两行分组（`.rouxCatBar` 纵向排列），按钮带数量并复用公式库
    `.subTab` 样式，点哪个下面只显示哪个：
    - 基础：`per state` 下拉（FL / BL / FR / BR 四个槽位逐状态公式，479 / 377 / 287 / 209，点开四选一）、
      2-Look CMLL、EO4A、底棱（527）；
    - 进阶：左桥 / 右桥归组分类、`E-LS` / `C-LS` 两个下拉（各含 `F` 前 FL / FR 与 `B` 后 BL / BR 两项，
      即 `E-LS-F` / `E-LS-B` / `C-LS-F` / `C-LS-B`，E = 棱在槽、C = 角在槽，每组 48 状态）、
      CMLL、OH CMLL、SBLS、LSE-EOLR、LSE-1（181）。下拉按钮计数为子项合计，选中子项时父按钮保持高亮，点击外部或 Esc 收起。
    逐状态公式一个状态一张卡，点开看该状态的还原公式（该状态的备选公式都在
    同一张状态卡里，最多 5 条逐条列出）；不再提供「成套公式（41 条）」与逐状态两套入口。
    内容区标题行由板块页自绘（标题 + 数量 + 「训练此分类」），进入家族 / 状态后由 renderer
    自己的返回栏接管。公式区不加说明性注释，只保留选择按钮、标题、数量和公式 / 状态图。
  - `renderFormulaList` 的 `options` 透传给状态列表：`introTitle` / `introNote` 改标题行文案，
    `intro: false` 不画标题行，`mask`（`createPairMask` / `createPiecesMask` 生成的角棱遮罩）与
    `cameraLongitude` 让缩略图和演示只给指定块上色并转到指定一侧（四槽各偏 15°：FL −30° / BL −120° / FR 30° / BR 150°，让外侧主色更靠近画面中心）；`rowView(row, index)` 可按
    状态返回各自的 `{ mask, cameraLongitude }`（桥式 LS 分类按槽位混排时使用）。公式库原有调用
    不带 `options`，行为不变。
  - 双桥槽位（FL / BL / FR / BR）：已并入基础组逐状态入口，不再单独提供
    41 条标准公式（F2L 41 按 y 转体映射）的成套公式列表；抽块触发流程仍保留在
    `data/roux-slot-alg-sets.js` 供 `roux.html` 量化工具使用。
  - 逐状态公式（由 `roux/slots.js` 的 `listRouxSlotTableCases` / `listRouxSlotFastCases`
    从公式表解码生成）：
    - 「底棱」（527 个状态）：`data/roux-slot-formulas.js` 的 base-edges 槽逐状态最短公式，
      名称如「底棱 #041 · 3步」，用 `formula.js` 的 `createEdgesMask` 只给 DL / DR 两棱上色；
    - 「FL / BL / FR / BR 槽」（479 / 377 / 287 / 209 个状态）：`data/roux-slot-fast-formulas.js`
      逐状态高 TPS 公式，行格式为 `[名称, 主解, 备选数组]`，`renderFormulaList` 的详情页对
      第三个元素逐条列出（公式 1、公式 2…，各带 3D），缩略图与训练只用主解；缩略图只给
      本槽的角和棱上色、视角转到槽位一侧。
    - 「LS（Last Slot）」分类 4 组：`E-LS-F`（FL / FR，E = 棱在槽内含翻转 + 角在顶层，完整定位
      12/槽）、`E-LS-B`（BL / BR）、`C-LS-F`（FL / FR，C = 角在槽内含扭转 + 棱在顶层，角完整定位
      8/槽）、`C-LS-B`（BL / BR）；每组两槽共 48 状态，每槽 24 条按原状态顺序重编 001–024
      （不沿用原槽 stateIndex）。由 `roux/slots.js` 的 `classifyRouxLsSlot` /
      `listRouxLsFastCases(kind, slotIds)` 从高 TPS 表筛选，不新增公式表；每个状态通过
      `rowView` 只显示本槽完成时已还原的部分（含前序槽 / 左桥）与要还原的 LS 角棱块，其余色块
      隐藏，相机转到对应槽位一侧。
    - 左桥 / 右桥归组分类分别合并对应两个槽位的状态卡（训练键沿用旧 `第一桥公式` / `第二桥公式`）。
    逐状态分类都不分族，一个状态一张卡。
    训练记录键为 `td_records_3x3x3_桥式_<FL 槽公式 / LB 槽公式 / FR 槽公式 / RB 槽公式 /
    第一桥公式 / 第二桥公式 / 底棱公式 / E-LS-F / E-LS-B / C-LS-F / C-LS-B>`（前四槽与归组键沿用旧记录键，训练打乱只用单条主解公式求逆）。
  - 基础分类：2-Look CMLL、EO4A、底棱与 `per state` 下拉中的四个槽位逐状态公式；
  - 进阶分类：左桥 / 右桥归组、`E-LS` / `C-LS` 下拉中的 4 个 LS 分类、CMLL、OH CMLL、SBLS、LSE-EOLR、LSE-1（CubeRoot 分类按
    家族分组，缩略图沿用公式库的分类规则：CMLL 系列平面图、LSE-EOLR / LSE-1 3D）。
  - EO4A：3D 与 LSE-1 共用六棱遮罩，只显示 UR / UF / UL / UB / DF / DB，隐藏全部角块、E 层棱与底棱。
  - LSE-1：`data/roux-lse-1.js` 导出 181 条非平凡基准公式（182 规范类去掉已还原类，
    等价口径为 `H=<M,U2>` 短 setup 共轭 + 逆算法 + 镜像；基准取每类最短 BFS 最优状态，
    公式只用 M / U）。名称按 EO 状态分 10 个家族：`EO0`、`0 / 2`、`1 / 1`、`2 Adj / 0`、
    `2 Opp / 0`、`2 Adj / 2`、`2 Opp / 2`、`3 / 1`、`4 / 0`、`All 6`；状态名为
    `EO 家族 · 错棱位置 · 置换环`，`formulaFamilies.js` 为 `LSE-1` 配同一套家族顺序。
    `board.js` 初始化时把该表注册为 `FormulaDB["3x3"]["LSE-1"]`，
    不写入 `data/cuberoot/cuberoot.js`，通用公式库仍按桥式分类过滤。LSE-1 家族卡、状态卡与公式详情
    统一用 `createEdgesMask([0,1,2,3,5,7])`，3D 只保留待还原六棱（UR / UF / UL / UB / DF / DB），
    角块、E 层棱与底棱全部隐藏。
  - 左桥 / 右桥公式 3D 用 `createPiecesMask([4,5,6,7], [4,6,8,9,10,11])`：只保留底层四角与
    桥块六棱（DR / DL / FR / FL / BL / BR），隐藏 M 棱与整个顶层。
  - SBLS 3D 用 `createPiecesMask([0..7], [4,6,8,9,10,11])`：保留全部角块与桥块六棱，
    隐藏 LSE 六棱（含 M 棱）。
  - 训练复用计时、成绩、平面展开图；打乱为公式逆序，3x3 默认再加随机 AUF（LSE-1 不加，
    因为 LSE 公式本身已含 U 且要求顶层角块保持复原），记录键沿用
    `td_records_3x3x3_桥式_<分类>`；训练分类下拉按基础 / 进阶分组，
    包含四个槽位、底棱、左桥 / 右桥与 4 个 LS 逐状态公式（打乱只用状态的主解公式求逆）。
  - 通用公式库与通用训练不再展示桥式分类：`formulaSets.js` 导出 `ROUX_CATEGORY_GROUPS`
    / `ROUX_CATS`，`normalizeCategories("3x3", data)` 默认过滤，`{ includeRoux: true }`
    才包含；桥式 CubeRoot 分类数据仍在 `data/cuberoot/cuberoot.js`，LSE-1 在 `data/roux-lse-1.js`。
- 量化开发工具页：`roux.html`，装配在 `src/roux-entry.js`；不加入首页板块，不写成绩或 localStorage。
- 记号与步数：`src/roux/moves.js` 在现有 18 面转外补齐 `M / E / S`，共 27 个基础动作；
  宽层（`r / l / u / d / f / b`）和转体（`x / y / z`）按标准规则展开成基础动作，但 STM
  仍按原记号计：面转 / 中层 / 宽层各 1 步，转体 0 步。原 `cubie.js` 的 18 动作表与二阶段
  求解器保持不动。
- 阶段判定：`src/roux/stages.js` 以块模型判定 FB（左桥 1×2×3）、SB（右桥 1×2×3）、
  双桥、顶层四角（CMLL）、最后六棱（LSE）与整颗复原；四阶段是累积关系。
- P0 解法量化：`measureRouxSolution({ scramble, solution, timeMs })` 逐记号执行解法，按
  FB → SB → CMLL → LSE 找最早到达边界，输出每段公式 / STM / 占比与总 STM、展开步数、
  转体数、可选 TPS；只到双桥的解法会把 CMLL / LSE 标为未到达，末尾多余动作单独提示。
- P1 双桥逐槽公式化：`src/roux/slotDefs.js` 按五槽拆分：底棱（左 DL + 右 DR）
  → 左桥 FL 槽（DLF + FL）→ 左桥 BL 槽（DBL + BL）→ 右桥 FR 槽
  （DFR + FR）→ 右桥 BR 槽（DRB + BR）；左桥三槽用 18 面转，右桥两槽只用
  `<R, U, M>` 以保持左桥与底棱。运行时 `src/roux/slots.js` 只按当前槽自身块算出
  stateCode，从 `data/roux-slot-formulas.js` 查表、解码单字符紧凑动作编码并用块模型
  复核，不再现场搜索；只解到双桥搭完，不继续 CMLL / LSE。
- 公式表：`tools/build-roux-slot-formulas.mjs` 离线生成五槽公式表（覆盖 1,884 个
  可达状态：base-edges 528 / fb-fl 480 / fb-lb 378 / sb-fr 288 / sb-rb 210；其中
  已就位态为空公式，非空公式 1,879 条；单槽最长 5 / 6 / 7 / 10 / 10 STM，平均
  3.39 / 4.65 / 4.98 / 6.73 / 6.83 STM）。每个合法槽状态都用跟踪前序保留块的
  双向 BFS 生成并复核。数据约 12.6 KB，按需只在 `roux.html` 加载。
- 可背诵成套公式：`src/roux/algSets.js` 与 `data/roux-slot-alg-sets.js` 给四个双桥槽位
  一套可背的完整流程：41 条 CubeRoot F2L 标准公式按绕 y 轴转体映射到 FL / BL / FR / BR，
  底层或异槽块先用 3–4 步抽块触发抽到顶层（左槽 `R U R' / L U L' / B U B' / M' U M / M U M'`，
  右槽 `R U R' / R' U R / M' U M / M U M'`），再用 AUF + 41 条公式入槽；块模型逐条复核。
  已用最短表状态逐一验证：四个槽位全部 1,352 个非已就位合法状态都能成套解出；页面默认
  策略 `set` 走这套，`strategy: "table"` 保留最短公式表。
- 公式体量扩展：`solveRouxSlot()` / `solveRouxBlocks()` 仍接受 `options.formulas`，按
  `${slot.id}:${caseKey}` 传入补充 / 替换公式文本并复核；命中优先于默认公式表，坏公式
  自动回退默认表。后续替换或新增社区公式只需注入条目或调整生成器，不改量化口径。
- 高 TPS 多备选公式表：`tools/build-roux-slot-fast-formulas.mjs` 离线生成
  `data/roux-slot-fast-formulas.js`，覆盖与最短表相同的 1,879 个非已就位状态；每状态最多 5 条，
  排序为步数 → D / L / B 别扭动作数 → 紧凑编码字典序。档位 1 = ≤10 STM 且别扭动作 ≤3，
  档位 2 = ≤12 STM 且别扭动作 ≤3，档位 3 = ≤12 STM 且不限别扭动作（当前全部状态都落在档位 1）。
  动作集沿用槽位定义，只用基础动作（无转体、无宽层），并剔除对跟踪块无变化的动作、
  可交换层的重复顺序与可删冗余子序列。桥式板块页公式区已通过 `listRouxSlotFastCases`
  接入（见上文「逐状态公式」）。
- 单元测试：`tests/roux-moves.test.mjs`、`tests/roux-stages.test.mjs`、`tests/roux-slots.test.mjs`、
  `tests/roux-alg-sets.test.mjs`（逐条覆盖成套公式全部 1,352 个非已就位槽状态）、
  `tests/roux-slot-fast-formulas.test.mjs`（逐条复核高 TPS 备选公式）、
  `tests/roux-ls-slots.test.mjs`（LS 两类与前后分组计数、互斥与 192 个状态主解 / 备选公式还原）。

### 蓝牙设备（M1）

- 入口：`index.html` 的 `#bluetoothModal`，装配在 `src/hardware/ui.js`。
- 连接：`session.connect()` 先 `requestDevice`，再按 primary service UUID
  交给 `registry.detectProfile()` 判定是 GAN 计时器还是 Gen2/3/4 魔方。
- 计时器：订阅 `fff5`，解析 0xFE 帧；状态变化经 `timer.external`
  驱动 ready / start / stop，不改键盘与触控路径。
- 魔方：MAC 解析链（手输 / 广播包 / 设备名 / 缓存）→ 倒序盐派生 AES key/iv
  → 解密通知 → `gan.js` 解码硬件 / 电量 / 面片 / 转动，汇总到 `session.cube`。
- 未连接时完全不介入计时；协议细节见 [`bluetooth.md`](./bluetooth.md)。
- 解码分层：`transport → profiles → codec → protocols → session`；驱动保持纯函数，
  开发期抓包用 `replay.js` 回放。分层与 fixture 契约见
  [`bluetooth-decode.md`](./bluetooth-decode.md)。

## 不能碰的地方

- `LICENSE`、`licenses/`、`THIRD_PARTY_NOTICES.md` 中的授权记录。
- localStorage 既有 key 与字段语义。
- 统计规则、观察罚时规则（改动前必须确认）。
- cubing.js 失败时的本地兜底路径。
- `data/cuberoot/lsll-one-step/` 的按类拆分结构（会直接影响首屏体积）。

## 常用命令

```powershell
# 本地静态服务（默认 8765，建议用 8903 避免冲突）—— Windows PowerShell 5.1
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903

# Linux / macOS（Node 版，行为对齐 serve.ps1）
node tools/serve.mjs --port 8903

# 纯逻辑测试
node --test tests/*.test.mjs

# 蓝牙协议测试（不出现在测试真机，只验证解码）
node --test tests/hardware-*.test.mjs

# 静态检查（首次先 npm install）
npm run lint

# 未引用检查（只拦文件 / 依赖类；knip:all 看导出技术债）
npm run knip
npm run knip:all

# 重新生成「架构与依赖」数据快照（改完 src 模块后）
node tools/build-arch-map.mjs

# 新增数据 / 大表 / 公式库或疑似重复实现前，先查现有资产（--list 看全部领域）
node tools/find-reuse.mjs 打乱
node tools/find-reuse.mjs 下界 PDB --limit 3

# 对比基础 / 完整角表 / 对称压缩角表（--stats / --probe 3 / --search --runs 5）
node tools/benchmark-333-corner-symmetry.mjs --stats

# 刷新一步 LSLL 全量数据
node tools/fetch-lsll-full.mjs
node tools/fetch-lsll-full.mjs ap am f
```

本地服务是单线程串行 accept，不代表线上并发性能。Windows PowerShell 5.1
没有 `BrotliStream` 时默认使用进程内 gzip；`?enc=br` 才显式测试 Node Brotli
后备。压缩结果按“文件路径 + 修改时间 + 长度 + 编码”缓存到系统临时目录，
原子写入，并在服务退出时删除本次会话缓存。进程被强杀后留下的其他会话目录，
会在下次启动时惰性清理；只删除修改时间早于 24 小时且能成功删除的目录。
非法百分号路径和 `GetFullPath` 失败统一返回 404，不会直接断开连接。

## 术语

| 术语 | 含义 |
| --- | --- |
| WCA | World Cube Association，18 个官方项目（含 FTO） |
| eventId | WCA 事件 id，如 `333`、`pyra`、`sq1` |
| local | 本地打乱引擎 id，与 eventId 基本一致，金字塔为 `pyra` |
| mo3 / aoN | 3 次平均 / N 次去最好最差平均 |
| DNF / +2 | 未完成 / 加 2 秒罚时 |
| AUF | 顶层调整（Adjust U Face） |
| LSLL | Last Slot + Last Layer，最后一组 + 最后一层 |
| ZBLS / ZBLL | 最后一组入槽 / 最后一层公式集 |
| OLL / PLL | 顶层定向 / 顶层排列 |
| COLL / CMLL | 角块顶层定向（CFOP / 桥式变体） |
| F2L | 前两层 |
| PBL | 二阶顶层与底层同时排列 |
| L2C / L2E | 最后两个中心 / 最后两条棱 |
| CO / EO / CP / EP | 角定向 / 棱定向 / 角排列 / 棱排列 |
| CS / CSP | SQ1 形状 / 形状加配色 |
| OBL | SQ1 顶层与底层排列 |

## 4x4 个人计时随机状态

- 正常路径：`provider.js` 在现有打乱 worker 内嵌套 classic worker，
  `three-phase-worker.js` 用 `importScripts` 加载 `vendor/cstimer-scramble/`
  并生成 444wca。首次建表约 1.8–1.9 s，之后单条约 0.2–0.6 s。
- 首把兜底：求解器未就绪时，只让第一把读 200 条内嵌首把池
  （`first-pool-data.js`，base64 约 12.6 KB；二进制分片与 manifest 在
  `data/scramble-pools/444-first/` 作为校验台账保留）。provider `init()`
  只预取该池，不启动建表；计时页首屏后 600 ms 预加载四阶 provider 和池。
- 故障兜底：求解器失败或超时回退 10,000 条离线池，再失败交给 cubing.js。
  10k 池不再出现在正常路径。
- 10k 故障兜底：`puzzles/444/provider.js` 加载 `pool.js`；`pool.js` 只依赖
  `pool-format.js`、`alphabet.js` 和随机源，不导入三阶段求解器或贴纸模型。
- 四阶池包含 10,000 条离线随机状态打乱，拆为 10 个分片；每个分片 1,000 条，
  原始体积约 46 KB。
- 10k 兜底池第一次使用时按全局随机索引只下载命中的分片；默认缓存全部 10 片，
  整池原始字节约 459 KB。缓存保存原始视图与 `Uint32Array` 条目偏移，
  不再把每片 1,000 条 materialize 成 JS 数组。
- 旧 20k 池不传上限（`DEFAULT_CACHE_LIMIT = CHUNK_COUNT`）跑 21,000 题实测：
  命中率 99.9%、分片加载 / 题 0.001、每题传输 44 B、平均 0.010 ms、
  median 0.003 ms、堆 16.9 MB；改前默认 4 片对应 20% / 0.80 / 36,757 B /
  2.38 ms / 65.3 MB。这些是 20k 历史口径，10k 池沿用同一缓存实现。
- 浏览器新默认 50 题发出 19 次分片请求、命中 19 个不同分片；批量 20 题为
  22 ms（改前 175.1 ms），单题 median 6 ms、p95 14.6 ms、max 85.2 ms，
  manifest 请求 1 次，控制台 0 error / 0 warning。旧 LRU=4 的 41 次请求 /
  18 个不同分片 / 逐题 median 10 ms / max 109.8 ms 仅作历史对照；旧判断
  误以为少缓存更省内存，实际反复下载和 `Array.from` 解码产生更多堆垃圾。
- 同一分片并发请求共享缓存 promise，只调用一次 loader；加载或校验失败会删除
  promise，后续请求可再次发起，避免瞬时失败被永久缓存成 rejected。
- 加载分片时校验 manifest 参数、条目数、SHA-256 与动作字母表指纹；必需字段
  矛盾、版本不支持或指纹 / SHA 不匹配时拒绝并走 legacy。可选字段暂时缺失只告警，
  manifest 瞬时失败不永久缓存，最多每 20 次出乱或 60 秒重试。manifest 恢复后，
  不会主动扫描缓存，而是在下次访问该分片时懒触发补验。两个已知盲区：限流窗口
  内加载且此后不再访问的分片不会补验；manifest 缺 `alphabetHash` 时，窗口内
  入缓存的条目会标为 `checkedManifest=true`，之后拿到完整 manifest 也不会重做
  字母表指纹校验。指纹是编译期常量，风险接近 0，记录但不额外扫描。
- 抽样默认无放回，使用一轮 `Uint16Array` Fisher–Yates 洗牌和同步游标；
  同一轮内不重复，跨轮重新洗牌；新轮第一条若等于上一把实际展示的索引，
  会与另一随机位置交换，保持每轮完整排列且避免跨轮直接相邻重复。
  `shuffleSource(bound)` 可注入以复现顺序，`randomIndex` 仅用于带放回模式。
  标准 10k 池顺序数组约占 20 KB。
- 失败索引最多重试 2 次，之后丢弃并累计到 `droppedIndexCount()`；超过池尺寸 5%
  时告警。manifest 尺寸变化会立即清空旧失败队列，永久坏片不会钉死 4x4 provider。
- 分片失败或格式错误时 provider 返回 `DELEGATE_LEGACY`，由 cubing.js 降级。
- 四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。
- `three-phase-solver.js` 仅作为离线池生成 / 基准工具依赖；运行时替换层
  实测约 31.9 KB，含共享 `rng.js`，其中 `pool.js` 本身约 20.6 KB。
- 2026-12-08 以 seed `20261208`、8 workers、task size 100 重新生成 10,000 条：
  总墙钟 1035.4 s、9.66 条/秒、峰值进程 RSS 1,058.9 MB；每个 worker 12–13 个
  task，init 均为 1 次，并行利用率 96.1%。
- Chromium 冷服务为 import 47.7 ms、首次 `next()` 64.0 ms、后续 10.2 ms；
  服务预热并重载页面后为 import 22.9 ms、首次 `next()` 60.4 ms、后续 7.9 ms。
  这些是旧 20k 池历史口径；控制台 0 error / 0 warning。
- 10k 池发布校验：10,000 条唯一、10 片、最大 46,041 B，全部贴纸模型校验
  30.68 s；`bench-444-pool.mjs 1000` 为 median 0.03 ms、p95 0.06 ms、
  heap 15 MB、RSS 59.2 MB。
