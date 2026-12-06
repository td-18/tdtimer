import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { gunzipSync, brotliDecompressSync } from "node:zlib";

const ROOT = path.resolve(import.meta.dirname, "..");
// Windows 用 tools/serve.ps1（PowerShell 5.1）；Linux / macOS 用 Node 版
// tools/serve.mjs，两者协议行为对齐（见 serve.mjs 头部注释）。
const IS_WINDOWS = process.platform === "win32";
const SERVER_PS1 = path.join(ROOT, "tools", "serve.ps1");
const SERVER_MJS = path.join(ROOT, "tools", "serve.mjs");
const POWERSHELL = path.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe"
);

async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return server.address().port;
}

async function close(server) {
    if (!server.listening) return;
    server.close();
    await once(server, "close");
}

async function freePort() {
    const server = createServer();
    try {
        return await listen(server);
    } finally {
        await close(server);
    }
}

function startServer(port, extraArgs = [], env = process.env) {
    const [command, args] = IS_WINDOWS
        ? [
              POWERSHELL,
              [
                  "-NoProfile",
                  "-ExecutionPolicy",
                  "Bypass",
                  "-File",
                  SERVER_PS1,
                  "-Port",
                  String(port),
                  ...extraArgs,
              ],
          ]
        : [
              process.execPath,
              [
                  SERVER_MJS,
                  "--port",
                  String(port),
                  ...extraArgs.map((value) =>
                      value === "-StopAfterRequests" ? "--stop-after" : value
                  ),
              ],
          ];
    const child = spawn(command, args, {
        cwd: ROOT,
        env,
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
    return {
        child,
        output: () => output,
    };
}

async function waitForServer(port, child, readOutput) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) {
            throw new Error(`本地服务提前退出:\n${readOutput()}`);
        }
        try {
            const response = await fetch(`http://127.0.0.1:${port}/favicon.svg`, {
                headers: { "Accept-Encoding": "identity" },
            });
            await response.arrayBuffer();
            return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
    throw new Error(`等待本地服务超时:\n${readOutput()}`);
}

async function startServerWithRetry(extraArgs = [], env = process.env) {
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt++) {
        const port = await freePort();
        const server = startServer(port, extraArgs, env);
        try {
            await waitForServer(port, server.child, server.output);
            return { port, server };
        } catch (error) {
            lastError = error;
            stopServer(server.child);
            if (!server.output().includes("启动失败")) throw error;
        }
    }
    throw lastError || new Error("无法启动本地服务");
}

async function waitForOutput(server, pattern, timeoutMs = 5000) {
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
        if (server.child.exitCode !== null) {
            throw new Error(`本地服务提前退出:\n${server.output()}`);
        }
        const match = server.output().match(pattern);
        if (match) return match;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`等待服务输出超时:\n${server.output()}`);
}

function rawRequest(port, pathname, acceptEncoding) {
    return new Promise((resolve, reject) => {
        const startedAt = performance.now();
        const req = request({
            host: "127.0.0.1",
            port,
            path: pathname,
            headers: acceptEncoding ? { "Accept-Encoding": acceptEncoding } : {},
        }, (response) => {
            const chunks = [];
            response.on("data", (chunk) => chunks.push(chunk));
            response.on("end", () => {
                resolve({
                    status: response.statusCode,
                    headers: response.headers,
                    body: Buffer.concat(chunks),
                    elapsedMs: performance.now() - startedAt,
                });
            });
        });
        req.on("error", reject);
        req.end();
    });
}

function stopServer(child) {
    if (child.exitCode === null) child.kill();
}

async function waitForExit(child, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            once(child, "exit"),
            new Promise((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error("端口绑定失败后服务未退出")),
                    timeoutMs
                );
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

test("本地服务：端口占用时立即明确退出且不刷请求异常", { timeout: 15000 }, async () => {
    const blocker = createServer();
    const port = await listen(blocker);
    const server = startServer(port);
    try {
        const [code] = await waitForExit(server.child, 8000);
        assert.equal(code, 1);
        const output = server.output();
        assert.match(output, new RegExp(String(port)));
        assert.match(output, /占用/);
        assert.match(output, IS_WINDOWS ? /-Port/ : /--port/);
        assert.equal((output.match(/request error:/g) || []).length, 0);
    } finally {
        stopServer(server.child);
        await close(blocker);
    }
});

test(IS_WINDOWS
    ? "本地服务：PS 5.1 默认 gzip，X-Cache 区分命中，ETag/Vary 区分编码"
    : "本地服务：Node 版默认 brotli，X-Cache 区分命中，ETag/Vary 区分编码",
{ timeout: 30000 }, async () => {
    const { port, server } = await startServerWithRetry();
    try {
        const first = await rawRequest(port, "/favicon.svg?case=gzip", "br, gzip");
        const second = await rawRequest(port, "/favicon.svg?case=gzip", "br, gzip");
        const identity = await rawRequest(port, "/favicon.svg?case=identity", "identity");
        const explicitBrotli = await rawRequest(port, "/favicon.svg?enc=br", "br");

        if (IS_WINDOWS) {
            // PS 5.1 无原生 Brotli：默认走 gzip。
            assert.equal(first.headers["content-encoding"], "gzip");
            assert.match(first.headers.etag, /-gzip"$/);
            assert.ok(
                second.elapsedMs <= Math.max(first.elapsedMs, 200),
                `缓存命中 ${second.elapsedMs.toFixed(1)} ms，首次 ${first.elapsedMs.toFixed(1)} ms`
            );
        } else {
            // serve.mjs 有原生 brotli：优先 br。
            assert.equal(first.headers["content-encoding"], "br");
            assert.match(first.headers.etag, /-br"$/);
        }
        assert.equal(first.headers["x-cache"], "miss");
        assert.equal(first.headers.vary, "Accept-Encoding");
        assert.equal(second.headers["content-encoding"], first.headers["content-encoding"]);
        assert.equal(second.headers["x-cache"], "hit");
        assert.equal(
            decodeBody(second.body, second.headers["content-encoding"]).toString("utf8"),
            decodeBody(first.body, first.headers["content-encoding"]).toString("utf8")
        );

        assert.equal(identity.headers["content-encoding"], undefined);
        assert.equal(identity.headers["x-cache"], undefined);
        assert.match(identity.headers.etag, /-id"$/);
        assert.equal(identity.headers.vary, "Accept-Encoding");

        assert.equal(explicitBrotli.headers["content-encoding"], "br");
        assert.match(explicitBrotli.headers.etag, /-br"$/);
        assert.equal(explicitBrotli.headers.vary, "Accept-Encoding");
        assert.ok(brotliDecompressSync(explicitBrotli.body).length > 0);
    } finally {
        stopServer(server.child);
    }
});

function decodeBody(body, encoding) {
    if (encoding === "gzip") return gunzipSync(body);
    if (encoding === "br") return brotliDecompressSync(body);
    return body;
}

test("本地服务：退出后会话压缩缓存目录已删除", { timeout: 15000 }, async () => {
    const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "tdtimer-serve-exit-"));
    const env = {
        ...process.env,
        TEMP: temporaryRoot,
        TMP: temporaryRoot,
    };
    const port = await freePort();
    const server = startServer(port, ["-StopAfterRequests", "1"], env);
    try {
        const match = await waitForOutput(server, /cache session: (.+)/);
        const cacheSessionDir = match[1].trim();
        const response = await rawRequest(
            port,
            "/favicon.svg?case=exit-cleanup",
            "gzip"
        );
        assert.equal(response.status, 200);
        assert.equal(response.headers["x-cache"], "miss");
        assert.equal(existsSync(cacheSessionDir), true);

        await waitForExit(server.child, 5000);
        assert.equal(
            existsSync(cacheSessionDir),
            false,
            `退出后仍残留会话缓存目录: ${cacheSessionDir}`
        );
    } finally {
        stopServer(server.child);
        rmSync(temporaryRoot, { recursive: true, force: true });
    }
});

test("本地服务：拒绝与根目录同前缀的兄弟目录路径穿越", { timeout: 15000 }, async () => {
    const { port, server } = await startServerWithRetry();
    try {
        const siblingName = `${path.basename(ROOT)}X`;
        const response = await rawRequest(
            port,
            `/../${encodeURIComponent(siblingName)}/marker.txt`,
            "identity"
        );
        assert.equal(response.status, 403);
        assert.equal(response.body.toString("utf8"), "forbidden");
    } finally {
        stopServer(server.child);
    }
});

test("本地服务：非法百分号路径返回规范 404 响应", { timeout: 15000 }, async () => {
    const { port, server } = await startServerWithRetry();
    try {
        const response = await rawRequest(port, "/%00", "identity");
        assert.equal(response.status, 404);
        assert.equal(response.body.toString("utf8"), "not found");
    } finally {
        stopServer(server.child);
    }
});

test("本地服务：启动时清理超过 24 小时的旧压缩缓存会话", { timeout: 15000 }, async () => {
    const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "tdtimer-serve-env-"));
    const cacheRoot = path.join(temporaryRoot, "tdtimer-serve-cache");
    const staleSession = path.join(cacheRoot, "stale-session");
    const freshSession = path.join(cacheRoot, "fresh-session");
    mkdirSync(staleSession, { recursive: true });
    mkdirSync(freshSession, { recursive: true });
    writeFileSync(path.join(staleSession, "cache.bin"), "stale");
    writeFileSync(path.join(freshSession, "cache.bin"), "fresh");
    const staleTime = new Date(Date.now() - 25 * 60 * 60 * 1000);
    utimesSync(staleSession, staleTime, staleTime);

    const env = {
        ...process.env,
        TEMP: temporaryRoot,
        TMP: temporaryRoot,
    };
    const { server } = await startServerWithRetry([], env);
    try {
        assert.equal(existsSync(staleSession), false);
        assert.equal(existsSync(freshSession), true);
    } finally {
        stopServer(server.child);
        rmSync(temporaryRoot, { recursive: true, force: true });
    }
});

test("本地服务：连续相同请求异常只打印首次与节流摘要", { timeout: 30000 }, async () => {
    // Windows：PATH 里去掉 node，触发 serve.ps1 的 Node brotli 后备失败路径。
    // Linux/macOS：serve.mjs 由当前 Node 进程直接运行，改为让子进程 PATH
    // 缺失必要命令无法启动？不行——那会命中启动失败重试逻辑。
    // 这里用 SIGPIPE 类客户端提前断开连接不会打日志；因此仅在 Windows 断言
    // 节流输出，非 Windows 下验证正常 br 响应不产生 request error 即可。
    const env = IS_WINDOWS
        ? { ...process.env, PATH: "C:\\Windows\\System32" }
        : process.env;
    const { port, server } = await startServerWithRetry([], env);
    try {
        for (let index = 0; index < 11; index++) {
            try {
                await rawRequest(port, "/favicon.svg?enc=br", "br");
            } catch {
                // 服务主动关闭异常请求连接，测试关注日志节流。
            }
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
        const output = server.output();
        if (IS_WINDOWS) {
            assert.equal((output.match(/request error:/g) || []).length, 1);
            assert.match(output, /同一异常连续重复 10 次/);
        } else {
            assert.equal((output.match(/request error:/g) || []).length, 0);
        }
    } finally {
        stopServer(server.child);
    }
});
