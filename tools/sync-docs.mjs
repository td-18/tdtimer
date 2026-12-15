import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { ARCH_MAP_OUT, buildArchMapData, renderArchMapSource } from "./build-arch-map.mjs";

const check = process.argv.includes("--check");
const read = file => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function sync(file, text) {
    if (read(file) === text) return;
    if (check) {
        console.error(`请运行 npm run docs:sync 更新 ${file}`);
        process.exitCode = 1;
    } else writeFileSync(file, text);
}

const data = buildArchMapData();
const old = read(ARCH_MAP_OUT);
const date = old.match(/"generated": "([\d-]+)"/)?.[1];
const today = data.meta.generated;
if (date) data.meta.generated = date;
if (renderArchMapSource(data) !== old) {
    data.meta.generated = today;
    sync(ARCH_MAP_OUT, renderArchMapSource(data));
}

const pages = "docs/ai/pages.md";
const files = new Set([".", "tools"].flatMap(dir => readdirSync(dir)
    .filter(file => file.endsWith(".html")).map(file => dir === "." ? file : `${dir}/${file}`)));
const registry = read(pages).replace(/^(\| `([^`]+\.html)` \| )`[^`]*`/gm, (_, prefix, file) => {
    if (!files.delete(file)) throw Error(`页面重复或不存在 ${file}`);
    const title = read(file).match(/<title>([\s\S]*?)<\/title>/i)?.[1].trim();
    if (!title) throw Error(`缺少标题 ${file}`);
    return `${prefix}\`${title}\``;
});
if (files.size) throw Error(`请先登记页面用途 ${[...files].join(", ")}`);
sync(pages, registry);

const architecture = "docs/ai/architecture.md";
const dirs = new Map();
for (const { file } of data.modules) {
    const slash = file.lastIndexOf("/");
    const dir = file.slice(0, slash + 1);
    if (!dirs.has(dir)) dirs.set(dir, []);
    dirs.get(dir).push(file.slice(slash + 1));
}
const tree = [...dirs].map(([dir, names]) => `${dir} (${names.length})\n  ${names.join("  ")}`).join("\n");
const section = /<!-- modules:start -->[\s\S]*?<!-- modules:end -->/;
const source = read(architecture);
if (!section.test(source)) throw Error("缺少模块目录生成区");
sync(architecture, source.replace(section, `<!-- modules:start -->\n\`\`\`text\n${tree}\n\`\`\`\n<!-- modules:end -->`));
