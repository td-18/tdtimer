# 设计令牌

`tokens.css` 的 `:root` 是唯一事实来源；本表只做展示与说明，
由 `tests/tokens-drift.test.mjs` 双向校验。页面必须在 `styles.css` 之前引入
`tokens.css`，`solver.html` 这类不加载全站样式的独立页也要单独引入。

| Token | 值 | 用途 |
| --- | --- | --- |
| `--color-ink` | `#0f2341` | 正文、标题、品牌深蓝 |
| `--color-muted` | `#52657a` | 次要文字、说明 |
| `--color-accent` | `#1b5eb5` | 主操作、链接、焦点 |
| `--color-border` | `#cbdceb` | 边框、分隔线 |
| `--color-bg-start` | `#f0f6fc` | 页面渐变起点 |
| `--color-bg-end` | `#e6f2fd` | 页面渐变终点 |
| `--color-surface` | `#ffffff` | 卡片、按钮、纯白底 |
| `--color-dim` | `#8a99ab` | 弱化标签、空状态 |
| `--color-subtle` | `#5b6b7f` | 提示文字、说明段 |
| `--color-danger` | `#b42318` | 错误、失败状态 |
| `--color-ok` | `#1c7a3a` | 成功、通过状态 |
| `--color-panel` | `#eef3f8` | 轻量标签底色 |

## 候选缓存与升级策略

不直接为新颜色建令牌，先观察复用：

1. **第一次出现**：写进 [`token-candidates.json`](token-candidates.json)，
   代码里保留字面量，不建令牌。
2. **第二次出现（命中缓存）**：升级为语义令牌，加进 `tokens.css` 和本表，
   替换所有使用处，并从候选缓存删除。
3. **只出现一次的颜色**：长期留在缓存里；如果一直不复用，就不该成为令牌。
4. 缓存里超过一个页面复用的颜色必须升级，由守卫强制。

## 维护规则

- 只登记语义令牌，不按色值命名（`--color-danger`，不是 `--color-red`）。
- 改值顺序：先改 `tokens.css` 的 `:root`，再同步本表；漏改任一边测试都会红。
- 令牌必须在 `styles.css` 或页面里至少被 `var()` 引用一次，未使用的令牌视为死令牌。
- 令牌值不允许在 `tokens.css` 之外以字面量出现，避免悄悄退回硬编码。
- 新增页面若加载 `styles.css`，必须同时引入 `tokens.css`。
- `sq1-preview.html` 是 3D 调试预览页，使用魔方贴纸配色，不在 UI 令牌范围。
- `tools/*.html` 是开发检查页，不在 UI 令牌范围。
