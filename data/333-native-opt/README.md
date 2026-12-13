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
   node tools/generate-333-native-opt.mjs --variant all
   ```

2. 从其他已生成数据的机器拷贝 `opt1/h48prun01.dat` 与 `opt2/h48prun31h2.dat`
   到对应目录，并按 `manifest.json` 的 `bytes` / `sha256` 核对。

`data/333-native-opt/**/*.dat` 已在 `.gitignore` 中，放置后不会被误提交。
缺表时 `tests/solver-native-h48.test.mjs` 自动跳过依赖表体的用例；`solver.html`
勾选原生 Opt 时若加载失败，会提示错误并降级到其余可用下界。
