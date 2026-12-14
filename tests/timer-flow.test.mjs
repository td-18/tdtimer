import test from "node:test";
import assert from "node:assert/strict";
import { calcA, bestA } from "../src/stats.js";
import { initTimer } from "../src/timer.js";
import { state } from "../src/state.js";
import { recordsKey, loadRecords } from "../src/records.js";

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
    for (const [key, value] of Object.entries(globals)) {
        const old = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, value });
        t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
    }
    t.mock.method(performance, "now", () => now);
    let ready;
    t.mock.method(globalThis, "setTimeout", fn => { ready = fn; return 1; });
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
