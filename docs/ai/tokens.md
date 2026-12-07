# 设计令牌

`styles.css` 顶部的 `:root` 是唯一事实来源；本表只做展示与说明，
由 `tests/tokens-drift.test.mjs` 双向校验。

| Token | 值 | 用途 |
| --- | --- | --- |
| `--color-ink` | `#0f2341` | 正文、标题、品牌深蓝 |
| `--color-muted` | `#52657a` | 次要文字、说明 |
| `--color-accent` | `#1b5eb5` | 主操作、链接、焦点 |
| `--color-border` | `#cbdceb` | 边框、分隔线 |
| `--color-bg-start` | `#f0f6fc` | 页面渐变起点 |
| `--color-bg-end` | `#e6f2fd` | 页面渐变终点 |

## 维护规则

- 只登记语义令牌，不登记一次性颜色。
- 改值顺序：先改 `styles.css` 的 `:root`，再同步本表；漏改任一边测试都会红。
- 令牌必须在 `styles.css` 里至少被 `var()` 引用一次，未使用的令牌视为死令牌。
- 令牌值不允许在 `:root` 之外以字面量出现，避免悄悄退回硬编码。
- HTML 内联样式暂不在此守卫范围。
