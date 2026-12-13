// 大距离表的分片读取器（阶段 B）。
//
// 分片清单只描述「文件 + 字节区间 + 每片 SHA-256」，不复制数据：
// 浏览器用 HTTP Range 取单片，Node 工具用 readFile + subarray。
// 读取器本身不关心传输方式，`loadShard(shard, { signal })` 由调用方注入。
//
// 关键约束（与分层下界契约一致）：
// - 未加载、缺失、校验失败、超预算一律让 `get()` 返回 null，表示该层当前不可用；
//   上层 `createLayeredHtmBound` 会跳过 null，只退回较弱下界，绝不把缺片当剪枝依据。
// - 同一分片的并发请求共用一个 Promise；失败后删除 in-flight，允许下次重试。
// - 字节预算用 LRU 驱逐；单片本身就超过预算时按不可用处理，避免预算失效。
// - dispose / abort 会取消尚未开始的请求，并拒绝把后续到达的数据写入缓存。
//
// 搜索目前是同步 IDA*，所以采用「搜索前按预算预载」而不是节点内暂停。
// 预算不足时该层只覆盖部分状态，属于方案允许的降级路径；异步边界预取留待后续。

export const SHARD_MANIFEST_VERSION = 1;

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

function fail(reason) {
    return { ok: false, reason };
}

function asUint8Array(bytes) {
    if (bytes instanceof Uint8Array) return bytes;
    if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
    throw new TypeError("分片数据必须是 Uint8Array 或 ArrayBuffer");
}

async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function validateTable(table, shardSize) {
    if (!table || typeof table !== "object") throw new TypeError("分片清单的表条目必须是对象");
    if (typeof table.name !== "string" || !table.name) throw new RangeError("分片清单的表条目缺少 name");
    if (typeof table.file !== "string" || !table.file) throw new RangeError(`${table.name} 缺少 file`);
    if (!Number.isInteger(table.stateCount) || table.stateCount <= 0) {
        throw new RangeError(`${table.name} 的 stateCount 必须是正整数`);
    }
    // 当前所有 PDB 都是 1 字节/状态；格式升级时在这里显式放开。
    if (table.bytes !== table.stateCount) {
        throw new RangeError(`${table.name} 的 bytes ${table.bytes} 与 stateCount ${table.stateCount} 不符`);
    }
    if (!SHA256_PATTERN.test(table.sha256 || "")) throw new RangeError(`${table.name} 缺少完整 SHA-256`);
    const expectedShards = Math.ceil(table.bytes / shardSize);
    if (!Array.isArray(table.shards) || table.shards.length !== expectedShards) {
        throw new RangeError(`${table.name} 的分片数 ${table.shards?.length} 与 ${expectedShards} 不符`);
    }

    let offset = 0;
    const shards = table.shards.map((shard, index) => {
        if (!shard || typeof shard !== "object") throw new RangeError(`${table.name} 分片 ${index} 不是对象`);
        if (shard.index !== index) throw new RangeError(`${table.name} 分片序号 ${shard.index} 应为 ${index}`);
        if (shard.offset !== offset) {
            throw new RangeError(`${table.name} 分片 ${index} 偏移 ${shard.offset} 应为 ${offset}`);
        }
        if (!Number.isInteger(shard.bytes) || shard.bytes <= 0 || shard.bytes > shardSize) {
            throw new RangeError(`${table.name} 分片 ${index} 字节数非法`);
        }
        if (!SHA256_PATTERN.test(shard.sha256 || "")) {
            throw new RangeError(`${table.name} 分片 ${index} 缺少完整 SHA-256`);
        }
        offset += shard.bytes;
        return Object.freeze({
            index,
            file: table.file,
            offset: shard.offset,
            bytes: shard.bytes,
            sha256: shard.sha256,
        });
    });
    if (offset !== table.bytes) {
        throw new RangeError(`${table.name} 分片总字节 ${offset} 与 ${table.bytes} 不符`);
    }

    return Object.freeze({
        name: table.name,
        file: table.file,
        stateCount: table.stateCount,
        bytes: table.bytes,
        sha256: table.sha256,
        shardSize,
        shards: Object.freeze(shards),
    });
}

/**
 * 校验并规范化分片清单。接受 JSON 文本、Uint8Array 或已解析对象。
 * 返回的结构冻结，读取器只依赖其中的表名、字节数、分片偏移与哈希。
 */
export function parseShardManifest(input) {
    let manifest = input;
    if (typeof input === "string") {
        manifest = JSON.parse(input);
    } else if (input instanceof Uint8Array) {
        manifest = JSON.parse(new TextDecoder().decode(input));
    }
    if (!manifest || typeof manifest !== "object") throw new TypeError("分片清单必须是对象");
    if (manifest.version !== SHARD_MANIFEST_VERSION) {
        throw new RangeError(`分片清单版本 ${manifest.version} 与 ${SHARD_MANIFEST_VERSION} 不符`);
    }
    if (typeof manifest.kind !== "string" || !manifest.kind) throw new RangeError("分片清单缺少 kind");
    if (manifest.encoding !== "distance-bytes") throw new RangeError("分片清单 encoding 必须是 distance-bytes");
    if (!Number.isInteger(manifest.shardSize) || manifest.shardSize <= 0) {
        throw new RangeError("分片清单 shardSize 必须是正整数");
    }
    if (!Array.isArray(manifest.tables) || manifest.tables.length === 0) {
        throw new RangeError("分片清单缺少 tables");
    }

    const names = new Set();
    let totalBytes = 0;
    const tables = manifest.tables.map((table) => {
        const normalized = validateTable(table, manifest.shardSize);
        if (names.has(normalized.name)) throw new RangeError(`分片清单表名重复：${normalized.name}`);
        names.add(normalized.name);
        totalBytes += normalized.bytes;
        return normalized;
    });
    if (manifest.totalBytes !== undefined && manifest.totalBytes !== totalBytes) {
        throw new RangeError(`分片清单 totalBytes ${manifest.totalBytes} 与 ${totalBytes} 不符`);
    }

    return Object.freeze({
        version: manifest.version,
        kind: manifest.kind,
        encoding: manifest.encoding,
        shardSize: manifest.shardSize,
        totalBytes,
        tables: Object.freeze(tables),
    });
}

/**
 * 为单张表创建分片读取器。
 * `loadShard(shard, { signal })` 必须返回该分片的 Uint8Array / ArrayBuffer。
 */
export function createShardedTable(table, {
    loadShard,
    byteBudgetBytes = Infinity,
    maxConcurrent = 4,
    signal = null,
    autoLoad = false,
    onEvent = null,
} = {}) {
    if (!table || !Array.isArray(table.shards) || !Number.isInteger(table.stateCount)) {
        throw new TypeError("createShardedTable 需要 parseShardManifest 规范化后的表条目");
    }
    if (typeof loadShard !== "function") throw new TypeError("必须提供 loadShard(shard, options)");
    if (!(byteBudgetBytes === Infinity || (Number.isFinite(byteBudgetBytes) && byteBudgetBytes >= 0))) {
        throw new RangeError("byteBudgetBytes 必须是非负数或 Infinity");
    }
    if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) {
        throw new RangeError("maxConcurrent 必须是正整数");
    }

    const { shardSize, shards, stateCount, name } = table;
    const cache = new Map();
    const inflight = new Map();
    const failures = new Map();
    const queue = [];
    let active = 0;
    let residentBytes = 0;
    let disposed = false;
    const counters = {
        requests: 0,
        hits: 0,
        misses: 0,
        loads: 0,
        verified: 0,
        failures: 0,
        evictions: 0,
        rejectedOutOfRange: 0,
    };

    const emit = (event) => {
        if (typeof onEvent !== "function") return;
        try {
            onEvent(event);
        } catch {
            // 诊断回调不能影响读取或搜索。
        }
    };

    const shardIndexAt = (index) => Math.floor(index / shardSize);

    function isIndex(index) {
        return Number.isInteger(index) && index >= 0 && index < stateCount;
    }

    function evictUntilWithinBudget(keepIndex) {
        if (byteBudgetBytes === Infinity) return true;
        while (residentBytes > byteBudgetBytes) {
            let oldest = null;
            for (const key of cache.keys()) {
                if (key !== keepIndex) {
                    oldest = key;
                    break;
                }
            }
            if (oldest === null) break;
            const removed = cache.get(oldest);
            cache.delete(oldest);
            residentBytes -= removed.bytes.length;
            counters.evictions++;
            emit({ type: "evict", table: name, shard: oldest });
        }
        return residentBytes <= byteBudgetBytes;
    }

    function store(shardIndex, bytes) {
        const existing = cache.get(shardIndex);
        if (existing) return true;
        cache.set(shardIndex, { bytes });
        residentBytes += bytes.length;
        if (!evictUntilWithinBudget(shardIndex)) {
            cache.delete(shardIndex);
            residentBytes -= bytes.length;
            emit({ type: "budget-exceeded", table: name, shard: shardIndex, bytes: bytes.length });
            return false;
        }
        emit({ type: "load", table: name, shard: shardIndex, residentBytes });
        return true;
    }

    async function run(job) {
        const shard = shards[job.shardIndex];
        let result;
        try {
            const loaded = await loadShard(shard, { signal });
            const bytes = asUint8Array(loaded);
            if (bytes.length !== shard.bytes) {
                throw new RangeError(`分片长度 ${bytes.length} 与清单 ${shard.bytes} 不符`);
            }
            const digest = await sha256Hex(bytes);
            if (digest !== shard.sha256) throw new RangeError("分片 SHA-256 不符");
            counters.loads++;
            counters.verified++;
            failures.delete(job.shardIndex);
            if (disposed) {
                result = fail("disposed");
            } else if (store(job.shardIndex, bytes)) {
                result = { ok: true };
            } else {
                result = fail("budget-exceeded");
            }
        } catch (error) {
            counters.failures++;
            result = fail(error.message || "shard-load-failed");
        }
        if (!result.ok) {
            failures.set(job.shardIndex, result.reason);
            emit({ type: "failure", table: name, shard: job.shardIndex, reason: result.reason });
        }
        job.resolve(result);
    }

    function pump() {
        while (!disposed && active < maxConcurrent && queue.length > 0) {
            const job = queue.shift();
            active++;
            void run(job).finally(() => {
                active--;
                pump();
            });
        }
    }

    function requestShard(shardIndex) {
        if (disposed) return Promise.resolve(fail("disposed"));
        if (cache.has(shardIndex)) return Promise.resolve({ ok: true });
        const existing = inflight.get(shardIndex);
        if (existing) return existing;

        const task = new Promise((resolve) => {
            queue.push({ shardIndex, resolve });
            pump();
        });
        inflight.set(shardIndex, task);
        void task.then((result) => {
            if (inflight.get(shardIndex) === task) inflight.delete(shardIndex);
            // 失败不保留 rejected promise，下一次请求可以重试。
            return result;
        });
        return task;
    }

    function dispose(reason = "disposed") {
        if (disposed) return;
        disposed = true;
        for (const job of queue) job.resolve(fail(reason));
        queue.length = 0;
        cache.clear();
        residentBytes = 0;
        failures.clear();
        signal?.removeEventListener?.("abort", onAbort);
        emit({ type: "dispose", table: name, reason });
    }

    function onAbort() {
        dispose("aborted");
    }

    if (signal) {
        if (signal.aborted) {
            disposed = true;
        } else {
            signal.addEventListener("abort", onAbort, { once: true });
        }
    }

    /**
     * 同步取值：已加载返回 0–255，不可用返回 null。
     * autoLoad=true 时命中未加载分片会排队请求，但本次仍返回 null。
     */
    function get(index) {
        counters.requests++;
        if (!isIndex(index)) {
            counters.rejectedOutOfRange++;
            return null;
        }
        const shardIndex = shardIndexAt(index);
        const entry = cache.get(shardIndex);
        if (entry) {
            counters.hits++;
            // Map 的插入顺序就是 LRU 顺序：命中后移到末尾。
            cache.delete(shardIndex);
            cache.set(shardIndex, entry);
            return entry.bytes[index - shardIndex * shardSize];
        }
        counters.misses++;
        if (autoLoad) void requestShard(shardIndex);
        return null;
    }

    /** 预载包含 index 的分片，成功后返回距离，失败返回 null。 */
    async function loadIndex(index) {
        if (!isIndex(index)) return { ok: false, reason: "out-of-range", distance: null };
        const result = await requestShard(shardIndexAt(index));
        if (!result.ok) return { ...result, distance: null };
        return { ok: true, distance: get(index) };
    }

    /**
     * 按顺序预载分片，直到达到字节预算或 `maxShards`。
     * 单片失败会继续后面的分片；返回统计与停止原因，供上层记录。
     */
    async function preload({ byteBudgetBytes: limit, maxShards = Infinity } = {}) {
        const effectiveBudget = Math.min(byteBudgetBytes, limit ?? Infinity);
        const requests = [];
        let planned = residentBytes;
        let stoppedByBudget = false;
        for (const shard of shards) {
            if (requests.length >= maxShards) break;
            if (planned + shard.bytes > effectiveBudget) {
                stoppedByBudget = true;
                break;
            }
            planned += shard.bytes;
            requests.push(requestShard(shard.index));
        }
        await Promise.all(requests);
        return {
            requested: requests.length,
            stoppedByBudget,
            byteBudgetBytes: effectiveBudget === Infinity ? null : effectiveBudget,
            ...stats(),
        };
    }

    function stats() {
        return {
            ...counters,
            shardCount: shards.length,
            shardsLoaded: cache.size,
            residentBytes,
        };
    }

    function failureReason(shardIndex) {
        return failures.get(shardIndex) ?? null;
    }

    function whenIdle() {
        return Promise.allSettled([...inflight.values()]).then(() => undefined);
    }

    return Object.freeze({
        name,
        stateCount,
        shardSize,
        byteBudgetBytes,
        get,
        loadIndex,
        requestShard,
        preload,
        whenIdle,
        stats,
        failureReason,
        dispose,
        get disposed() {
            return disposed;
        },
    });
}
