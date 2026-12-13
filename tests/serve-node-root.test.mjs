// 回归：tools/serve.mjs 在 Windows 上曾把仓库根解析成 `C:\C:\Users\...%E9...`，
// 服务能启动但全站 404。这里固定直接跑 Node 版，不走平台分支选择的 serve.ps1。

import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SERVER = path.join(ROOT, "tools", "serve.mjs");

async function freePort() {
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();
    server.close();
    await once(server, "close");
    return port;
}

async function waitForServer(port, child, readOutput) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) {
            throw new Error(`本地服务提前退出:\n${readOutput()}`);
        }
        try {
            const response = await fetch(`http://127.0.0.1:${port}/tokens.css`);
            await response.arrayBuffer();
            return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
    throw new Error(`等待本地服务超时:\n${readOutput()}`);
}

test("Node 版本地服务能解析仓库根并返回静态文件", { timeout: 15000 }, async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [SERVER, "--port", String(port)], {
        cwd: ROOT,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
        output += chunk;
    });
    child.stderr.on("data", (chunk) => {
        output += chunk;
    });

    try {
        await waitForServer(port, child, () => output);

        const index = await fetch(`http://127.0.0.1:${port}/`);
        assert.equal(index.status, 200);
        assert.match(await index.text(), /<title>TDtimer<\/title>/);

        const tokens = await fetch(`http://127.0.0.1:${port}/tokens.css`);
        assert.equal(tokens.status, 200);
        assert.match(await tokens.text(), /--color-ink/);

        // 分片 PDB 依赖 Range；.bin 不压缩，响应必须是 206 + Content-Range。
        const rangePath = "data/333-reference-pdb/six-edge-permutation-orientation-a.bin";
        const ranged = await fetch(`http://127.0.0.1:${port}/${rangePath}`, {
            headers: { Range: "bytes=0-15" },
        });
        assert.equal(ranged.status, 206);
        assert.match(ranged.headers.get("content-range"), /^bytes 0-15\/\d+$/);
        const bytes = new Uint8Array(await ranged.arrayBuffer());
        assert.equal(bytes.length, 16);
        const expected = readFileSync(path.join(ROOT, rangePath)).subarray(0, 16);
        assert.deepEqual(bytes, new Uint8Array(expected));
    } finally {
        child.kill();
    }
});
