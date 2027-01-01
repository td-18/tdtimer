// 生成 data/zbll-codes.js：把 CubeRoot 的 ZBLL 公式还原成状态并编码。
// 用法：node tools/build-zbll-codes.mjs
// 只读 data/cuberoot/cuberoot.js，不联网。
//
// 整个流程只有 5 步，照着看就能懂：
//   1. 读公式：data/cuberoot/cuberoot.js 里 472 条 ZBLL 公式
//   2. 还原状态：公式是“把状态还原”，所以对复原魔方做逆公式，得到初始状态
//   3. 检查合法：前两层没动、顶层四角四棱都在顶层、棱朝向正确
//   4. 编码：状态 → 类 + 角码 + 棱码（细节在 src/zbll/code.js）
//   5. 写回：生成浏览器直接用的 window.ZBLLCodeDB

import fs from "node:fs";
import { normalizeYellowTop, applyAlgToFacelets } from "../src/cubeThumb.js";
import { invertAlg } from "../src/algInverse.js";
import { caseFacelets, readState, isZbllState, canonicalize } from "../src/zbll/code.js";

const ROOT = new URL("../", import.meta.url);
const DB_PATH = new URL("data/cuberoot/cuberoot.js", ROOT);
const OUT_PATH = new URL("data/zbll-codes.js", ROOT);

globalThis.window = {};
eval(fs.readFileSync(DB_PATH, "utf8"));
const DB = globalThis.window.CubeRootDB["3x3"].ZBLL;

const cases = [];
const skipped = [];
const seen = new Map(); // 编码 → 编号，用来发现“两条公式出同一码”

for (const key of Object.keys(DB)) {
    const [name, alg] = DB[key];

    // 第 2 步：逆公式 + 把黄色中心转回顶面（有些公式自带整体旋转）
    const raw = normalizeYellowTop(caseFacelets(alg));

    // 第 3 步：不是合法 ZBLL 就跳过。比如 ZBLL U 10、U 21 的公式本身会破坏前两层。
    const state = readState(raw);
    if (!isZbllState(state)) {
        skipped.push(name);
        continue;
    }

    // 第 4 步：编码。canonicalize 会把状态转到标准朝向，并给出方向 turns。
    const info = canonicalize(raw);
    if (!info) {
        skipped.push(name + "（无法编码）");
        continue;
    }

    // 同一个码出现两次，说明两条公式其实是同一个 case，留一条即可。
    if (seen.has(info.pattern)) {
        skipped.push(`${name}（与 ${seen.get(info.pattern)} 同码 ${info.pattern}）`);
        continue;
    }
    seen.set(info.pattern, name);

    cases.push({
        name,
        cls: info.cls,
        clsLetter: info.pattern[0],
        corner: info.corner,
        edge: info.edge,
        pattern: info.pattern,
        turns: info.turns,   // 方向：0/1/2/3 → 0/U/U2/U'
        alg,
        state: info.facelets, // 标准朝向的 54 个贴纸，页面出码和画图都用它
    });
}

// 按类、再按编号排序，页面表格直接按这个顺序显示
cases.sort((a, b) => {
    const order = ["H", "P", "U", "T", "L", "S", "A"];
    const ca = order.indexOf(a.clsLetter);
    const cb = order.indexOf(b.clsLetter);
    if (ca !== cb) return ca - cb;
    const na = Number(a.name.split(" ").pop());
    const nb = Number(b.name.split(" ").pop());
    return na - nb;
});

// AUF 变体表：同一个 case 转 U 前后会得到不同的细码，但用的是同一条公式。
// 对每条公式，做 A⁻¹(U^k) 得到 4 个变体状态，记录“细码 → case 码”。
// 这样手动填涂或外部状态也能找到对应公式。
const SOLVED = "u".repeat(9) + "r".repeat(9) + "f".repeat(9) + "d".repeat(9) + "l".repeat(9) + "b".repeat(9);
const U_ALGS = ["", "U", "U2", "U'"];
const variants = {};
for (const item of cases) {
    const inv = invertAlg(item.alg);
    for (const move of U_ALGS) {
        const target = applyAlgToFacelets(move, SOLVED);
        const variant = normalizeYellowTop(applyAlgToFacelets(inv, target));
        const info = canonicalize(variant);
        if (!info || info.pattern === item.pattern) continue;
        if (!variants[info.pattern]) variants[info.pattern] = item.pattern;
    }
}

const body = `// 自动生成，请勿手改：node tools/build-zbll-codes.mjs
// ZBLL 编码表：由 data/cuberoot/cuberoot.js 的公式取逆还原状态后编码。
window.ZBLLCodeDB = ${JSON.stringify({
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    total: cases.length,
    skipped,
    variants,
    classes: [
        { letter: "H", name: "H", count: cases.filter((c) => c.clsLetter === "H").length },
        { letter: "P", name: "Pi", count: cases.filter((c) => c.clsLetter === "P").length },
        { letter: "U", name: "U", count: cases.filter((c) => c.clsLetter === "U").length },
        { letter: "T", name: "T", count: cases.filter((c) => c.clsLetter === "T").length },
        { letter: "L", name: "L", count: cases.filter((c) => c.clsLetter === "L").length },
        { letter: "S", name: "S", count: cases.filter((c) => c.clsLetter === "S").length },
        { letter: "A", name: "AS", count: cases.filter((c) => c.clsLetter === "A").length },
    ],
    cases,
}, null, 0)};\n`;

fs.writeFileSync(OUT_PATH, body, "utf8");
console.log(`写入 ${OUT_PATH.pathname}`);
console.log(`编码 ${cases.length} 条，跳过 ${skipped.length} 条`);
if (skipped.length) console.log(skipped.join("\n"));
