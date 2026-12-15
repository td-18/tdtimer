// 大距离表的分片读取器（阶段 B）。
//
// 分片清单只描述「文件 + 字节区间 + 每片 SHA-256」，不复制数据：
// 浏览器用 HTTP Range 取单片，Node 工具用 readFile + subarray。
// 读取器本身不关心传输方式，`loadShard(shard, { signal })` 由调用方注入。
//
// 关键约束（与分层下界契约一致）：
// - 未加载、缺失、校验失败、超预算一律让查询返回 null，表示该层当前不可用；
//   上层 `createLayeredHtmBound` 会跳过 null，只退回较弱下界，绝不把缺片当剪枝依据。
// - 同一分片的并发请求共用一个 Promise；失败后删除 in-flight，允许下次重试。
// - 字节预算用 LRU 驱逐；单片本身就超过预算时按不可用处理，避免预算失效。
// - dispose / abort 会取消尚未开始的请求，并拒绝把后续到达的数据写入缓存。
//
// 两种表形态共用同一套缓存内核：
// - `createShardedTable`：1 字节/状态的距离表，按状态索引查询；
// - `createShardedBlob`：任意字节块（如对称角表的位图），按字节偏移查询。
//
// 搜索目前是同步 IDA*，所以采用「搜索前按预算预载」而不是节点内暂停。
// 预算不足时该层只覆盖部分状态，属于方案允许的降级路径；异步边界预取留待后续。

export const SHARD_MANIFEST_VERSION = 1;

const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const DISTANCE_ENCODING = "distance-bytes";
const BYTE_RANGE_ENCODING = "byte-range";

function fail(reason) {
    return { ok: false, reason };
}

function asUint8Array(bytes) {
    if (bytes instanceof Uint8Array) return bytes;
    if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
    throw new TypeError("分片数据必须是 Uint8Array 或 ArrayBuffer");
}

export async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function validateShards(table, shardSize) {
    if (!table || typeof table !== "object") throw new TypeError("分片清单的表条目必须是对象");
    if (typeof table.name !== "string" || !table.name) throw new RangeError("分片清单的表条目缺少 name");
    if (typeof table.file !== "string" || !table.file) throw new RangeError(`${table.name} 缺少 file`);
    if (!Number.isInteger(table.bytes) || table.bytes <= 0) {
        throw new RangeError(`${table.name} 的 bytes 必须是正整数`);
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

    return {
        name: table.name,
        file: table.file,
        bytes: table.bytes,
        sha256: table.sha256,
        shardSize,
        shards: Object.freeze(shards),
    };
}

function validateTable(table, shardSize, encoding) {
    const base = validateShards(table, shardSize);
    if (encoding === BYTE_RANGE_ENCODING) {
        // 字节块表可以有 stateCount（位图表），也可以没有；只要求是正整数。
        if (table.stateCount !== undefined
            && (!Number.isInteger(table.stateCount) || table.stateCount <= 0)) {
            throw new RangeError(`${base.name} 的 stateCount 必须是正整数`);
        }
        if (!Number.isInteger(table.bytesPerState) || table.bytesPerState <= 0) {
            throw new RangeError(`${base.name} 的 bytesPerState 必须是正整数`);
        }
        if (table.stateCount !== undefined
            && table.bytes !== table.stateCount * table.bytesPerState) {
            throw new RangeError(
                `${base.name} 的 bytes ${table.bytes} 与 stateCount ${table.stateCount}`
                + ` × bytesPerState ${table.bytesPerState} 不符`,
            );
        }
        return Object.freeze({
            ...base,
            stateCount: table.stateCount,
            bytesPerState: table.bytesPerState,
        });
    }

    // 距离表当前都是 1 字节/状态；格式升级时在这里显式放开。
    if (!Number.isInteger(table.stateCount) || table.stateCount <= 0) {
        throw new RangeError(`${table.name} 的 stateCount 必须是正整数`);
    }
    if (table.bytes !== table.stateCount) {
        throw new RangeError(`${table.name} 的 bytes ${table.bytes} 与 stateCount ${table.stateCount} 不符`);
    }
    return Object.freeze({
        ...base,
        stateCount: table.stateCount,
        bytesPerState: 1,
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
    if (manifest.encoding !== DISTANCE_ENCODING && manifest.encoding !== BYTE_RANGE_ENCODING) {
        throw new RangeError(`分片清单 encoding 必须是 ${DISTANCE_ENCODING} 或 ${BYTE_RANGE_ENCODING}`);
    }
    if (!Number.isInteger(manifest.shardSize) || manifest.shardSize <= 0) {
        throw new RangeError("分片清单 shardSize 必须是正整数");
    }
    if (!Array.isArray(manifest.tables) || manifest.tables.length === 0) {
        throw new RangeError("分片清单缺少 tables");
    }

    const names = new Set();
    let totalBytes = 0;
    const tables = manifest.tables.map((table) => {
        const normalized = validateTable(table, manifest.shardSize, manifest.encoding);
        if (names.has(normalized.name)) throw new RangeError(`分片清单表名重复：${normalized.name}`);
        names.add(normalized.name);
        totalBytes += normalized.bytes;
        return normalized;
    });
    if (manifest.totalBytes !== undefined && manifest.totalBytes !== totalBytes) {
        throw new RangeError(`分片清单 totalBytes ${manifest.totalBytes} 与 ${totalBytes} 不符`);
    }

    // 可选的派生前缀文件（如对称角表的 rank 前缀）：只登记元数据，不强制所有清单都有。
    let ranks = null;
    if (manifest.ranks !== undefined && manifest.ranks !== null) {
        const info = manifest.ranks;
        if (!info || typeof info !== "object") throw new RangeError("分片清单 ranks 必须是对象");
        if (typeof info.file !== "string" || !info.file) throw new RangeError("分片清单 ranks 缺少 file");
        if (!Number.isInteger(info.entries) || info.entries <= 0) {
            throw new RangeError("分片清单 ranks.entries 必须是正整数");
        }
        if (!Number.isInteger(info.bytes) || info.bytes <= 0) {
            throw new RangeError("分片清单 ranks.bytes 必须是正整数");
        }
        if (!SHA256_PATTERN.test(info.sha256 || "")) throw new RangeError("分片清单 ranks 缺少完整 SHA-256");
        ranks = Object.freeze({
            file: info.file,
            entries: info.entries,
            bytes: info.bytes,
            sha256: info.sha256,
            blockBits: info.blockBits ?? null,
        });
    }

    return Object.freeze({
        version: manifest.version,
        kind: manifest.kind,
        encoding: manifest.encoding,
        shardSize: manifest.shardSize,
        totalBytes,
        tables: Object.freeze(tables),
        ranks,
    });
}

/** 把分片读取器包装成现有 PDB 层的 `distance[index]` 形态；未加载返回 null。 */
export function createShardedDistanceFacade(table) {
    return new Proxy(Object.create(null), {
        get(_target, property) {
            if (typeof property === "symbol") return undefined;
            const index = Number(property);
            if (!Number.isInteger(index) || index < 0) return undefined;
            return table.get(index);
        },
    });
}

function createShardStore(table, {
    loadShard,
    byteBudgetBytes = Infinity,
    maxShardLoads = Infinity,
    maxConcurrent = 4,
    signal = null,
    autoLoad = false,
    onEvent = null,
} = {}) {
    if (!table || !Array.isArray(table.shards) || !Number.isInteger(table.bytes)) {
        throw new TypeError("createShardStore 需要 parseShardManifest 规范化后的表条目");
    }
    if (typeof loadShard !== "function") throw new TypeError("必须提供 loadShard(shard, options)");
    if (!(byteBudgetBytes === Infinity || (Number.isFinite(byteBudgetBytes) && byteBudgetBytes >= 0))) {
        throw new RangeError("byteBudgetBytes 必须是非负数或 Infinity");
    }
    if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) {
        throw new RangeError("maxConcurrent 必须是正整数");
    }
    if (!(maxShardLoads === Infinity || (Number.isInteger(maxShardLoads) && maxShardLoads >= 0))) {
        throw new RangeError("maxShardLoads 必须是非负整数或 Infinity");
    }

    const { shardSize, shards, bytes, name } = table;
    const cache = new Map();
    const inflight = new Map();
    const failures = new Map();
    // 本读取器生命周期内成功加载过的分片；被 LRU 驱逐后不再触发前沿预取，
    // 避免预算小于工作集时反复装载同一片。
    const everLoaded = new Set();
    const queue = [];
    let active = 0;
    let residentBytes = 0;
    let loadAttempts = 0;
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

    const shardIndexAtOffset = (offset) => Math.floor(offset / shardSize);

    function isOffset(offset) {
        return Number.isInteger(offset) && offset >= 0 && offset < bytes;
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

    function store(shardIndex, shardBytes) {
        const existing = cache.get(shardIndex);
        if (existing) return true;
        cache.set(shardIndex, { bytes: shardBytes });
        everLoaded.add(shardIndex);
        residentBytes += shardBytes.length;
        if (!evictUntilWithinBudget(shardIndex)) {
            cache.delete(shardIndex);
            residentBytes -= shardBytes.length;
            emit({ type: "budget-exceeded", table: name, shard: shardIndex, bytes: shardBytes.length });
            return false;
        }
        emit({ type: "load", table: name, shard: shardIndex, residentBytes });
        return true;
    }

    async function run(job) {
        const shard = shards[job.shardIndex];
        let result;
        if (loadAttempts >= maxShardLoads) {
            result = fail("load-budget-exceeded");
        } else {
            loadAttempts++;
            try {
                const loaded = await loadShard(shard, { signal });
                const shardBytes = asUint8Array(loaded);
                if (shardBytes.length !== shard.bytes) {
                    throw new RangeError(`分片长度 ${shardBytes.length} 与清单 ${shard.bytes} 不符`);
                }
                const digest = await sha256Hex(shardBytes);
                if (digest !== shard.sha256) throw new RangeError("分片 SHA-256 不符");
                counters.loads++;
                counters.verified++;
                failures.delete(job.shardIndex);
                if (disposed) {
                    result = fail("disposed");
                } else if (store(job.shardIndex, shardBytes)) {
                    result = { ok: true };
                } else {
                    result = fail("budget-exceeded");
                }
            } catch (error) {
                counters.failures++;
                result = fail(error.message || "shard-load-failed");
            }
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
     * 同步取一个字节：已加载返回 0–255，不可用返回 null。
     * autoLoad=true 时命中未加载分片会排队请求，但本次仍返回 null。
     */
    function byteAt(offset) {
        counters.requests++;
        if (!isOffset(offset)) {
            counters.rejectedOutOfRange++;
            return null;
        }
        const shardIndex = shardIndexAtOffset(offset);
        const entry = cache.get(shardIndex);
        if (entry) {
            counters.hits++;
            // Map 的插入顺序就是 LRU 顺序：命中后移到末尾。
            cache.delete(shardIndex);
            cache.set(shardIndex, entry);
            return entry.bytes[offset - shards[shardIndex].offset];
        }
        counters.misses++;
        if (autoLoad) void requestShard(shardIndex);
        return null;
    }

    /**
     * 同步取一段连续字节：必须完全落在已加载的同一分片内，否则返回 null。
     * 返回的是缓存缓冲区的视图，调用方不得修改。
     */
    function rangeAt(offset, length) {
        counters.requests++;
        if (!Number.isInteger(length) || length <= 0 || !isOffset(offset) || !isOffset(offset + length - 1)) {
            counters.rejectedOutOfRange++;
            return null;
        }
        const shardIndex = shardIndexAtOffset(offset);
        if (shardIndexAtOffset(offset + length - 1) !== shardIndex) {
            counters.rejectedOutOfRange++;
            return null;
        }
        const entry = cache.get(shardIndex);
        if (entry) {
            counters.hits++;
            cache.delete(shardIndex);
            cache.set(shardIndex, entry);
            const local = offset - shards[shardIndex].offset;
            return entry.bytes.subarray(local, local + length);
        }
        counters.misses++;
        if (autoLoad) void requestShard(shardIndex);
        return null;
    }

    /** 预载包含 offset 的分片。 */
    async function loadOffset(offset) {
        if (!isOffset(offset)) return { ok: false, reason: "out-of-range" };
        return requestShard(shardIndexAtOffset(offset));
    }

    /**
     * 搜索前沿预取：分片未加载时发起请求并返回 true（表示本层暂时无法回答）；
     * 已加载或已判定失败返回 false，避免对坏片反复重试。in-flight 也返回 true，
     * 上层可以在节点内等待 `whenIdle()`。
     */
    function prefetchOffset(offset) {
        if (!isOffset(offset)) return false;
        const shardIndex = shardIndexAtOffset(offset);
        if (cache.has(shardIndex) || failures.has(shardIndex) || everLoaded.has(shardIndex)) return false;
        if (inflight.has(shardIndex)) return true;
        void requestShard(shardIndex);
        return true;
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
            shardsSeen: everLoaded.size,
            residentBytes,
            loadAttempts,
            maxShardLoads: maxShardLoads === Infinity ? null : maxShardLoads,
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
        byteLength: bytes,
        stateCount: table.stateCount ?? null,
        shardSize,
        byteBudgetBytes,
        byteAt,
        rangeAt,
        loadOffset,
        prefetchOffset,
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

/**
 * 为单张距离表创建分片读取器。
 * `loadShard(shard, { signal })` 必须返回该分片的 Uint8Array / ArrayBuffer。
 */
export function createShardedTable(table, options = {}) {
    if (!table || !Number.isInteger(table.stateCount)) {
        throw new TypeError("createShardedTable 需要 1 字节/状态的距离表条目");
    }
    const store = createShardStore(table, options);

    function isIndex(index) {
        return Number.isInteger(index) && index >= 0 && index < table.stateCount;
    }

    /** 同步取值：已加载返回 0–255，不可用返回 null。 */
    function get(index) {
        // 与旧实现一致：请求计数先加，越界单独记账。
        if (!isIndex(index)) {
            store.byteAt(-1);
            return null;
        }
        return store.byteAt(index);
    }

    /** 预载包含 index 的分片，成功后返回距离，失败返回 null。 */
    async function loadIndex(index) {
        if (!isIndex(index)) return { ok: false, reason: "out-of-range", distance: null };
        const result = await store.requestShard(Math.floor(index / table.shardSize));
        if (!result.ok) return { ...result, distance: null };
        return { ok: true, distance: get(index) };
    }

    /** 搜索前沿预取：索引所在分片未加载时发起请求并返回 true。 */
    function prefetchIndex(index) {
        if (!isIndex(index)) return false;
        return store.prefetchOffset(index);
    }

    return Object.freeze({
        name: store.name,
        byteLength: store.byteLength,
        stateCount: table.stateCount,
        shardSize: store.shardSize,
        byteBudgetBytes: store.byteBudgetBytes,
        byteAt: store.byteAt,
        rangeAt: store.rangeAt,
        loadOffset: store.loadOffset,
        requestShard: store.requestShard,
        preload: store.preload,
        whenIdle: store.whenIdle,
        stats: store.stats,
        failureReason: store.failureReason,
        dispose: store.dispose,
        get disposed() {
            return store.disposed;
        },
        get,
        loadIndex,
        prefetchIndex,
    });
}

/**
 * 为任意字节块创建分片读取器（如对称角表的位图 / 距离文件）。
 * 用 `getRange(offset, length)` / `byteAt(offset)` 访问；跨片区间返回 null。
 */
export function createShardedBlob(table, options = {}) {
    if (!table || !Number.isInteger(table.bytes)) {
        throw new TypeError("createShardedBlob 需要规范化后的字节块表条目");
    }
    return createShardStore(table, options);
}
