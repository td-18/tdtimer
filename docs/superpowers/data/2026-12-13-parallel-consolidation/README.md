# 三阶 HTM 最优：三线并行改动统合与统计（2026-12-13）

按 [`2026-12-13-333-optimal-next-phases.md`](../../specs/2026-12-13-333-optimal-next-phases.md)
的「依赖与并行」一节，阶段 A（联合表）、阶段 C（上界与预算）、阶段 E（搜索侧转置表）
三条并行线的改动已全部进入 `main`。本文做一次统合核对：确认共享文件没有互相覆盖，
按方案口径汇总结果，并记录验证命令与已知缺口。

## 结论

- 三条线均已落地：A、C 有代码与基准，E 按“无显著收益即回滚”的约定只保留文档与数据。
- 共享文件（`data/arch-map.js`、`docs/ai/module-allowlist.json`、`knip.json`、
  `docs/ai/architecture.md`、方案文档）合并后一致；重跑 `npm run arch:map` 无差异。
- 目标测试 24 例全过；`npm run lint`、`npm run knip` 通过。
- 全量 `npm test` 425 例中 417 过、8 跳过（Opt1 / Opt2 表未入库），0 失败。
  表数据的获取方式见 `data/333-native-opt/README.md`。

## 提交清单

`gitee/main..main` 共 6 个提交：

| 提交 | 归属 | 说明 |
| --- | --- | --- |
| `b737d6d` | 方案 | 新增下一阶段方案 |
| `6c2f5a3` | E | 转置表实验数据与“无收益”结论 |
| `89d33c5` | A | `cperm × slice` 联合表入库与 60 例基准 |
| `d4c95e1` | E | 方案文档标注阶段 E 状态 |
| `f4c02b6` | C | 上界多策略与预算预测 |
| `fbb8b64` | E | 补记搜索侧改动的文件级回滚记录 |

代码改动合计 **+1399 / −64 行、13 个文件**（`src` / `tests` / `tools` / `solver.html`）；
文档与基准数据另计 +13517 / −19 行（含 `data/arch-map.js` 与三份 benchmark JSON）。

## 阶段 A：联合表入库

| 项 | 结果 |
| --- | --- |
| 数据 | `data/333-joint-pdb/cperm-slice.bin`，19,958,400 状态 = 40,320 × 495 |
| 体积 / 最大距离 | 19.0 MiB / 9 |
| 建表 | 全量 BFS 14.7 s |
| 可采纳性检查 | 359,251,200 次转移，超界 0、单步骤降 0（2.5 s） |
| SHA-256 | `d7de2a9e…bb64b625` |

60 例（seed `20261213`，每例 200 万节点 / 深度 12，关闭搜索侧转置表）：

| 方案 | 总节点 | 证明最优 | 完成深度均值 | 墙钟 |
| --- | ---: | ---: | ---: | ---: |
| 基础 | 46,876,507 | 46 / 60 | 10.00 | 14.3 s |
| + 联合表 | 29,347,460 | 52 / 60 | 10.23 | 17.0 s |

节点 −37.4%，多证明 6 例，共同完成的解长逐例一致。

验收缺口：方案要求「基础 / +Opt1 / +Opt1+联合表」三行；本机未放置 Opt1 表，
本轮只落了前两行。按 `data/333-native-opt/README.md` 放表后，脚本会自动输出第三行。

## 阶段 C：上界与预算策略

浅层 60 例（200 万节点 / 例）：

| 方案 | 证明最优 | 未完成样本完成层 | 总节点 | 墙钟 | 平均上界 |
| --- | ---: | ---: | ---: | ---: | ---: |
| base | 46 / 60 | 10.21 | 42,510,842 | 9.61 s | 16.1 |
| greedy | 46 / 60 | 10.21 | 42,256,438 | 9.54 s | 15.0 |
| full（新默认） | 46 / 60 | 10.21 | 35,620,509 | 7.91 s | 15.0 |

硬样本 16 例（18 步，300 万节点 / 例）：

| 方案 | 证明最优 | 完成层 | 总节点 | 墙钟 | 平均上界 |
| --- | ---: | ---: | ---: | ---: | ---: |
| base | 0 / 16 | 10.88 | 48,000,000 | 11.36 s | 20.5 |
| greedy | 0 / 16 | 10.88 | 48,000,000 | 11.30 s | 20.5 |
| full（新默认） | 0 / 16 | 10.88 | 31,854,972 | 7.38 s | 20.5 |

- 浅层 `full` 相对 `base`：节点 −16.2%、墙钟 −17.7%，证明数与完成层不变；
  5 例触发预算预测提前停止。
- 硬样本 `full`：节点 −33.6%、墙钟约 −35%，完成层不变，16 例中 14 例提前停止。
- 方案验收的「平均墙钟下降、证明数不下降、预算/上限/取消都不冒充最优」均满足。

## 阶段 E：搜索侧转置表（未启用）

- 固定样本 60 例、200 万节点 / 例、3 轮：每轮节点 45,701,739 → 45,584,934（−0.26%），
  完成 45 / 60 不变，墙钟中位 30.18 s → 58.82 s（×1.95），解长逐例一致。
- 命中多但收益小，墙钟近翻倍，按约定整体回滚；仓库不保留转置表代码
  （`git ls-files` 与 `search.js` 中均无 `transposition` 实现，只剩实验文档与数据）。
- 对称归一化仍缺保距离证明，不进入热路径。

## 交叉验证

| 检查 | 结果 |
| --- | --- |
| `node --test tests/solver-joint-pdb.test.mjs tests/solver-lower-bound-exact.test.mjs tests/solver-optimal-upper-bound.test.mjs` | 24 例全过（含 621,649 状态五类下界核对） |
| `npm run lint` | 通过 |
| `npm run knip` | 通过，无未引用文件 / 依赖 |
| `npm run arch:map` | 重跑后 `data/arch-map.js` 无差异 |
| `npm test` | 425 例，417 过 / 8 跳过（Opt1 / Opt2 表不入库）/ 0 失败 |
| 共享文件合并 | `knip.json` 同时登记 A、C 新增的 3 个工具；`module-allowlist.json` 与 `tools/build-arch-map.mjs` 的入口守卫一致 |

## 未完成与待确认

- 阶段 B（分片加载）未开始，依赖 A 的分片格式定稿；`cperm-slice.bin` 目前整文件入 Git。
- 阶段 D（六棱表轴对称分组测量）未开始，只影响是否重生成 `data/333-reference-pdb/`。
- Opt1 / Opt2 的 `.dat` 不入库，需按 `data/333-native-opt/README.md` 获取后才能补齐
  A 的三行基准和 8 个原生表用例。
- `main` 领先 `gitee/main` 6 个提交，尚未推送。

## 复现

```bash
node --test tests/solver-joint-pdb.test.mjs tests/solver-lower-bound-exact.test.mjs tests/solver-optimal-upper-bound.test.mjs
node tools/benchmark-333-joint-pdb.mjs --json docs/superpowers/data/2026-12-13-333-joint-pdb/benchmark-60.json
node tools/benchmark-333-upper-bound.mjs --samples 60 --hard 16 --node-limit 2000000 --hard-node-limit 3000000 --json docs/superpowers/data/2026-12-13-upper-bound-budget/benchmark.json
node tools/benchmark-333-search.mjs git:b737d6d
```

## 后续（2026-12-13）

- 阶段 B 分片加载框架已落地：`shardedTable.js` / `referencePdbShards.js`、
  `data/333-reference-pdb/shards.json`、`tools/build-333-shard-manifests.mjs` 与
  `tools/benchmark-333-shards.mjs`。完整分片预算与整表节点数一致（58,442），
  部分预算只增加节点、不改变证明数与解长。详见
  [`2026-12-13-sharded-load/README.md`](../2026-12-13-sharded-load/README.md)。
