# 页面登记表

本表登记仓库根目录的每个 HTML 页面。`tests/pages-metadata.test.mjs` 校验：
页面必须登记、登记的文件必须存在、`<title>` 必须与本表逐字一致、标题不得重复。

`tools/*.html` 是开发检查页，不对外发布，暂不纳入。

| 页面 | 标题 | 类型 | 说明 |
| --- | --- | --- | --- |
| `index.html` | `TDtimer` | 生产 | 首页入口 |
| `timer.html` | `TDtimer · 计时` | 生产 | 计时、蓝牙、设置 |
| `training.html` | `TDtimer · 训练` | 生产 | 分组训练与专项训练 |
| `formula.html` | `TDtimer · 公式` | 生产 | 公式库 |
| `bld.html` | `TDtimer · 盲拧` | 生产 | 盲拧编码与公式 |
| `zbll.html` | `TDtimer · ZBLL` | 生产 | ZBLL 编码页 |
| `zbll-guide.html` | `TDtimer · ZBLL 编码逻辑` | 生产 | ZBLL 逻辑说明 |
| `solver.html` | `公式候选生成 · TDtimer` | 开发 | 公式候选生成器 |
| `sq1-preview.html` | `SQ1 3D 缩略图预览` | 开发 | SQ1 3D 调试预览 |
