# 硬状态验收：均匀随机 + 参考三表 / Opt1 / Opt2（2026-12-13）

回答：当前已接入的下界层，在 **`randomCube()` 均匀随机合法状态**上能否证明最优；相对基础下界抬到哪一层。

复现：

```bash
node tools/benchmark-333-hard-state.mjs
# 或分阶段（会保留另一阶段已有 JSON，合并进 hard-state.json）
node tools/benchmark-333-hard-state.mjs --bound-only
node tools/benchmark-333-hard-state.mjs --search-only --samples 16 --nodes 20000000
```

## 文件

| 文件 | 内容 |
| --- | --- |
| `bound-stats.json` | 2000 例下界均值 / 直方图 / 相对基础抬升 |
| `node-budget.json` | 16 例搜索（节点预算），含逐例结果 |
| `hard-state.json` | 上述汇总 |

## 口径

- 状态：`randomCube()` + seed PRNG；**不是** 10/11/12 步打乱，也没有「逆序即解」上界。
- 下界种子 `20261216`、搜索种子 `20261214`（与 2026-12-10 硬状态实验对齐，便于对照）。
- 搜索：最大深度 20，单例 2000 万节点，无墙钟上限；解由 cubie 模型复核。
- 方案：`base` / `reference` / `opt1` / `opt2` / `opt2+reference`（组合一律 `max`）。

## 结果摘要

### 下界（2000 例，已完成）

| 方案 | 均值 | 相对基础抬升 | 抬高比例 |
| --- | ---: | ---: | ---: |
| base | 7.20 | — | — |
| 参考三表 | 8.88 | +1.68 | 91.7% |
| Opt1 | 9.61 | +2.41 | 99.0% |
| Opt2 | 10.19 | +2.99 | 99.8% |
| Opt2+参考 | 10.22 | +3.02 | 99.9% |

### 试探搜索（2 例 × 500 万节点）

全部 **0 证最优**；平均完成层：base 11 → 参考 12.5 → Opt1 13 → Opt2 13.5 → Opt2+参考 14。

### 全量 16×2000 万节点

后台续跑中；完成后写入 `node-budget.json` / `hard-state.json`。

### 与目标的关系

用户已拍板（见 `docs/ai/decisions.md`「任意状态最优：目标与设备预算」）：
任意状态可证最优；实验 **20 例全证、单次 ≤10 s**；容量按 **Opt4 ~464 MiB**；
手机要支持；失败报区间。当前 Opt2 硬状态试探距离该 SLA 仍远，下一步是 Opt4 表 + 搜索加速验收。
