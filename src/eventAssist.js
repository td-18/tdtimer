import {
    NEAR_OFFICIAL_DISCLAIMER,
    OFFICIAL_TNOODLE_VERSION,
    parseInterchangeJson,
    summarizeValidation,
    validateInterchangePack,
} from "./eventAssistModel.js";
import {
    generateNearOfficialPack,
    interchangeToPrettyJson,
    listNearOfficialEvents,
} from "./eventAssistGenerate.js";

export function initEventAssist(root = document) {
    const els = {
        tabImport: root.getElementById("eaTabImport"),
        tabGenerate: root.getElementById("eaTabGenerate"),
        panelImport: root.getElementById("eaPanelImport"),
        panelGenerate: root.getElementById("eaPanelGenerate"),
        file: root.getElementById("eaFile"),
        textarea: root.getElementById("eaJson"),
        parseBtn: root.getElementById("eaParseBtn"),
        clearBtn: root.getElementById("eaClearBtn"),
        meta: root.getElementById("eaMeta"),
        status: root.getElementById("eaStatus"),
        nav: root.getElementById("eaNav"),
        scramble: root.getElementById("eaScramble"),
        check: root.getElementById("eaCheck"),
        prev: root.getElementById("eaPrev"),
        next: root.getElementById("eaNext"),
        genName: root.getElementById("eaGenName"),
        genEvent: root.getElementById("eaGenEvent"),
        genGroups: root.getElementById("eaGenGroups"),
        genFormat: root.getElementById("eaGenFormat"),
        genExtras: root.getElementById("eaGenExtras"),
        genBtn: root.getElementById("eaGenBtn"),
        genOut: root.getElementById("eaGenOut"),
        genUseBtn: root.getElementById("eaGenUseBtn"),
        genCopyBtn: root.getElementById("eaGenCopyBtn"),
        genHint: root.getElementById("eaGenHint"),
    };

    fillEventSelect(els.genEvent);
    if (els.genHint) els.genHint.textContent = NEAR_OFFICIAL_DISCLAIMER;

    /** @type {{ pack: object, report: object, index: number } | null} */
    let session = null;
    let lastGeneratedJson = "";

    function setTab(which) {
        const importOn = which === "import";
        els.tabImport?.classList.toggle("is-active", importOn);
        els.tabGenerate?.classList.toggle("is-active", !importOn);
        els.tabImport?.setAttribute("aria-selected", importOn ? "true" : "false");
        els.tabGenerate?.setAttribute("aria-selected", importOn ? "false" : "true");
        if (els.panelImport) els.panelImport.hidden = !importOn;
        if (els.panelGenerate) els.panelGenerate.hidden = importOn;
    }

    function resetView(message) {
        session = null;
        if (els.meta) els.meta.textContent = "";
        if (els.status) els.status.textContent = message || "";
        if (els.nav) els.nav.textContent = "";
        if (els.scramble) els.scramble.textContent = "导入 JSON 后在此大字显示打乱";
        if (els.check) els.check.textContent = "";
        if (els.prev) els.prev.disabled = true;
        if (els.next) els.next.disabled = true;
    }

    function renderCurrent() {
        if (!session) return;
        const { pack, report, index } = session;
        const row = pack.rows[index];
        const result = report.results[index];
        const summary = summarizeValidation(report);

        if (els.meta) {
            els.meta.textContent = [
                pack.competitionName || "（未命名比赛）",
                `程序：${pack.version || "（无）"}`,
                summary.programLabel,
                `官网当前官方版：${OFFICIAL_TNOODLE_VERSION}`,
            ].join(" · ");
        }
        if (els.status) {
            const packNotes = (report.packWarnings || [])
                .map((item) => item.message || item.code)
                .filter(Boolean);
            els.status.textContent = packNotes.length
                ? `${summary.summary}\n包级：${packNotes.join("；")}`
                : summary.summary;
            const hasPackWarnings = (report.packWarnings || []).length > 0;
            els.status.dataset.tone = report.ok
                ? (report.warned || hasPackWarnings ? "warn" : "ok")
                : "bad";
        }
        if (els.nav) {
            const extra = row.extra ? " · 加赛" : "";
            els.nav.textContent = `${index + 1} / ${pack.rows.length} · ${row.eventId} · ${row.roundId || "轮次?"} · 组 ${row.setIndex} · 第 ${row.attemptIndex} 次${extra}`;
        }
        if (els.scramble) {
            els.scramble.textContent = row.scramble || "（空）";
        }
        if (els.check) {
            els.check.replaceChildren();
            const badge = document.createElement("div");
            badge.className = `ea-badge ${result.ok ? "ea-badge-ok" : "ea-badge-bad"}`;
            badge.textContent = result.ok ? "校验通过" : "校验失败";
            els.check.appendChild(badge);

            for (const error of result.errors) {
                const p = document.createElement("p");
                p.className = "ea-msg ea-msg-bad";
                p.textContent = error.message || error.code;
                els.check.appendChild(p);
            }
            for (const warning of result.warnings) {
                const p = document.createElement("p");
                p.className = "ea-msg ea-msg-warn";
                p.textContent = warning.message || warning.code;
                els.check.appendChild(p);
            }
            if (result.ok && result.warnings.length === 0) {
                const p = document.createElement("p");
                p.className = "ea-msg";
                p.textContent = "记法 / 结构校验通过。大阶与五魔不做状态模型还原；深度状态证明未在首版启用。";
                els.check.appendChild(p);
            }
        }
        if (els.prev) els.prev.disabled = index <= 0;
        if (els.next) els.next.disabled = index >= pack.rows.length - 1;
    }

    function loadPackFromText(text) {
        const parsed = parseInterchangeJson(text);
        if (!parsed.ok) {
            resetView(parsed.error);
            return;
        }
        const report = validateInterchangePack(parsed.pack);
        session = { pack: parsed.pack, report, index: 0 };
        renderCurrent();
    }

    els.tabImport?.addEventListener("click", () => setTab("import"));
    els.tabGenerate?.addEventListener("click", () => setTab("generate"));

    els.file?.addEventListener("change", async () => {
        const file = els.file.files?.[0];
        if (!file) return;
        const text = await file.text();
        if (els.textarea) els.textarea.value = text;
        loadPackFromText(text);
    });

    els.parseBtn?.addEventListener("click", () => {
        loadPackFromText(els.textarea?.value || "");
    });

    els.clearBtn?.addEventListener("click", () => {
        if (els.textarea) els.textarea.value = "";
        if (els.file) els.file.value = "";
        resetView("已清空");
    });

    els.prev?.addEventListener("click", () => {
        if (!session || session.index <= 0) return;
        session.index -= 1;
        renderCurrent();
    });

    els.next?.addEventListener("click", () => {
        if (!session || session.index >= session.pack.rows.length - 1) return;
        session.index += 1;
        renderCurrent();
    });

    els.genBtn?.addEventListener("click", async () => {
        if (!els.genBtn) return;
        els.genBtn.disabled = true;
        if (els.genHint) els.genHint.textContent = "生成中…";
        try {
            const pack = await generateNearOfficialPack({
                competitionName: els.genName?.value,
                eventId: els.genEvent?.value,
                groupCount: els.genGroups?.value,
                format: els.genFormat?.value,
                extraCount: els.genExtras?.value,
            });
            lastGeneratedJson = interchangeToPrettyJson(pack.interchange);
            if (els.genOut) els.genOut.value = lastGeneratedJson;
            if (els.genHint) els.genHint.textContent = pack.disclaimer;
            if (els.genUseBtn) els.genUseBtn.disabled = false;
            if (els.genCopyBtn) els.genCopyBtn.disabled = false;
        } catch (error) {
            if (els.genHint) els.genHint.textContent = error.message || String(error);
        } finally {
            els.genBtn.disabled = false;
        }
    });

    els.genUseBtn?.addEventListener("click", () => {
        if (!lastGeneratedJson) return;
        if (els.textarea) els.textarea.value = lastGeneratedJson;
        setTab("import");
        loadPackFromText(lastGeneratedJson);
    });

    els.genCopyBtn?.addEventListener("click", async () => {
        if (!lastGeneratedJson) return;
        try {
            await navigator.clipboard.writeText(lastGeneratedJson);
            if (els.genHint) els.genHint.textContent = "已复制 JSON";
        } catch {
            if (els.genHint) els.genHint.textContent = "复制失败，请手动全选输出框";
        }
    });

    resetView("等待导入");
    setTab("import");
}

function fillEventSelect(select) {
    if (!select) return;
    for (const event of listNearOfficialEvents()) {
        const option = document.createElement("option");
        option.value = event.id;
        option.textContent = `${event.nameZh || event.id} (${event.id})`;
        select.appendChild(option);
    }
    select.value = "333";
}
