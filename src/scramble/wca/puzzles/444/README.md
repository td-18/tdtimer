# 4x4 个人计时随机状态打乱

> 四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。

## 运行时

| 文件 | 内容 |
|---|---|
| `provider.js` | 三子阶段求解器 + 200 条首把兜底 + 20k 故障兜底 |
| `three-phase-worker.js` | classic worker：加载 vendor、建表、生成 444wca |
| `three-phase-client.js` | provider 侧 worker 封装：启动、超时、失败收口 |
| `first-pool.js` | 200 条首把兜底池客户端，单分片 |
| `pool.js` | 按全局索引加载 20k 分片，校验 manifest、SHA-256 与字母表指纹 |
| `pool-format.js` | TD44 v1 二进制分片编解码和严格校验 |
| `alphabet.js` | 36 个动作的唯一字母表和 FNV-1a 指纹 |
| `model.js` | 36 个外层/宽层动作与贴纸置换表；向后兼容地重导出 `MOVE_NAMES` |
| `verify.js` | 不依赖离线求解器的独立贴纸模型校验 |
| `three-phase-solver.js` | 仅用于离线生成 10k 池 / 基准，不被 provider、pool 或页面导入 |

## 运行时路径

- 正常出乱：`provider.js` 通过 `three-phase-client.js` 在现有打乱 worker 内
  嵌套一个 classic worker；`three-phase-worker.js` 用 `importScripts` 加载
  `vendor/cstimer-scramble/`，首次建表约 1.8–1.9 s，随后每把约 0.2–0.6 s。
- 首把兜底：200 条首把池以 base64 内嵌在 `first-pool-data.js`，运行时不再
  发 manifest / 分片请求；`data/scramble-pools/444-first/` 的二进制分片和
  manifest 作为校验台账保留。provider `init()` 只预取首把池，不启动建表。
- 预加载：计时页首屏后 600 ms 预加载四阶 provider 模块和首把池，不启动
  三阶段建表，也不会为没玩四阶的用户常驻求解器内存。
- 故障兜底：求解器失败或超时后，回退到 10,000 条离线池；再失败交给
  cubing.js。20k 池不再出现在正常路径，只作为故障兜底保留。
- 200 条首把池由三阶段求解器离线生成并逐条独立校验，只覆盖首次冷启动，
  不参与后续出乱。

标准池为 10,000 条随机状态打乱，拆成 10 个二进制分片，每片 1,000 条。
运行时每把最多请求一个分片，默认缓存全部 10 片。整池原始字节约 459 KB，
驻留成本远低于反复 `Array.from` 解码产生的垃圾。旧 20,000 条池的 21,000 题
缓存口径保留在决策记录中；当前 10,000 条池的实测见下方“实测性能”。

`pool.js` 的 `poolSize`、`chunkSize`、`chunkCount` 可由 options 注入，
也可从同目录 `manifest.json` 读取；无 manifest 时默认仍为
`10000 / 1000 / 10`。旧 version=1 manifest 缺少 `alphabetHash`、
`seed`、`generatorVersion` 时只在每个池实例中告警一次并按未验证继续，
不需要重跑满池。历史池曾缺少这些元数据；2026-12-08 用三阶段生成器带
seed `20261208` 重新生成 10k 池后，当前 manifest 的 `seed=20261208`、
`generatorVersion=tdtimer-444-three-phase-v1`、`nodeVersion=v26.13.1`
三字段齐全，`generatedAt=2026-12-08T11:57:35.993Z`，并带
`alphabetHash="e31003fd"`。运行时因此不会走“缺可选元数据”的告警分支。

manifest 的 version、必需字段矛盾、SHA-256 或 `alphabetHash` 不匹配属于
永久错误，必须拒绝该分片并由 provider 最终走 `DELEGATE_LEGACY`。
fetch / JSON 解析失败以及可选字段暂时缺失属于临时错误：结果不永久缓存，
之后最多每 20 次出乱或 60 秒重试一次，避免一次网络抖动永久关闭校验。
环境不支持 `crypto.subtle` 时跳过 SHA 并告警。

缓存条目同时记录“是否已验证”。manifest 不可用期间已经缓存的分片，只会在
下次访问该分片时懒触发一次 SHA-256 / 字母表指纹补验，不主动扫描；补验失败
会抛错并由 provider 转换为 `DELEGATE_LEGACY`。已知盲区：限流窗口内加载且
此后不再被访问的分片不会补验；manifest 缺 `alphabetHash` 时，窗口内入缓存的
条目会被标为 `checkedManifest=true`，之后拿到完整 manifest 也不会重做字母表
指纹校验。指纹是编译期常量，风险接近 0，记录但不额外扫描。
缓存保存完整分片的原始字节视图和 `Uint32Array` 条目偏移，不把 1,000 条
分片一次性 materialize 成 JS 数组；读取某条时只解码该条动作名。并发请求同一
分片共享同一个 promise，loader 只调用一次；加载或校验失败会删除该 promise，
后续请求可以重新加载。

## 抽样语义

`withoutReplacement` 默认开启，并与分片加载并发安全配合：每次 `next()`
先等待 manifest 确定池尺寸，再同步推进 Fisher–Yates 洗牌游标，因此并发调用
不会拿到同一全局索引，也不会因已用比例升高而随机重抽失败。洗牌顺序使用
`Uint16Array` 保存一轮 `0..poolSize-1`；标准 10,000 条池约占 20 KB。
一轮用完后重新洗牌进入下一轮，同一轮内绝不重复，不同轮之间索引可再次出现。
如果新轮第一条与上一把实际展示的索引相同，会与序列中另一个随机位置交换；
因此跨轮边界不会直接重复，同时每轮仍是完整排列。

关闭该选项时退化为带放回抽样，只最多重抽 3 次避免与上一把相同；
3 次仍冲突就接受结果，不抛错。

`options.randomIndex` 只影响带放回模式。无放回模式使用
`options.shuffleSource(bound)` 注入洗牌随机源；未注入时使用共享 `randomInt`。
分片加载失败的索引最多重试 2 次，之后永久丢弃；`droppedIndexCount()` 暴露累计数，
超过当前池尺寸 5% 时只告警一次“池存在持续损坏的分片”。manifest 恢复且池尺寸
变化时会立即清空旧失败队列，避免默认 10,000 池的索引污染较小池。

## 必须一起提交的文件清单

以下文件共同构成发布链路。提交时不能只带源码而漏掉数据、测试或工具：

- 源码：`src/scramble/wca/puzzles/444/alphabet.js`、
  `pool.js`、`pool-format.js`。
- 工具：`tools/generate-444-pool.mjs`、
  `tools/generate-444-pool-worker.mjs`、`tools/verify-444-pool.mjs`、
  `tools/bench-444-pool.mjs`；本地服务还应提交 `tools/serve-brotli.mjs`
  以支持旧 Windows PowerShell 的 brotli 后备。
- 测试：`tests/wca-444-pool.test.mjs`、
  `tests/wca-444-alphabet.test.mjs`、
  `tests/wca-444-pool-format.test.mjs`、
  `tests/wca-444-pool-generator.test.mjs`、
  `tests/wca-444-pool-real.test.mjs`、`tests/wca-444-serve.test.mjs`。
- 数据：`data/scramble-pools/444/manifest.json` 与
  `data/scramble-pools/444/000.bin` 至 `009.bin`。

`tests/wca-444-pool-real.test.mjs` 是发布校验，会读取全部真实分片、解码
10,000 条并核对 SHA-256 与全局唯一性，约需 30 秒。缺文件时会直接提示
“池未提交或文件缺失”，不会尝试生成或覆盖数据。

## 生成

```powershell
# 200 条首把兜底池（默认 seed 20261208）
npm run pool:generate-first
node tools/generate-444-first-pool.mjs --count 200 --seed 20261208

# 10,000 条完整池（默认参数即可）
npm run pool:generate -- --seed 20261208
node tools/generate-444-pool.mjs `
  --pool-size 200 --chunk-size 100 --task-size 50 --workers 2 `
  --seed 12345 --output C:\Users\Administrator\Downloads\cbr-src\pooltest\a
```

`--task-size` 默认 100，`--chunk-size` 仍限制在 1..1000。默认 worker 数为
`min(8, availableParallelism())`，再按任务数收口为
`min(请求 workers, taskCount)`；可用 `--workers` 覆盖。每个 worker 启动时只调用
一次 `initFourByFourSolver()`，随后按静态任务映射生成 entry 批次，全部完成后由
父进程组装、去重、补齐、编码、写盘和计算 SHA-256。

worker 先替换 `Math.random` 与 `crypto.getRandomValues`，再加载三阶段
vendor；按 `seed + workerIndex * 1000` 派生独立 mulberry32 随机源。父进程按 `taskId % workers` 静态分配任务；taskId 按分片、
再按 entry offset 排序，所以任务归属只取决于参数，不取决于线程完成顺序。
跨任务重复按分片原文位置由固定 worker 补生成，不会因一条重复丢掉整轮任务。

`--seed` 必须是 uint32 范围的整数（`0..4294967295`），入口不会再接受负数或
超过 2³² 的值。同一 seed 与同参数保证同产物；不同 seed 应当产生不同产物。
`--task-timeout` 默认 300 秒，`0` 可显式关闭；单任务超时会 reject 并终止该 worker。
worker 逐个构造，若第 N 个构造同步失败，已经创建的 worker 会全部终止。

可复现的前提是以下条件全部相同：`seed + workers + pool-size + chunk-size +
task-size + Node 版本 + alphabetHash`。改变 `workers` 会改变 task 到 worker
及 worker 种子的映射，因此 `.bin` 产物会改变；只比较 manifest 的
`generatedAt` 没有意义。

manifest 为新池记录 `alphabetHash`、`generatorVersion`、`nodeVersion`、
`seed`、`workers`、`taskSize`、`moveCount` 和每片 SHA-256。JSON 使用紧凑编码，
避免额外体积。

分片格式保持 version=1 不变：

```text
4 bytes  "TD44"
1 byte   version = 1
1 byte   chunk index
2 bytes  entry count，little-endian
entries:
  1 byte move count
  move count bytes，每字节 0..35
```

## 校验与基准

```powershell
npm run pool:verify
npm run pool:verify -- --sample 500
npm run pool:verify -- --require-standard
npm run pool:bench
npm run test:444
```

`pool:verify` 默认对每条先跑 `validateScramble("444", alg)`，再跑
`verifyScramble(alg)` 独立贴纸模型。`--sample N` 做均匀分桶快检；
只有 `--require-standard` 才要求 10,000 条 / 10 片 / 每片 1,000 条。
旧 manifest 缺 `seed` 或 `generatorVersion` 只告警。

## 实测性能

以下为 Node 26.13.1、本机 12 个逻辑处理器上的实测值：

| 项目 | 实测 |
|---|---|
| `node tools/bench-444-pool.mjs 1000` | cachedChunks 10，median 0.03 ms，p95 0.06 ms，max 36.97 ms，1000/1000 校验，heap 15 MB，RSS 59.2 MB |
| 10,000 条池生成（8 workers / task 100 / seed 20261208） | 1035.4 s（17 分 15 秒），9.66 条/秒，峰值 RSS 1058.9 MB |
| 满池发布校验 | 10,000 条唯一，10 片，最大 46,041 B，30.68 s |
| 池数据体积 | 10 片合计 459,516 B，manifest 2,682 B |
| 浏览器 HTTP 冷服务首请求（旧 20k 池历史） | `import pool.js` 47.7 ms；首次 `next()` 64.0 ms |
| 冷服务后续 `next()`（旧口径） | 10.2 ms |
| 服务预热、页面重载后首请求（旧口径） | import 22.9 ms；首次 `next()` 60.4 ms |
| 热服务后续 `next()`（旧口径） | 7.9 ms |
| `hp.js` HTTP gzip | 首次 85.7 ms → 209,177 B；缓存命中 11.6 ms |
| `hp.js?enc=br` 显式后备 | 1,466.7 ms |
| 三子阶段初始化（含首条） | 1814–1931 ms；建表后堆 +45 MB、RSS +82 MB |
| 三子阶段后续单条 | median 186–202 ms，p95 522–631 ms |
| 200 条首把池 | 9,185 B（1 个分片）+ 12,566 B 内嵌数据模块 |
| 浏览器本地：预加载完成后切四阶首把 | 约 155–252 ms，来源为首把池 |
| 浏览器本地：预加载未完成时首把 | 约 1.5 s，主要是 provider 模块加载 |
| 浏览器本地：首次生成后建表 | 约 1,952–2,020 ms（后台完成，不阻塞首把） |
| 浏览器本地：后续单把 | warmup 0.7–1.3 ms；再下一条约 219 ms |
| 独立 `verifyScramble()` | 中位数 2.7 ms/条 |
| 平均打乱长度 | 45.4 步（三阶段 10 条样本） |
| 运行时替换层 | 31.9 KB（含共享 `rng.js`；`pool.js` 本身 20.6 KB） |

满池生成使用 8 workers / 100 tasks，每个 worker 12–13 个 task、只初始化 1 次，
生成阶段并行利用率 96.1%；10 片父进程组装各约 4–56 ms。worker 累计 busy
7958.3 s，折合约 796 ms/条；比 Node 单进程热调用 0.2 s 高，主要是 8 个 CPU
密集 worker 同时求解时的竞争与 SMT 调度。

旧 20k 池的缓存探针（21,000 题、堆 16.9 MB、平均 0.010 ms）保留为历史口径；
当前 10k 池沿用同一套零拷贝缓存实现，默认缓存全部 10 片。显式传 20 的旧探针
17.2 MB / 0.013 ms 以及浏览器 LRU=4 的请求数对比也只作历史对照。

冷服务口径是进程刚启动、Chromium 尚未请求过该模块；热服务口径是服务压缩缓存已热、
浏览器页面重载后重新 import。首次 `next()` 仍会拉取 no-store manifest 和命中分片，
因此不能把“同一池实例后续命中”的 8–10 ms 当作首次网络耗时。

原先评估过每步 6-bit 位打包，但实际 gzip 后体积反而增加 10.5%，
因此不采用；继续保留每步 1 字节和现有 TD44 v1 格式。

## 测试

```powershell
npm run test:444
node --test tests/wca-444-pool-real.test.mjs
```

`test:444` 覆盖模型、块、中心、校验、池格式、池加载、生成器小池、
200 条首把池数据和 provider 混合路径；真实池测试单独明确文件名，便于把
发布校验和快速逻辑测试区分开。三阶段 worker 本身依赖浏览器 Worker 与
`importScripts`，由本地服务浏览器实测覆盖，不放进 Node 测试。

## 许可

`vendor/cstimer-scramble/` 是 csTimer（GPLv3）的三子阶段求解器原始文件，
运行时由 classic worker 加载，开发期由 Node 适配层生成 10k 池。
第三方来源与许可记录见根目录 `THIRD_PARTY_NOTICES.md`。
