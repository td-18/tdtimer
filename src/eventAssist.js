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
import { readExportBytes } from "./eventAssistZip.js";

export function initEventAssist(root = document) {
    const els = {
        file: root.getElementById("eaFile"),
        textarea: root.getElementById("eaJson"),
        parseBtn: root.getElementById("eaParseBtn"),
        clearBtn: root.getElementById("eaClearBtn"),
        copyBtn: root.getElementById("eaCopyBtn"),
        meta: root.getElementById("eaMeta"),
        status: root.getElementById("eaStatus"),
        hint: root.getElementById("eaHint"),
        nav: root.getElementById("eaNav"),
        scramble: root.getElementById("eaScramble"),
        check: root.getElementById("eaCheck"),
        details: root.getElementById("eaDetails"),
        prev: root.getElementById("eaPrev"),
        next: root.getElementById("eaNext"),
        genName: root.getElementById("eaGenName"),
        genEvent: root.getElementById("eaGenEvent"),
        genGroups: root.getElementById("eaGenGroups"),
        genFormat: root.getElementById("eaGenFormat"),
        genExtras: root.getElementById("eaGenExtras"),
        genBtn: root.getElementById("eaGenBtn"),
        zipPasswordRow: root.getElementById("eaZipPasswordRow"),
        zipPassword: root.getElementById("eaZipPassword"),
        zipUnlockBtn: root.getElementById("eaZipUnlockBtn"),
    };

    const eventNames = fillEventSelect(els.genEvent);
    setHint(NEAR_OFFICIAL_DISCLAIMER);

    /** @type {{ pack: object, report: object, index: number } | null} */
    let session = null;
    let lastPackageJson = "";
    let stageToken = 0;
    /** @type {Uint8Array | null} */
    let pendingZipBytes = null;

    function setHint(text) {
        if (els.hint) els.hint.textContent = text || "";
    }

    function setCopyEnabled(enabled) {
        if (els.copyBtn) els.copyBtn.disabled = !enabled;
    }

    function setPasswordPrompt(visible) {
        if (els.zipPasswordRow) els.zipPasswordRow.hidden = !visible;
        if (!visible && els.zipPassword) els.zipPassword.value = "";
    }

    function resetView(message) {
        session = null;
        lastPackageJson = "";
        pendingZipBytes = null;
        setPasswordPrompt(false);
        setCopyEnabled(false);
        if (els.meta) els.meta.textContent = "";
        if (els.status) {
            els.status.textContent = message || "选好项目后点「生成打乱」";
            delete els.status.dataset.tone;
        }
        if (els.nav) els.nav.textContent = "";
        if (els.scramble) els.scramble.textContent = "生成或打开文件后，打乱会显示在这里";
        if (els.check) els.check.replaceChildren();
        if (els.details) els.details.open = false;
        if (els.prev) els.prev.disabled = true;
        if (els.next) els.next.disabled = true;
    }

    function humanStatus(report) {
        const kind =
            report.programKind === "near-official"
                ? "近官方"
                : report.programKind === "official"
                  ? report.isCurrentOfficial
                      ? "官方程序"
                      : "官方程序（版本非当前）"
                  : report.programKind === "unknown"
                    ? "来源未标明"
                    : "无版本信息";

        const hasPackWarnings = (report.packWarnings || []).length > 0;
        if (!report.ok) {
            return { text: `${kind} · 记号有问题`, tone: "bad" };
        }
        if (report.warned || hasPackWarnings) {
            return { text: `${kind} · 记号基本正常（有提示）`, tone: "warn" };
        }
        return { text: `${kind} · 记号正常`, tone: "ok" };
    }

    function formatNavLabel(row, index, total) {
        const eventLabel = eventNames.get(row.eventId) || row.eventId;
        const roundPart = row.roundId ? ` · ${row.roundId}` : "";
        const extra = row.extra ? " · 加赛" : "";
        return `${index + 1} / ${total} · ${eventLabel}${roundPart} · 第 ${row.setIndex} 组 · 第 ${row.attemptIndex} 次${extra}`;
    }

    function renderCurrent() {
        if (!session) return;
        const { pack, report, index } = session;
        const row = pack.rows[index];
        const result = report.results[index];
        const summary = summarizeValidation(report);
        const status = humanStatus(report);

        if (els.status) {
            els.status.textContent = status.text;
            els.status.dataset.tone = status.tone;
        }
        if (els.meta) {
            els.meta.textContent = `${pack.competitionName || "练习打乱"} · 共 ${pack.rows.length} 条`;
        }
        if (els.nav) {
            els.nav.textContent = formatNavLabel(row, index, pack.rows.length);
        }
        if (els.scramble) {
            els.scramble.textContent = row.scramble || "（空）";
        }
        if (els.check) {
            els.check.replaceChildren();

            const overview = document.createElement("p");
            overview.className = "ea-msg";
            overview.textContent = [
                summary.programLabel,
                summary.summary,
                `官网当前官方版：${OFFICIAL_TNOODLE_VERSION}`,
            ].join(" · ");
            els.check.appendChild(overview);

            for (const note of report.packWarnings || []) {
                const p = document.createElement("p");
                p.className = "ea-msg ea-msg-warn";
                p.textContent = note.message || note.code;
                els.check.appendChild(p);
            }

            const badge = document.createElement("div");
            badge.className = `ea-badge ${result.ok ? "ea-badge-ok" : "ea-badge-bad"}`;
            badge.textContent = result.ok ? "本条记号正常" : "本条记号有问题";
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
                p.textContent = "记法校验通过。大阶与五魔不做状态模型还原；深度状态证明未启用。";
                els.check.appendChild(p);
            }
        }
        if (els.details) {
            const hasPackWarnings = (report.packWarnings || []).length > 0;
            els.details.open = !result.ok || result.warnings.length > 0 || hasPackWarnings;
        }
        if (els.prev) els.prev.disabled = index <= 0;
        if (els.next) els.next.disabled = index >= pack.rows.length - 1;
    }

    function adoptPack(pack, packageJson = "") {
        const report = validateInterchangePack(pack);
        session = { pack, report, index: 0 };
        lastPackageJson = packageJson || interchangeToPrettyJson(pack.raw || pack);
        if (els.textarea && packageJson) els.textarea.value = packageJson;
        setCopyEnabled(Boolean(lastPackageJson));
        renderCurrent();
    }

    function loadPackFromText(text) {
        const parsed = parseInterchangeJson(text);
        if (!parsed.ok) {
            resetView(parsed.error);
            if (els.status) els.status.dataset.tone = "bad";
            setHint(parsed.error);
            return;
        }
        adoptPack(parsed.pack, typeof text === "string" ? text : interchangeToPrettyJson(text));
        setHint(NEAR_OFFICIAL_DISCLAIMER);
    }

    async function loadExportBytes(bytes, password = "") {
        const token = ++stageToken;
        const extracted = await readExportBytes(bytes, { password });
        if (token !== stageToken) return;
        if (!extracted.ok) {
            pendingZipBytes = extracted.needsPassword ? bytes : null;
            setPasswordPrompt(Boolean(extracted.needsPassword));
            resetViewKeepPassword(extracted.error);
            if (els.status) els.status.dataset.tone = "bad";
            setHint(extracted.error);
            if (extracted.needsPassword) els.zipPassword?.focus();
            return;
        }
        pendingZipBytes = null;
        setPasswordPrompt(false);
        if (els.textarea) els.textarea.value = extracted.text;
        loadPackFromText(extracted.text);
        if (extracted.source === "zip") {
            const name = extracted.entryName ? `（${extracted.entryName}）` : "";
            setHint(`已从 ZIP 读取 Interchange JSON${name}。${NEAR_OFFICIAL_DISCLAIMER}`);
        }
    }

    function resetViewKeepPassword(message) {
        session = null;
        lastPackageJson = "";
        setCopyEnabled(false);
        if (els.meta) els.meta.textContent = "";
        if (els.status) {
            els.status.textContent = message || "选好项目后点「生成打乱」";
            delete els.status.dataset.tone;
        }
        if (els.nav) els.nav.textContent = "";
        if (els.scramble) els.scramble.textContent = "生成或打开文件后，打乱会显示在这里";
        if (els.check) els.check.replaceChildren();
        if (els.details) els.details.open = false;
        if (els.prev) els.prev.disabled = true;
        if (els.next) els.next.disabled = true;
    }

    els.file?.addEventListener("change", async () => {
        const file = els.file.files?.[0];
        if (!file) return;
        const bytes = new Uint8Array(await file.arrayBuffer());
        await loadExportBytes(bytes, els.zipPassword?.value || "");
    });

    els.zipUnlockBtn?.addEventListener("click", async () => {
        if (!pendingZipBytes) return;
        await loadExportBytes(pendingZipBytes, els.zipPassword?.value || "");
    });

    els.zipPassword?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            els.zipUnlockBtn?.click();
        }
    });

    els.parseBtn?.addEventListener("click", () => {
        stageToken += 1;
        loadPackFromText(els.textarea?.value || "");
    });

    els.clearBtn?.addEventListener("click", () => {
        stageToken += 1;
        if (els.textarea) els.textarea.value = "";
        if (els.file) els.file.value = "";
        pendingZipBytes = null;
        setPasswordPrompt(false);
        resetView("已清空");
        setHint(NEAR_OFFICIAL_DISCLAIMER);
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
        const token = ++stageToken;
        pendingZipBytes = null;
        setPasswordPrompt(false);
        els.genBtn.disabled = true;
        setHint("生成中…");
        try {
            const pack = await generateNearOfficialPack({
                competitionName: els.genName?.value,
                eventId: els.genEvent?.value,
                groupCount: els.genGroups?.value,
                format: els.genFormat?.value,
                extraCount: els.genExtras?.value,
            });
            if (token !== stageToken) return;
            const json = interchangeToPrettyJson(pack.interchange);
            const parsed = parseInterchangeJson(pack.interchange);
            if (!parsed.ok) {
                if (!session) {
                    resetView(parsed.error);
                    if (els.status) els.status.dataset.tone = "bad";
                }
                setHint(parsed.error);
                return;
            }
            adoptPack(parsed.pack, json);
            setHint(pack.disclaimer || NEAR_OFFICIAL_DISCLAIMER);
        } catch (error) {
            if (token !== stageToken) return;
            const message = error.message || String(error);
            if (!session) {
                resetView(message);
                if (els.status) els.status.dataset.tone = "bad";
            }
            setHint(message);
        } finally {
            els.genBtn.disabled = false;
        }
    });

    els.copyBtn?.addEventListener("click", async () => {
        if (!lastPackageJson) return;
        try {
            await navigator.clipboard.writeText(lastPackageJson);
            setHint("已复制当前打乱包");
        } catch {
            if (els.textarea) els.textarea.value = lastPackageJson;
            setHint("复制失败，已填入下方文本框，请手动全选复制");
        }
    });

    resetView();
}

function fillEventSelect(select) {
    const names = new Map();
    if (!select) return names;
    for (const event of listNearOfficialEvents()) {
        const label = event.nameZh || event.id;
        names.set(event.id, label);
        const option = document.createElement("option");
        option.value = event.id;
        option.textContent = label;
        select.appendChild(option);
    }
    select.value = "333";
    return names;
}
