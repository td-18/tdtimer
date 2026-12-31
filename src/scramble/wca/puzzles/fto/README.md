# FTO 本地打乱 provider

- 状态模型：6 角、12 棱、24 中心（两组各 12，对应 csTimer 的 `uf` / `rl`）。
- 动作：8 面 × 顺/逆 120°，共 16 个；面序 `U F BR BL D B R L`。
- 记号解析 / 状态应用 / 记法校验另支持 cubing.js 口径的切片 `2X`（如 `2U`）与小写宽层
  `x`（如 `u`、`bl`）；宽层 = 面转 + 切片且同向 120°（`u = U 2U`、`2U = u U'`）。
- 随机状态仍由三阶段面转求解器给出；输出前把 3 个面转改写成等价的宽层 + 切片
  （`U` → `u 2U'`，`U'` → `u' 2U`），状态与改写前相同。
- 生成流程：随机合法状态（角/棱偶置换、角朝向和为偶数、中心各 3 枚同色）→
  三阶段启发式求解（移植自 csTimer `fto` 求解器）→ 逆序输出打乱。
- 4b3：打乱至少 4 步；求解器收尾与逆序列复算在 provider 内校验。
- 算法标识：`three-phase-heuristic-random-state`；不是最优求解，也不声称全局步数上下界。
- 表在首次 `init` / `generate` 时懒建并复用；首次初始化约 1–2 秒，后续单条约 0.4–4 秒。
- 来源：`solver.js` / `mathlib.js` 移植自 csTimer 的
  `src/js/solver/ftocta.js` 与 `lib/mathlib.js`（GPLv3），仅做 ESM 包装与最小裁剪。
