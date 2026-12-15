import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const cache = process.env.TDTIMER_DATA_CACHE || join(homedir(), ".cache", "tdtimer", "h48");
const stage = join(root, ".tmp", "solver-release", "data");
const mode = process.argv[2];
if (!["prepare", "verify", "stage"].includes(mode)) throw Error("需要 prepare、verify 或 stage");

async function valid(file, entry) {
    if (!existsSync(file) || statSync(file).size !== entry.bytes) return false;
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest("hex") === entry.sha256;
}

async function install(source, target, entry) {
    const tmp = `${target}.${process.pid}.tmp`;
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, tmp);
    if (!await valid(tmp, entry)) throw Error(`复制后校验失败 ${source}`);
    renameSync(tmp, target);
}

const issues = [];
for (const group of ["333-reference-pdb", "333-joint-pdb", "333-native-opt/opt1", "333-native-opt/opt2"]) {
    const directory = join(root, "data", group);
    const manifest = JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8"));
    const native = !!manifest.variant;
    if (mode === "stage" && native && !existsSync(join(directory, manifest.table.file))) continue;
    for (const entry of manifest.tables ?? [manifest.smallMemory, manifest.table]) {
        const file = join(directory, entry.file);
        if (mode === "prepare" && entry === manifest.table) {
            const shared = resolve(cache, entry.sha256, entry.file);
            if (await valid(file, entry)) {
                if (!await valid(shared, entry)) await install(file, shared, entry);
            } else {
                if (!await valid(shared, entry)) {
                    const output = join(root, ".tmp", `h48-${process.pid}`);
                    execFileSync(process.execPath, [join(root, "tools/generate-333-native-opt.mjs"),
                        "--variant", String(manifest.variant), "--out", output], { stdio: "inherit" });
                    await install(join(output, `opt${manifest.variant}`, entry.file), shared, entry);
                }
                await install(shared, file, entry);
            }
        }
        if (!await valid(file, entry)) issues.push(`${group}/${entry.file}`);
        else if (mode === "stage") await install(file, join(stage, group, entry.file), entry);
    }
    if (mode === "stage") {
        for (const name of native ? ["manifest.json"] : ["manifest.json", "shards.json"]) {
            copyFileSync(join(directory, name), join(stage, group, name));
        }
    }
}
if (issues.length) {
    console.error("缺失或校验失败", ...issues, "请运行 npm run data:prepare 或从可信备份恢复");
    process.exitCode = 1;
} else console.log(mode === "stage" ? `已校验并导出 ${stage}` : "表文件长度和 SHA-256 校验通过");
