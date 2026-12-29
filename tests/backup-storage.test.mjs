import test from "node:test";
import assert from "node:assert/strict";
import { exportBackupDocument, importBackupDocument, parseBackupDocument } from "../src/backup.js";
import { readBackupPayload, safeLS } from "../src/storage.js";
import { TIMER_PREFS_KEY, loadTimerPrefs, saveTimerPrefs } from "../src/timerPrefs.js";
import {
    AUF_ALG_PREFS_KEY,
    AUF_CUSTOM_ALGS_KEY,
    loadAufAlgPrefs,
    loadAufCustomAlgs,
    saveAufAlgPref,
    saveAufCustomAlg,
} from "../src/aufTraining.js";

function installLocalStorage(t) {
    const store = new Map();
    const localStorage = {
        get length() { return store.size; },
        key(index) { return [...store.keys()][index] ?? null; },
        getItem(key) { return store.has(key) ? store.get(key) : null; },
        setItem(key, value) { store.set(String(key), String(value)); },
        removeItem(key) { store.delete(String(key)); },
        clear() { store.clear(); },
    };
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        writable: true,
        value: localStorage,
    });
    t.after(() => {
        Reflect.deleteProperty(globalThis, "localStorage");
    });
    return store;
}

test("localStorage 路径导出导入整包覆盖", async (t) => {
    installLocalStorage(t);
    safeLS.set("td_records_3x3x3", [
        { time: 10000, scramble: "R U", penalty: "", date: "2026-12-18 10:00:00" },
    ]);
    safeLS.set("td_competition_3x3x3", [{ date: "d1" }]);
    safeLS.set("td_dualzbll_times", [{ time: 2000 }]);
    safeLS.set(TIMER_PREFS_KEY, [{ observe: true, hideRunningTime: false, sound: true }]);
    saveAufCustomAlg("PLL:T", "R U R' U' R' F R2 U' R' U' R U R' F'");
    saveAufAlgPref("PLL:T", "custom");
    safeLS.set("td_hw_mac_v1", ["should-stay"]);

    const doc = await exportBackupDocument();
    assert.equal(doc.records.td_records_3x3x3.length, 1);
    assert.equal(doc.arrays.td_competition_3x3x3.length, 1);
    assert.equal(doc.arrays.td_dualzbll_times.length, 1);
    assert.deepEqual(doc.arrays[TIMER_PREFS_KEY], [{ observe: true, hideRunningTime: false, sound: true }]);
    assert.equal(doc.objects[AUF_CUSTOM_ALGS_KEY]["PLL:T"], "R U R' U' R' F R2 U' R' U' R U R' F'");
    assert.equal(doc.objects[AUF_ALG_PREFS_KEY]["PLL:T"], "custom");

    safeLS.set("td_records_3x3x3", [{ time: 999 }]);
    safeLS.set("td_records_2x2x2", [{ time: 1 }]);
    safeLS.set("td_competition_3x3x3", [{ date: "old" }, { date: "older" }]);
    saveTimerPrefs({ observe: false, hideRunningTime: true, sound: false });
    saveAufCustomAlg("PLL:T", "R U");
    saveAufAlgPref("PLL:T", "custom");

    await importBackupDocument(doc);
    const payload = await readBackupPayload();
    assert.deepEqual(payload.records.td_records_3x3x3, doc.records.td_records_3x3x3);
    assert.equal(payload.records.td_records_2x2x2, undefined);
    assert.deepEqual(payload.arrays.td_competition_3x3x3, [{ date: "d1" }]);
    assert.deepEqual(payload.arrays[TIMER_PREFS_KEY], doc.arrays[TIMER_PREFS_KEY]);
    assert.deepEqual(payload.objects, doc.objects);
    assert.deepEqual(loadTimerPrefs(), { observe: true, hideRunningTime: false, sound: true });
    assert.equal(loadAufCustomAlgs()["PLL:T"], "R U R' U' R' F R2 U' R' U' R U R' F'");
    assert.equal(loadAufAlgPrefs()["PLL:T"], "custom");
    assert.deepEqual(safeLS.get("td_hw_mac_v1"), ["should-stay"]);

    const again = parseBackupDocument(JSON.stringify(doc));
    assert.equal(again.version, 1);
});

test("localStorage 导入先写后删，失败时不至于先清空", async (t) => {
    installLocalStorage(t);
    safeLS.set("td_records_3x3x3", [{ time: 1 }]);
    safeLS.set("td_records_2x2x2", [{ time: 2 }]);
    const doc = await exportBackupDocument();
    let sets = 0;
    const realSet = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
        sets += 1;
        if (sets === 1) throw new Error("quota");
        return realSet(key, value);
    };
    await assert.rejects(() => importBackupDocument(doc), /无法写入|quota/);
    // 第一次 set 失败时旧数据仍在（实现改为先写 keep 集）
    assert.equal(safeLS.get("td_records_3x3x3").length, 1);
});

test("旧版备份不含计时偏好或 AUF 配置：仍可导入并保留本机现有值", async (t) => {
    installLocalStorage(t);
    safeLS.set("td_records_3x3x3", [{ time: 111 }]);
    saveTimerPrefs({ observe: true, hideRunningTime: true, sound: true });
    saveAufCustomAlg("PLL:T", "R U R' U' R' F R2 U' R' U' R U R' F'");
    saveAufAlgPref("PLL:T", "custom");
    const legacyDoc = {
        format: "tdtimer-backup",
        version: 1,
        exportedAt: "2026-12-18T00:00:00.000Z",
        records: { td_records_3x3x3: [{ time: 222 }] },
        arrays: { td_competition_3x3x3: [{ date: "legacy" }] },
    };
    const parsed = parseBackupDocument(JSON.stringify(legacyDoc));
    assert.equal(parsed.arrays[TIMER_PREFS_KEY], undefined);
    assert.equal(parsed.objects, undefined);
    await importBackupDocument(legacyDoc);
    assert.deepEqual(safeLS.get("td_records_3x3x3"), [{ time: 222 }]);
    assert.deepEqual(safeLS.get("td_competition_3x3x3"), [{ date: "legacy" }]);
    assert.deepEqual(loadTimerPrefs(), { observe: true, hideRunningTime: true, sound: true });
    assert.equal(loadAufCustomAlgs()["PLL:T"], "R U R' U' R' F R2 U' R' U' R U R' F'");
    assert.equal(loadAufAlgPrefs()["PLL:T"], "custom");
});

test("safeLS 按对象读取 AUF 配置，不影响数组读取语义", (t) => {
    installLocalStorage(t);
    saveAufCustomAlg("PLL:T", "R U R' U' R' F R2 U' R' U' R U R' F'");
    assert.equal(loadAufCustomAlgs()["PLL:T"], "R U R' U' R' F R2 U' R' U' R U R' F'");
    safeLS.set("td_records_3x3x3", [{ time: 123 }]);
    assert.deepEqual(safeLS.get("td_records_3x3x3"), [{ time: 123 }]);
    assert.equal(safeLS.get("td_auf_custom_algs", null), null);
});

test("导出跳过 localStorage 中的坏成绩行", async (t) => {
    installLocalStorage(t);
    safeLS.set("td_records_3x3x3", [
        { time: 1000, scramble: "R", penalty: "", date: "2026-01-01" },
        null,
        "bad",
        { time: 2000, scramble: "U", penalty: "", date: "2026-01-02" },
    ]);
    const doc = await exportBackupDocument();
    assert.equal(doc.records.td_records_3x3x3.length, 2);
    assert.equal(doc.records.td_records_3x3x3[0].time, 1000);
    assert.equal(doc.records.td_records_3x3x3[1].time, 2000);
});

test("localStorage 导入中途失败整包回滚", async (t) => {
    installLocalStorage(t);
    safeLS.set("td_records_3x3x3", [{ time: 111 }]);
    safeLS.set("td_records_2x2x2", [{ time: 222 }]);
    const doc = {
        format: "tdtimer-backup",
        version: 1,
        exportedAt: "2026-01-01T00:00:00.000Z",
        records: {
            td_records_2x2x2: [{ time: 888 }],
            td_records_3x3x3: [{ time: 999 }],
        },
        arrays: {},
    };
    const realSet = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
        // 模拟写入第二份成绩时配额失败；回滚路径仍走 realSet。
        if (String(value).includes('"time":999')) throw new Error("quota");
        return realSet(key, value);
    };
    await assert.rejects(() => importBackupDocument(doc), /无法写入|quota/);
    assert.deepEqual(safeLS.get("td_records_3x3x3"), [{ time: 111 }]);
    assert.deepEqual(safeLS.get("td_records_2x2x2"), [{ time: 222 }]);
});
