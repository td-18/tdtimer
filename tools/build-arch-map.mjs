// 生成「架构与依赖」板块的数据快照：data/arch-map.js。
// 数据来自 src/ 的实际 import 关系与固定的人工分组；改了 src 模块后重跑本脚本。
// 用法：node tools/build-arch-map.mjs
// 快照过期时 tests/arch-map-drift.test.mjs 会失败，提醒重新生成。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ARCH_MAP_OUT = path.join(ROOT, "data/arch-map.js");

function walk(dir, filter) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full, filter));
        else if (filter(entry.name)) out.push(full);
    }
    return out;
}

function toRel(full) {
    return path.relative(ROOT, full).replaceAll("\\", "/");
}

const importRe = /(?:import\s[^'"]*?from\s*|import\s*\(\s*|export\s[^'"]*?from\s*)['"]([^'"]+)['"]/g;

function resolveLocal(fromRel, spec) {
    if (!spec.startsWith(".")) return null;
    return path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
}

const node = (label, note, kind, children, meta) => ({ label, note, kind, children, meta });
// 顶层板块节点带 layer，供架构导图按「接入 / 业务 / 本地数据 / 设备运行时 / 工程」分层。
const board = (layer, label, note, kind, children) => ({ ...node(label, note, kind, children), layer });

function buildTree(srcFiles) {
    function puzzleBranch(dir, label, note) {
        const prefix = "src/scramble/wca/puzzles/" + dir + "/";
        const files = srcFiles
            .filter((file) => file.startsWith(prefix))
            .map((file) => file.slice(prefix.length))
            .filter((name) => name.endsWith(".js"))
            .sort();
        return node(
            label,
            note,
            "scramble",
            files.map((name) => node(name, "", "scramble", null, { file: prefix + name }))
        );
    }

    return {
        label: "TDtimer",
        note: "纯静态 · 无构建 · 原生 ES Module · " + srcFiles.length + " 个 src 模块",
        kind: "root",
        children: [
            board("access", "页面入口", "16 个 HTML 页面、首页 11 个板块分上下两组，功能页用普通链接跳转", "pages", [
                node("index.html", "首页：上下两组功能入口", "pages", null),
                node("timer.html", "计时页 → src/timer-entry.js", "pages", null),
                node("formula.html", "公式页 → src/formula-entry.js", "pages", null),
                node("training.html", "训练广场 → src/training-entry.js", "pages", null),
                node("tutorial.html", "教程页 → src/tutorial-entry.js", "pages", null),
                node("fmc.html", "FMC 训练页 → src/fmc-entry.js", "pages", null),
                node("competition.html", "模拟比赛 → src/competition-entry.js", "pages", null),
                node("event-assist.html", "赛事辅助 → src/eventAssist-entry.js", "pages", null),
                node("zbll.html", "ZB 编码 → src/zbll/main.js", "pages", null),
                node("bld.html", "盲拧页 → src/bld-entry.js", "pages", null),
                node("bridge.html", "桥式板块（公式 / 训练）→ src/roux-board-entry.js", "pages", null),
                node("arch.html", "架构与依赖 → src/archMap.js", "pages", null),
                node("solver.html", "开发工具：求解器候选与自检", "pages", null),
                node("roux.html", "开发工具：桥式解法量化与双桥逐槽公式", "pages", null),
                node("sq1-preview.html", "开发工具：SQ1 3D 缩略图调试", "pages", null),
                node("main.js", "旧入口兼容，转发到 timer-entry", "pages", null, { file: "src/main.js" }),
                node("archMap.js", "架构与依赖页装配与渲染", "pages", null, { file: "src/archMap.js" }),
                node("leaveGuard.js", "训练 / 比赛进行中离开确认与 beforeunload", "pages", null, { file: "src/leaveGuard.js" }),
                node("theme.js", "全站深浅主题：默认深色、偏好存储与切换按钮", "pages", null, { file: "src/theme.js" }),
                node("offlineNotice.js", "全站离线与 cubing.js CDN 失败页顶提示条", "pages", null, { file: "src/offlineNotice.js" }),
            ]),
            board("business", "计时 · 成绩", "状态机、记录、统计与界面装配", "timer", [
                node("timer-entry.js", "计时页装配", "timer", null, { file: "src/timer-entry.js" }),
                node("timer.js", "计时状态机：idle → readyCount → running", "timer", null, { file: "src/timer.js" }),
                node("records.js", "成绩存取 / +2 / DNF / 删除 / 备份与补录", "timer", null, { file: "src/records.js" }),
                node("recordBackup.js", "当前成绩分组备份校验与去重", "timer", null, { file: "src/recordBackup.js" }),
                node("recordChart.js", "当前成绩序列折线", "timer", null, { file: "src/recordChart.js" }),
                node("stats.js", "WCA 时间规则：+2 / DNF、mo3 / aoN、近窗与按日汇总", "timer", null, { file: "src/stats.js" }),
                node("state.js", "全局状态、17 个项目、常量与兜底公式", "timer", null, { file: "src/state.js" }),
                node("ui.js", "页签与项目下拉", "timer", null, { file: "src/ui.js" }),
            ]),
            board("business", "模拟比赛", "三阶 5 次平均、观察罚时与独立历史", "timer", [
                node("competition-entry.js", "模拟比赛页装配", "timer", null, { file: "src/competition-entry.js" }),
                node("competition.js", "比赛状态机、记录与成绩卡", "timer", null, { file: "src/competition.js" }),
                node("competitionModel.js", "时间解析 / ao5 / 历史归一化", "timer", null, { file: "src/competitionModel.js" }),
                node("competitionScramble.js", "5 条三阶 WCA 打乱生成", "timer", null, { file: "src/competitionScramble.js" }),
            ]),
            board("business", "赛事辅助", "近官方生成大字展示与导出核对", "timer", [
                node("eventAssist-entry.js", "赛事辅助页装配", "timer", null, { file: "src/eventAssist-entry.js" }),
                node("eventAssist.js", "近官方生成主路径 + 导出核对 UI", "timer", null, { file: "src/eventAssist.js" }),
                node("eventAssistModel.js", "Interchange 解析与记法校验", "timer", null, { file: "src/eventAssistModel.js" }),
                node("eventAssistGenerate.js", "近官方打乱包生成", "timer", null, { file: "src/eventAssistGenerate.js" }),
                node("eventAssistZip.js", "从 TNoodle ZIP 取出 Interchange JSON", "timer", null, { file: "src/eventAssistZip.js" }),
                node("eventAssistState.js", "打乱状态模型核对", "timer", null, { file: "src/eventAssistState.js" }),
            ]),
            board("business", "打乱引擎", "本地 WCA 引擎 + cubing.js 兜底", "scramble", [
                node("index.js", "统一 API：generateScramble / capabilities", "scramble", null, { file: "src/scramble/wca/index.js" }),
                node("client.js", "worker 客户端与请求序号 genToken", "scramble", null, { file: "src/scramble/wca/client.js" }),
                node("protocol.js", "worker 消息协议", "scramble", null, { file: "src/scramble/wca/protocol.js" }),
                node("providers.js", "按需注册 provider", "scramble", null, { file: "src/scramble/wca/providers.js" }),
                node("rules.js", "WCA 项目规则与动作约束", "scramble", null, { file: "src/scramble/wca/rules.js" }),
                node("events.js", "17 个 WCA 事件定义", "scramble", null, { file: "src/scramble/wca/events.js" }),
                node("notation.js", "打乱记号", "scramble", null, { file: "src/scramble/wca/notation.js" }),
                node("rng.js", "可注入随机源", "scramble", null, { file: "src/scramble/wca/rng.js" }),
                node("legacy.js", "cubing.js CDN 兜底", "scramble", null, { file: "src/scramble/wca/legacy.js" }),
                node("worker.js", "worker 入口", "scramble", null, { file: "src/scramble/wca/worker.js" }),
                node("scramble.js", "计时页打乱调度、超时与本地降级", "scramble", null, { file: "src/scramble.js" }),
                node("loadGuard.js", "Promise 超时保护（打乱与 3D 共用）", "scramble", null, { file: "src/loadGuard.js" }),
                node("puzzles/index.js", "按项目注册 provider", "scramble", null, { file: "src/scramble/wca/puzzles/index.js" }),
                node("lib/perm.js", "排列工具", "scramble", null, { file: "src/scramble/wca/puzzles/lib/perm.js" }),
                node("scaffold.js", "占位 provider 模板", "scramble", null, { file: "src/scramble/wca/puzzles/scaffold.js" }),
                puzzleBranch("333", "333 三阶", "二阶段求解器 + 随机状态"),
                puzzleBranch("222", "222 二阶", "随机状态"),
                puzzleBranch("444", "444 四阶", "三子阶段运行时 + 10,000 条离线兜底池"),
                puzzleBranch("pyra", "pyra 金字塔", "随机状态"),
                puzzleBranch("skewb", "skewb 斜转", "随机状态"),
                puzzleBranch("clock", "clock 魔表", "随机状态"),
                puzzleBranch("sq1", "sq1 SQ1", "随机状态"),
                puzzleBranch("bigcube", "bigcube 大魔方公共层", "5/6/7 阶共享随机状态与协议"),
                puzzleBranch("555", "555 五阶", "复用 bigcube provider"),
                puzzleBranch("666", "666 六阶", "复用 bigcube provider"),
                puzzleBranch("777", "777 七阶", "复用 bigcube provider"),
                puzzleBranch("minx", "minx 五魔方", "随机状态"),
                puzzleBranch("fto", "fto FTO", "启发式随机状态"),
            ]),
            board("business", "公式 · 训练", "公式库、按需加载与专项训练", "formula", [
                node("formula-entry.js", "公式页装配", "formula", null, { file: "src/formula-entry.js" }),
                node("formula.js", "公式浏览、状态卡与 3D 演示", "formula", null, { file: "src/formula.js" }),
                node("formulaSets.js", "项目分组 / 套元数据", "formula", null, { file: "src/formulaSets.js" }),
                node("formulaFamilies.js", "ZBLL / COLL 等家族分类规则", "formula", null, { file: "src/formulaFamilies.js" }),
                node("rouxCategories.js", "桥式生成器公式表注册为公式库 / 训练页正式分类", "formula", null, { file: "src/rouxCategories.js" }),
                node("algNotation.js", "公式记号、视角与项目映射", "formula", null, { file: "src/algNotation.js" }),
                node("algInverse.js", "不依赖 CDN 的公式求逆", "formula", null, { file: "src/algInverse.js" }),
                node("lsllLoader.js", "一步 LSLL 按族按需加载", "formula", null, { file: "src/lsllLoader.js" }),
                node("training-entry.js", "训练页装配", "formula", null, { file: "src/training-entry.js" }),
                node("training.js", "训练分组、套选择与出题", "formula", null, { file: "src/training.js" }),
                node("sixStickerTraining.js", "六格 PLL 观察训练", "formula", null, { file: "src/sixStickerTraining.js" }),
                node("cornerRecognitionTraining.js", "角块识别专项训练", "formula", null, { file: "src/cornerRecognitionTraining.js" }),
                node("dualZbllTraining.js", "双面 ZBLL 专项训练", "formula", null, { file: "src/dualZbllTraining.js" }),
                node("aufTraining.js", "提前观察 AUF（PLL / ZBLL）纯逻辑与本地偏好", "formula", null, { file: "src/aufTraining.js" }),
                node("aufTrainingUI.js", "提前观察 AUF（PLL / ZBLL）界面", "formula", null, { file: "src/aufTrainingUI.js" }),
                node("fourTraining.js", "四阶 Yau 训练纯逻辑（分段 / 阶段 / 奇偶）", "formula", null, { file: "src/fourTraining.js" }),
                node("fourTrainingUI.js", "四阶 Yau 训练界面", "formula", null, { file: "src/fourTrainingUI.js" }),
                node("fiveTraining.js", "五阶 Redux / Freeslice 训练纯逻辑（分段 / 阶段 / 末棱奇偶）", "formula", null, { file: "src/fiveTraining.js" }),
                node("fiveTrainingUI.js", "五阶 Redux / Freeslice 训练界面", "formula", null, { file: "src/fiveTrainingUI.js" }),
                node("视图模块", "缩略图、平面图与 3D 降级", "formula", [
                    node("cubeThumb.js", "平面缩略图 / 六面展开 / 贴纸模拟", "formula", null, { file: "src/cubeThumb.js" }),
                    node("flatCubeView.js", "本地六面平面展开图", "formula", null, { file: "src/flatCubeView.js" }),
                    node("twistyView.js", "cubing.js 3D 异步加载与降级", "formula", null, { file: "src/twistyView.js" }),
                    node("sq1Thumb.js", "SQ1 自绘缩略图", "formula", null, { file: "src/sq1Thumb.js" }),
                    node("sq1FlatView.js", "SQ1 打乱平面图（上下两层俯视）", "formula", null, { file: "src/sq1FlatView.js" }),
                    node("skewbFlatView.js", "Skewb 打乱平面图（贴纸级几何模拟）", "formula", null, { file: "src/skewbFlatView.js" }),
                    node("pyraFlatView.js", "Pyraminx 打乱平面图（四面展开）", "formula", null, { file: "src/pyraFlatView.js" }),
                    node("minxFlatView.js", "Megaminx 打乱平面图（十二面展开）", "formula", null, { file: "src/minxFlatView.js" }),
                    node("ftoFlatView.js", "FTO 打乱平面图（八面展开）", "formula", null, { file: "src/ftoFlatView.js" }),
                    node("puzzleIcons.js", "WCA 项目图标", "formula", null, { file: "src/puzzleIcons.js" }),
                ]),
            ]),
            board("business", "教程板块", "四条学习路线的理论、交互演示与训练入口", "formula", [
                node("tutorial-entry.js", "教程页装配：路线 / 课程目录、理论内容与训练入口", "formula", null, { file: "src/tutorial-entry.js" }),
                node("tutorialModel.js", "课程校验、公式解析、演示步骤与训练链接纯逻辑", "formula", null, { file: "src/tutorialModel.js" }),
                node("tutorialDemo.js", "交互演示：3D twisty-player + 平面图降级与逐步播放", "formula", null, { file: "src/tutorialDemo.js" }),
            ]),
            board("business", "FMC 分步训练", "EO / DR / HTR 识别与出题", "formula", [
                node("fmc-entry.js", "FMC 训练页装配", "formula", null, { file: "src/fmc-entry.js" }),
                node("fmcTraining.js", "六面展开图、坏棱点击与判分 UI", "formula", null, { file: "src/fmcTraining.js" }),
                node("fmc/stages.js", "EO / DR / HTR 判定与随机状态出题", "formula", null, { file: "src/fmc/stages.js" }),
            ]),
            board("business", "盲拧", "彳亍编码、公式查询与三循环公式库，不写存储", "bld", [
                node("bld-entry.js", "盲拧页装配", "bld", null, { file: "src/bld-entry.js" }),
                node("letterScheme.js", "位置字母表、循环编码与出题", "bld", null, { file: "src/bld/letterScheme.js" }),
                node("formulas.js", "基础公式静态数据", "bld", null, { file: "src/bld/formulas.js" }),
                node("commFormulas.js", "CubeRoot 三循环公式库条目转换", "bld", null, { file: "src/bld/commFormulas.js" }),
            ]),
            board("business", "ZB 编码", "状态出码、出码向导与全量编码表", "zbll", [
                node("main.js", "页面装配：出码工具、出码向导与编码表", "zbll", null, { file: "src/zbll/main.js" }),
                node("code.js", "状态读取、角码 / 棱码、归一化与由码拼状态", "zbll", null, { file: "src/zbll/code.js" }),
                node("actions.js", "动作读法：白话与箭头图", "zbll", null, { file: "src/zbll/actions.js" }),
            ]),
            board("engineering", "求解器", "离线开发工具：候选生成 / 完整解 / DR / HTM 最优搜索实验", "solver", [
                node("index.js", "候选生成入口与端点解析", "solver", null, { file: "src/solver/index.js" }),
                node("bidirectional.js", "动作族内双向 BFS", "solver", null, { file: "src/solver/bidirectional.js" }),
                node("complete.js", "任意 A→B 完整解", "solver", null, { file: "src/solver/complete.js" }),
                node("dr.js", "任意状态 → DR (G1)", "solver", null, { file: "src/solver/dr.js" }),
                node("optimal/", "全局 HTM 最优搜索实验；离线产出最优解，未接入页面，产物落盘后可删除", "solver", [
                    node("lowerBound.js", "全局 HTM 投影下界", "solver", null, { file: "src/solver/optimal/lowerBound.js" }),
                    node("layeredBound.js", "可插拔下界层组合与安全回退", "solver", null, { file: "src/solver/optimal/layeredBound.js" }),
                    node("cornerPermutationPdb.js", "40,320 状态角排列 HTM 小表", "solver", null, { file: "src/solver/optimal/cornerPermutationPdb.js" }),
                    node("sixEdgePermutationPdb.js", "665,280 状态六棱位置 HTM 表", "solver", null, { file: "src/solver/optimal/sixEdgePermutationPdb.js" }),
                    node("cornerThreePositionEoPdb.js", "688,128 状态三角位置与完整棱朝向 HTM 表", "solver", null, { file: "src/solver/optimal/cornerThreePositionEoPdb.js" }),
                    node("cornerPermutationOrientationPdb.js", "88,179,840 状态角排列与朝向 HTM 表", "solver", null, { file: "src/solver/optimal/cornerPermutationOrientationPdb.js" }),
                    node("sixEdgePermutationOrientationPdb.js", "42,577,920 状态六棱位置与朝向 HTM 表", "solver", null, { file: "src/solver/optimal/sixEdgePermutationOrientationPdb.js" }),
                    node("referencePdbData.js", "参考口径三张大表的落盘数据入口", "solver", null, { file: "src/solver/optimal/referencePdbData.js" }),
                    node("shardedTable.js", "分片读取：Promise 去重、字节预算、校验与降级", "solver", null, { file: "src/solver/optimal/shardedTable.js" }),
                    node("referencePdbShards.js", "参考三表的 Range 分片装配与预算预载", "solver", null, { file: "src/solver/optimal/referencePdbShards.js" }),
                    node("jointPdb.js", "cperm × slice 联合投影：坐标、查询与动作指纹", "solver", null, { file: "src/solver/optimal/jointPdb.js" }),
                    node("jointPdbShards.js", "联合表的 Range 分片装配与预算预载", "solver", null, { file: "src/solver/optimal/jointPdbShards.js" }),
                    node("nativeH48Pdb.js", "原生 Opt1–Opt5 2-bit 解码、坐标映射与按需加载校验", "solver", null, { file: "src/solver/optimal/nativeH48Pdb.js" }),
                    node("nativeH48Search.js", "原生 H48 纯 JS 20 字节快路径与单线程 WASM SIMD128 调度", "solver", null, { file: "src/solver/optimal/nativeH48Search.js" }),
                    node("nativeH48Parallel.js", "原生 H48 多线程共享内存并行 IDA* 调度器", "solver", null, { file: "src/solver/optimal/nativeH48Parallel.js" }),
                    node("nativeH48ParallelWorker.js", "原生 H48 并行子任务 Worker（共享 SharedArrayBuffer）", "solver", null, { file: "src/solver/optimal/nativeH48ParallelWorker.js" }),
                    node("symmetryCornerPdb.js", "对称压缩角表：16 对称转移、位图 rank 查询与按需加载校验", "solver", null, { file: "src/solver/optimal/symmetryCornerPdb.js" }),
                    node("symmetryCornerShards.js", "对称角表的 rank 前缀与位图 / 距离分片查询", "solver", null, { file: "src/solver/optimal/symmetryCornerShards.js" }),
                    node("search.js", "IDA* 搜索实现", "solver", null, { file: "src/solver/optimal/search.js" }),
                    node("searchBudget.js", "迭代加深的节点 / 时间预算预测与提前停止", "solver", null, { file: "src/solver/optimal/searchBudget.js" }),
                    node("upperBound.js", "二阶段 + 最佳优先贪心的已复核上界候选", "solver", null, { file: "src/solver/optimal/upperBound.js" }),
                    node("worker.js", "最优搜索 Worker 入口", "solver", null, { file: "src/solver/optimal/worker.js" }),
                ]),
                node("capacity.js", "搜索规模估算与长度上限", "solver", null, { file: "src/solver/capacity.js" }),
                node("moveset.js", "动作集解析与化简", "solver", null, { file: "src/solver/moveset.js" }),
                node("filter.js", "候选筛选（允许面 / 长度）", "solver", null, { file: "src/solver/filter.js" }),
                node("cases.js", "公式与状态互转", "solver", null, { file: "src/solver/cases.js" }),
                node("llcases.js", "OLL / PLL / COLL / ELL 类别", "solver", null, { file: "src/solver/llcases.js" }),
                node("selftest.js", "solver.html 自检", "solver", null, { file: "src/solver/selftest.js" }),
                node("threeByThreeUI.js", "solver.html 三阶求解器面板交互（HTM 最优 / 完整解 / DR / 候选）", "solver", null, { file: "src/solver/threeByThreeUI.js" }),
                node("twoByTwo.js", "二阶多解 IDA*、动作集限定与手感特征筛选", "solver", null, { file: "src/solver/twoByTwo.js" }),
                node("twoByTwoMethods.js", "二阶分阶段/方法向求解（一面 / 一层 / Ortega / CLL / EG）", "solver", null, { file: "src/solver/twoByTwoMethods.js" }),
                node("twoByTwoUI.js", "solver.html 二阶求解器面板交互", "solver", null, { file: "src/solver/twoByTwoUI.js" }),
            ]),
            board("business", "桥式量化", "桥式板块与开发工具：记号、阶段判定、双桥公式、成套公式与训练", "roux", [
                node("roux-board-entry.js", "桥式板块页装配（公式 / 训练）", "roux", null, { file: "src/roux-board-entry.js" }),
                node("board.js", "桥式公式浏览（顶部选择 + 单内容区）与训练控制", "roux", null, { file: "src/roux/board.js" }),
                node("roux-entry.js", "桥式量化开发工具页装配", "roux", null, { file: "src/roux-entry.js" }),
                node("moves.js", "27 个基础动作、M / E / S 与宽层 / 转体展开、STM 口径与紧凑动作编码", "roux", null, { file: "src/roux/moves.js" }),
                node("stages.js", "FB / SB / CMLL / LSE 判定与解法分段量化", "roux", null, { file: "src/roux/stages.js" }),
                node("slotDefs.js", "双桥五槽定义（完成块与自身 case 索引块）", "roux", null, { file: "src/roux/slotDefs.js" }),
                node("slots.js", "双桥逐槽公式查表、补充公式入口与块级复核", "roux", null, { file: "src/roux/slots.js" }),
                node("algSets.js", "四槽可背诵成套公式：抽块 → AUF → F2L 41 执行与公式清单", "roux", null, { file: "src/roux/algSets.js" }),
            ]),
            board("runtime", "蓝牙硬件", "GAN 计时器 / 魔方，按需加载", "hardware", [
                node("ui.js", "蓝牙弹窗与计时联动", "hardware", null, { file: "src/hardware/ui.js" }),
                node("session.js", "连接流程、事件流、设备状态", "hardware", null, { file: "src/hardware/session.js" }),
                node("registry.js", "名称前缀 + 服务 UUID → 设备画像", "hardware", null, { file: "src/hardware/registry.js" }),
                node("profiles.js", "服务、特征、编解码器工厂", "hardware", null, { file: "src/hardware/profiles.js" }),
                node("transport.js", "Web Bluetooth 封装", "hardware", null, { file: "src/hardware/transport.js" }),
                node("mac.js", "MAC 解析与 localStorage 缓存", "hardware", null, { file: "src/hardware/mac.js" }),
                node("aes.js", "同步 AES-128-CBC", "hardware", null, { file: "src/hardware/aes.js" }),
                node("codec", "通用位读取与校验", "hardware", [
                    node("bit-reader.js", "位读取", "hardware", null, { file: "src/hardware/codec/bit-reader.js" }),
                    node("crc.js", "CRC 校验", "hardware", null, { file: "src/hardware/codec/crc.js" }),
                ]),
                node("protocols", "设备协议解码", "hardware", [
                    node("gan-timer.js", "GAN 计时器帧解析", "hardware", null, { file: "src/hardware/protocols/gan-timer.js" }),
                    node("gan.js", "GAN 魔方解码", "hardware", null, { file: "src/hardware/protocols/gan.js" }),
                ]),
                node("replay.js", "fixture 回放，与真机同解码路径", "hardware", null, { file: "src/hardware/replay.js" }),
            ]),
            board("storage", "本机存储与备份", "IndexedDB 成绩主库 · localStorage 设置 / 偏好 · 全量备份导入导出", "data", [
                node("storage.js", "IndexedDB 事务、旧数组迁移、保存重试与备份读写", "data", null, { file: "src/storage.js" }),
                node("backup.js", "全量成绩备份 JSON 格式、校验与导入导出", "data", null, { file: "src/backup.js" }),
                node("rawExport.js", "紧急排障导出：原样导出 localStorage / IndexedDB / pending（不可导入）", "data", null, { file: "src/rawExport.js" }),
                node("timerPrefs.js", "观察、隐藏数字与提示音偏好", "data", null, { file: "src/timerPrefs.js" }),
            ]),
            board("storage", "数据文件", "公式、打乱池等静态数据，按页面边界按需加载", "data", [
                node("data/cuberoot/cuberoot.js", "CubeRoot 公式数据", "data", null),
                node("data/cuberoot/lsll.js", "LSLL 两步数据与分类元数据", "data", null),
                node("data/lbl.js", "层先法七步基础公式（注册「层先」分组）", "data", null),
                node("data/cfop-2look.js", "CFOP 两步 OLL 角朝向分类（派生自 OLL 21–27）", "data", null),
                node("data/tutorial-lessons.js", "教程课程内容、公式引用与训练目标", "data", null),
                node("data/cuberoot/lsll-one-step/", "41 个族文件，按需加载", "data", null),
                node("data/zbll-codes.js", "ZBLL 编码表", "data", null),
                node("data/roux-slot-formulas.js", "桥式双桥五槽最短公式表（1,884 个可达状态）", "data", null),
                node("data/roux-slot-alg-sets.js", "桥式四槽可背诵成套公式（F2L 41 映射 + 抽块触发）", "data", null),
                node("formulas.js", "旧公式数据，挂 window.FormulaDB", "data", null),
                node("data/scramble-pools/444/", "manifest + 20 个 .bin 分片", "data", null),
            ]),
            board("engineering", "测试 · 守卫", "node:test 纯逻辑测试 + 防漂移守卫", "tests", [
                node("纯逻辑测试", "计时、成绩、打乱、求解器、蓝牙解码", "tests", null),
                node("架构对账", "architecture-tree / module-references / arch-map-drift", "tests", null),
                node("页面守卫", "标题、菜单名、嵌套链接、假按钮、首页板块顺序", "tests", null),
                node("视觉守卫", "tokens 漂移、下拉越界、降级图", "tests", null),
                node("数据对账", "444 manifest / 分片 SHA、LSLL 文件集合", "tests", null),
            ]),
            board("engineering", "工具链", "本地服务、数据生成与校验", "tools", [
                node("serve.ps1 / serve.mjs", "本地静态服务，端口 8903", "tools", null),
                node("generate-444-pool.mjs", "离线生成四阶随机状态池", "tools", null),
                node("verify-444-pool.mjs", "校验 manifest / SHA / 指纹", "tools", null),
                node("bench-444-pool.mjs", "池性能基准", "tools", null),
                node("fetch-lsll-full.mjs", "刷新一步 LSLL 全量数据", "tools", null),
                node("build-arch-map.mjs", "重新生成本页数据快照", "tools", null),
                node("worker/", "云端 API，暂缓，不参与前端构建", "tools", null),
            ]),
            board("runtime", "外部运行时", "cubing.js CDN：打乱兜底 / 3D 演示 / SQ1 状态，5 秒超时降级", "external", [
                node("cubing.js (CDN)", "打乱兜底 / 3D 演示 / SQ1 状态，5 秒超时降级", "external", null),
            ]),
            board("engineering", "开发依赖", "零运行时 npm 依赖；ESLint / Knip 仅开发期使用", "external", [
                node("eslint ^10.15.0", "开发期静态检查（devDependency）", "external", null),
                node("@eslint/js ^10.0.1", "ESLint 官方配置（devDependency）", "external", null),
                node("globals ^17.14.0", "浏览器全局变量定义（devDependency）", "external", null),
                node("knip", "未引用文件 / 依赖 / 漏声明检查（devDependency）", "external", null),
            ]),
        ],
    };
}

export function buildArchMapData() {
    const srcFiles = walk(path.join(ROOT, "src"), (name) => name.endsWith(".js")).map(toRel).sort();
    const graph = {};
    const inDegree = {};
    for (const file of srcFiles) {
        graph[file] = [];
        inDegree[file] = 0;
    }

    for (const file of srcFiles) {
        const source = fs.readFileSync(path.join(ROOT, file), "utf8");
        const seen = new Set();
        for (const match of source.matchAll(importRe)) {
            const target = resolveLocal(file, match[1]);
            if (!target || target === file || !graph[target] || seen.has(target)) continue;
            seen.add(target);
            graph[file].push(target);
            inDegree[target] += 1;
        }
    }

    const topDepended = Object.entries(inDegree)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 12);

    const modules = srcFiles.map((file) => ({
        file,
        size: fs.statSync(path.join(ROOT, file)).size,
        out: graph[file],
        inDegree: inDegree[file],
    }));

    const meta = {
        generated: new Date().toISOString().slice(0, 10),
        srcCount: srcFiles.length,
        srcLoc: 0,
        testCount: 0,
        guardCount: 0,
        lockDeps: 0,
    };

    // 统计值：行数、测试数、锁包数。缺文件时保留 0，不让生成失败。
    try {
        let total = 0;
        for (const full of walk(path.join(ROOT, "src"), (name) => name.endsWith(".js") || name.endsWith(".mjs"))) {
            total += fs.readFileSync(full, "utf8").split(/\r?\n/).length;
        }
        meta.srcLoc = total;
        meta.testCount = fs.readdirSync(path.join(ROOT, "tests")).filter((name) => name.endsWith(".test.mjs")).length;
        meta.guardCount = fs.readdirSync(path.join(ROOT, "tests"))
            .filter((name) => name.endsWith(".test.mjs"))
            .filter((name) => fs.readFileSync(path.join(ROOT, "tests", name), "utf8").includes("@guard-registry")).length;
        const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
        meta.lockDeps = Object.keys(lock.packages || {}).filter((key) => key.startsWith("node_modules/")).length;
    } catch {
        // 统计失败不影响导图主体。
    }

    return { meta, tree: buildTree(srcFiles), modules, topDepended };
}

export function renderArchMapSource(data) {
    return "// 由 tools/build-arch-map.mjs 生成，请勿手改；改完 src 模块后重跑脚本。\n"
        + "// 「架构与依赖」板块的数据快照；过期时 tests/arch-map-drift.test.mjs 会失败。\n"
        + "export const ARCH_MAP_DATA = " + JSON.stringify(data, null, 2) + ";\n";
}

export function writeArchMap() {
    const data = buildArchMapData();
    const output = renderArchMapSource(data);
    fs.writeFileSync(ARCH_MAP_OUT, output, "utf8");
    return output;
}

const invoked = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invoked) {
    const output = writeArchMap();
    console.log("written " + ARCH_MAP_OUT + " (" + output.length + " bytes)");
}
