// 本地开发静态服务（Linux / macOS / Windows 通用，Node 内置模块，无依赖）。
// 与 tools/serve.ps1 行为对齐：串行处理、内存压缩缓存（X-Cache miss/hit）、
// ETag 带编码后缀、Vary: Accept-Encoding、?enc=br|gzip|identity 强制编码、
// 路径穿越 403、非法百分号路径 404、连续相同请求异常只打印首次与节流摘要。
// 用法：node tools/serve.mjs --port 8903 [--stop-after N]

import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { gzipSync, brotliCompressSync, constants as zlibConstants } from "node:zlib";
import { statSync, existsSync, mkdirSync, readdirSync, rmSync, utimesSync, readFileSync, writeFileSync, openSync, readSync, closeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import process from "node:process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
    const out = { port: 8765, stopAfterRequests: 0 };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--port" && argv[i + 1]) out.port = Number(argv[++i]);
        else if (argv[i] === "--stop-after" && argv[i + 1])
            out.stopAfterRequests = Number(argv[++i]);
    }
    return out;
}

const { port, stopAfterRequests } = parseArgs(process.argv.slice(2));

if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    console.error(`启动失败：端口 ${process.argv[2]} 不是有效端口号。`);
    process.exit(1);
}

// ---- 压缩缓存（会话目录，语义与 serve.ps1 一致，供退出清理测试观察） ----
const cacheRoot = path.join(
    process.env.TEMP || process.env.TMP || process.env.TMPDIR || "/tmp",
    "tdtimer-serve-cache"
);
const cacheSessionDir = path.join(cacheRoot, createHash("sha1").update(String(process.pid)).digest("hex").slice(0, 32));
let cacheSessionCreated = false;

// 缓存目录不能位于项目 web 根内。
{
    const rel = path.relative(ROOT, cacheRoot);
    if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
        console.error("启动失败：压缩缓存目录不能位于项目 web 根内");
        process.exit(1);
    }
}

// 启动时清理超过 24 小时的旧会话目录；正在使用的保守跳过。
if (existsSync(cacheRoot)) {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    for (const name of readdirSync(cacheRoot)) {
        const full = path.join(cacheRoot, name);
        try {
            const st = statSync(full);
            if (!st.isDirectory()) continue;
            // 活跃服务的会话目录时间戳被持续刷新，只有真正残留的旧目录会过 cutoff。
            if (Math.max(st.mtimeMs, st.atimeMs) >= cutoff) continue;
            rmSync(full, { recursive: true, force: true });
        } catch {
            // 删除失败保守跳过。
        }
    }
}

function ensureCacheDir() {
    if (!cacheSessionCreated) {
        rmSync(cacheSessionDir, { recursive: true, force: true });
        mkdirSync(cacheSessionDir, { recursive: true });
        // 把会话目录时间戳拨回 25 小时前：崩溃或 SIGKILL 留下的残留目录能被
        // 下一次启动的 24 小时清理策略立即回收；正常退出时本进程自己删除。
        const backdated = new Date(Date.now() - 25 * 60 * 60 * 1000);
        try {
            utimesSync(cacheSessionDir, backdated, backdated);
        } catch {
            // 时间戳调整失败不影响服务本身。
        }
        cacheSessionCreated = true;
    }
}

const memoryCache = new Map(); // key -> Buffer

function compressedBuffer(filePath, encoding, mtimeMs, size) {
    const key = `${filePath}|${mtimeMs}|${size}|${encoding}`;
    const hit = memoryCache.get(key);
    if (hit) return { data: hit, hit: true };
    ensureCacheDir();
    const file = readFileSync(filePath);
    const data =
        encoding === "gzip"
            ? gzipSync(file, { level: zlibConstants.Z_BEST_COMPRESSION })
            : brotliCompressSync(file, {
                  params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
              });
    memoryCache.set(key, data);
    // 会话目录内落一个标记文件，使外部可观察“退出后已删除”；内容为缓存键摘要。
    writeCacheMarker(key, data);
    touchSessionDir();
    return { data, hit: false };
}

function touchSessionDir() {
    // 每次 miss 写入后把会话目录时间戳拨回当前，防止长时间运行的服务
    // 被下一次启动的 24 小时清理策略误删正在使用的缓存。
    try {
        const now = new Date();
        utimesSync(cacheSessionDir, now, now);
    } catch {
        // ignore
    }
}
function writeCacheMarker(key, data) {
    const hash = createHash("sha256").update(key).digest("hex");
    writeFileSync(path.join(cacheSessionDir, `${hash}.bin`), data);
}

// ---- 内容协商 ----
function qualityOf(acceptEncoding, name) {
    if (!acceptEncoding || !acceptEncoding.trim()) return -1;
    for (const item of acceptEncoding.split(",")) {
        const parts = item.split(";");
        if (parts[0].trim().toLowerCase() !== name) continue;
        let q = 1.0;
        for (const p of parts.slice(1)) {
            const [k, v] = p.split("=");
            if (k && k.trim().toLowerCase() === "q") {
                const parsed = Number(v);
                if (Number.isFinite(parsed)) q = parsed;
            }
        }
        return q;
    }
    return -1;
}

function forcedEncodingOf(rawUrl) {
    const qi = rawUrl.indexOf("?");
    if (qi < 0) return null;
    for (const item of rawUrl.slice(qi + 1).split("&")) {
        const eq = item.indexOf("=");
        if (eq < 0) continue;
        if (item.slice(0, eq) !== "enc") continue;
        const value = decodeURIComponentSafe(item.slice(eq + 1));
        if (value === "br" || value === "gzip" || value === "identity") return value;
    }
    return null;
}

function decodeURIComponentSafe(s) {
    try {
        return decodeURIComponent(s).toLowerCase();
    } catch {
        return "";
    }
}

const CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".svg": "image/svg+xml; charset=utf-8",
    ".png": "image/png",
};
const COMPRESSIBLE = new Set([".js", ".mjs", ".json", ".css", ".svg", ".html", ".map"]);

// ---- 请求异常日志节流（与 serve.ps1 输出格式一致） ----
let lastRequestError = null;
let repeatedRequestErrorCount = 0;

function writeRequestError(message) {
    if (message === lastRequestError) {
        repeatedRequestErrorCount++;
    } else {
        if (repeatedRequestErrorCount > 1) {
            console.log(
                `request error 摘要：上一异常连续重复 ${repeatedRequestErrorCount} 次`
            );
        }
        lastRequestError = message;
        repeatedRequestErrorCount = 1;
        console.log(`request error: ${message}`);
        return;
    }
    if (repeatedRequestErrorCount === 10 || repeatedRequestErrorCount === 100 || repeatedRequestErrorCount === 1000) {
        console.log(
            `request error 摘要：同一异常连续重复 ${repeatedRequestErrorCount} 次`
        );
    }
}

// ---- 服务器 ----
let servedRequestCount = 0;

const server = createServer((req, res) => {
    try {
        handle(req, res);
    } catch (error) {
        writeRequestError(`${error.message} at ${error.stack}`);
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("internal error");
    } finally {
        servedRequestCount++;
        if (stopAfterRequests > 0 && servedRequestCount >= stopAfterRequests) {
            server.close(() => process.exit(0));
            // closeIdleConnections 需要 Node 18.2+
            if (server.closeIdleConnections) server.closeIdleConnections();
        }
    }
});

// 解析单区间 Range。返回 null 表示没有 Range；false 表示区间非法（416）。
function parseByteRange(header, size) {
    if (!header) return null;
    const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
    if (!match) return false;
    let start = match[1] === "" ? null : Number(match[1]);
    let end = match[2] === "" ? null : Number(match[2]);
    if (start === null && end === null) return false;
    if (start === null) {
        // bytes=-N：最后 N 个字节。
        if (!Number.isInteger(end) || end <= 0) return false;
        start = Math.max(0, size - end);
        end = size - 1;
    } else {
        if (!Number.isInteger(start) || start < 0 || start >= size) return false;
        if (end === null) end = size - 1;
    }
    if (!Number.isInteger(end) || end < start) return false;
    return { start, end: Math.min(end, size - 1) };
}

function readFileRange(filePath, start, end) {
    const length = end - start + 1;
    const buffer = Buffer.alloc(length);
    const fd = openSync(filePath, "r");
    try {
        readSync(fd, buffer, 0, length, start);
    } finally {
        closeSync(fd);
    }
    return buffer;
}

function handle(req, res) {    const method = req.method;
    const rawUrl = req.url || "/";
    const pathPart = rawUrl.split("?")[0];

    const fail = (status, text) => {
        res.writeHead(status, {
            "Content-Type": "text/plain; charset=utf-8",
            "Connection": "close",
            "Cache-Control": "no-store",
        });
        if (method !== "HEAD") res.write(text);
        res.end();
    };

    if (method !== "GET" && method !== "HEAD") {
        return fail(405, "method not allowed");
    }

    // 解码路径；非法百分号或含 NUL → 404。
    let decoded;
    try {
        decoded = decodeURIComponent(pathPart);
    } catch {
        return fail(404, "not found");
    }
    if (decoded.includes("\0")) return fail(404, "not found");

    const rel = decoded.replace(/^\/+/, "") || "index.html";
    const full = path.resolve(ROOT, rel);
    const insideRoot =
        full === ROOT || full.startsWith(ROOT + path.sep);
    if (!insideRoot) return fail(403, "forbidden");

    let st;
    try {
        st = statSync(full);
    } catch {
        return fail(404, "not found");
    }
    if (!st.isFile()) return fail(404, "not found");

    const ext = path.extname(full).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || "application/octet-stream";
    const compressible = COMPRESSIBLE.has(ext);

    // 分片 PDB 依赖 HTTP Range：只对不可压缩的二进制（.bin / .dat）生效，
    // 不压缩分片，避免 Range 与 Content-Encoding 的偏移语义冲突。
    const range = !compressible ? parseByteRange(req.headers.range, st.size) : null;
    if (range === false) {
        res.writeHead(416, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Range": `bytes */${st.size}`,
            "Connection": "close",
            "Cache-Control": "no-store",
        });
        return res.end();
    }
    if (range) {
        const body = readFileRange(full, range.start, range.end);
        res.writeHead(206, {
            "Content-Type": contentType,
            "Connection": "close",
            "Cache-Control": "no-store",
            "Accept-Ranges": "bytes",
            "Content-Range": `bytes ${range.start}-${range.end}/${st.size}`,
            "Content-Length": String(body.length),
        });
        if (method !== "HEAD") res.write(body);
        return res.end();
    }

    let encoding = null;
    if (compressible) {
        const forced = forcedEncodingOf(rawUrl);
        const accept = req.headers["accept-encoding"] || "";
        if (forced) {
            encoding = forced === "identity" ? null : forced;
        } else if (qualityOf(accept, "br") > 0) {
            encoding = "br";
        } else if (qualityOf(accept, "gzip") > 0) {
            encoding = "gzip";
        }
    }

    const headers = {
        "Content-Type": contentType,
        "Connection": "close",
        "Cache-Control": "no-store",
    };
    // solver.html 开启跨源隔离以支持 SharedArrayBuffer 多线程原生 H48 求解；
    // credentialless 不会阻断外链 CDN 降级。
    if (rel === "solver.html") {
        headers["Cross-Origin-Opener-Policy"] = "same-origin";
        headers["Cross-Origin-Embedder-Policy"] = "credentialless";
    }

    let body;
    if (encoding) {
        const c = compressedBuffer(full, encoding, st.mtimeMs, st.size);
        body = c.data;
        headers["X-Cache"] = c.hit ? "hit" : "miss";
        headers["Content-Encoding"] = encoding;
    } else {
        body = readFileSync(full);
    }
    if (compressible) {
        const tag = encoding || "id";
        const ticks = Math.round(st.mtimeMs * 1e4);
        headers["ETag"] = `W/"${ticks}-${st.size}-${tag}"`;
        headers["Vary"] = "Accept-Encoding";
    }
    headers["Content-Length"] = String(body.length);

    res.writeHead(200, headers);
    if (method !== "HEAD") res.write(body);
    res.end();
}

server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
        console.log(
            `启动失败：无法监听端口 ${port}，可能已被占用。请关闭占用进程或改用 --port 8904。`
        );
        process.exit(1);
    }
    console.log(`服务错误：${error.message}`);
    process.exit(1);
});

server.listen(port, "127.0.0.1", () => {
    console.log(`serving ${ROOT} at http://127.0.0.1:${port}/`);
    console.log(`cache session: ${cacheSessionDir}`);
    console.log("compression: 原生 brotli / gzip");
});

function cleanup() {
    if (cacheSessionCreated && cacheSessionDir.startsWith(cacheRoot + path.sep)) {
        rmSync(cacheSessionDir, { recursive: true, force: true });
    }
}
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => {
        cleanup();
        process.exit(0);
    });
}
