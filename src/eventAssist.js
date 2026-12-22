import { getEvent } from "./scramble/wca/events.js";
import {
    NEAR_OFFICIAL_DISCLAIMER,
    OFFICIAL_TNOODLE_VERSION,
    filterPackRowIndexes,
    listPackFacets,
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
        filterRow: root.getElementById("eaFilterRow"),
        filterEvent: root.getElementById("eaFilterEvent"),
        filterRound: root.getElementById("eaFilterRound"),
        filterSet: root.getElementById("eaFilterSet"),
        copyScrambleBtn: root.getElementById("eaCopyScrambleBtn"),
        downloadBtn: root.getElementById("eaDownloadBtn"),
    };

    const eventNames = fillEventSelect(els.genEvent);
    setHint(NEAR_OFFICIAL_DISCLAIMER);

    /** @type {{ pack: object, report: object, index: number, visible: number[], facets: object } | null} */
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
        if (els.filterRow) els.filterRow.hidden = true;
        if (els.copyScrambleBtn) els.copyScrambleBtn.disabled = true;
        if (els.downloadBtn) els.downloadBtn.disabled = true;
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

    function eventLabel(eventId) {
        return eventNames.get(eventId) || getEvent(eventId)?.nameZh || eventId;
    }

    function formatNavLabel(row, visibleIndex, visibleTotal, packIndex, packTotal) {
        const roundPart = row.roundId ? ` · ${row.roundId}` : "";
        const extra = row.extra ? " · 加赛" : "";
        const scope = visibleTotal === packTotal
            ? `${visibleIndex + 1} / ${visibleTotal}`
            : `${visibleIndex + 1} / ${visibleTotal} · 全包 ${packIndex + 1} / ${packTotal}`;
        return `${scope} · ${eventLabel(row.eventId)}${roundPart} · 第 ${row.setIndex} 组 · 第 ${row.attemptIndex} 次${extra}`;
    }

    function currentVisibleIndex() {
        if (!session) return -1;
        return session.visible.indexOf(session.index);
    }

    function renderCurrent() {
        if (!session) return;
        const { pack, report, index, visible } = session;
        const row = pack.rows[index];
        const result = report.results[index];
        const visibleIndex = Math.max(0, visible.indexOf(index));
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
            els.nav.textContent = formatNavLabel(row, visibleIndex, visible.length, index, pack.rows.length);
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
        if (els.prev) els.prev.disabled = visibleIndex <= 0;
        if (els.next) els.next.disabled = visibleIndex >= visible.length - 1;
        if (els.copyScrambleBtn) els.copyScrambleBtn.disabled = !row.scramble;
        if (els.downloadBtn) els.downloadBtn.disabled = !lastPackageJson;
    }

    function fillSelect(select, options, selected) {
        if (!select) return;
        select.replaceChildren();
        for (const option of options) {
            const node = document.createElement("option");
            node.value = option.value;
            node.textContent = option.label;
            select.appendChild(node);
        }
        if (selected && options.some((option) => option.value === selected)) {
            select.value = selected;
        } else if (options[0]) {
            select.value = options[0].value;
        }
    }

    function currentFilter() {
        return {
            eventId: els.filterEvent?.value || "",
            roundId: els.filterRound?.value || "",
            setKey: els.filterSet?.value || "",
        };
    }

    function refreshFilterControls(preferred = {}) {
        if (!session || !els.filterRow) return;
        const { facets } = session;
        const eventOptions = [{ value: "", label: "全部项目" }].concat(
            facets.events.map((eventId) => ({ value: eventId, label: eventLabel(eventId) })),
        );
        fillSelect(els.filterEvent, eventOptions, preferred.eventId || "");
        const eventId = els.filterEvent?.value || "";
        const rounds = eventId
            ? (facets.roundsByEvent[eventId] || [])
            : [...new Set(Object.values(facets.roundsByEvent).flat())];
        const roundOptions = [{ value: "", label: "全部轮次" }].concat(
            rounds.map((roundId) => ({ value: roundId, label: roundId })),
        );
        fillSelect(els.filterRound, roundOptions, preferred.roundId || "");
        const roundId = els.filterRound?.value || "";
        const setKeys = [];
        for (const [key, values] of Object.entries(facets.setsByEventRound)) {
            const [facetEvent, facetRound] = key.split("\t");
            if (eventId && facetEvent !== eventId) continue;
            if (roundId && facetRound !== roundId) continue;
            for (const setKey of values) {
                if (!setKeys.includes(setKey)) setKeys.push(setKey);
            }
        }
        const setOptions = [{ value: "", label: "全部组别" }].concat(
            setKeys.map((setKey) => ({ value: setKey, label: `第 ${setKey} 组` })),
        );
        fillSelect(els.filterSet, setOptions, preferred.setKey || "");
        const useful = facets.events.length > 1
            || rounds.length > 1
            || setKeys.length > 1;
        els.filterRow.hidden = !useful;
    }

    function applyFilter(keepIndex = false) {
        if (!session) return;
        session.visible = filterPackRowIndexes(session.pack, currentFilter());
        if (session.visible.length === 0) {
            session.visible = session.pack.rows.map((_, index) => index);
        }
        if (!keepIndex || !session.visible.includes(session.index)) {
            session.index = session.visible[0];
        }
        renderCurrent();
    }

    function adoptPack(pack, packageJson = "") {
        const report = validateInterchangePack(pack);
        const facets = listPackFacets(pack);
        session = {
            pack,
            report,
            index: 0,
            visible: pack.rows.map((_, index) => index),
            facets,
        };
        lastPackageJson = packageJson || interchangeToPrettyJson(pack.raw || pack);
        if (els.textarea && packageJson) els.textarea.value = packageJson;
        setCopyEnabled(Boolean(lastPackageJson));
        refreshFilterControls();
        applyFilter();
    }

    function unwrapMaybeJsonp(text) {
        const trimmed = String(text || "").trim();
        const match = trimmed.match(/^(?:var\s+)?SCRAMBLES_JSON\s*=\s*([\s\S]*?);?\s*$/);
        return match ? match[1].trim() : trimmed;
    }

    function loadPackFromText(text) {
        const normalized = unwrapMaybeJsonp(text);
        const parsed = parseInterchangeJson(normalized);
        if (!parsed.ok) {
            resetView(parsed.error);
            if (els.status) els.status.dataset.tone = "bad";
            setHint(parsed.error);
            return;
        }
        adoptPack(parsed.pack, typeof normalized === "string" ? normalized : interchangeToPrettyJson(normalized));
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
        if (els.filterRow) els.filterRow.hidden = true;
        if (els.copyScrambleBtn) els.copyScrambleBtn.disabled = true;
        if (els.downloadBtn) els.downloadBtn.disabled = true;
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
        if (!session) return;
        const visibleIndex = currentVisibleIndex();
        if (visibleIndex <= 0) return;
        session.index = session.visible[visibleIndex - 1];
        renderCurrent();
    });

    els.next?.addEventListener("click", () => {
        if (!session) return;
        const visibleIndex = currentVisibleIndex();
        if (visibleIndex < 0 || visibleIndex >= session.visible.length - 1) return;
        session.index = session.visible[visibleIndex + 1];
        renderCurrent();
    });

    els.filterEvent?.addEventListener("change", () => {
        refreshFilterControls({ eventId: els.filterEvent.value });
        applyFilter();
    });
    els.filterRound?.addEventListener("change", () => {
        refreshFilterControls({
            eventId: els.filterEvent?.value || "",
            roundId: els.filterRound.value,
        });
        applyFilter();
    });
    els.filterSet?.addEventListener("change", () => {
        applyFilter();
    });

    els.copyScrambleBtn?.addEventListener("click", async () => {
        if (!session) return;
        const scramble = session.pack.rows[session.index]?.scramble || "";
        if (!scramble) return;
        try {
            await navigator.clipboard.writeText(scramble);
            setHint("已复制本条打乱");
        } catch {
            setHint("复制本条失败，请手动选中打乱文字");
        }
    });

    els.downloadBtn?.addEventListener("click", () => {
        if (!lastPackageJson || !session) return;
        const rawName = session.pack.competitionName || "tdtimer-scrambles";
        const safeName = String(rawName).replace(/[\\/:*?"<>|]+/g, "_").trim() || "tdtimer-scrambles";
        const blob = new Blob([lastPackageJson], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${safeName}.json`;
        link.click();
        URL.revokeObjectURL(url);
        setHint("已下载当前打乱包");
    });

    root.addEventListener("keydown", (event) => {
        if (!session) return;
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            els.prev?.click();
        } else if (event.key === "ArrowRight") {
            event.preventDefault();
            els.next?.click();
        }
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
