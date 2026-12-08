// 验证 vendor/cstimer-scramble 四阶三子阶段求解器链路完整可跑。
// 用法：node tools/verify-444-scramble.mjs [--count N]
// 原理：Node vm 模拟 classic worker 环境（utillib 自带 Node 分支），
// 按 importScripts 顺序加载 vendor 链，轮询 scrMgr 生成 444wca 打乱。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const vendorDir = path.join(here, "..", "vendor", "cstimer-scramble");

const count = (() => {
  const i = process.argv.indexOf("--count");
  if (i === -1) return 1;
  const n = Number(process.argv[i + 1]);
  return Number.isInteger(n) && n > 0 ? n : 1;
})();

const files = [
  "lib/utillib.js",
  "lib/isaac.js",
  "lib/mathlib.js",
  "lib/min2phase.js",
  "scramble/scramble.js",
  "scramble/scramble_333_edit.js",
  "scramble/scramble_444.js",
];

const ctx = vm.createContext({
  console,
  Math,
  performance,
  Date,
  process: { version: process.version },
  require: () => ({}),
  global: null,
});
ctx.global = ctx;
ctx.importScripts = (...paths) => {
  for (const p of paths) {
    vm.runInContext(fs.readFileSync(path.join(vendorDir, p), "utf8"), ctx, { filename: p });
  }
};
ctx.kernel = { getProp: () => "", setProp: () => {}, regProp: () => {}, regListener: () => {}, pushSignal: () => {} };

for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(vendorDir, f), "utf8"), ctx, { filename: f });
}

const keys444 = vm.runInContext(
  "Object.keys(scrMgr.scramblers).filter((k) => k.startsWith('444') || k.startsWith('4'))",
  ctx,
);
console.log("已注册 444 系求解器:", keys444.join(", "));

const t0 = Date.now();
const out = [];
for (let i = 0; i < count; i++) {
  let scram = "";
  for (let poll = 0; poll < 300 && !scram; poll++) {
    const r = vm.runInContext("scrMgr.scramblers['444wca']()", ctx);
    if (typeof r === "string" && r.length) scram = r;
    else await new Promise((res) => setTimeout(res, 100));
  }
  if (!scram) throw new Error("30 秒内未拿到打乱（剪枝表未建好或链路损坏）");
  out.push(scram);
}

const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
for (const s of out) {
  console.log(`\n[444wca] ${s.split(" ").length} 步`);
  console.log(s);
}
console.log(`\nOK：${out.length} 把，共 ${elapsed}s（含首次剪枝表建表）`);
