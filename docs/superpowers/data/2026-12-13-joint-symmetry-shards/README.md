# 联合表 / 对称角表分片基准（2026-12-13）

## 目的

补齐阶段 B 的“联合表与对称角表尚未接分片”：确认两表接入同一套 Range / 预算 /
校验 / 降级契约后，完整预算与整表逐例一致，预算不足时只退回较弱下界，
不产生错误剪枝。

## 方法

- 脚本：`tools/benchmark-333-joint-symmetry-shards.mjs`。
- 传输：Node 进程 + 本地 `tools/serve.mjs` 的 HTTP Range，单片 1 MiB，语义与浏览器
  `fetch` 一致；**不是真机浏览器测量**。
- 样本：300 个均匀随机状态，seed `20261270`。
- 对照：整表读取 `cperm-slice.bin` 与 `corner.{bitset,distances}.bin` 的查询结果。
- 预算：4 / 8 / 19 / full MiB。对称角表按文件字节占比把预算分给位图与距离文件，
  因此低预算下可能出现距离片 0 片、覆盖率为 0 的退化档。

## 结果

联合表 `cperm × slice`（整表 19.0 MiB / 20 片）：

| 预算 | 片数 | 预载 | 常驻 | 覆盖 | 均值 | 错值 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 MiB | 4 | 47 ms | 4.0 MiB | 59/300 | 6.7288 | 0 |
| 8 MiB | 8 | 79 ms | 8.0 MiB | 120/300 | 6.7333 | 0 |
| 19 MiB | 19 | 188 ms | 19.0 MiB | 299/300 | 6.7625 | 0 |
| full | 20 | 169 ms | 19.0 MiB | 300/300 | 6.7600 | 0 |

对称压缩角表（整表 13.1 MiB / 14 片 + rank 前缀 1.31 MiB）：

| 预算 | 片数 | 预载 | 常驻 | 覆盖 | 均值 | 错值 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 MiB | 3 | 130 ms | 3.0 MiB | 0/300 | - | 0 |
| 8 MiB | 7 | 144 ms | 7.0 MiB | 113/300 | 8.7257 | 0 |
| 19 MiB | 14 | 193 ms | 13.1 MiB | 300/300 | 8.7733 | 0 |
| full | 14 | 445 ms | 13.1 MiB | 300/300 | 8.7733 | 0 |

“覆盖”是查询时所需分片已加载的样本数；未覆盖状态一律返回 `null`，
由 `layeredBound` 退回较弱下界，因此“错值”必须为 0。

## 结论

- 两表完整预算与整表查询逐例一致；缺片 / 超预算只降低下界强度，不改变可采纳性。
- 联合表 19 MiB 已进入 `solver.html` 实验路径，按分片取用；Range 不可用时回退整表。
- 对称角表默认仍整表加载（13.1 MiB 可接受）；分片路径留给基准与低内存设备。
- 未做：同步 IDA* 的节点内异步等待、按搜索前沿预取、移动端真机内存与首片往返。

## 复现

```bash
node tools/build-333-symmetry-shards.mjs --check
node tools/build-333-shard-manifests.mjs --data-dir data/333-joint-pdb --kind joint-pdb-ranges --check
node tools/benchmark-333-joint-symmetry-shards.mjs --samples 300 --budgets 4,8,19,full
```

原始数据：[`benchmark.json`](./benchmark.json)。
