# 技术结构与边界

## 技术栈

- 纯静态站点：`index.html` + `styles.css` + 原生 ES Module，无打包、无构建。
- 部署：Cloudflare Pages，推送即上线。
- 外部能力：cubing.js 通过 CDN（`https://cdn.cubing.net/v0/...`）提供
  3D `twisty-player`、公式状态计算和部分打乱兜底，必须有降级。
- 目标环境：手机 Chrome / Safari，触控优先；桌面可用。
- 测试：Node 内置 `node --test`，不安装额外测试框架。

## 目录与模块

```text
index.html            单页入口：计时页 + 公式库页 + 弹窗
styles.css            全站样式
formulas.js           公式数据，挂到 window.FormulaDB
data/
  cuberoot.js         CubeRoot 公式数据
  lsll.js             LSLL 两步数据与分类元数据
  lsll-one-step/      一步 LSLL 的 41 个大类文件，按需加载
src/
  main.js             入口装配，绑定顶层事件
  state.js            全局状态、17 个项目列表、常量、兜底公式
  storage.js          localStorage 安全读写（失败静默降级）
  stats.js            mo3 / aoN / 最佳成绩计算
  records.js          成绩存取、列表、详情、+2 / DNF / 删除
  timer.js            计时状态机、观察、触控 / 键盘输入
  ui.js               页签与项目下拉
  scramble.js         打乱调度、cubing.js 加载、训练打乱
  formula.js          公式库浏览、状态卡、3D 演示、训练模式
  formulaSets.js      项目分组 / 套的元数据
  formulaFamilies.js  家族分类规则（ZBLL、COLL 等）
  algNotation.js      公式记号、视角与项目映射
  cubeThumb.js        平面 / 3D 缩略图绘制
  sq1Thumb.js         SQ1 自绘缩略图与黑白平面图
  puzzleIcons.js      WCA 项目图标
  scramble/wca/       本地 WCA 打乱引擎
tests/                node:test 纯逻辑测试
tools/                本地静态服务器、数据抓取、浏览器冒烟页
docs/                 项目文档与 AI 文档库
```

## 关键数据流

### 计时与成绩

- 状态机：`idle → readyCount（长按 0.8s）→ running`。
- 观察：开启后 15 秒，超过 15s 记 +2，超过 17s 判 DNF。
- 成绩存 localStorage，key 由 `recordsKey()` 生成：
  - 普通模式：`td_records_<puzzle.key>`，如 `td_records_3x3x3`
  - 训练模式：`td_records_<puzzle>_<group>[_<cat>]`
- 记录字段：`time`（毫秒）、`scramble`、`penalty`（`"+2"` / `"DNF"` / 空）、`date`。
- 修改存储结构必须兼容读取旧数据，不能直接丢历史成绩。

### 打乱

- `state.pList` 的 `local` 字段决定是否走本地引擎；没有 `local` 的项目
  （如三阶盲拧、多盲）走 cubing.js。
- 本地引擎：`src/scramble/wca/`，worker 中按项目 provider 求随机状态，
  超时或失败时回退 cubing.js。
- 请求带序号（`genToken`），快速切项目 / 连点 next 时丢弃过期结果。
- 训练模式下打乱来自当前训练分组 / 套的公式。

### 公式库

- 数据来源：`window.FormulaDB`（`data/cuberoot.js`）、`data/lsll.js`、
  `data/lsll-one-step/*.js`。
- 浏览结构：状态卡 → 公式 + 3D 演示；三级 / 二阶部分分类多一层家族。
- 状态与缩略图：由公式反推状态，平面图 / 3D 按分类规则选择；
  SQ1 使用自绘缩略图；缩略图进入视口前不创建 3D 场景。
- 分页只用于 LSLL；其他分类一次展示全部状态。
- 详细绘制规则见 [`../formula-thumbnails.md`](../formula-thumbnails.md)。

## 不能碰的地方

- `LICENSE`、`licenses/`、`THIRD_PARTY_NOTICES.md` 中的授权记录。
- localStorage 既有 key 与字段语义。
- 统计规则、观察罚时规则（改动前必须确认）。
- cubing.js 失败时的本地兜底路径。
- `data/lsll-one-step/` 的按类拆分结构（会直接影响首屏体积）。

## 常用命令

```powershell
# 本地静态服务（默认 8765，建议用 8903 避免冲突）
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903

# 纯逻辑测试
node --test tests/*.test.mjs

# 刷新一步 LSLL 全量数据
node tools/fetch-lsll-full.mjs
node tools/fetch-lsll-full.mjs ap am f
```

## 术语

| 术语 | 含义 |
| --- | --- |
| WCA | World Cube Association，17 个官方项目 |
| eventId | WCA 事件 id，如 `333`、`pyra`、`sq1` |
| local | 本地打乱引擎 id，与 eventId 基本一致，金字塔为 `pyra` |
| mo3 / aoN | 3 次平均 / N 次去最好最差平均 |
| DNF / +2 | 未完成 / 加 2 秒罚时 |
| AUF | 顶层调整（Adjust U Face） |
| LSLL | Last Slot + Last Layer，最后一组 + 最后一层 |
| ZBLS / ZBLL | 最后一组入槽 / 最后一层公式集 |
| OLL / PLL | 顶层定向 / 顶层排列 |
| COLL / CMLL | 角块顶层定向（CFOP / 桥式变体） |
| F2L | 前两层 |
| PBL | 二阶顶层与底层同时排列 |
| L2C / L2E | 最后两个中心 / 最后两条棱 |
| CO / EO / CP / EP | 角定向 / 棱定向 / 角排列 / 棱排列 |
| CS / CSP | SQ1 形状 / 形状加配色 |
| OBL | SQ1 顶层与底层排列 |
