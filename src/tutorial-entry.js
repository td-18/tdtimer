// 教程板块页面装配：路线 / 课程目录、理论内容、交互演示与训练入口。
import "./offlineNotice.js";
import { TUTORIAL_LESSONS } from "../data/tutorial-lessons.js";
import { getTwistyPuzzle } from "./algNotation.js";
import { safeLS } from "./storage.js";
import { mountTutorialDemo } from "./tutorialDemo.js";
import {
    TUTORIAL_PROGRESS_KEY,
    buildTutorialTrainingUrl,
    filterTutorialLessons,
    readTutorialProgress,
    resolveLessonFormulas,
    resolveTutorialProject,
    tutorialLessonKey,
    validateTutorialData,
} from "./tutorialModel.js";

let rouxRegistration = null;
function ensureRouxCategories() {
    if (!rouxRegistration) {
        rouxRegistration = import("./rouxCategories.js")
            .then((mod) => {
                mod.registerRouxGeneratedCategories();
                return true;
            })
            .catch(() => false);
    }
    return rouxRegistration;
}

function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

function createSection(title, items, className) {
    const section = document.createElement("section");
    section.className = `tutorialSection ${className || ""}`.trim();
    const heading = document.createElement("h3");
    heading.textContent = title;
    section.appendChild(heading);
    const list = document.createElement("ul");
    items.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        list.appendChild(li);
    });
    section.appendChild(list);
    return section;
}

function createComparisonSection(comp) {
    const section = document.createElement("section");
    section.className = "tutorialSection tutorialCompareSection";
    const heading = document.createElement("h3");
    heading.textContent = "路线对比";
    section.appendChild(heading);

    const wrap = document.createElement("div");
    wrap.className = "tutorialCompareWrap";
    const table = document.createElement("table");
    table.className = "tutorialCompareTable";
    const thead = document.createElement("thead");
    const headTr = document.createElement("tr");
    comp.headers.forEach((text) => {
        const th = document.createElement("th");
        th.textContent = text;
        headTr.appendChild(th);
    });
    thead.appendChild(headTr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    comp.rows.forEach((row) => {
        const tr = document.createElement("tr");
        row.forEach((cell, idx) => {
            const td = document.createElement(idx === 0 ? "th" : "td");
            td.textContent = cell;
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    section.appendChild(wrap);

    if (Array.isArray(comp.evidence) && comp.evidence.length) {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "tutorialEvidenceBtn";
        toggleBtn.setAttribute("aria-expanded", "false");
        toggleBtn.textContent = "查看具体数据论证";

        const panel = document.createElement("div");
        panel.className = "tutorialEvidence";
        panel.hidden = true;
        if (comp.evidenceTitle) {
            const subTitle = document.createElement("h4");
            subTitle.textContent = comp.evidenceTitle;
            panel.appendChild(subTitle);
        }
        const grid = document.createElement("div");
        grid.className = "tutorialEvidenceGrid";
        comp.evidence.forEach((item) => {
            const card = document.createElement("div");
            card.className = "tutorialEvidenceCard";
            const label = document.createElement("strong");
            label.textContent = item.label;
            const value = document.createElement("span");
            value.className = "tutorialEvidenceValue";
            value.textContent = item.value;
            const detail = document.createElement("p");
            detail.textContent = item.detail;
            card.appendChild(label);
            card.appendChild(value);
            card.appendChild(detail);
            grid.appendChild(card);
        });
        panel.appendChild(grid);

        toggleBtn.addEventListener("click", () => {
            const open = panel.hidden;
            panel.hidden = !open;
            toggleBtn.setAttribute("aria-expanded", String(open));
            toggleBtn.textContent = open ? "收起数据论证" : "查看具体数据论证";
        });

        section.appendChild(toggleBtn);
        section.appendChild(panel);
    }

    return section;
}

function loadProgress() {
    return readTutorialProgress(safeLS.get(TUTORIAL_PROGRESS_KEY, {}));
}

function initTutorial() {
    const dom = {
        tracks: document.getElementById("tutorialTracks"),
        intro: document.getElementById("tutorialTrackIntro"),
        filters: document.getElementById("tutorialFilters"),
        lessons: document.getElementById("tutorialLessonList"),
        content: document.getElementById("tutorialLessonContent"),
        progress: document.getElementById("tutorialProgressSummary"),
    };
    if (!dom.tracks || !dom.lessons || !dom.content) return;

    const errors = validateTutorialData(TUTORIAL_LESSONS);
    if (errors.length) {
        dom.content.textContent = `教程数据异常：${errors[0]}`;
        return;
    }

    const params = new URLSearchParams(window.location.search);
    const state = {
        trackId: params.get("track") || TUTORIAL_LESSONS.tracks[0].id,
        project: "",
        lessonId: params.get("lesson") || "",
        progress: loadProgress(),
        demo: null,
    };
    let renderToken = 0;

    const currentTrack = () => TUTORIAL_LESSONS.tracks.find((track) => track.id === state.trackId)
        || TUTORIAL_LESSONS.tracks[0];
    const visibleLessons = (track) => filterTutorialLessons(track, state.project);

    function syncUrl() {
        const track = currentTrack();
        const url = new URL(window.location.href);
        url.searchParams.set("track", track.id);
        if (state.project) url.searchParams.set("project", state.project);
        else url.searchParams.delete("project");
        if (state.lessonId) url.searchParams.set("lesson", state.lessonId);
        else url.searchParams.delete("lesson");
        window.history.replaceState(null, "", url);
    }

    function saveProgress() {
        safeLS.set(TUTORIAL_PROGRESS_KEY, state.progress);
    }

    function learnedCount(track, lessons) {
        return lessons.filter((lesson) => state.progress[tutorialLessonKey(track.id, lesson.id)]).length;
    }

    function renderTracks() {
        clearNode(dom.tracks);
        TUTORIAL_LESSONS.tracks.forEach((track) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "tutorialTrackBtn";
            button.dataset.trackId = track.id;
            const active = track.id === currentTrack().id;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
            const name = document.createElement("strong");
            name.textContent = track.name;
            const tagline = document.createElement("span");
            tagline.textContent = track.tagline;
            button.appendChild(name);
            button.appendChild(tagline);
            button.addEventListener("click", () => selectTrack(track.id));
            dom.tracks.appendChild(button);
        });
    }

    function renderFilters(track) {
        if (!dom.filters) return;
        clearNode(dom.filters);
        const filters = Array.isArray(track.filters) ? track.filters : [];
        dom.filters.hidden = !filters.length;
        if (!filters.length) return;
        [{ id: "", name: "全部" }, ...filters].forEach((filter) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "tutorialFilterBtn";
            button.dataset.project = filter.id;
            const active = filter.id === state.project;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
            button.textContent = filter.name;
            button.addEventListener("click", () => selectProject(filter.id));
            dom.filters.appendChild(button);
        });
    }

    function renderLessonList(track) {
        clearNode(dom.lessons);
        const lessons = visibleLessons(track);
        if (dom.intro) dom.intro.textContent = track.intro || "";
        if (dom.progress) {
            dom.progress.textContent = `已学 ${learnedCount(track, lessons)} / ${lessons.length}`;
        }
        lessons.forEach((lesson, index) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "tutorialLessonBtn";
            button.dataset.lessonId = lesson.id;
            const active = lesson.id === state.lessonId;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
            const num = document.createElement("span");
            num.className = "tutorialLessonNum";
            num.textContent = String(index + 1).padStart(2, "0");
            const title = document.createElement("span");
            title.className = "tutorialLessonTitle";
            title.textContent = lesson.title;
            const learned = Boolean(state.progress[tutorialLessonKey(track.id, lesson.id)]);
            const mark = document.createElement("span");
            mark.className = "tutorialLessonMark";
            mark.textContent = learned ? "✓" : "";
            mark.setAttribute("aria-hidden", "true");
            button.appendChild(num);
            button.appendChild(title);
            button.appendChild(mark);
            button.addEventListener("click", () => selectLesson(lesson.id));
            dom.lessons.appendChild(button);
        });
    }

    function renderTrainingSection(lesson) {
        const targets = lesson.training || [];
        if (!targets.length) return null;
        const section = document.createElement("section");
        section.className = "tutorialSection tutorialTrainingSection";
        const heading = document.createElement("h3");
        heading.textContent = "对应训练";
        section.appendChild(heading);
        const list = document.createElement("div");
        list.className = "tutorialTrainingLinks";
        targets.forEach((target) => {
            const href = buildTutorialTrainingUrl(target);
            if (!href) return;
            const link = document.createElement("a");
            link.className = "tutorialTrainLink";
            link.href = href;
            link.textContent = target.label;
            list.appendChild(link);
        });
        if (!list.childNodes.length) return null;
        section.appendChild(list);
        return section;
    }

    function renderLesson(track, lesson, token) {
        if (state.demo) {
            state.demo.destroy();
            state.demo = null;
        }
        clearNode(dom.content);

        const header = document.createElement("header");
        header.className = "tutorialLessonHeader";
        const eyebrow = document.createElement("p");
        eyebrow.className = "tutorialEyebrow";
        eyebrow.textContent = track.name;
        const title = document.createElement("h2");
        title.textContent = lesson.title;
        const brief = document.createElement("p");
        brief.className = "tutorialBrief";
        brief.textContent = lesson.brief;
        const learnBtn = document.createElement("button");
        learnBtn.type = "button";
        learnBtn.className = "tutorialLearnBtn";
        const lessonKey = tutorialLessonKey(track.id, lesson.id);
        const syncLearnBtn = () => {
            const learned = Boolean(state.progress[lessonKey]);
            learnBtn.classList.toggle("learned", learned);
            learnBtn.setAttribute("aria-pressed", String(learned));
            learnBtn.textContent = learned ? "已学完 ✓" : "标记已学完";
        };
        learnBtn.addEventListener("click", () => {
            if (state.progress[lessonKey]) delete state.progress[lessonKey];
            else state.progress[lessonKey] = true;
            saveProgress();
            syncLearnBtn();
            renderLessonList(track);
        });
        syncLearnBtn();
        header.appendChild(eyebrow);
        header.appendChild(title);
        header.appendChild(brief);
        header.appendChild(learnBtn);
        dom.content.appendChild(header);

        const goal = document.createElement("section");
        goal.className = "tutorialGoal";
        const goalLabel = document.createElement("span");
        goalLabel.textContent = "本步目标";
        const goalText = document.createElement("p");
        goalText.textContent = lesson.goal;
        goal.appendChild(goalLabel);
        goal.appendChild(goalText);
        dom.content.appendChild(goal);

        dom.content.appendChild(createSection("要点", lesson.points, "tutorialPoints"));
        dom.content.appendChild(createSection("操作步骤", lesson.steps, "tutorialSteps"));
        dom.content.appendChild(createSection("常见错误", lesson.mistakes, "tutorialMistakes"));
        if (lesson.comparison) dom.content.appendChild(createComparisonSection(lesson.comparison));

        const formulas = resolveLessonFormulas(lesson, window.FormulaDB);
        if (formulas.length) {
            const demoSection = document.createElement("section");
            demoSection.className = "tutorialSection tutorialDemoSection";
            const heading = document.createElement("h3");
            heading.textContent = "公式演示";
            const demoMount = document.createElement("div");
            demoMount.className = "tutorialDemoMount";
            demoSection.appendChild(heading);
            demoSection.appendChild(demoMount);
            dom.content.appendChild(demoSection);
            const puzzleKey = lesson.formulaRefs && lesson.formulaRefs[0]
                ? lesson.formulaRefs[0].puzzle
                : (lesson.formulas && lesson.formulas[0] && lesson.formulas[0].puzzle) || "3x3";
            state.demo = mountTutorialDemo(demoMount, {
                puzzleKey,
                twistyPuzzle: getTwistyPuzzle(puzzleKey),
                formulas,
            });
        }

        const trainingSection = renderTrainingSection(lesson);
        if (trainingSection) dom.content.appendChild(trainingSection);

        if (token !== renderToken) return;
    }

    async function selectLesson(lessonId) {
        const track = currentTrack();
        const lessons = visibleLessons(track);
        const lesson = lessons.find((item) => item.id === lessonId) || lessons[0];
        if (!lesson) return;
        state.lessonId = lesson.id;
        renderToken += 1;
        const token = renderToken;
        if (track.id === "roux") await ensureRouxCategories();
        if (token !== renderToken) return;
        renderFilters(track);
        renderLessonList(track);
        renderLesson(track, lesson, token);
        syncUrl();
    }

    function selectProject(projectId) {
        const track = currentTrack();
        const nextProject = resolveTutorialProject(track, projectId);
        if (nextProject === state.project) return;
        state.project = nextProject;
        const lessons = visibleLessons(track);
        if (lessons.some((lesson) => lesson.id === state.lessonId)) {
            renderFilters(track);
            renderLessonList(track);
            syncUrl();
            return;
        }
        selectLesson(lessons[0].id);
    }

    async function selectTrack(trackId) {
        const track = TUTORIAL_LESSONS.tracks.find((item) => item.id === trackId);
        if (!track) return;
        state.trackId = track.id;
        state.project = "";
        state.lessonId = "";
        renderTracks();
        await selectLesson(track.lessons[0].id);
    }

    renderTracks();
    const initialTrack = currentTrack();
    state.project = resolveTutorialProject(initialTrack, params.get("project"));
    const initialLessons = visibleLessons(initialTrack);
    const initialLesson = initialLessons.find((lesson) => lesson.id === state.lessonId) || initialLessons[0];
    selectLesson(initialLesson.id);
}

initTutorial();
