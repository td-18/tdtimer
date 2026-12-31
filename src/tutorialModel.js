// 教程板块纯逻辑：课程校验、公式解析、演示步骤与训练链接。
// 页面只负责装配；不在这里直接读写 DOM 或 localStorage。
import { invertAlg } from "./algInverse.js";
import { RENAMED_CATS } from "./formulaSets.js";

export const TUTORIAL_PROGRESS_KEY = "td_tutorial_progress_v1";
const DEFAULT_FORMULA_LIMIT = 4;

function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
}

function isStringList(value) {
    return Array.isArray(value) && value.every(isNonEmptyString);
}

function validFormula(formula) {
    return formula && isNonEmptyString(formula.name) && isNonEmptyString(formula.alg);
}

function validRef(ref) {
    if (!ref || !isNonEmptyString(ref.puzzle) || !isNonEmptyString(ref.cat)) return false;
    if (ref.names !== undefined && !isStringList(ref.names)) return false;
    if (ref.limit !== undefined && !(Number.isInteger(ref.limit) && ref.limit > 0)) return false;
    return true;
}

function validTraining(target) {
    if (!target || !isNonEmptyString(target.label)) return false;
    if (target.bridge) return isNonEmptyString(target.cat);
    return isNonEmptyString(target.puzzle) && isNonEmptyString(target.group) && isNonEmptyString(target.cat);
}

function validComparison(comp) {
    if (!comp || !isStringList(comp.headers) || comp.headers.length < 2) return false;
    if (!Array.isArray(comp.rows) || !comp.rows.length) return false;
    if (!comp.rows.every((row) => isStringList(row) && row.length === comp.headers.length)) return false;
    if (comp.evidence !== undefined) {
        if (!Array.isArray(comp.evidence) || !comp.evidence.length) return false;
        if (!comp.evidence.every((item) => item && isNonEmptyString(item.label) && isNonEmptyString(item.value) && isNonEmptyString(item.detail))) {
            return false;
        }
    }
    return true;
}

function validFilter(filter) {
    return Boolean(filter) && isNonEmptyString(filter.id) && isNonEmptyString(filter.name);
}

// 校验课程数据是否完整；返回错误列表，空数组表示通过。
export function validateTutorialData(data) {
    const errors = [];
    if (!data || !Array.isArray(data.tracks) || !data.tracks.length) {
        return ["缺少 tracks 数组"];
    }
    const trackIds = new Set();
    const lessonIds = new Set();
    data.tracks.forEach((track, trackIndex) => {
        const label = `tracks[${trackIndex}]`;
        if (!track || !isNonEmptyString(track.id)) {
            errors.push(`${label} 缺少 id`);
            return;
        }
        if (trackIds.has(track.id)) errors.push(`路线 id 重复：${track.id}`);
        trackIds.add(track.id);
        ["name", "tagline", "intro"].forEach((field) => {
            if (!isNonEmptyString(track[field])) errors.push(`${track.id} 缺少 ${field}`);
        });
        if (!Array.isArray(track.lessons) || !track.lessons.length) {
            errors.push(`${track.id} 没有课程`);
            return;
        }
        track.lessons.forEach((lesson, lessonIndex) => {
            const lessonLabel = `${track.id}.lessons[${lessonIndex}]`;
            if (!lesson || !isNonEmptyString(lesson.id)) {
                errors.push(`${lessonLabel} 缺少 id`);
                return;
            }
            if (lessonIds.has(lesson.id)) errors.push(`课程 id 重复：${lesson.id}`);
            lessonIds.add(lesson.id);
            ["title", "brief", "goal"].forEach((field) => {
                if (!isNonEmptyString(lesson[field])) errors.push(`${lesson.id} 缺少 ${field}`);
            });
            ["points", "steps", "mistakes"].forEach((field) => {
                if (!isStringList(lesson[field]) || !lesson[field].length) {
                    errors.push(`${lesson.id} 的 ${field} 必须是非空字符串数组`);
                }
            });
            if (lesson.formulas !== undefined && (!Array.isArray(lesson.formulas) || !lesson.formulas.every(validFormula))) {
                errors.push(`${lesson.id} 的 formulas 格式不正确`);
            }
            if (lesson.formulaRefs !== undefined && (!Array.isArray(lesson.formulaRefs) || !lesson.formulaRefs.every(validRef))) {
                errors.push(`${lesson.id} 的 formulaRefs 格式不正确`);
            }
            if (lesson.training !== undefined && (!Array.isArray(lesson.training) || !lesson.training.every(validTraining))) {
                errors.push(`${lesson.id} 的 training 格式不正确`);
            }
            if (lesson.comparison !== undefined && !validComparison(lesson.comparison)) {
                errors.push(`${lesson.id} 的 comparison 格式不正确`);
            }
        });
        if (track.filters !== undefined) {
            if (!Array.isArray(track.filters) || !track.filters.length) {
                errors.push(`${track.id} 的 filters 必须是非空数组`);
                return;
            }
            const filterIds = new Set();
            track.filters.forEach((filter, filterIndex) => {
                if (!validFilter(filter)) {
                    errors.push(`${track.id}.filters[${filterIndex}] 缺少 id 或 name`);
                    return;
                }
                if (filterIds.has(filter.id)) errors.push(`${track.id} 筛选 id 重复：${filter.id}`);
                filterIds.add(filter.id);
            });
            track.lessons.forEach((lesson) => {
                if (!lesson || !filterIds.has(lesson.project)) {
                    errors.push(`${track.id}/${lesson && lesson.id} 的 project 不在 filters 中`);
                }
            });
            filterIds.forEach((filterId) => {
                if (!track.lessons.some((lesson) => lesson && lesson.project === filterId)) {
                    errors.push(`${track.id} 筛选 ${filterId} 没有课程`);
                }
            });
        } else if (track.lessons.some((lesson) => lesson && lesson.project !== undefined)) {
            errors.push(`${track.id} 有课程声明了 project，但路线没有 filters`);
        }
    });
    return errors;
}

// 把 URL 或状态里的项目 id 收敛成当前路线有效的筛选；无效或为空表示「全部」。
export function resolveTutorialProject(track, projectId) {
    if (!projectId || !track || !Array.isArray(track.filters)) return "";
    return track.filters.some((filter) => filter.id === projectId) ? projectId : "";
}

// 按项目筛选路线课程；未选项目或项目无效时返回整条路线的课程。
export function filterTutorialLessons(track, projectId) {
    const lessons = track && Array.isArray(track.lessons) ? track.lessons : [];
    const validId = resolveTutorialProject(track, projectId);
    if (!validId) return lessons;
    return lessons.filter((lesson) => lesson.project === validId);
}

// 按项目与分类取公式行；同时支持展示名（非标 / 伪槽）与数据原始键。
export function tutorialCategoryRows(db, puzzleKey, catKey) {
    const puzzle = db && db[puzzleKey];
    if (!puzzle) return [];
    if (Array.isArray(puzzle[catKey])) return puzzle[catKey];
    const raw = Object.entries(RENAMED_CATS).find(([, renamed]) => renamed === catKey)?.[0];
    if (raw && Array.isArray(puzzle[raw])) return puzzle[raw];
    return [];
}

function pickRows(rows, names) {
    if (!names) return rows;
    const map = new Map(rows.map((row) => [row[0], row]));
    return names.map((name) => map.get(name)).filter(Boolean);
}

// 解析一节课的演示公式：显式公式在前，分类引用按顺序追加，按名称或数量截取。
export function resolveLessonFormulas(lesson, db) {
    const out = [];
    const seen = new Set();
    const push = (name, alg) => {
        if (!isNonEmptyString(name) || !isNonEmptyString(alg)) return;
        const key = `${name}|${alg}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ name, alg });
    };
    (lesson.formulas || []).forEach((formula) => push(formula.name, formula.alg));
    (lesson.formulaRefs || []).forEach((ref) => {
        const rows = tutorialCategoryRows(db, ref.puzzle, ref.cat);
        const selected = pickRows(rows, ref.names);
        const limited = ref.names ? selected : selected.slice(0, ref.limit || DEFAULT_FORMULA_LIMIT);
        limited.forEach((row) => push(row[0], row[1]));
    });
    return out;
}

function encodeQuery(params) {
    const search = new URLSearchParams();
    Object.keys(params).forEach((key) => {
        const value = params[key];
        if (value === undefined || value === null || value === "") return;
        search.set(key, String(value));
    });
    return search.toString();
}

// 教程按钮 → 训练广场 / 桥式页地址。训练广场的公式训练带 autostart=1 进入后直接开始。
export function buildTutorialTrainingUrl(target) {
    if (!target || !validTraining(target)) return "";
    if (target.bridge) {
        return `bridge.html?${encodeQuery({ view: "training", cat: target.cat })}`;
    }
    return `training.html?${encodeQuery({
        puzzle: target.puzzle,
        group: target.group,
        cat: target.cat,
        autostart: "1",
    })}`;
}

export function parseTrainingQuery(search) {
    const params = new URLSearchParams(search || "");
    const puzzle = params.get("puzzle") || "";
    const group = params.get("group") || "";
    if (!puzzle || !group) return null;
    return {
        puzzle,
        group,
        cat: params.get("cat") || "",
        autostart: params.get("autostart") === "1",
    };
}

export function parseBridgeQuery(search) {
    const params = new URLSearchParams(search || "");
    return {
        view: params.get("view") === "training" ? "training" : "formula",
        cat: params.get("cat") || "",
    };
}

export function splitAlgMoves(alg) {
    return String(alg || "").trim().split(/\s+/).filter(Boolean);
}

// 第 stepIndex 步演示状态：先把公式求逆得到题目状态，再执行公式前 stepIndex 步。
export function buildDemoSetupAlg(alg, stepIndex = 0) {
    const moves = splitAlgMoves(alg);
    const clamped = Math.max(0, Math.min(moves.length, Math.floor(Number(stepIndex) || 0)));
    const prefix = moves.slice(0, clamped).join(" ");
    return [invertAlg(alg), prefix].filter(Boolean).join(" ");
}

export function tutorialLessonKey(trackId, lessonId) {
    return `${trackId}/${lessonId}`;
}

export function readTutorialProgress(raw) {
    if (!raw || Array.isArray(raw) || typeof raw !== "object") return {};
    const out = {};
    Object.keys(raw).forEach((key) => {
        if (raw[key]) out[key] = true;
    });
    return out;
}
