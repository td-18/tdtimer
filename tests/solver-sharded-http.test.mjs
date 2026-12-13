import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { open } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { randomCube } from "../src/scramble/wca/puzzles/333/cubie.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import { cornerPermutationOrientationIndex } from "../src/solver/optimal/cornerPermutationOrientationPdb.js";
import { parseShardManifest } from "../src/solver/optimal/shardedTable.js";
import {
    createShardedReferencePdbTables,
    REFERENCE_PDB_SHARD_MANIFEST_FILE,
} from "../src/solver/optimal/referencePdbShards.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = path.join(ROOT, "tools", "serve.mjs");
const DATA_DIR = path.join(ROOT, "data/333-reference-pdb");

async function freePort() {
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();
    server.close();
    await once(server, "close");
    return port;
}

async function waitForServer(port, child) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) throw new Error("本地服务提前退出");
        try {
            const response = await fetch(`http://127.0.0.1:${port}/index.html`);
            await response.arrayBuffer();
            return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
    throw new Error("等待本地服务超时");
}

async function readByteAt(file, offset) {
    const handle = await open(path.join(DATA_DIR, file), "r");
    try {
        const buffer = Buffer.alloc(1);
        await handle.read(buffer, 0, 1, offset);
        return buffer[0];
    } finally {
        await handle.close();
    }
}

test("分片读取器能通过本地 HTTP Range 取片", { timeout: 30000 }, async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [SERVER, "--port", String(port)], {
        cwd: ROOT,
        windowsHide: true,
        stdio: "ignore",
    });
    const base = `http://127.0.0.1:${port}/data/333-reference-pdb/`;
    try {
        await waitForServer(port, child);
        const manifestResponse = await fetch(`${base}${REFERENCE_PDB_SHARD_MANIFEST_FILE}`);
        assert.equal(manifestResponse.status, 200);
        const manifest = parseShardManifest(new Uint8Array(await manifestResponse.arrayBuffer()));

        let requests = 0;
        const tables = createShardedReferencePdbTables(manifest, {
            loadShard: async (shard) => {
                requests++;
                const response = await fetch(`${base}${shard.file}`, {
                    headers: { Range: `bytes=${shard.offset}-${shard.offset + shard.bytes - 1}` },
                });
                assert.equal(response.status, 206, "静态服务必须返回 206");
                assert.match(
                    response.headers.get("content-range"),
                    new RegExp(`^bytes ${shard.offset}-${shard.offset + shard.bytes - 1}/`),
                );
                return new Uint8Array(await response.arrayBuffer());
            },
            maxConcurrent: 4,
        });

        const rng = createSeededRng(20261250);
        const samples = Array.from({ length: 8 }, () => randomCube((max) => rng.nextInt(max)));
        for (const cube of samples) {
            const index = cornerPermutationOrientationIndex(cube);
            const result = await tables.corner.reader.loadIndex(index);
            assert.equal(result.ok, true);
            assert.equal(result.distance, await readByteAt("corner-permutation-orientation.bin", index));
        }
        assert.ok(requests >= 1 && requests <= 8);
        assert.ok(tables.corner.reader.stats().verified >= 1);
        tables.dispose();
    } finally {
        child.kill();
    }
});
