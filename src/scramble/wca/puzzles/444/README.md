# 4x4 本地随机状态求解器（M3）

## 文件

| 文件 | 内容 |
|---|---|
| `solver.js` | 离线打包的 4x4 随机状态求解器 |
| `provider.js` | 初始化缓存、进度、随机状态输出 |
| `model.js` | 小型化求解器的贴纸模型：36 个动作、置换表、4x4 -> 3x3 降级检查 |
| `pieces.js` | 小型化求解器的块模型：8 角块 / 24 棱翼 / 24 中心块，动作表与贴纸互转 |
| `random.js` | 合法 4x4 随机状态：角块/棱翼朝向和、中心块颜色数量 |
| `centers.js` | 小型化中心块求解：4-组合坐标 + 每种颜色 BFS 距离 + 加权 A* |
| `verify.js` | 独立贴纸模型：记法、转动、块集合校验（不依赖 solver.js） |

## 行为

- 首次请求在 worker 内构建中心/棱块剪枝表，约 1.5–2 s；
- 初始化 progress：`{ phase: "init", stage, percent }`；
- 求解 progress：`{ phase: "solve", current, total }`；
- 表在 worker 内缓存，后续生成约 150–250 ms；
- 输出 40–50 步的随机状态打乱；
- 4BLD 的 `randomOrientation` 仍返回 `DELEGATE_LEGACY`。

## 小型化进度

- 已完成 `model.js`（约 9.5 KB）：36 个动作的置换表、`to333Facelets()` 降级检查；
- 已完成 `pieces.js`（约 15.1 KB）：8 角块 / 24 棱翼 / 24 中心块的坐标、动作和贴纸互转；
- 已完成 `random.js`（约 2.0 KB）：合法随机状态生成；
- 已完成 `centers.js`（约 9.2 KB）：中心块求解；
- 当前 provider 仍使用 `solver.js`，运行时体积暂未变化；
- 下一步：棱翼配对，再接入 provider。

中心块求解实测（Node，100 个随机状态）：

- 全部求解成功；
- 平均约 224 ms，最大约 887 ms；
- 平均约 41 步，平均约 2700 个搜索节点。

## 验证与基准

```powershell
node --test tests/wca-444-verify.test.mjs
node tools/bench-444.mjs 20
```

`verify.js` 只使用自己的贴纸级 4x4 模型，检查：

- 记法是否合法、是否至少 2 步；
- 打乱后的状态是否满足颜色数量、角块三色组合、棱翼双色组合；
- 打乱的逆是否回到复原态；
- 宽层动作是否确实包含内层。

`bench-444.mjs` 输出 `solver.js` 体积、首次初始化、生成耗时分布和独立校验结果，
作为后续自研求解器的对照基线。

当前验证层不检查角块朝向和奇偶约束；如果后续自研直接生成随机状态而不是
从动作串反推，需要再补这两项。

## 来源与许可

`solver.js` 是以下 csTimer（GPLv3）文件的离线拼接版本，只加了模块化
shim、进度回调和导出：

- `isaac.js`
- `min2phase.js`
- `mathlib.js`
- `scramble_333_edit.js`
- `scramble_444.js`

M5 许可审计时需要确认整体分发许可，或替换为 clean-room 实现。
