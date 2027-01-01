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
| `tests/data-ledger-drift.test.mjs` | 444 池 `manifest.json` 与 `*.bin` 分片的声明、文件、大小、SHA-256 双向一致；`data/cuberoot/lsll.js` 的 `families[]` 与 `data/cuberoot/lsll-one-step/*.js` 文件集合双向一致 |
| `tests/menu-label-guard.test.mjs` | 项目菜单名不含「魔方」（WCA 标准名 `五魔方` 豁免，且豁免表不得过期）；菜单名与分组不写乘号 |
| `tests/raw-checkbox-guard.test.mjs` | 布尔开关不得用裸 `<input type="checkbox">`；`solver.html` 的面/筛选多选网格按文件豁免 |
| `tests/modal-dismiss-guard.test.mjs` | 每个 `.modal-card-overlay` 遮罩弹窗都必须绑定外部点击关闭；无遮罩浮卡不在范围 |
| `tests/dropdown-viewport-guard.test.mjs` | 项目下拉的越界钳制计算、绝对定位与 `max-width` 兜底、`resize` 重新钳制；防止窄屏右缘被裁 |
| `tests/storage-write-guard.test.mjs` | 除 `src/storage.js` 的 `safeLS` 外，源码不得直接 `localStorage.setItem` |
| `tests/browser-regexp-guard.test.mjs` | 浏览器会执行的 `src/`、`data/` 与页面内联脚本禁用正则后行断言，避免旧 WebKit 解析时整页失败 |
| `tests/nested-links-guard.test.mjs` | 页面（根目录 + `tools/`）不得出现 `<a>` 嵌套 `<a>`；注释、脚本、样式里的标记不参与判断 |
| `tests/fake-button-guard.test.mjs` | `div` / `span` 等静态元素挂 `onclick` 时必须同时有 `role`、`tabIndex`、`keydown`；页面内联 onclick 同样拦截 |
| `tests/puzzle-image-fallback-guard.test.mjs` | 2–7 阶降级图必须反映公式；其它项目或解析失败时有公式就不生成静态图，避免假装完整魔方 |
| `tests/home-order-guard.test.mjs` | 首页「架构与依赖」必须始终是最后一个板块，板块序号按顺序连续，新增板块只能插在它前面 |
| `tests/arch-map-drift.test.mjs` | 「架构与依赖」数据快照必须与当前 src 的 import 关系和模块清单一致；新增模块未分组、快照过期都会失败 |
| `tests/data-asset-guard.test.mjs` | 数据资产按领域登记：`data/` 下每个文件必须被唯一领域覆盖；单文件 size / SHA-256 与台账一致；大文件必须带生成器与 manifest 哈希；两份产物文件名 + 大小指纹相同即失败 |
| `tests/capability-index-guard.test.mjs` | 能力索引：每个 `src/` 模块被恰好一个能力认领或进豁免表；数据领域必须有代码归属；同名导出只允许豁免表里的存量，规则过期也失败 |
