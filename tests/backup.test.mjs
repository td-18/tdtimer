import test from "node:test";
import assert from "node:assert/strict";
import {
    BACKUP_FORMAT,
    BACKUP_VERSION,
    backupFilename,
    buildBackupDocument,
    isArrayBackupKey,
    isManagedBackupKey,
    isRecordKey,
    parseBackupDocument,
    snapshotRecordRows,
    summarizeBackup,
} from "../src/backup.js";
import { TIMER_PREFS_KEY } from "../src/timerPrefs.js";

test("备份键前缀判定", () => {
    assert.equal(TIMER_PREFS_KEY, "td_timer_prefs_v1");
    assert.equal(isRecordKey("td_records_3x3x3"), true);
    assert.equal(isRecordKey("td_records_3x3x3_CFOP_OLL"), true);
    assert.equal(isRecordKey("td_competition_3x3x3"), false);
    assert.equal(isArrayBackupKey("td_competition_3x3x3"), true);
    assert.equal(isArrayBackupKey("td_dualzbll_times"), true);
    assert.equal(isArrayBackupKey(TIMER_PREFS_KEY), true);
    assert.equal(isArrayBackupKey("td_records_3x3x3"), false);
    assert.equal(isManagedBackupKey(TIMER_PREFS_KEY), true);
    assert.equal(isManagedBackupKey("td_hw_mac_v1"), false);
});

test("组装与解析备份文档", () => {
    const records = {
        td_records_3x3x3: [{ time: 12345, scramble: "R U", penalty: "", date: "2026/12/18 14:00:00" }],
    };
    const arrays = {
        td_competition_3x3x3: [{ date: "2026-12-18", attempts: [] }],
        td_dualzbll_times: [{ case: "H1", time: 2000 }],
        [TIMER_PREFS_KEY]: [{ observe: true, hideRunningTime: false, sound: true }],
    };
    const doc = buildBackupDocument({ records, arrays, exportedAt: "2026-12-18T06:00:00.000Z" });
    assert.equal(doc.format, BACKUP_FORMAT);
    assert.equal(doc.version, BACKUP_VERSION);
    assert.equal(doc.records.td_records_3x3x3.length, 1);
    const parsed = parseBackupDocument(JSON.stringify(doc));
    assert.deepEqual(parsed.records, doc.records);
    assert.deepEqual(parsed.arrays, doc.arrays);
});

test("拒绝错误格式与非法键", () => {
    assert.throws(() => parseBackupDocument("{"), /有效 JSON/);
    assert.throws(() => parseBackupDocument({ format: "other", version: 1, records: {}, arrays: {} }), /不是 TDtimer/);
    assert.throws(() => parseBackupDocument({
        format: BACKUP_FORMAT,
        version: 99,
        records: {},
        arrays: {},
    }), /不支持的备份版本/);
    assert.throws(() => parseBackupDocument({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        records: { td_hw_mac_v1: [] },
        arrays: {},
    }), /非法成绩键/);
    assert.throws(() => parseBackupDocument({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        records: {},
        arrays: { td_records_3x3x3: [] },
    }), /非法数组键/);
});

test("摘要与文件名", () => {
    const doc = buildBackupDocument({
        records: {
            td_records_3x3x3: [{ time: 1 }, { time: 2 }],
            td_records_2x2x2: [{ time: 3 }],
        },
        arrays: {
            td_competition_3x3x3: [{}, {}],
            td_dualzbll_times: [],
            td_dualzbll_seen: [],
        },
    });
    assert.deepEqual(summarizeBackup(doc), {
        recordGroups: 2,
        recordCount: 3,
        competitionRounds: 2,
        dualKeys: 2,
        exportedAt: doc.exportedAt,
    });
    assert.match(backupFilename(new Date("2026-12-18T06:07:08+08:00")), /^tdtimer-backup-\d{8}-\d{6}\.json$/);
});

test("成绩行快照拒绝非对象", () => {
    assert.deepEqual(snapshotRecordRows([{ time: 1 }]), [{ time: 1 }]);
    assert.throws(() => snapshotRecordRows([null]), /成绩行无效/);
    assert.throws(() => snapshotRecordRows("x"), /成绩行无效/);
});

test("AUF 自定义公式与偏好对象键支持备份与解析", () => {
    assert.equal(isManagedBackupKey("td_auf_custom_algs"), true);
    assert.equal(isManagedBackupKey("td_auf_alg_prefs"), true);
    const objects = {
        td_auf_custom_algs: { "PLL:T": "R U R' U' R' F R2 U' R' U' R U R' F'" },
        td_auf_alg_prefs: { "PLL:T": "custom" },
    };
    const doc = buildBackupDocument({ objects, exportedAt: "2026-12-28T06:00:00.000Z" });
    assert.deepEqual(doc.objects, objects);
    const parsed = parseBackupDocument(JSON.stringify(doc));
    assert.deepEqual(parsed.objects, objects);
    assert.throws(() => parseBackupDocument({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        records: {},
        arrays: {},
        objects: { td_hw_mac_v1: {} },
    }), /非法对象键/);
});
