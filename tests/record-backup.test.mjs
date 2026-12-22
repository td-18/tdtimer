import test from "node:test";
import assert from "node:assert/strict";
import {
    RECORD_BACKUP_FORMAT,
    buildBackup,
    parseBackup,
    parseManualTimeMs,
    recordsToAppend,
    normalizeComment,
    normalizeRecord,
    mergeRecordsNewestFirst,
} from "../src/recordBackup.js";
import { loadTimerPrefs, saveTimerPrefs, TIMER_PREFS_KEY } from "../src/timerPrefs.js";
import { safeLS } from "../src/storage.js";

const sample = [
    { time: 12340, scramble: "R U", penalty: "", date: "2026/12/22 11:00:00" },
    { time: 11000, scramble: "F R", penalty: "+2", date: "2026/12/22 10:59:00", comment: "慢了" },
];

test("备份只接受当前 key，并拒绝坏记录", () => {
    const payload = buildBackup("td_records_3x3x3", sample);
    assert.equal(payload.format, RECORD_BACKUP_FORMAT);
    const ok = parseBackup(JSON.stringify(payload), "td_records_3x3x3");
    assert.equal(ok.records.length, 2);
    assert.equal(ok.records[1].comment, "慢了");
    assert.equal(parseBackup(JSON.stringify(payload), "td_records_2x2x2").error.includes("其他项目"), true);
    assert.equal(parseBackup("{", "td_records_3x3x3").error.includes("JSON"), true);
    const broken = { ...payload, records: [{ time: -1, scramble: "R", penalty: "", date: "x" }] };
    assert.equal(parseBackup(JSON.stringify(broken), "td_records_3x3x3").error.includes("无法识别"), true);
    assert.equal(normalizeRecord({ time: "12340", scramble: "R", penalty: "", date: "x" }), null);
    assert.equal(normalizeRecord({ time: true, scramble: "R", penalty: "", date: "x" }), null);
    assert.equal(normalizeRecord({ scramble: "R", penalty: "", date: "x" }), null);
    assert.throws(() => buildBackup("td_records_3x3x3", [{ time: "1", scramble: "R", penalty: "", date: "x" }]));
});

test("导入后按日期从新到旧排列，不把旧成绩抬到最前", () => {
    const existing = [
        { time: 9000, scramble: "R", penalty: "", date: "2026-12-22T03:00:00.000Z" },
    ];
    const added = [
        { time: 11000, scramble: "F", penalty: "", date: "2026-12-21T03:00:00.000Z" },
        { time: 12000, scramble: "U", penalty: "", date: "2026-12-20T03:00:00.000Z" },
    ];
    assert.deepEqual(
        mergeRecordsNewestFirst(existing, added).map((row) => row.scramble),
        ["R", "F", "U"],
    );
});

test("导入按时间、打乱、日期和判罚去重后追加", () => {
    const existing = [sample[0]];
    const added = recordsToAppend(existing, sample);
    assert.equal(added.length, 1);
    assert.equal(added[0].scramble, "F R");
    assert.deepEqual(recordsToAppend(sample, sample), []);
});

test("备注去空白并限制长度，补录时间可解析", () => {
    assert.equal(normalizeComment("  观察充分  "), "观察充分");
    assert.equal(normalizeComment("x".repeat(201)), null);
    assert.equal(parseManualTimeMs("12.34"), 12340);
    assert.equal(parseManualTimeMs("1:02.34"), 62340);
    assert.equal(parseManualTimeMs("0"), null);
});

test("计时偏好以数组形式读写，缺省全关", (t) => {
    const store = new Map();
    t.after(() => {
        delete globalThis.localStorage;
    });
    globalThis.localStorage = {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, value),
    };
    assert.deepEqual(loadTimerPrefs(), { observe: false, hideRunningTime: false, sound: false });
    assert.deepEqual(saveTimerPrefs({ observe: true, sound: true }), {
        observe: true, hideRunningTime: false, sound: true,
    });
    assert.deepEqual(JSON.parse(store.get(TIMER_PREFS_KEY)), [{
        observe: true, hideRunningTime: false, sound: true,
    }]);
    assert.equal(safeLS.get(TIMER_PREFS_KEY)[0].observe, true);
});
