import test from "node:test";
import assert from "node:assert/strict";
import { HOLD_MS, calcA, bestA, effectiveTimeMs, renderStats } from "../src/stats.js";
import { safeLS } from "../src/storage.js";
import { createRoundSaver } from "../src/competition.js";
import { initTimer } from "../src/timer.js";
import { state } from "../src/state.js";
import { recordsKey, loadRecords, deleteRecord, setPenalty, setComment } from "../src/records.js";

function install(t, globals) {
    for (const [key, value] of Object.entries(globals)) {
        const old = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, value });
        t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
    }
}

test("比赛历史读取异常时禁止覆盖，写满后重试合并最新历史且不重复", t => {
    let button;
    const round = date => ({ date, mode: "offline", attempts: Array(5).fill({ time: 10000, penalty: "" }) });
    let raw = "broken";
    let writes = 0;
    let renders = 0;
    install(t, { document: {
        createElement: () => ({ style: {}, remove() { button = null; } }),
        body: { append(el) { button = el; } },
    }, localStorage: {
        getItem: () => raw,
        setItem(key, value) {
            if (++writes === 1) throw Error("quota");
            raw = value;
        },
    } });
    const save = createRoundSaver(() => renders++);
    save(round("第一轮"));
    assert.equal(writes, 0);
    raw = "[]";
    save(round("第二轮"));
    assert.equal(renders, 0);
    raw = JSON.stringify([round("其他页")]);
    button.onclick();
    assert.equal(button, null);
    assert.equal(renders, 1);
    assert.deepEqual(JSON.parse(raw).map(r => r.date), ["第二轮", "第一轮", "其他页"]);
});

test("比赛历史待写入按入队时的项目 key 落盘，切项目重试不会串库", t => {
    let button;
    let failOnce = true;
    const store = new Map([
        ["td_competition_3x3x3", "[]"],
        ["td_competition_333fm", "[]"],
    ]);
    const round = (date, eventId) => ({
        date,
        mode: "offline",
        eventId,
        attempts: Array(eventId === "333fm" ? 3 : 5).fill(
            eventId === "333fm" ? { moves: 28, penalty: "" } : { time: 10000, penalty: "" }
        ),
    });
    install(t, { document: {
        createElement: () => ({ style: {}, remove() { button = null; } }),
        body: { append(el) { button = el; } },
    }, localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem(key, value) {
            if (failOnce && key === "td_competition_3x3x3") {
                failOnce = false;
                store.set(key, "broken");
                throw Error("quota");
            }
            store.set(key, value);
        },
    } });

    let currentKey = "td_competition_3x3x3";
    const save = createRoundSaver(() => {}, () => currentKey);
    save(round("三阶轮", "333"));
    assert.equal(store.get("td_competition_3x3x3"), "broken");

    currentKey = "td_competition_333fm";
    store.set("td_competition_3x3x3", "[]");
    button.onclick();

    assert.deepEqual(JSON.parse(store.get("td_competition_3x3x3")).map((r) => r.date), ["三阶轮"]);
    assert.deepEqual(JSON.parse(store.get("td_competition_333fm")), []);
});

test("比赛历史某一项目不可读时，其他项目待写入仍可单独落盘", t => {
    let button;
    const store = new Map([
        ["td_competition_3x3x3", "broken"],
        ["td_competition_333fm", "[]"],
    ]);
    const round = (date, eventId) => ({
        date,
        mode: "offline",
        eventId,
        attempts: Array(eventId === "333fm" ? 3 : 5).fill(
            eventId === "333fm" ? { moves: 28, penalty: "" } : { time: 10000, penalty: "" }
        ),
    });
    install(t, { document: {
        createElement: () => ({ style: {}, remove() { button = null; } }),
        body: { append(el) { button = el; } },
    }, localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem(key, value) { store.set(key, value); },
    } });

    let currentKey = "td_competition_3x3x3";
    const save = createRoundSaver(() => {}, () => currentKey);
    save(round("三阶坏库", "333"));
    assert.equal(store.get("td_competition_3x3x3"), "broken");
    assert.ok(button);

    currentKey = "td_competition_333fm";
    save(round("最少步轮", "333fm"));
    assert.deepEqual(JSON.parse(store.get("td_competition_333fm")).map((r) => r.date), ["最少步轮"]);
    assert.equal(store.get("td_competition_3x3x3"), "broken");
    assert.ok(button);
});

test("训练数据部分写入失败恢复旧值，重试成功，其他标签页修改后拒绝覆盖", t => {
    const store = new Map([["count", "[1]"]]);
    let full = true;
    install(t, { localStorage: {
        getItem: key => store.get(key) ?? null,
        removeItem: key => store.delete(key),
        setItem(key, value) {
            if (key === "seen" && full) throw Error("quota");
            store.set(key, value);
        },
    } });
    const batch = safeLS.snapshot(["count", "queue", "seen"]);
    const changes = { count: [2], queue: ["B"], seen: [["A", 1]] };
    assert.equal(batch.save(changes), false);
    assert.deepEqual([...store], [["count", "[1]"]]);
    full = false;
    assert.equal(batch.save(changes), true);
    store.set("queue", "[9]");
    assert.equal(batch.save({ count: [3], queue: [] }), false);
    assert.equal(store.get("queue"), "[9]");
    assert.equal(store.get("count"), "[2]");
    store.set("seen", "broken");
    assert.equal(safeLS.snapshot(["seen"]), null);
});

test("另一页新增成绩后旧详情不能误删或修改新成绩", t => {
    const target = { key: recordsKey(), index: 0, row: { time: 10000 } };
    const rows = [{ time: 9000 }, target.row];
    const node = { click() {}, appendChild() {}, setAttribute() {}, remove() {} };
    let warnings = 0;
    install(t, { document: { getElementById: () => node, createElement: () => ({ ...node }) },
        alert() { warnings++; } });
    t.mock.method(safeLS, "get", () => structuredClone(rows));
    const write = t.mock.method(safeLS, "set", () => true);
    deleteRecord(target);
    setPenalty(target, "+2");
    assert.equal(warnings, 2);
    assert.equal(write.mock.callCount(), 0);
});

test("异常成绩不计为零，新增、改判、删除和换组后最佳平均与全量一致", t => {
    for (const v of [null, "", "  ", false, [], -1]) assert.equal(effectiveTimeMs(v), null);
    assert.equal(effectiveTimeMs("10000", "+2"), 12000);
    const nodes = {};
    install(t, { document: { getElementById: id => nodes[id] ??= {} } });
    const rows = Array.from({ length: 120 }, (_, i) => ({ time: 10000 + i * 37 }));
    function check() {
        renderStats(rows);
        for (const n of [3, 5, 12, 50, 100]) {
            const result = bestA(rows, n);
            const id = n === 3 ? "bestMo3" : `bestAo${n}`;
            assert.equal(nodes[id].textContent, result === null ? "-" : (result / 1000).toFixed(2));
        }
    }
    check();
    rows.unshift({ time: 8000 }, { time: 9000 });
    check();
    rows[1].penalty = "DNF";
    check();
    rows.splice(3, 2);
    check();
    rows.splice(0, rows.length, { time: null }, { time: 12000 });
    check();
    assert.equal(nodes.bestSingle.textContent, "12.00");
    assert.equal(nodes.curSingle.textContent, "-");
});

test("mo3 包含全部三次和罚时，历史最佳跳过 DNF 窗口", () => {
    const rows = [10000, 11000, 28000].map(time => ({ time }));
    rows[2].penalty = "+2";
    assert.equal(calcA(rows, 3), 17000);
    rows.unshift({ time: 0, penalty: "DNF" });
    assert.equal(calcA(rows, 3), null);
    assert.equal(bestA(rows, 3), 17000);
});

test("观察误触、跨阈值松手、快照和存储重试", t => {
    let now = 0;
    let full = true;
    const store = new Map();
    const nodes = { timeDisplay: {}, historyPanel: { style: {} }, curSingle: {} };
    const control = {};
    const doc = Object.assign(new EventTarget(), {
        getElementById: id => nodes[id], querySelector: () => null, querySelectorAll: () => [control],
        createElement: () => ({ style: {}, remove() { delete nodes[this.id]; } }),
        body: { append(el) { nodes[el.id] = el; } },
    });
    const globals = { document: doc, window: new EventTarget(), requestAnimationFrame: () => 1,
        cancelAnimationFrame() {}, localStorage: {
            getItem: key => store.get(key) ?? null,
            setItem(key, value) { if (full) throw Error("quota"); store.set(key, value); },
        } };
    install(t, globals);
    t.mock.method(performance, "now", () => now);
    const delays = [];
    let ready;
    t.mock.method(globalThis, "setTimeout", (fn, ms) => { if (ms === HOLD_MS) ready = fn; else delays.push(ms); return 1; });
    t.mock.method(globalThis, "setInterval", () => 1);
    const timer = initTimer();
    const key = recordsKey();
    const press = type => doc.dispatchEvent(Object.assign(new Event(type), { code: "Space" }));
    const down = () => press("keydown");
    const up = () => press("keyup");
    down(); up();
    assert.equal(ready, undefined);
    state.observe = true;
    state.scramble = "R U";
    down(); up();
    now = 1200; down(); up();
    assert.equal(nodes.timeDisplay.textContent, "14");
    // 8 s / 12 s 蜂鸣按剩余时间定点调度，不等 100 ms 轮询
    assert.deepEqual(delays.splice(0), [8000, 12000]);
    now = 14800; down(); ready(); now = 15400; up();
    assert.ok(timer.isRunning() && control.disabled);
    state.scramble = "F";
    now += 2114; down(); up();
    assert.equal(nodes.timeDisplay.textContent, "4.11");
    assert.equal(nodes.curSingle.textContent, "4.11");
    assert.equal(loadRecords()[0].scramble, "R U");
    assert.equal(store.size, 0);
    full = false;
    state.trainMode = ["3x3", "CFOP"];
    nodes.retryRecords.onclick();
    assert.equal(JSON.parse(store.get(key))[0].penalty, "+2");
    assert.equal(loadRecords().length, 0);
    state.trainMode = null;
    state.scramble = "F R";
    down(); up(); down(); ready(); now += 17000; up();
    assert.equal(loadRecords()[0].penalty, "DNF");
    assert.equal(timer.isRunning(), false);
    assert.equal(control.disabled, false);
});

test("观察蜂鸣定点与轮询同时到点时只响一次", t => {
    let now = 0;
    const store = new Map([[
        "td_timer_prefs_v1",
        JSON.stringify([{ observe: true, hideRunningTime: false, sound: true }]),
    ]]);
    const nodes = { timeDisplay: {}, historyPanel: { style: {} }, curSingle: {} };
    const doc = Object.assign(new EventTarget(), {
        getElementById: id => nodes[id], querySelector: () => null, querySelectorAll: () => [],
        createElement: () => ({ style: {}, remove() {} }),
        body: { append() {} },
    });
    let beeps = 0;
    class FakeAudioContext {
        constructor() {
            this.state = "running";
            this.currentTime = 0;
            this.destination = {};
        }
        createOscillator() {
            return { frequency: {}, connect() {}, start() { beeps++; }, stop() {} };
        }
        createGain() { return { gain: {}, connect() {} }; }
    }
    install(t, {
        document: doc, window: new EventTarget(), AudioContext: FakeAudioContext,
        requestAnimationFrame: () => 1, cancelAnimationFrame() {},
        localStorage: {
            getItem: key => store.get(key) ?? null,
            setItem(key, value) { store.set(key, value); },
        },
    });
    t.mock.method(performance, "now", () => now);
    const timeouts = [];
    let intervalFn = null;
    t.mock.method(globalThis, "setTimeout", (fn, ms) => {
        timeouts.push({ fn, ms });
        return timeouts.length;
    });
    t.mock.method(globalThis, "setInterval", (fn) => { intervalFn = fn; return 1; });
    const timer = initTimer();
    state.observe = true;
    state.trainMode = null;
    state.scramble = "R U";
    const press = type => doc.dispatchEvent(Object.assign(new Event(type), { code: "Space" }));
    press("keydown");
    press("keyup");
    assert.equal(nodes.timeDisplay.textContent, "15");
    const fire = (ms) => timeouts.filter(item => item.ms === ms).forEach(item => item.fn());

    now = 8000;
    intervalFn();
    fire(8000);
    assert.equal(beeps, 1);
    now = 12000;
    intervalFn();
    fire(12000);
    assert.equal(beeps, 2);
    assert.equal(timer.isRunning(), false);
});

test("旧成绩没有备注时仍可改判、写备注和删除", t => {
    const row = { time: 10000, scramble: "R", penalty: "", date: "2026/12/22 11:00:00" };
    const target = { key: recordsKey(), index: 0, row };
    const rows = [structuredClone(row)];
    const node = { click() {}, appendChild() {}, setAttribute() {}, remove() {}, style: {} };
    install(t, { document: { getElementById: () => node, createElement: () => ({ ...node }) },
        alert() {} });
    t.mock.method(safeLS, "get", () => structuredClone(rows));
    t.mock.method(safeLS, "set", (_key, value) => {
        rows.splice(0, rows.length, ...structuredClone(value));
        return true;
    });
    assert.equal(setComment(target, "观察充分"), true);
    assert.equal(rows[0].comment, "观察充分");
    assert.equal(setPenalty(target, "+2"), true);
    assert.equal(rows[0].penalty, "+2");
    assert.equal(setComment(target, "  "), true);
    assert.equal("comment" in rows[0], false);
    assert.equal(deleteRecord(target), true);
    assert.equal(rows.length, 0);
});

test("隐藏计时数字时计时中显示计时中，停表后仍显示最终成绩", t => {
    let now = 0;
    const store = new Map([[
        "td_timer_prefs_v1",
        JSON.stringify([{ observe: false, hideRunningTime: true, sound: false }]),
    ]]);
    const nodes = { timeDisplay: {}, historyPanel: { style: {} }, curSingle: {} };
    const control = {};
    const doc = Object.assign(new EventTarget(), {
        getElementById: id => nodes[id], querySelector: () => null, querySelectorAll: () => [control],
        createElement: () => ({ style: {}, remove() {} }),
        body: { append() {} },
    });
    install(t, { document: doc, window: new EventTarget(), requestAnimationFrame: () => 1,
        cancelAnimationFrame() {}, localStorage: {
            getItem: key => store.get(key) ?? null,
            setItem(key, value) { store.set(key, value); },
        } });
    t.mock.method(performance, "now", () => now);
    let ready;
    t.mock.method(globalThis, "setTimeout", (fn, ms) => { if (ms === HOLD_MS) ready = fn; return 1; });
    t.mock.method(globalThis, "setInterval", () => 1);
    const timer = initTimer();
    state.observe = false;
    state.trainMode = null;
    state.scramble = "R U";
    const press = type => doc.dispatchEvent(Object.assign(new Event(type), { code: "Space" }));
    press("keydown");
    ready();
    now = 500;
    press("keyup");
    assert.equal(timer.isRunning(), true);
    assert.equal(nodes.timeDisplay.textContent, "计时中");
    now = 1734;
    press("keydown");
    press("keyup");
    assert.equal(timer.isRunning(), false);
    assert.equal(nodes.timeDisplay.textContent, "1.23");
    assert.equal(loadRecords()[0].time, 1234);
});

test("仪表盘下方历史与统计区域不触发计时，起表区仍可正常长按", t => {
    let now = 0;
    const nodes = { timeDisplay: {}, historyPanel: { style: {} }, curSingle: {} };
    const doc = Object.assign(new EventTarget(), {
        getElementById: id => nodes[id] ?? null, querySelector: () => null, querySelectorAll: () => [],
        createElement: () => ({ style: {}, remove() {} }), body: { append() {} },
    });
    install(t, { document: doc, window: new EventTarget(), requestAnimationFrame: () => 1,
        cancelAnimationFrame() {}, localStorage: { getItem: () => null, setItem() {} } });
    t.mock.method(performance, "now", () => now);
    const holdCallbacks = [];
    t.mock.method(globalThis, "setTimeout", (fn, ms) => { if (ms === HOLD_MS) holdCallbacks.push(fn); return 1; });
    t.mock.method(globalThis, "setInterval", () => 1);
    initTimer();
    state.observe = false;
    state.trainMode = null;
    state.scramble = "R U";
    const pointerDown = (target, pointerId) => {
        const event = new Event("pointerdown");
        Object.defineProperties(event, {
            button: { value: 0 }, isPrimary: { value: true }, pointerId: { value: pointerId }, target: { value: target },
        });
        doc.dispatchEvent(event);
    };
    const panelTarget = { closest: (selector) => (selector === ".tdb-panels" ? {} : null) };
    pointerDown(panelTarget, 1);
    assert.equal(holdCallbacks.length, 0);
    assert.equal(nodes.timeDisplay.className, undefined);
    const stageTarget = { closest: () => null };
    pointerDown(stageTarget, 2);
    assert.equal(holdCallbacks.length, 1);
    assert.equal(nodes.timeDisplay.className, "ready");
    const up = new Event("pointerup");
    Object.defineProperty(up, "pointerId", { value: 2 });
    doc.dispatchEvent(up);
});
