// CubeRoot 三盲三循环公式库数据回归：
// 1. data/cuberoot/cuberoot-bld.js 条数 / 字母格式 / 记法合法性；
// 2. 每条公式在面片模型上实际执行，净效果必须是含缓冲贴纸的三循环，
//    且推导字母与数据一致（与 tools/build-cuberoot-bld.mjs 同一套推导）；
// 3. src/bld/commFormulas.js 能把数据转成与 BLD_FORMULAS 同构的条目。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { applyAlgToFacelets, SOLVED_FACELETS } from "../src/cubeThumb.js";
import {
    CORNER_FACELET_MAP,
    EDGE_FACELET_MAP,
    CORNER_LETTER_BY_FACELET,
    EDGE_LETTER_BY_FACELET,
} from "../src/bld/letterScheme.js";

function loadDb() {
    const source = readFileSync(new URL("../data/cuberoot/cuberoot-bld.js", import.meta.url), "utf8");
    const sandbox = { window: {} };
    new Function("window", source)(sandbox.window);
    return sandbox.window.CubeRootBLD;
}

const SETS = [
    {
        key: "corner",
        bufferFacelet: CORNER_FACELET_MAP[0][0],
        faceletMap: CORNER_FACELET_MAP,
        letterByFacelet: CORNER_LETTER_BY_FACELET,
    },
    {
        key: "edge",
        bufferFacelet: EDGE_FACELET_MAP[1][0],
        faceletMap: EDGE_FACELET_MAP,
        letterByFacelet: EDGE_LETTER_BY_FACELET,
    },
];

const TOKEN_RE = /^(\d*)([UDLRFBudlrfbMESmesxyz])(w?)(\d*)('?|2')?$/;

function stickerImage(alg, x) {
    const base = SOLVED_FACELETS.split("");
    base[x] = "#";
    const out = applyAlgToFacelets(alg, base.join(""));
    const target = out.indexOf("#");
    assert.ok(target !== -1, `贴纸标记丢失（${alg}）`);
    return target;
}

test("数据条数与结构：角 378 / 棱 440", () => {
    const db = loadDb();
    assert.equal(db.corner.length, 378);
    assert.equal(db.edge.length, 440);
    for (const rows of [db.corner, db.edge]) {
        const seen = new Set();
        for (const row of rows) {
            assert.ok(/^[A-Z]{3}$/.test(row[0]), `字母格式错误：${row[0]}`);
            assert.ok(!seen.has(row[0]), `字母重复：${row[0]}`);
            seen.add(row[0]);
            assert.ok(["", "twist", "flip"].includes(row[2] || ""), `附加标记错误：${row[2]}`);
        }
    }
});

test("每条公式的净效果与字母一致", () => {
    const db = loadDb();
    for (const set of SETS) {
        for (const [letters, alg] of db[set.key]) {
            const tokens = alg.trim().split(/\s+/);
            for (const t of tokens) {
                assert.match(t, TOKEN_RE, `不支持的记号：${t}（${letters} / ${alg}）`);
            }
            const b = set.bufferFacelet;
            const p1 = stickerImage(alg, b);
            const p2 = stickerImage(alg, p1);
            assert.equal(stickerImage(alg, p2), b, `不是含缓冲的三循环（${letters} / ${alg}）`);
            const derived = [b, p2, p1].map((f) => set.letterByFacelet[f]).join("");
            assert.equal(derived, letters, `字母不一致：${letters} / ${alg}`);
        }
    }
});

test("commFormulas 条目与 BLD_FORMULAS 同构", async () => {
    const db = loadDb();
    globalThis.window = { CubeRootBLD: db };
    const { BLD_COMM_FORMULAS } = await import("../src/bld/commFormulas.js");
    assert.equal(BLD_COMM_FORMULAS.length, db.corner.length + db.edge.length);
    const kinds = new Set(BLD_COMM_FORMULAS.map((item) => item.kind));
    assert.deepEqual([...kinds].sort(), ["comm-corner", "comm-edge"]);
    for (const item of BLD_COMM_FORMULAS) {
        for (const field of ["id", "name", "tag", "kind", "letters", "alg", "note"]) {
            assert.ok(item[field], `缺少字段 ${field}（${item.id}）`);
        }
        assert.ok(item.name.startsWith(item.kind === "comm-corner" ? "角" : "棱"), item.name);
        assert.ok(!item.name.includes("彳亍"), `名称不应再含彳亍：${item.name}`);
    }
});
