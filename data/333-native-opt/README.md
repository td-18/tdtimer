# cube48opt H48 Opt1 / Opt2（实验用）

由 [cs0x7f/cubeopt-wasm](https://github.com/cs0x7f/cubeopt-wasm)（MIT）离线生成的
剪枝表，供 `solver.html` 最优模式勾选加载。解码见
`src/solver/optimal/nativeH48Pdb.js`。许可声明见根目录 `THIRD_PARTY_NOTICES.md`。

| 档位 | 表文件 | 字节 | XOR |
| --- | --- | ---: | --- |
| Opt1 | `opt1/h48prun01.dat` | 30,401,280 | `0x780e1cba` |
| Opt2 | `opt2/h48prun31h2.dat` | 121,605,120 | `0xb3cd3a38` |

每档另有 `small-memory.bin`（坐标 LUT）与 `manifest.json`（长度 + SHA-256）。

重新生成：

```bash
node tools/generate-333-native-opt.mjs --variant all
```

`.dat` 由 Git LFS 跟踪（Opt2 超过 GitHub 100 MiB 普通 blob 上限）。
