// 4x4 三子阶段 worker 客户端的协议测试：用假 Worker 验证 init / generate 流程。

import test from "node:test";
import assert from "node:assert/strict";

import { createThreePhaseClient } from "../src/scramble/wca/puzzles/444/three-phase-client.js";

function createFakeWorker() {
    const instances = [];
    class FakeWorker {
        constructor(url, options) {
            this.url = url;
            this.options = options;
            this.messages = [];
            this.terminated = false;
            this.onmessage = null;
            this.onerror = null;
            this.onmessageerror = null;
            instances.push(this);
        }

        postMessage(message) {
            this.messages.push(message);
        }

        terminate() {
            this.terminated = true;
        }

        emit(data) {
            if (this.onmessage) this.onmessage({ data });
        }

        fail(message) {
            if (this.onerror) this.onerror({ message });
        }
    }
    return { FakeWorker, instances };
}

async function waitForMessage(worker, count) {
    for (let attempt = 0; attempt < 20; attempt++) {
        if (worker.messages.length >= count) return worker.messages[count - 1];
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    throw new Error(`等待第 ${count} 条 worker 消息超时`);
}

test("客户端 init 只发一次，generate 返回 worker 打乱", async () => {
    const { FakeWorker, instances } = createFakeWorker();
    const client = createThreePhaseClient({ WorkerCtor: FakeWorker });

    const started = client.start();
    const worker = instances[0];
    const initMessage = await waitForMessage(worker, 1);
    assert.equal(initMessage.type, "init");
    worker.emit({ type: "ready", id: initMessage.id, initMs: 1234, moveCount: 45 });

    const init = await started;
    assert.equal(init.initMs, 1234);
    assert.equal(client.isReady(), true);
    assert.equal(client.initMs, 1234);

    const again = await client.start();
    assert.equal(again.initMs, 1234);
    assert.equal(worker.messages.filter((message) => message.type === "init").length, 1);

    const generated = client.generate();
    const generateMessage = await waitForMessage(worker, 2);
    assert.equal(generateMessage.type, "generate");
    worker.emit({ type: "scramble", id: generateMessage.id, text: "Rw U2 F" });
    assert.equal(await generated, "Rw U2 F");
});

test("worker 报错时客户端进入失败状态", async () => {
    const { FakeWorker, instances } = createFakeWorker();
    const client = createThreePhaseClient({ WorkerCtor: FakeWorker });
    const started = client.start();
    const worker = instances[0];
    await waitForMessage(worker, 1);
    worker.fail("importScripts 失败");

    await assert.rejects(started, /worker 错误/);
    assert.equal(client.failed, true);
    assert.equal(client.isReady(), false);
    await assert.rejects(client.generate(), /已失败/);
});

test("init 超时后客户端终止 worker 并失败", async () => {
    const { FakeWorker, instances } = createFakeWorker();
    const client = createThreePhaseClient({ WorkerCtor: FakeWorker, initTimeoutMs: 20 });
    await assert.rejects(client.start(), /超时/);
    assert.equal(instances[0].terminated, true);
    assert.equal(client.failed, true);
});
