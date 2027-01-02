// 二阶求解器页面交互（供 solver.html 二阶模式调用）

import { createTwoByTwoProvider } from "../scramble/wca/puzzles/222/provider.js";
import {
    TWO_BY_TWO_MOVESET_PRESETS,
    filterTwoByTwoSolutions,
    solveTwoByTwo,
} from "./twoByTwo.js";
import {
    ALL_BOTTOM_FACES,
    BOTTOM_FACE_ROTATIONS,
    solveTwoByTwoMethod,
} from "./twoByTwoMethods.js";

function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

const METHOD_LABELS = Object.freeze({
    optimal: "完整多解（最短 / 次优）",
    face: "一面（First Face）",
    layer: "一层（First Layer）",
    ortega: "Ortega（一面 → OLL → PBL）",
    cll: "CLL（一层 → 顶层 CLL）",
    eg: "EG（一面 → EG-0/EG-1/EG-2）",
});

export function initTwoByTwoSolverUI(root) {
    if (!root) return;

    const scrambleEl = root.querySelector("#s222Scramble");
    const randomBtn = root.querySelector("#s222Random");
    const methodEl = root.querySelector("#s222Method");
    const presetEl = root.querySelector("#s222MovesetPreset");
    const facesEl = root.querySelector("#s222Faces");
    const allowHalfEl = root.querySelector("#s222AllowHalf");
    const extraDepthEl = root.querySelector("#s222ExtraDepth");
    const limitEl = root.querySelector("#s222Limit");
    const bottomFaceEl = root.querySelector("#s222BottomFace");
    const cnEl = root.querySelector("#s222ColorNeutral");
    const sortByEl = root.querySelector("#s222SortBy");
    const stageOptionsEl = root.querySelector("#s222StageOptions");
    const runBtn = root.querySelector("#s222Run");
    const statusEl = root.querySelector("#s222Status");
    const resultCard = root.querySelector("#s222ResultCard");
    const filterMaxHtmEl = root.querySelector("#s222FilterMaxHtm");
    const filterMaxDoubleEl = root.querySelector("#s222FilterMaxDouble");
    const filterMaxRegripEl = root.querySelector("#s222FilterMaxRegrip");
    const filterStatusEl = root.querySelector("#s222FilterStatus");
    const filterBoxEl = root.querySelector("#s222FilterBox");
    const resultHeadEl = root.querySelector("#s222ResultHead");
    const resultBodyEl = root.querySelector("#s222ResultBody");

    const provider = createTwoByTwoProvider();
    let lastSingleResult = null;

    // 渲染底面下拉
    bottomFaceEl.innerHTML = ALL_BOTTOM_FACES.map((face) => {
        const spec = BOTTOM_FACE_ROTATIONS[face];
        return `<option value="${face}">${escapeHtml(spec.label)}</option>`;
    }).join("");

    function setCheckedFaces(faces) {
        const set = new Set(faces);
        for (const input of facesEl.querySelectorAll("input")) {
            input.checked = set.has(input.value);
        }
    }

    function getCheckedFaces() {
        return [...facesEl.querySelectorAll("input:checked")].map((el) => el.value);
    }

    function syncStageVisibility() {
        const method = methodEl.value;
        stageOptionsEl.hidden = method === "optimal";
        bottomFaceEl.disabled = cnEl.checked;
    }

    presetEl.addEventListener("change", () => {
        const key = presetEl.value;
        if (TWO_BY_TWO_MOVESET_PRESETS[key]) {
            setCheckedFaces(TWO_BY_TWO_MOVESET_PRESETS[key]);
        }
    });

    facesEl.addEventListener("change", () => {
        presetEl.value = "CUSTOM";
    });

    methodEl.addEventListener("change", syncStageVisibility);
    cnEl.addEventListener("change", syncStageVisibility);

    randomBtn.addEventListener("click", async () => {
        randomBtn.disabled = true;
        statusEl.textContent = "正在生成随机二阶打乱…";
        try {
            const [scramble] = await provider.generate({ count: 1 });
            scrambleEl.value = scramble;
            const loadMs = provider.meta.tableBuildMs != null ? `${Math.round(provider.meta.tableBuildMs)}ms` : "";
            statusEl.textContent = `已生成随机打乱${loadMs ? `（表加载 ${loadMs}）` : ""}`;
        } catch (err) {
            statusEl.textContent = `生成失败：${err.message}`;
        } finally {
            randomBtn.disabled = false;
        }
    });

    function renderSingleFiltered() {
        if (!lastSingleResult) return;
        const maxHtm = filterMaxHtmEl.value === "" ? Infinity : Number(filterMaxHtmEl.value);
        const maxDoubleTurns = filterMaxDoubleEl.value === "" ? Infinity : Number(filterMaxDoubleEl.value);
        const maxRegripScore = filterMaxRegripEl.value === "" ? Infinity : Number(filterMaxRegripEl.value);

        const { kept, rejected } = filterTwoByTwoSolutions(lastSingleResult.items, {
            maxHtm,
            maxDoubleTurns,
            maxRegripScore,
            sortBy: sortByEl.value,
        });

        filterStatusEl.innerHTML = `保留 <b>${kept.length}</b> / ${lastSingleResult.items.length} 条`
            + (rejected.length ? ` <span class="dim">（过滤 ${rejected.length} 条）</span>` : "");

        const isStage = lastSingleResult.isStage;
        resultHeadEl.innerHTML = isStage
            ? "<tr><th>步数</th><th>底面/转体</th><th>解法</th><th>形态</th><th>手感</th></tr>"
            : "<tr><th>HTM</th><th>QTM</th><th>解法</th><th>特征</th><th>手感</th></tr>";

        if (!kept.length) {
            resultBodyEl.innerHTML = `<tr><td colspan="5" class="empty">当前筛选条件下无匹配解</td></tr>`;
            return;
        }

        resultBodyEl.innerHTML = kept.map((row) => {
            if (isStage) {
                const rot = row.preRotation ? ` (${row.preRotation})` : "";
                return `<tr>
                    <td class="len">${row.htm}</td>
                    <td class="from">${escapeHtml(row.bottomFace + rot)}</td>
                    <td class="moves">${escapeHtml(row.movesText || "(已完成)")}</td>
                    <td><span class="tag tag-source">${escapeHtml(row.bottomType || "")}</span></td>
                    <td class="from">${row.score}</td>
                </tr>`;
            }
            const badges = [
                `${row.faceCount}面`,
                row.doubleTurns ? `${row.doubleTurns}双转` : "无双转",
                row.hasTrigger ? "含顺手手法" : "",
            ].filter(Boolean).map((b) => `<span class="tag tag-source">${escapeHtml(b)}</span>`).join(" ");
            return `<tr>
                <td class="len">${row.htm}</td>
                <td class="from">${row.qtm}</td>
                <td class="moves">${escapeHtml(row.movesText || "(已复原)")}</td>
                <td>${badges}</td>
                <td class="from">${row.score}</td>
            </tr>`;
        }).join("");
    }

    function renderMethodPlans(plans) {
        filterBoxEl.hidden = true;
        resultHeadEl.innerHTML = "<tr><th>总步</th><th>底面</th><th>分阶段解法</th><th>手感</th></tr>";
        if (!plans.length) {
            resultBodyEl.innerHTML = `<tr><td colspan="4" class="empty">当前动作集下未找到可行方案，可放宽允许面后重试</td></tr>`;
            return;
        }

        resultBodyEl.innerHTML = plans.map((plan) => {
            const rot = plan.preRotation ? ` (${plan.preRotation})` : "";
            const stagesHtml = plan.stages.map((st) => {
                const altHtml = st.alternatives && st.alternatives.length > 1
                    ? `<div class="mini">备选：${st.alternatives.slice(1, 4).map((a) => `<code>${escapeHtml(a)}</code>`).join(" · ")}</div>`
                    : "";
                return `<div style="margin-bottom:4px">
                    <span class="tag tag-source">${escapeHtml(st.name)}</span>
                    <span class="tag tag-new">${escapeHtml(st.caseLabel)}</span>
                    <b>${st.htm}步</b>：<code>${escapeHtml(st.movesText)}</code>
                    ${altHtml}
                </div>`;
            }).join("");

            return `<tr>
                <td class="len">${plan.totalHtm}</td>
                <td class="from">${escapeHtml(plan.bottomFace + rot)}</td>
                <td class="moves">${stagesHtml}</td>
                <td class="from">${plan.score}</td>
            </tr>`;
        }).join("");
    }

    for (const el of [filterMaxHtmEl, filterMaxDoubleEl, filterMaxRegripEl, sortByEl]) {
        el.addEventListener("change", () => {
            if (lastSingleResult) renderSingleFiltered();
        });
    }

    runBtn.addEventListener("click", async () => {
        const alg = scrambleEl.value.trim();
        const method = methodEl.value;
        const allowedFaces = getCheckedFaces();
        if (!allowedFaces.length) {
            statusEl.innerHTML = `<span class="warn">请至少勾选一个允许面。</span>`;
            return;
        }

        const allowedPowers = allowHalfEl.checked ? [1, 2, 3] : [1, 3];
        const extraDepth = Number(extraDepthEl.value) || 0;
        const limit = Math.max(1, Math.min(200, Number(limitEl.value) || 20));
        const sortBy = sortByEl.value || "htm";

        runBtn.disabled = true;
        statusEl.textContent = `正在执行 ${METHOD_LABELS[method] || method}…`;
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

        try {
            if (method === "optimal") {
                const res = await solveTwoByTwo(alg, {
                    allowedFaces,
                    allowedPowers,
                    extraDepth,
                    limit,
                    sortBy,
                });
                lastSingleResult = { isStage: false, items: res.solutions };
                filterBoxEl.hidden = false;
                resultCard.hidden = false;
                const sourceText = res.tableSource === "precomputed" ? "预计算压缩表" : "运行时 BFS 降级";
                statusEl.innerHTML =
                    `模式：<b>${METHOD_LABELS.optimal}</b> · 动作集 <b>&lt;${allowedFaces.join(", ")}&gt;</b><br>`
                    + `全局下界 ${res.lowerBound} 步，当前动作集最短 <b>${res.optimalLength ?? "无解"}</b> 步，`
                    + `枚举 <b>${res.allSolutionsCount}</b> 条`
                    + (res.truncated ? ` <span class="warn">（已达上限：${escapeHtml(res.truncatedReason)}）</span>` : "")
                    + `<br><span class="dim">耗时 ${res.elapsedMs}ms · 距离表来源：${sourceText}（加载 ${res.tableLoadMs}ms）</span>`;
                renderSingleFiltered();
            } else if (method === "face" || method === "layer") {
                const res = await solveTwoByTwoMethod(alg, method, {
                    bottomFace: bottomFaceEl.value,
                    colorNeutral: cnEl.checked,
                    allowedFaces,
                    allowedPowers,
                    extraDepth,
                    limit,
                    sortBy,
                });
                lastSingleResult = { isStage: true, items: res.solutions };
                filterBoxEl.hidden = false;
                resultCard.hidden = false;
                statusEl.innerHTML =
                    `模式：<b>${METHOD_LABELS[method]}</b> · ${cnEl.checked ? "6 色中立" : `底面 ${bottomFaceEl.value}`}<br>`
                    + `最短 <b>${res.optimalLength ?? "无解"}</b> 步，找到 <b>${res.solutions.length}</b> 条，`
                    + `耗时 ${res.elapsedMs}ms`;
                renderSingleFiltered();
            } else {
                lastSingleResult = null;
                const res = await solveTwoByTwoMethod(alg, method, {
                    bottomFace: bottomFaceEl.value,
                    colorNeutral: cnEl.checked,
                    allowedFaces,
                    extraDepth,
                    limit,
                    sortBy,
                });
                resultCard.hidden = false;
                statusEl.innerHTML =
                    `模式：<b>${METHOD_LABELS[method]}</b> · ${cnEl.checked ? "6 色中立" : `底面 ${bottomFaceEl.value}`}`
                    + ` · 收尾动作集 <b>&lt;${allowedFaces.join(", ")}&gt;</b><br>`
                    + `生成 <b>${res.plans.length}</b> 套方案，耗时 ${res.elapsedMs}ms`;
                renderMethodPlans(res.plans);
            }
        } catch (err) {
            statusEl.innerHTML = `<span class="warn">求解失败：${escapeHtml(err.message)}</span>`;
        } finally {
            runBtn.disabled = false;
        }
    });

    // 默认预设：<U, R, F> + 一条典型打乱
    setCheckedFaces(TWO_BY_TWO_MOVESET_PRESETS.URF);
    presetEl.value = "URF";
    scrambleEl.value = "R U2 F' R' U F2 U' R2 F";
    syncStageVisibility();
}
