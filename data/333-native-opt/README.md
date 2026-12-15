# cube48opt H48 Opt1 / Opt2（实验用）

由 [cs0x7f/cubeopt-wasm](https://github.com/cs0x7f/cubeopt-wasm)（MIT）离线生成的
剪枝表，供 `solver.html` 最优模式勾选加载。解码见
`src/solver/optimal/nativeH48Pdb.js`。许可声明见根目录 `THIRD_PARTY_NOTICES.md`。

| 档位 | 表文件 | 字节 | XOR |
| --- | --- | ---: | --- |
| Opt1 | `opt1/h48prun01.dat` | 30,401,280 | `0x780e1cba` |
| Opt2 | `opt2/h48prun31h2.dat` | 121,605,120 | `0xb3cd3a38` |

每档另有 `small-memory.bin`（坐标 LUT）与 `manifest.json`（长度 + SHA-256）。

两个 `.dat` 体积大（尤其 Opt2 超过 GitHub 100 MiB 普通 blob 上限），不入库，
也不走 Git LFS。需要实验时二选一：

1. 本地生成（需能访问 GitHub raw 下载固定提交的 `cube48opt*.mjs/.wasm`）：

   ```bash
   npm run data:prepare
   ```

2. 从其他已生成数据的机器拷贝 `opt1/h48prun01.dat` 与 `opt2/h48prun31h2.dat`
   到对应目录，并按 `manifest.json` 的 `bytes` / `sha256` 核对。

`data/333-native-opt/**/*.dat` 已在 `.gitignore` 中，放置后不会被误提交。
缺表时 `tests/solver-native-h48.test.mjs` 自动跳过依赖表体的用例；`solver.html`
勾选原生 Opt 时若加载失败，会提示错误并降级到其余可用下界。

`data:prepare` 优先复用当前文件和跨工作树共享的 `~/.cache/tdtimer/h48`（可用
`TDTIMER_DATA_CACHE` 覆盖）。缺表时调用现有生成器，按仓库清单校验后安装。
`npm run data:verify` 校验参考表、联合表和两个 Opt 档位的长度及 SHA-256。
`npm run test:full` 先执行校验，缺少任意必需表会失败。`npm run data:stage`
将本地已具备的表和清单导出至 `.tmp/solver-release/data/` 供独立静态分发。
在 `src/solver/optimal/worker.js` 将 `PDB_MIRROR` 配置成以 `/` 结束的 HTTPS 数据目录即可启用。
托管端需要允许站点跨域读取并支持 HTTP Range。清单始终从站点加载，镜像表体或分片
按本地清单校验，不匹配时回退本站。当前默认空地址，继续使用本站数据。
