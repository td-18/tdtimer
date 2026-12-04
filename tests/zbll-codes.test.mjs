import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { canonicalize, describeEncoding, readState, isZbllState, caseFacelets, CLASS_ORDER } from "../src/zbll/code.js";

function loadDB() {
    const globalWindow = {};
    const code = fs.readFileSync(new URL("../data/zbll-codes.js", import.meta.url), "utf8");
    // data 文件只给浏览器用，测试里用独立的 window 承接
    new Function("window", code)(globalWindow);
    return globalWindow.ZBLLCodeDB;
}

const DB = loadDB();

test("ZBLL 编码表：总量与分类", () => {
    assert.equal(DB.total, 470);
    assert.equal(DB.cases.length, 470);
    const counts = {};
    for (const item of DB.cases) counts[item.clsLetter] = (counts[item.clsLetter] || 0) + 1;
    assert.deepEqual(counts, { H: 40, P: 72, U: 70, T: 72, L: 72, S: 72, A: 72 });
    assert.deepEqual(DB.skipped, ["ZBLL U 10", "ZBLL U 21"]);
});

test("ZBLL 编码表：编码唯一且可复算", () => {
    const seen = new Set();
    for (const item of DB.cases) {
        assert.match(item.pattern, /^[HPUTLSA]-[A-X]-[O-Z]$/);
        assert.ok(!seen.has(item.pattern), `重复编码 ${item.pattern}`);
        seen.add(item.pattern);

        const state = readState(item.state);
        assert.ok(isZbllState(state), `${item.name} 状态不合法`);
        const info = canonicalize(item.state);
        assert.ok(info, `${item.name} 无法编码`);
        assert.equal(info.pattern, item.pattern, `${item.name} 复算不一致`);
        assert.equal(info.cls, item.cls);
    }
});

test("ZBLL 编码表：每条公式都能回到原状态", () => {
    // 抽查：公式取逆 → 状态 → 编码，必须与原表一致
    for (const item of DB.cases.filter((_, i) => i % 37 === 0)) {
        const info = canonicalize(caseFacelets(item.alg));
        assert.ok(info, `${item.name} 公式无法还原状态`);
        assert.equal(info.pattern, item.pattern, `${item.name} 公式与编码不一致`);
    }
});

test("ZBLL 编码表：类顺序固定", () => {
    const order = [];
    for (const item of DB.cases) {
        if (order[order.length - 1] !== item.clsLetter) order.push(item.clsLetter);
    }
    assert.deepEqual(order, CLASS_ORDER);
});

test("ZBLL 编码：能解释 H-B-P 的判定依据", () => {
    const item = DB.cases.find((c) => c.pattern === "H-B-P");
    assert.ok(item, "缺少 H-B-P");
    const reason = describeEncoding(canonicalize(item.state));
    assert.ok(reason, "无法生成编码说明");
    assert.equal(reason.clsName, "H");
    assert.equal(reason.co, "1212");
    assert.equal(reason.rep, "1212");
    assert.deepEqual(reason.cp, [0, 1, 3, 2]);
    assert.deepEqual(reason.ep, [0, 2, 1, 3]);
    assert.equal(reason.corner, "B");
    assert.equal(reason.edge, "P");
    assert.equal(reason.edgeTotal, 12);
});

test("ZBLL 编码表：AUF 变体都能归到表内 case", () => {
    const patterns = new Set(DB.cases.map((c) => c.pattern));
    const entries = Object.entries(DB.variants || {});
    assert.ok(entries.length > 1000, "变体表太小");
    for (const [variant, target] of entries) {
        assert.ok(patterns.has(target), `${variant} 指向不存在的 ${target}`);
        assert.notEqual(variant, target, `${variant} 不应指向自己`);
    }
    // 用户反馈过的例子：L-Q-T 是 L-A-Y 的 AUF 变体
    assert.equal(DB.variants["L-Q-T"], "L-A-Y");
});
