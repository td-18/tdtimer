# 三阶 HTM 最优搜索：转置表实验（不启用）

## 目的

回答阶段 E 的第一个搜索侧问题：在 `searchHtmOptimal()` 的 IDA* 里加入转置表，
能否在固定样本上减少节点、且不改变最短解长度。

## 实现口径

- 键为「块状态 + 上一步动作」：搜索的可用动作只由“上一步是否同面 / 对面”决定，
  同一键的子树完全一致。
- 记录内容为“该键在剩余预算 r 内已穷尽且无解”。再次到达同一键且剩余预算
  `≤ r` 时直接剪枝；预算更大时继续搜索，因此不会跳过更短的解。
- 只登记真正穷尽过的节点（含被可采纳下界剪掉的节点），中止时不登记。
- 表为固定容量开放寻址：两个 32 位哈希存全量特征、4 槽探测、`Uint8` 存剩余预算；
  默认按节点预算取 2× 槽位，上限 1,048,576 槽（9 MiB）。
- 开关 `transpositionTableEntries`：数字指定槽位，`false` 关闭；默认开启。

实现与接入随后整体回滚，仓库不保留这份代码。本目录只保留测量事实。

## 复现

```powershell
# 当前实现（含转置表） vs 提交 b737d6d（无转置表）
node tools/benchmark-333-search.mjs git:b737d6d
```

固定口径：seed `20261212`、60 例（10 / 11 / 12 步随机路径）、最大深度 12、
每例 200 万节点、无墙钟上限、3 轮轮换执行顺序。下界为
`cornerThreePositionEoPdb` + 基础表，`git:` 基线同样是该下界。

## 结果

| 指标 | 基线 `b737d6d` | 含转置表 | 变化 |
| --- | ---: | ---: | ---: |
| 每轮节点数 | 45,701,739 | 45,584,934 | −0.26% |
| 每轮完成最优性证明 | 45 / 60 | 45 / 60 | 不变 |
| 每轮墙钟中位数 | 30.18 s | 58.82 s | ×1.95 |
| 每轮转置命中 | 0 | 231,435 | — |

- 三轮节点数与完成数逐轮完全一致；60 例解长逐例一致，基准脚本内已有断言。
- 命中多但收益小：被剪掉的多是叶子附近、本来只有 1 个节点的分支。
- 墙钟接近翻倍：每个节点多了 40 次哈希混合与一次表读写；表按节点预算分配，
  本例为 2,097,152 槽（18 MiB），180 次搜索反复分配也增加 GC 压力。

## 结论

按“性能优化无显著收益即回滚”的约定，转置表不进入搜索热路径：
节点收益 0.26% 不抵 1.95 倍墙钟与额外内存。阶段 E 的“对称归一化”同样不接入，
因为现有压缩角表实验已证明它只省内存、不减节点，且尚无坐标变换与动作映射的
保距离证明。

原始数据见 [`benchmark.json`](./benchmark.json)（包含每轮汇总与 360 行逐例结果）。

## 边界

- 样本是 10–12 步随机路径，不是均匀随机完整状态，结论不能外推到 17–20 步硬状态。
- 本实验不涉及上界窗口（`worker.js` 的 U−1 搜索窗），只比较搜索核心本身。

## 改动与回滚记录

供并行 agent 核对：本任务只提交文档，当前 `HEAD` 不含下列代码。

改动过、随后整体回滚的文件：

- 新增 `src/solver/optimal/transpositionTable.js`：固定容量开放寻址表
  （两个 `Uint32` 键 + `Uint8` 剩余预算）、`hashCubeState()`、
  `resolveTranspositionEntries()`、`createTranspositionTable()`。
- 修改 `src/solver/optimal/search.js`：
  - 引入上述模块，按 `transpositionTableEntries`（数字 / `false`）建表；
  - `result()` 增加 `transpositionHits`、`transpositionEntries` 两个字段；
  - `visit()` 在节点入口查表，在下界剪枝、深度用尽、子节点全部穷尽后登记；
    其余搜索顺序、下界调用与解复核逻辑不变。
- 回滚方式：`git checkout -- src/solver/optimal/search.js` 并删除新模块。
  回滚后 `git diff HEAD -- src/solver/optimal` 为空。

没有触碰并行 agent 的文件：`worker.js`、`solver.html`、`searchBudget.js`、
`upperBound.js`、`data/arch-map.js`、`module-allowlist.json` 等均未暂存或修改。
阶段 E 的状态说明写在
`docs/superpowers/specs/2026-12-13-333-optimal-next-phases.md`，只改阶段 E 相关行。
