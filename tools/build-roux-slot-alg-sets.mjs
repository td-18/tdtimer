// 生成桥式四槽的成套可背诵公式数据 data/roux-slot-alg-sets.js
//
// 用法：node tools/build-roux-slot-alg-sets.mjs
// 基础套来自 data/cuberoot/cuberoot.js 的 F2L 41 条（CubeRoot 公式库），按绕 y 轴转体
// 映射到 FL / LB / FR / RB 四个槽位；另登记把底层/异槽块抽到顶层的触发公式。
// 输出是确定性的：同一份源码重复生成应得到逐字节相同的文件。

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

import { applyRouxMoves, parseRouxAlg } from "../src/roux/moves.js";
import { CubieCube, multiply } from "../src/scramble/wca/puzzles/333/cubie.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(ROOT, "data/roux-slot-alg-sets.js");

const SLOT_KEYS = Object.freeze({
    "sb-fr": 0,
    "fb-fl": 1,
    "fb-lb": 2,
    "sb-rb": 3,
});

// 这个列表覆盖 F2L 41 条里出现的记号；转体共轭后仍应落在同一列表内。
const TOKENS = [
    "U", "U2", "U'", "R", "R2", "R'", "F", "F2", "F'", "D", "D2", "D'",
    "L", "L2", "L'", "B", "B2", "B'",
    "M", "M2", "M'", "E", "E2", "E'", "S", "S2", "S'",
    "r", "r2", "r'", "l", "l2", "l'", "u", "u2", "u'", "d", "d2", "d'",
    "f", "f2", "f'", "b", "b2", "b'",
];

const TRIGGERS = Object.freeze({
    "fb-fl": Object.freeze({
        corner: Object.freeze({ 4: "R U R'", 6: "L U L'", 7: "B U B'" }),
        edge: Object.freeze({ 8: "R U R'", 10: "L U L'", 11: "B U B'", 5: "M' U M", 7: "M U M'" }),
    }),
    "fb-lb": Object.freeze({
        corner: Object.freeze({ 4: "R U R'", 7: "B U B'" }),
        edge: Object.freeze({ 8: "R U R'", 11: "B U B'", 5: "M' U M", 7: "M U M'" }),
    }),
    "sb-fr": Object.freeze({
        corner: Object.freeze({ 7: "R' U R" }),
        edge: Object.freeze({ 5: "M' U M", 7: "M U M'", 11: "R' U R" }),
    }),
    "sb-rb": Object.freeze({
        corner: Object.freeze({}),
        edge: Object.freeze({ 5: "M' U M", 7: "M U M'" }),
    }),
});

function loadF2L() {
    const source = fs.readFileSync(path.join(ROOT, "data/cuberoot/cuberoot.js"), "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);
    const rows = sandbox.window.CubeRootDB?.["3x3"]?.F2L;
    if (!Array.isArray(rows) || rows.length !== 41) {
        throw new Error("data/cuberoot/cuberoot.js 中的 F2L 应为 41 条");
    }
    return rows.map(([name, alg]) => ({ name: String(name), alg: String(alg) }));
}

function sameCube(a, b) {
    return a.cp.join(",") === b.cp.join(",")
        && a.co.join(",") === b.co.join(",")
        && a.ep.join(",") === b.ep.join(",")
        && a.eo.join(",") === b.eo.join(",");
}

function mul(a, b) {
    return multiply(a, b, new CubieCube());
}

function tokenCubeMap(k) {
    const Y = applyRouxMoves(new CubieCube(), parseRouxAlg("y").moves);
    const Yinv = applyRouxMoves(new CubieCube(), parseRouxAlg("y'").moves);
    const yPowers = [new CubieCube(), Y, mul(Y, Y), mul(mul(Y, Y), Y)];
    const yInvPowers = [new CubieCube(), Yinv, mul(Yinv, Yinv), mul(mul(Yinv, Yinv), Yinv)];
    const tokenCubes = TOKENS.map((token) => applyRouxMoves(new CubieCube(), parseRouxAlg(token).moves));
    const map = new Map();
    for (const token of TOKENS) {
        const cube = applyRouxMoves(new CubieCube(), parseRouxAlg(token).moves);
        const transformed = mul(mul(yInvPowers[k], cube), yPowers[k]);
        const index = tokenCubes.findIndex((item) => sameCube(item, transformed));
        if (index < 0) throw new Error(`转体映射不到单个记号：${token} (k=${k})`);
        map.set(token, TOKENS[index]);
    }
    return map;
}

function transformTokens(alg, tokenMap) {
    return alg.split(/\s+/).filter(Boolean).map((token) => {
        if (!tokenMap.has(token)) throw new Error(`F2L 公式出现未登记记号：${token}`);
        return tokenMap.get(token);
    }).join(" ");
}

function main() {
    const f2l = loadF2L();
    const slots = {};
    for (const [slotId, k] of Object.entries(SLOT_KEYS)) {
        const tokenMap = tokenCubeMap(k);
        slots[slotId] = {
            formulas: f2l.map(({ name, alg }) => ({ name, alg: transformTokens(alg, tokenMap) })),
        };
    }
    const data = {
        source: "CubeRoot F2L 41（按 y 转体映射到 FL / LB / FR / RB 四槽）",
        baseCount: f2l.length,
        slots,
        triggers: TRIGGERS,
    };
    const header = [
        "// 由 tools/build-roux-slot-alg-sets.mjs 生成，请勿手改。",
        "// 基础公式来自 data/cuberoot/cuberoot.js 的 F2L 41 条（CubeRoot 公式库），",
        "// 按绕 y 轴转体映射到桥式四槽；triggers 为底层/异槽块抽到顶层的触发公式。",
        "export const ROUX_SLOT_ALG_SETS = Object.freeze(",
    ].join("\n");
    const body = JSON.stringify(data, null, 2).split("\n").map((line) => `    ${line}`).join("\n");
    const source = `${header}${body}\n);\n`;
    fs.writeFileSync(OUTPUT, source, "utf8");
    const digest = createHash("sha256").update(source).digest("hex");
    console.log(JSON.stringify({
        file: path.relative(ROOT, OUTPUT).replaceAll("\\", "/"),
        bytes: fs.statSync(OUTPUT).size,
        sha256: digest,
        slots: Object.keys(slots),
        baseCount: f2l.length,
    }, null, 2));
}

const invoked = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invoked) main();
