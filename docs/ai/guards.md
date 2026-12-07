# 守卫登记表

本表登记所有“源码一变就可能悄悄漂移”的守卫 / 对账测试。规则：

- 守卫测试文件顶部写 `// @guard-registry` 标记，并登记到这里。
- 只登记守卫 / 对账类测试；普通功能测试不必登记。
- 三个方向都会由 `tests/guards-registry.test.mjs` 校验：带标记却漏登记、
  登记了不存在的文件、文件删了却没删条目。

| 测试文件 | 守护内容 |
| --- | --- |
| `tests/guards-registry.test.mjs` | 本表与 `@guard-registry` 标记双向一致 |
| `tests/load-guard.test.mjs` | 外部资源超时后必须降级，不能无限等待 |
| `tests/wca-lazy-providers.test.mjs` | 打乱实现按需加载，注册时不得顺带加载实现体 |
| `tests/tokens-drift.test.mjs` | `tokens.css` 的 `:root` 与 `docs/ai/tokens.md` 双向一致；禁止令牌字面量回流（`styles.css` + 入口页面）；页面必须引入 `tokens.css`；`var()` 不得引用未定义令牌；候选缓存单次出现、命中即升级 |
| `tests/pages-metadata.test.mjs` | 根目录与 `tools/` 页面必须有唯一标题，并与 `docs/ai/pages.md` 双向一致 |
| `tests/module-references.test.mjs` | HTML 本地引用必须存在；`src/` 模块必须从入口可达或写入白名单并说明原因 |
| `tests/architecture-tree.test.mjs` | `docs/ai/architecture.md` 目录树与实际文件双向一致（暂缓项除外） |
| `tests/data-ledger-drift.test.mjs` | 444 池 `manifest.json` 与 `*.bin` 分片的声明、文件、大小、SHA-256 双向一致；`data/lsll.js` 的 `families[]` 与 `data/lsll-one-step/*.js` 文件集合双向一致 |
