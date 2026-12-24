// 桥式量化开发工具页装配：P0 解法分段量化 + P1 双桥逐槽公式生成。

import { measureRouxSolution } from "./roux/stages.js";
import { solveRouxBlocks } from "./roux/slots.js";

const els = {
    scramble: document.getElementById("rouxScramble"),
    solution: document.getElementById("rouxSolution"),
    time: document.getElementById("rouxTime"),
    measure: document.getElementById("btnMeasure"),
    solveBlocks: document.getElementById("btnSolveBlocks"),
    status: document.getElementById("rouxStatus"),
    summaryCard: document.getElementById("rouxSummaryCard"),
    summary: document.getElementById("rouxSummary"),
    stagesCard: document.getElementById("rouxStagesCard"),
    stagesBody: document.getElementById("rouxStagesBody"),
    stagesFoot: document.getElementById("rouxStagesFoot"),
    slotsCard: document.getElementById("rouxSlotsCard"),
    slots: document.getElementById("rouxSlots"),
    generated: document.getElementById("rouxGenerated"),
};

function setStatus(text, tone = "") {
    if (!els.status) return;
    els.status.textContent = text;
    els.status.className = tone ? `status ${tone}` : "status";
}

function addChip(parent, label, value, tone = "") {
    const chip = document.createElement("span");
    chip.className = tone ? `chip ${tone}` : "chip";
    const strong = document.createElement("b");
    strong.textContent = `${label} `;
    chip.appendChild(strong);
    chip.appendChild(document.createTextNode(value));
    parent.appendChild(chip);
}

function formatPercent(value) {
    if (!Number.isFinite(value) || value <= 0) return "0%";
    return `${(value * 100).toFixed(1)}%`;
}

function renderSummary(result) {
    const summary = els.summary;
    while (summary.firstChild) summary.removeChild(summary.firstChild);

    addChip(summary, "结果", result.solved ? "完整还原" : "未完成", result.solved ? "ok" : "warn");
    addChip(summary, "总 STM", String(result.total.stm));
    addChip(summary, "展开步数", String(result.total.expandedMoves));
    if (result.total.rotations) addChip(summary, "转体", String(result.total.rotations));
    if (result.total.timeMs) {
        addChip(summary, "用时", `${result.total.timeMs} ms`);
        if (result.total.tps) addChip(summary, "TPS", result.total.tps.toFixed(2));
    }
    addChip(summary, "第一桥", result.final.fb ? "完成" : "未完成", result.final.fb ? "ok" : "");
    addChip(summary, "双桥", result.final.blocks ? "完成" : "未完成", result.final.blocks ? "ok" : "");
    addChip(summary, "顶层四角", result.final.topCorners ? "完成" : "未完成", result.final.topCorners ? "ok" : "");
    addChip(summary, "整颗复原", result.final.full ? "是" : "否", result.final.full ? "ok" : "");
}

function renderStages(result) {
    const body = els.stagesBody;
    while (body.firstChild) body.removeChild(body.firstChild);
    for (const stage of result.stages) {
        const row = document.createElement("tr");
        const nameCell = document.createElement("td");
        const title = document.createElement("strong");
        title.textContent = stage.title;
        const summary = document.createElement("small");
        summary.textContent = stage.summary;
        nameCell.appendChild(title);
        nameCell.appendChild(summary);
        row.appendChild(nameCell);

        const movesCell = document.createElement("td");
        movesCell.className = "moves";
        movesCell.textContent = stage.moves || (stage.reached ? "（本段 0 步）" : "—");
        row.appendChild(movesCell);

        const stmCell = document.createElement("td");
        stmCell.className = "num";
        stmCell.textContent = String(stage.stm);
        row.appendChild(stmCell);

        const ratioCell = document.createElement("td");
        ratioCell.className = "num";
        ratioCell.textContent = formatPercent(stage.ratio);
        row.appendChild(ratioCell);

        const stateCell = document.createElement("td");
        const tag = document.createElement("span");
        if (stage.reached) {
            tag.className = "tag ok";
            tag.textContent = "完成";
        } else if (stage.stm > 0) {
            tag.className = "tag warn";
            tag.textContent = "未完成";
        } else {
            tag.className = "tag";
            tag.textContent = "未到达";
        }
        stateCell.appendChild(tag);
        row.appendChild(stateCell);
        body.appendChild(row);
    }

    const foot = els.stagesFoot;
    while (foot.firstChild) foot.removeChild(foot.firstChild);
    const row = document.createElement("tr");
    const totalLabel = document.createElement("td");
    totalLabel.colSpan = 2;
    totalLabel.textContent = "合计";
    row.appendChild(totalLabel);
    const totalStm = document.createElement("td");
    totalStm.className = "num";
    totalStm.textContent = String(result.total.stm);
    row.appendChild(totalStm);
    const totalRatio = document.createElement("td");
    totalRatio.className = "num";
    totalRatio.textContent = result.total.stm > 0 ? "100%" : "0%";
    row.appendChild(totalRatio);
    const warnCell = document.createElement("td");
    if (result.trailing.stm > 0) {
        const tag = document.createElement("span");
        tag.className = "tag warn";
        tag.textContent = `末尾多余 ${result.trailing.stm} 步`;
        warnCell.appendChild(tag);
    }
    row.appendChild(warnCell);
    foot.appendChild(row);
}

function renderMeasure(result) {
    els.summaryCard.hidden = false;
    els.stagesCard.hidden = false;
    renderSummary(result);
    renderStages(result);
}

function renderSlots(result) {
    els.slotsCard.hidden = false;
    const container = els.slots;
    while (container.firstChild) container.removeChild(container.firstChild);
    for (const stage of result.stages) {
        const row = document.createElement("div");
        row.className = "slot";

        const head = document.createElement("div");
        head.className = "slot-head";
        const title = document.createElement("strong");
        title.textContent = stage.title;
        head.appendChild(title);
        const hint = document.createElement("span");
        hint.className = "slot-hint";
        hint.textContent = stage.hint || "";
        head.appendChild(hint);
        const sourceLabel = stage.source === "formula" || stage.source === "table"
            ? "公式表"
            : stage.source === "solved" ? "已就位" : "缺少公式";
        const meta = document.createElement("span");
        meta.className = "slot-meta";
        meta.textContent = `${sourceLabel} · ${stage.stm} STM · ${stage.caseKey}`;
        head.appendChild(meta);
        row.appendChild(head);

        const formula = document.createElement("div");
        formula.className = stage.formula ? "slot-formula" : "slot-formula dim";
        formula.textContent = stage.formula || "本槽已在原位，0 步";
        row.appendChild(formula);
        container.appendChild(row);
    }
    els.generated.value = result.text;
}

function readTime() {
    const raw = Number(els.time.value);
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function onMeasure() {
    try {
        const solution = els.solution.value.trim();
        if (!solution) {
            setStatus("请先填写要量化的桥式解法；只生成双桥可点右侧按钮。", "warn");
            return;
        }
        const result = measureRouxSolution({
            scramble: els.scramble.value,
            solution,
            timeMs: readTime(),
        });
        renderMeasure(result);
        els.slotsCard.hidden = true;
        if (result.solved) {
            setStatus(`量化完成：共 ${result.total.stm} STM，四阶段均已到达。`, "ok");
        } else {
            const pending = result.stages.filter((stage) => !stage.reached).map((stage) => stage.short);
            setStatus(`量化完成，但解法未完整还原；尚未到达：${pending.join(" / ") || "未知"}。`, "warn");
        }
    } catch (error) {
        setStatus(`解析或量化失败：${error.message}`, "warn");
    }
}

function onSolveBlocks() {
    try {
        const scramble = els.scramble.value.trim();
        const result = solveRouxBlocks(scramble);
        if (!result.complete) {
            renderSlots(result);
            setStatus(`双桥生成失败：${result.failedSlot ? `${result.failedSlot.id} ${result.failedSlot.reason}` : "未完成"}`, "warn");
            return;
        }
        els.solution.value = result.text;
        renderSlots(result);
        const measured = measureRouxSolution({
            scramble,
            solution: result.text,
            timeMs: 0,
        });
        renderMeasure(measured);
        setStatus(
            `双桥生成完成：${result.stages.length} 个槽位按公式表查得，共 ${result.totalStm} STM（${result.elapsedMs} ms）。`
            + "当前 P1 只到双桥搭完，CMLL / LSE 待接社区公式。",
            "ok"
        );
    } catch (error) {
        setStatus(`生成失败：${error.message}`, "warn");
    }
}

if (els.measure) els.measure.addEventListener("click", onMeasure);
if (els.solveBlocks) els.solveBlocks.addEventListener("click", onSolveBlocks);
