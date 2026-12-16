# cube48opt H48 Opt1–Opt5（本地生成）

由 [cs0x7f/cubeopt-wasm](https://github.com/cs0x7f/cubeopt-wasm)（MIT）**在本机离线生成**的
剪枝表。解码见 `src/solver/optimal/nativeH48Pdb.js`（当前页面已接 Opt1 / Opt2；
Opt3–Opt5 表可生成，求解器解码 / UI 尚未落地）。许可声明见根目录
`THIRD_PARTY_NOTICES.md`。

| 档位 | 表文件 | 字节 | XOR |
| --- | --- | ---: | --- |
| Opt1 | `opt1/h48prun01.dat` | 30,401,280 | `0x780e1cba` |
| Opt2 | `opt2/h48prun31h2.dat` | 121,605,120 | `0xb3cd3a38` |
| Opt3 | `opt3/h48prun31h3.dat` | 243,210,240 | `0x8185c3b4` |
| Opt4 | `opt4/h48prun31h4.dat` | 486,420,480 | `0xe03723c6` |
| Opt5 | `opt5/h48prun31h5.dat` | 972,840,960 | `0x456aa3c7` |

每档另有 `small-memory.bin`（坐标 LUT）与 `manifest.json`（长度 + SHA-256）。
站内容量预算上限为 **Opt5**；Opt6+ 不进站。

## 原则：表体只在本地建

- **不入库、不用 Git LFS**：`data/333-native-opt/**/*.dat` 已在 `.gitignore`。
- **不依赖镜像首载**：实验机用本机生成或可信机器拷贝；不要把 Opt3–Opt5
  当作默认 CDN / Pages 分发物。
- 仓内只提交 `manifest.json` 与 `small-memory.bin`（以及本 README）。

## 生成本地表

需能访问 GitHub raw，以下载固定提交的 `cube48opt*.mjs/.wasm`：

```bash
# 默认：Opt1 + Opt2（与 npm run data:prepare 一致）
npm run data:prepare

# 容量预算全档 Opt1–Opt5（合计约 1.7 GiB 磁盘；Opt5 建表约数分钟–十余分钟）
npm run data:opt-budget
# 等价：
# node tools/generate-333-native-opt.mjs --variant budget
```

单档：

```bash
node tools/generate-333-native-opt.mjs --variant 5
```

线程数可用 `CUBEOPT_THREADS`（默认 2，上限 4）。生成器会校验表长、XOR 与
`small-memory` 长度，并按 `manifest.json` 写 SHA-256。

也可从其他已生成数据的机器拷贝对应 `h48prun*.dat` 到 `optN/`，再按清单核对
`bytes` / `sha256`。

## 校验与分发

`data:prepare` 优先复用当前文件和跨工作树共享的 `~/.cache/tdtimer/h48`（可用
`TDTIMER_DATA_CACHE` 覆盖）。缺 Opt1/Opt2 时调用生成器，按仓库清单校验后安装。
`npm run data:verify` 校验参考表、联合表和 **Opt1 / Opt2** 的长度及 SHA-256
（Opt3–Opt5 为可选本地档，不挡默认 verify）。`npm run test:full` 先执行校验，
缺少任意必需表会失败。`npm run data:stage` 将本地已具备的表和清单导出至
`.tmp/solver-release/data/` 供独立静态分发。

在 `src/solver/optimal/worker.js` 将 `PDB_MIRROR` 配置成以 `/` 结束的 HTTPS 数据目录即可启用。
托管端需要允许站点跨域读取并支持 HTTP Range。清单始终从站点加载，镜像表体或分片
按本地清单校验，不匹配时回退本站。当前默认空地址，继续使用本站数据。

缺表时 `tests/solver-native-h48.test.mjs` 自动跳过依赖表体的用例；`solver.html`
勾选原生 Opt 时若加载失败，会提示错误并降级到其余可用下界。
