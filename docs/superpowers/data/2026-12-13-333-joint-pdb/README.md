# cperm × slice 联合表与 60 例基准（2026-12-13）

回答两个问题：

1. `cperm × slice` 联合投影表能否全量生成并通过可采纳性检查；
2. 把它叠加到基础下界后，60 例固定样本上的节点数与证明完成数变化多少。

数据由 `node tools/build-333-joint-pdbs.mjs` 生成，基准由
`node tools/benchmark-333-joint-pdb.mjs --json <file>` 生成。
完整输出见 `cperm-slice.json` 与 `benchmark-60.json`。

## 表

| 项 | 值 |
| --- | --- |
| 文件 | `data/333-joint-pdb/cperm-slice.bin` |
| 状态数 | 40,320 × 495 = 19,958,400 |
| 编码 | 1 字节/状态，索引 `getCPerm × 495 + getSlice` |
| 体积 | 19.0 MiB |
| 最大距离 | 9 |
| SHA-256 | `d7de2a9e8aa1817b54f625bd63b8b5c22566606aa7c28a60c24b5208bb64b625` |
| 坐标版本 | `cperm-slice-v1` |
| 动作指纹 | `d32161625de4bc440063808f32a4990d65597259d048f0d027d29e2fa855979d` |
| 构建耗时 | 14.7 s |
| 全量检查 | 359,251,200 次转移，超界 0、单步骤降 0（2.5 s） |

## 基准

- seed `20261213`，60 例，打乱长度 10 / 11 / 12 循环，禁止相邻同面。
- 每例最大深度 12、节点上限 2,000,000、无墙钟上限。
- 打乱的逆序本身是一条解，最优解长度必然不超过打乱长度；这批样本不等于
  均匀随机完整状态。

| 方案 | 总节点 | 证明最优 | 完成深度均值 | 墙钟 |
| --- | ---: | ---: | ---: | ---: |
| 基础 | 46,876,507 | 46 / 60 | 10.00 | 14.3 s |
| +联合表 | 29,347,460 | 52 / 60 | 10.23 | 17.0 s |

- 联合表把节点压到 **62.6%**（−37.4%），多证明 6 例；两者都完成时解长逐例一致。
- 基准显式关闭搜索侧转置表，只比较下界层差异。
- 未完成的样例都卡在 12 步，基础与联合表都触发 200 万节点上限。
- 本机 Opt1 的 `.dat` 仍是 Git LFS 指针（Gitee LFS 仅在付费企业版开放，
  GitHub LFS 连接被重置），所以本轮没有「+Opt1」「+Opt1+联合表」两行。
  拉取实体后基准脚本会自动输出完整三行，无需改口径。

## 复现

```bash
node tools/build-333-joint-pdbs.mjs
node tools/benchmark-333-joint-pdb.mjs --json docs/superpowers/data/2026-12-13-333-joint-pdb/benchmark-60.json
node --test tests/solver-joint-pdb.test.mjs tests/solver-lower-bound-exact.test.mjs
```

`--skip-verify` 可跳过建表时的全量可采纳性检查，但报告会标注未检查；
`--out ""` 只出报告、不写数据。
