# 三阶 HTM 最优：分片加载框架基准（2026-12-13）

对应方案 [`2026-12-13-333-optimal-next-phases.md`](../../specs/2026-12-13-333-optimal-next-phases.md)
的「阶段 B：分片加载框架」。本目录保存基准脚本的实际输出；框架设计与验收口径见
[`../../ai/architecture.md`](../../../ai/architecture.md)「求解器」一节。

## 结论

- 分片清单 `data/333-reference-pdb/shards.json` 只记录现有三个 `.bin` 的 1 MiB
  字节区间与每片 SHA-256，不复制 165.3 MiB 数据；浏览器用 HTTP Range 取片，
  Node 工具按同一偏移读文件。
- 读取器覆盖阶段 B 的契约：同一分片 Promise 去重、并发上限、字节预算 LRU 驱逐、
  长度与 SHA-256 校验、坏片/缺片/超预算返回 `null` 降级、abort/dispose 取消排队请求、
  失败后删除 in-flight 允许重试。
- 预算不足只削弱下界，不改变解长和最优性判定；完整预算时节点数与整表加载逐例一致。

## 实测（20 例，seed `20261213`，500,000 节点/例，深度 10）

样本来自 `tools/lib/benchmark-samples.mjs` 的 10 / 11 / 12 步不可化简打乱，
「最优 ≤ 打乱长度」。

| 加载方式 | 读取量 | 首载 | 常驻 | 证明最优 | 总节点 | 解长 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 仅基础下界 | 0 | — | 0 | 11 / 20 | 3,982,193 | — |
| 整表（三张 `.bin`） | 165.3 MiB | 767 ms | 165.3 MiB | 11 / 20 | 58,442 | 与基础一致 |
| 分片 8 MiB 预算 | 6 片 / 6.0 MiB | 57 ms | 6.0 MiB | 11 / 20 | 3,633,563 | 与整表一致 |
| 分片 32 MiB 预算 | 30 片 / 30.0 MiB | 230 ms | 30.0 MiB | 11 / 20 | 2,176,080 | 与整表一致 |
| 分片完整预算 | 167 片 / 165.3 MiB | 1,139 ms | 165.3 MiB | 11 / 20 | 58,442 | 与整表一致 |

- 完整分片预算与整表加载节点数完全相同（58,442），说明分片读取、校验与图层装配
  没有改变下界。
- 部分预算的覆盖是连续前缀（按分片顺序），不是按查询热度选择；节点数高于整表是
  预期内的「较弱下界」，证明数与解长不变。
- 首载包含本地 HTTP 的 206 往返；1,139 ms 高于整表 767 ms，是多请求调度与逐片
  SHA-256 的开销，不是网络带宽问题。真实浏览器 / 移动端未测，见「未完成」。

桌面 Chromium（OpenCode 内置浏览器，本机 `tools/serve.mjs`）直连实测：

| 项 | 结果 |
| --- | --- |
| 预算 | 8 MiB，corner 表按 1 MiB 分片预载 |
| 分片数 / 请求字节 | 8 片 / 8,388,608 B |
| 预载墙钟 | 74 ms |
| 单片往返（最后一次） | 21 ms |
| 常驻缓存 | 8 MiB（`residentBytes`） |
| 页面 JS 堆 | 约 10.8 MiB used |
| 控制台错误 | 0 |

这是桌面 Chromium + localhost 的 Range 验证，不是移动端结论；移动端内存上限仍需真机测。

## 复现

```bash
node tools/build-333-shard-manifests.mjs --check
node --test tests/solver-sharded-pdb.test.mjs tests/solver-sharded-http.test.mjs
node tools/benchmark-333-shards.mjs --json docs/superpowers/data/2026-12-13-sharded-load/benchmark.json
```

## 未完成

- 尚未做移动端真机测量：桌面 Chromium 已跑通 Range 与 8 MiB 预算，但移动端
  首片往返、缓存命中率、常驻内存上限仍是缺口，不能直接外推。
- 当前搜索是同步 IDA*，分片只能在搜索前按预算预载；节点内异步等待分片
  （「暂缓扩展」）尚未实现。部分预算的覆盖策略是固定前缀，不是按搜索前沿预取。
- 联合表 `cperm-slice` 与对称角表尚未接入分片读取器；本阶段先覆盖 165 MiB 的
  参考三表，验证框架与降级语义。
