# TDtimer 4x4 Solver Smallening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **2026-11-30 execution revision:** Template edge pairing reached only 3–4/12.
> The approved runtime path is now the offline random-state pool. `edges.js` and
> the local full-solve orchestration are deferred; `solver.js` is generation-only
> and is not statically imported by the runtime provider.

Executed path:

- [x] Compact center A* and capacity regression tests.
- [x] Binary pool format and strict decoding tests.
- [x] Lazy shard client, cache, immediate-repeat guard, and failure tests.
- [x] Pool-backed provider with cubing.js delegation.
- [x] Parallel pool generator and real small-shard integration test.
- [x] Generate and verify 20,000 personal-use scrambles in 20 shards.
- [x] Four-by-four personal-use notice in timer UI.
- [x] Mobile browser pool loading and next-scramble verification.
- [x] Full test suite and benchmark.
- [ ] Local edge pairing and full `solve.js` failover path (deferred).

**Goal:** Replace the 198 KB csTimer-derived 4x4 solver with a tested staged reducer, compact center search, and lazy personal-use random-state scramble pool.

**Architecture:** Generate a legal 4x4 random piece state, solve centers and pair wings with center-safe macros, repair 4x4 parity, reduce to the existing 3x3 two-phase solver, and invert the solution. A pre-generated, independently verified pool is the fast path; the local solver remains the fallback.

**Tech Stack:** Native ES Modules, Web Crypto, `node --test`, Node `worker_threads`, static binary assets, ESLint.

**Spec:** `docs/superpowers/specs/2026-11-30-tdtimer-444-solver-design.md`

## Global Constraints

- No framework, bundler, or frontend build step.
- No new npm runtime dependencies.
- Tests use `node --test` only.
- Preserve localStorage keys and record shape.
- Preserve the cubing.js timeout and failure fallback.
- Do not remove `solver.js` or its third-party notices until the replacement passes every gate and the user explicitly approves the switch.
- 4x4 scrambles in this implementation are for personal timer training only and are not suitable for official WCA competition.
- Runtime JavaScript for the replacement must stay below 100 KB.
- One lazily fetched pool shard must stay at or below 80 KB.
- Initialization must stay below 2 seconds.
- Fallback scramble generation median must stay below 300 ms.
- Worker working-set memory must stay below 60 MB.
- Do not use random-move scrambles as a substitute for random-state scrambles.
- Project code is not committed or pushed unless the user explicitly asks.

---

### Task 1: Compact Center State Encoding

**Files:**
- Modify: `src/scramble/wca/puzzles/444/centers.js`
- Test: `tests/wca-444-centers.test.mjs`

**Interfaces:**
- Consumes: `CENTER_COLORS`, `CENTER_COUNT`, `CENTER_SRC`, `MOVE_COUNT`.
- Produces: internal `packCenterState(centers, out)`, `unpackCenterState(words, out)`, `applyPackedStateMove(words, move)` exposed through a `__test` object, and unchanged public `solveCenters(centers, options)`.

- [x] **Step 1: Add round-trip and move-equivalence tests**

```js
import { randomPieces } from "../src/scramble/wca/puzzles/444/random.js";
import { applyMove } from "../src/scramble/wca/puzzles/444/pieces.js";
import { __test } from "../src/scramble/wca/puzzles/444/centers.js";

test("4x4 中心块：紧凑编码往返与动作一致", () => {
    const rng = createSeededRng(424242);
    for (let sample = 0; sample < 100; sample++) {
        const state = randomPieces(rng.nextInt);
        const packed = __test.packCenterState(state.ct);
        assert.deepEqual(Array.from(__test.unpackCenterState(packed)), Array.from(state.ct));
        for (let move = 0; move < MOVE_COUNT; move++) {
            const moved = applyMove(state, move).ct;
            const movedPacked = __test.applyPackedStateMove(packed, move);
            assert.deepEqual(
                Array.from(__test.unpackCenterState(movedPacked)),
                Array.from(moved)
            );
        }
    }
});
```

- [x] **Step 2: Run the center tests and confirm the new imports fail**

Run: `node --test tests/wca-444-centers.test.mjs`

Expected: FAIL because the compact test-only exports do not exist.

- [x] **Step 3: Replace string keys and A* node objects**

Use three 32-bit words for 24 three-bit colors. Store node arrays in growable typed arrays; find existing states through an open-addressing table. Decode words into a reusable `Uint8Array(24)` while expanding a node.

The public result remains:

```js
{ moves: number[], nodes: number }
```

- [x] **Step 4: Re-run correctness tests and existing 12-state benchmark**

Run:

```powershell
node --test tests/wca-444-centers.test.mjs
node --input-type=module -e "const {solveCenters}=await import('./src/scramble/wca/puzzles/444/centers.js'); const {randomPieces}=await import('./src/scramble/wca/puzzles/444/random.js'); const {createSeededRng}=await import('./src/scramble/wca/rng.js'); const rng=createSeededRng(7); const times=[]; for(let i=0;i<30;i++){const state=randomPieces(rng.nextInt); const t=performance.now(); solveCenters(state.ct); times.push(performance.now()-t)} times.sort((a,b)=>a-b); console.log({median:times[15],p95:times[28],max:times.at(-1)})"
```

Expected: all tests pass; median is not worse than the current 30-sample baseline and p95 has no 3x regression.

- [x] **Step 5: Inspect the diff for allocation and correctness mistakes**

Run: `git diff --check -- src/scramble/wca/puzzles/444/centers.js tests/wca-444-centers.test.mjs`

Expected: no whitespace errors.

---

### Task 2: Logical Edge Pairing

**Files:**
- Create: `src/scramble/wca/puzzles/444/edges.js`
- Create: `tests/wca-444-edges.test.mjs`

**Interfaces:**
- Consumes: `WING_COLORS`, `WING_SLOT_FACELETS`, `applyMoves`, `invertMove`, `isCentersSolved`.
- Produces: `edgePairingSummary(state)`, `areAllEdgesPaired(state)`, `solveEdges(state, options)` returning `{ moves, nodes, setupDepthMax, pairedEdges, state }`.

- [ ] **Step 1: Write failing tests for pairing predicates**

```js
test("4x4 棱配对：复原态和已完成配对返回空解", () => {
    const state = { ...createSolvedPieces(), ct: Uint8Array.from(CENTER_COLORS) };
    assert.equal(edgePairingSummary(state).paired, 12);
    assert.equal(areAllEdgesPaired(state), true);
    assert.deepEqual(solveEdges(state).moves, []);
});
```

- [ ] **Step 2: Run the edge test and confirm the module is missing**

Run: `node --test tests/wca-444-edges.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement pair tables and paired-mask detection**

Build the 12 logical edges from exported wing metadata. A pair is valid when both expected physical wing IDs occupy its two slots; orientation may be equal-zero or equal-one.

- [ ] **Step 4: Implement center-safe macro search**

Use:

```js
const PAIR_MACROS = [
    "Uw' R U R' F R' F' R Uw",
    "Uw R U R' F R' F' R Uw'"
];
```

For each unfinished edge, search outer setup moves with canonical same-face and same-axis pruning. Accept only a result where:

```js
afterCentersSolved &&
afterPairedMaskHasAllPreviouslyPairedEdges &&
pairedCountAfter > pairedCountBefore
```

- [ ] **Step 5: Add seeded end-to-end and preservation tests**

```js
test("4x4 棱配对：随机状态全部配对并保持中心", () => {
    const rng = createSeededRng(20261130);
    for (let sample = 0; sample < 100; sample++) {
        const random = randomPieces(rng.nextInt);
        const centers = solveCenters(random.ct);
        const centered = applyMoves(random, centers.moves);
        const result = solveEdges(centered, { maxSetupDepth: 5, maxNodes: 75000 });
        assert.equal(isCentersSolved(result.state.ct), true);
        assert.equal(areAllEdgesPaired(result.state), true);
        assert.deepEqual(
            Array.from(applyMoves(centered, result.moves).wp),
            Array.from(result.state.wp)
        );
    }
});
```

- [ ] **Step 6: Run the complete edge suite**

Run:

```powershell
node --test tests/wca-444-edges.test.mjs
node --test tests/wca-444-pieces.test.mjs tests/wca-444-centers.test.mjs
```

Expected: all tests pass.

---

### Task 3: Reduce Paired Pieces to a 3x3 Cubie

**Files:**
- Create: `src/scramble/wca/puzzles/444/solve.js`
- Create: `tests/wca-444-solve.test.mjs`

**Interfaces:**
- Consumes: `createSolvedPieces`, `applyMoves`, `piecesToFacelets`, `randomPieces`, `solveCenters`, `solveEdges`.
- Produces: `piecesToCubie(state)`, `detectFourByFourParity(cubie)`, `repairParity(state)`, `simplifyFourByFourMoves(moves)`, `invertMoveList(moves)`, `movesToText(moves)`, and `solveFourByFour(state, options)`.

- [ ] **Step 1: Write failing conversion tests against all outer moves**

```js
import { CubieCube, applyMove as applyCubieMove } from "../src/scramble/wca/puzzles/333/cubie.js";
import { applyMove, createSolvedPieces } from "../src/scramble/wca/puzzles/444/pieces.js";

test("4x4 降阶：外层动作与 333 块模型一致", () => {
    for (let move = 0; move < 18; move++) {
        const state = applyMove(createSolvedPieces(), move);
        const cubie = piecesToCubie(state);
        const expected = applyCubieMove(new CubieCube(), move);
        assert.deepEqual(Array.from(cubie.cp), Array.from(expected.cp));
        assert.deepEqual(Array.from(cubie.co), Array.from(expected.co));
        assert.deepEqual(Array.from(cubie.ep), Array.from(expected.ep));
        assert.deepEqual(Array.from(cubie.eo), Array.from(expected.eo));
    }
});
```

- [ ] **Step 2: Run the solve test and confirm conversion imports fail**

Run: `node --test tests/wca-444-solve.test.mjs`

Expected: FAIL because `solve.js` does not exist.

- [ ] **Step 3: Implement edge-slot to 333 mapping**

Map each logical color pair to one of:

```text
UR UF UL UB DR DF DL DB FR FL BL BR
```

Build `ep` from pair locations and `eo` from the U/D or F/B sticker orientation. Use the 18-outer-move test to lock the convention.

- [ ] **Step 4: Add parity detection tests**

Use seeded search helpers to find:

- an odd wing-flip reduced state;
- a corner/edge permutation parity mismatch;
- a state with both conditions.

Assert each helper reports exactly the expected flags and legal states report none.

- [ ] **Step 5: Add OLL and PLL parity macros**

Store named move-index constants in `solve.js`. Tests must apply each macro to a matching state and assert:

- target parity is fixed;
- centers remain solved;
- all wings remain paired;
- corners are unchanged.

- [ ] **Step 6: Implement solve orchestration**

Use this stage order:

```js
const centerResult = solveCenters(state.ct, centerOptions);
const afterCenters = applyMoves(state, centerResult.moves);
const edgeResult = solveEdges(afterCenters, edgeOptions);
const afterEdges = edgeResult.state;
const parityResult = repairParity(afterEdges);
const cubie = piecesToCubie(parityResult.state);
const tables = await getTables(options.onProgress);
const threeByThree = solveCube(cubie, tables, options.threeByThree);
const solutionMoves = [
    ...centerResult.moves,
    ...edgeResult.moves,
    ...parityResult.moves,
    ...threeByThree.moves
];
const scrambleMoves = simplifyFourByFourMoves(invertMoveList(solutionMoves));
```

- [ ] **Step 7: Add final state and scramble verification tests**

```js
test("4x4 完整求解：50 个随机状态回到复原态", async () => {
    const rng = createSeededRng(444444);
    for (let sample = 0; sample < 50; sample++) {
        const target = randomPieces(rng.nextInt);
        const result = await solveFourByFour(target);
        assert.equal(isSolvedPieces(result.solvedState), true);
        const verified = verifyScrambleAgainstState(
            movesToText(result.scrambleMoves),
            piecesToFacelets(target)
        );
        assert.equal(verified.ok, true, JSON.stringify(verified.errors));
    }
});
```

- [ ] **Step 8: Run the solve suite and existing scrambling tests**

Run:

```powershell
node --test tests/wca-444-solve.test.mjs
node --test tests/wca-444-verify.test.mjs
```

Expected: all tests pass.

---

### Task 4: Binary Pool Format and Generator

**Files:**
- Create: `tools/generate-444-pool.mjs`
- Create: `src/scramble/wca/puzzles/444/pool-format.js`
- Create: `tests/wca-444-pool-format.test.mjs`
- Create generated shards under `data/scramble-pools/444/`

**Interfaces:**
- Consumes: `solveFourByFour`, `verifyScrambleAgainstState`, `piecesToFacelets`, `MOVE_NAMES`.
- Produces: `encodeScrambleShard(entries, chunkIndex)`, `decodeScrambleShard(buffer)`, and a manifest containing counts and SHA-256 digests.

- [ ] **Step 1: Write failing binary round-trip tests**

```js
test("4x4 打乱池：二进制分片往返", () => {
    const entries = [
        [0, 18, 19, 2],
        [5, 22, 17, 8, 35]
    ];
    const decoded = decodeScrambleShard(encodeScrambleShard(entries, 3));
    assert.equal(decoded.version, 1);
    assert.equal(decoded.chunkIndex, 3);
    assert.deepEqual(decoded.entries, entries);
});
```

- [ ] **Step 2: Run the format test and confirm it fails**

Run: `node --test tests/wca-444-pool-format.test.mjs`

Expected: FAIL because `pool-format.js` does not exist.

- [ ] **Step 3: Implement strict validation**

Reject:

- wrong magic or version;
- chunk index mismatch;
- truncated entry;
- move count outside `1..255`;
- move index outside `0..35`;
- trailing or missing bytes.

- [ ] **Step 4: Implement a worker-thread generator**

CLI defaults:

```text
--pool-size 20000
--chunk-size 1000
--workers min(availableParallelism - 1, 8)
--output data/scramble-pools/444
```

Each generated entry must retain the source random state long enough to call `verifyScrambleAgainstState()` before serialization.

- [ ] **Step 5: Run a small deterministic generation smoke test**

Run:

```powershell
node tools/generate-444-pool.mjs --pool-size 40 --chunk-size 20 --workers 2 --output "$env:TEMP\tdtimer-444-pool-smoke"
node --test tests/wca-444-pool-format.test.mjs
```

Expected: two valid `000.bin` and `001.bin` files, manifest hashes match, all tests pass.

- [ ] **Step 6: Generate the production pool only after Tasks 1–3 pass**

Run: `node tools/generate-444-pool.mjs`

Expected:

- 20 shards;
- 20,000 valid entries;
- every shard <= 80 KB;
- manifest records all SHA-256 digests;
- no duplicate immediate entries in the validation summary.

---

### Task 5: Lazy Pool Runtime and Solver Fallback

**Files:**
- Create: `src/scramble/wca/puzzles/444/pool.js`
- Create: `tests/wca-444-pool.test.mjs`

**Interfaces:**
- Consumes: `decodeScrambleShard`, `randomInt`, `solveFourByFour`.
- Produces: `createFourByFourPool({ fetchImpl, baseUrl, loadShard, generateFallback })` with `next()`.

- [ ] **Step 1: Write failing tests for selection and caching**

```js
test("4x4 打乱池：只加载命中的分片并复用缓存", async () => {
    const loads = [];
    const pool = createFourByFourPool({
        randomIndex: () => 1005,
        loadShard: async (index) => {
            loads.push(index);
            return [["U", "Rw"]];
        }
    });
    assert.deepEqual(await pool.next(), ["U", "Rw"]);
    assert.deepEqual(await pool.next(), ["U", "Rw"]);
    assert.deepEqual(loads, [1]);
});
```

- [ ] **Step 2: Run the pool test and confirm it fails**

Run: `node --test tests/wca-444-pool.test.mjs`

Expected: FAIL because `pool.js` does not exist.

- [ ] **Step 3: Implement uniform index selection and one-shard cache**

Use `randomInt(POOL_SIZE)`. Resolve shard `Math.floor(index / CHUNK_SIZE)`. Cache every successfully decoded shard. Reroll once if the global index equals the previous selection.

- [ ] **Step 4: Add failure fallback tests**

Test network failure, checksum/size failure, and malformed shard. Each must call `solveFourByFour()` and return its validated scramble.

- [ ] **Step 5: Run pool, format, and solve tests**

Run:

```powershell
node --test tests/wca-444-pool.test.mjs
node --test tests/wca-444-pool-format.test.mjs
node --test tests/wca-444-solve.test.mjs
```

Expected: all tests pass.

---

### Task 6: Provider Integration and Personal-Use Warning

**Files:**
- Modify: `src/scramble/wca/puzzles/444/provider.js`
- Modify: `timer.html`
- Modify: `src/timer-entry.js`
- Modify: `src/ui.js`
- Test: `tests/wca-444-pool.test.mjs`
- Test: `tests/wca-444-solve.test.mjs`

**Interfaces:**
- Consumes: `createFourByFourPool`, `solveFourByFour`, existing `createFourByFourProvider()`.
- Produces: unchanged provider API plus `meta.randomState = true`, `meta.personalUseOnly = true`.

- [ ] **Step 1: Add a provider test using an injected pool**

```js
test("4x4 provider：优先池，失败回退本地求解", async () => {
    const provider = createFourByFourProvider({
        pool: { next: async () => ["Uw", "R", "U'", "Rw'"] }
    });
    const scrambles = await provider.generate({ count: 1 });
    assert.equal(scrambles[0], "Uw R U' Rw'");
    assert.equal(provider.meta.personalUseOnly, true);
    assert.equal(provider.meta.randomState, true);
});
```

- [ ] **Step 2: Wire the pool as the fast path**

Keep the current provider unchanged until Tasks 1–5 pass. At switch time, replace its `solver.js` import with `pool.js` plus `solve.js`; do not load or statically import `solver.js` from the new runtime path. Git history remains the rollback path.

- [ ] **Step 3: Add the visible warning**

When the selected event is 4x4, display:

```text
四阶打乱仅供个人计时训练，不适合正式 WCA 比赛。
```

Do not use blocking dialogs.

- [ ] **Step 4: Run logic tests**

Run:

```powershell
node --test tests/wca-444-pool.test.mjs tests/wca-444-solve.test.mjs tests/wca-m3-444.test.mjs
npm run lint
```

Expected: all pass.

- [ ] **Step 5: Verify the browser path**

Start:

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8903
```

Verify:

- event 4x4 shows the warning;
- first scramble fetches exactly one pool shard;
- subsequent scrambles may reuse the cached shard;
- simulated shard failure gets a valid local fallback;
- existing cubing.js timeout fallback remains;
- console has no errors.

---

### Task 7: Performance, Size, and Documentation Gates

**Files:**
- Modify: `tools/bench-444.mjs`
- Modify: `src/scramble/wca/puzzles/444/README.md`
- Modify: `docs/ai/architecture.md`
- Modify: `docs/ai/decisions.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: the completed solver and pool.
- Produces: reproducible benchmark and documented personal-use boundary.

- [ ] **Step 1: Extend the benchmark to report both paths**

Report:

```text
legacy solver bytes and timing
replacement runtime JS bytes
pool shard sizes
init median
pool-hit scramble timing
fallback scramble median/p95/max
peak heap and RSS
verification pass count
```

- [ ] **Step 2: Run the benchmark with at least 100 scrambles**

Run: `node tools/bench-444.mjs 100`

Expected gates:

```text
replacement runtime JS < 100 KB
max shard <= 80 KB
pool-hit median < 10 ms
fallback median < 300 ms
init < 2 s
working set < 60 MB
100/100 independently verified
```

- [ ] **Step 3: Run full automated verification**

Run:

```powershell
node --test tests/*.test.mjs
npx eslint src tests tools formulas.js
git diff --check
```

Expected: zero failures, zero ESLint errors, clean diff check.

- [ ] **Step 4: Update documentation**

Document:

- staged reduction and parity handling;
- compact center A*;
- shard format and generator;
- personal-use-only warning;
- measured numbers and known limitations;
- rollback to `solver.js` until final approval.

- [ ] **Step 5: Stop before deleting the legacy solver**

The final provider switch and deletion of `solver.js` require a separate user decision after reviewing:

- benchmark output;
- browser verification;
- third-party notice changes;
- working-tree diff.

Do not commit or push project code.
