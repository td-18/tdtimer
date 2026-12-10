import test from "node:test";
import assert from "node:assert/strict";

import {
    CubieCube,
    applyMoves,
    isSolved,
    moveInto,
    randomCube,
    stringToMoves,
} from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import { createSeededRng } from "../src/scramble/wca/rng.js";
import {
    combineHtmLowerBounds,
    createHtmOptimalLowerBound,
    createSixEdgeHtmLowerBound,
    existingTablesBoundLayer,
    htmLowerBound,
} from "../src/solver/optimal/lowerBound.js";
import {
    buildCornerPermutationPdb,
    cornerPermutationBoundLayer,
    cornerPermutationLowerBound,
} from "../src/solver/optimal/cornerPermutationPdb.js";
import { createLayeredHtmBound } from "../src/solver/optimal/layeredBound.js";
import { searchHtmOptimal } from "../src/solver/optimal/search.js";
import {
    buildSixEdgePermutationPdb,
    sixEdgePermutationLowerBound,
} from "../src/solver/optimal/sixEdgePermutationPdb.js";
import {
    buildCornerThreePositionEoPdb,
    cornerThreePositionEoLowerBound,
} from "../src/solver/optimal/cornerThreePositionEoPdb.js";

function stateKey(cube) {
    return [...cube.cp, ...cube.co, ...cube.ep, ...cube.eo].join("");
}

function bfsDistances(maxDepth) {
    const distances = new Map([[stateKey(new CubieCube()), 0]]);
    let frontier = [new CubieCube()];

    for (let depth = 1; depth <= maxDepth; depth++) {
        const next = [];
        for (const cube of frontier) {
            for (let move = 0; move < 18; move++) {
                const state = new CubieCube();
                moveInto(cube, move, state);
                const key = stateKey(state);
                if (distances.has(key)) continue;
                distances.set(key, depth);
                next.push(state);
            }
        }
        frontier = next;
    }

    return distances;
}

test("HTM 原型对浅层状态返回已复核的最优解", async () => {
    const tables = await getTables();
    const oracle = bfsDistances(4);
    const states = [
        "R", "R U", "R U F", "R U F2 L",
        "U D", "D U", "R L", "L R", "F B", "B F",
        "D U2 R F", "L R2 F U", "B F2 U R", "U D U'", "R L R'", "F B F'",
    ];

    for (const scramble of states) {
        const start = applyMoves(new CubieCube(), stringToMoves(scramble));
        const answer = searchHtmOptimal(start, {
            lowerBound: (cube) => htmLowerBound(cube, tables),
            maxDepth: 4,
            nodeLimit: 100_000,
            timeLimitMs: 10_000,
        });

        assert.equal(answer.status, "optimal", scramble);
        assert.equal(answer.provenOptimal, true, scramble);
        assert.equal(answer.length, answer.completedDepth, scramble);
        assert.equal(answer.length, oracle.get(stateKey(start)), `${scramble} 与 BFS 距离不符`);
        assert.equal(isSolved(applyMoves(start, answer.moves)), true, scramble);
    }
});

test("状态复用与对面剪枝保持全部两步状态的最短距离且不修改输入", () => {
    const oracle = bfsDistances(2);
    for (let first = 0; first < 18; first++) {
        for (let second = 0; second < 18; second++) {
            const start = applyMoves(new CubieCube(), [first, second]);
            const before = start.clone();
            const answer = searchHtmOptimal(start, {
                lowerBound: () => 0,
                maxDepth: 2,
                nodeLimit: 1_000,
                timeLimitMs: 0,
            });
            assert.equal(answer.status, "optimal");
            assert.equal(answer.length, oracle.get(stateKey(start)));
            assert.ok(isSolved(applyMoves(start, answer.moves)));
            assert.deepEqual(start, before);
        }
    }
});

test("角排列 PDB 覆盖完整投影状态并给出安全距离", () => {
    const pdb = buildCornerPermutationPdb();
    assert.equal(pdb.distance.length, 40_320);
    assert.equal(pdb.moveTable.length, 40_320 * 18);
    assert.equal(pdb.distance[0], 0);
    assert.equal(pdb.maxDistance, 7);

    for (let state = 0; state < 40_320; state++) {
        for (let move = 0; move < 18; move++) {
            const next = pdb.moveTable[state * 18 + move];
            assert.ok(Math.abs(pdb.distance[state] - pdb.distance[next]) <= 1);
        }
    }

    const cube = applyMoves(new CubieCube(), stringToMoves("R U F2 L D B2"));
    const tablesPromise = getTables();
    return tablesPromise.then((tables) => {
        const baseBound = htmLowerBound(cube, tables);
        const cornerBound = cornerPermutationLowerBound(cube, pdb);
        assert.ok(cornerBound <= 6);
        assert.equal(combineHtmLowerBounds(baseBound, cornerBound), Math.max(baseBound, cornerBound));

        const rng = createSeededRng(20261210);
        for (let length = 0; length <= 20; length++) {
            for (let sample = 0; sample < 10; sample++) {
                const path = Array.from({ length }, () => rng.nextInt(18));
                const state = applyMoves(new CubieCube(), path);
                assert.ok(cornerPermutationLowerBound(state, pdb) <= length);
            }
        }
    });
});

test("六棱排列 PDB 覆盖完整投影并安全估计随机状态", async () => {
    const pdb = buildSixEdgePermutationPdb();
    const tables = await getTables();
    assert.equal(pdb.distance.length, 665_280);
    assert.equal(pdb.moveTable.length, 665_280 * 18);
    assert.equal(pdb.distance[pdb.solvedIndex], 0);
    assert.ok(pdb.maxDistance >= 7);

    for (let state = 0; state < pdb.distance.length; state++) {
        for (let move = 0; move < 18; move++) {
            const next = pdb.moveTable[state * 18 + move];
            assert.ok(Math.abs(pdb.distance[state] - pdb.distance[next]) <= 1);
        }
    }

    const rng = createSeededRng(20261209);
    for (let length = 0; length <= 24; length++) {
        for (let sample = 0; sample < 20; sample++) {
            const path = Array.from({ length }, () => rng.nextInt(18));
            const state = applyMoves(new CubieCube(), path);
            assert.ok(sixEdgePermutationLowerBound(state, pdb) <= length);
        }
    }

    assert.ok(pdb.buildMs > 0);

    const start = applyMoves(new CubieCube(), stringToMoves("R U F"));
    const lowerBound = createSixEdgeHtmLowerBound(tables, pdb);
    const answer = searchHtmOptimal(start, {
        tables,
        sixEdgePdb: pdb,
        maxDepth: 4,
        nodeLimit: 100_000,
        timeLimitMs: 5_000,
    });
    assert.equal(answer.status, "optimal");
    assert.ok(answer.length >= lowerBound(start));
    assert.equal(isSolved(applyMoves(start, answer.moves)), true);
});

test("三角位置 + EO PDB 覆盖完整投影并给出安全距离", () => {
    const pdb = buildCornerThreePositionEoPdb();
    assert.equal(pdb.distance.length, 688_128);
    assert.equal(pdb.moveTable.length, 688_128 * 18);
    assert.equal(pdb.distance[pdb.solvedIndex], 0);
    assert.equal(pdb.maxDistance, 8);

    for (let state = 0; state < pdb.distance.length; state++) {
        for (let move = 0; move < 18; move++) {
            const next = pdb.moveTable[state * 18 + move];
            assert.ok(Math.abs(pdb.distance[state] - pdb.distance[next]) <= 1);
        }
    }

    const rng = createSeededRng(20261212);
    for (let length = 0; length <= 25; length++) {
        for (let sample = 0; sample < 20; sample++) {
            const path = Array.from({ length }, () => rng.nextInt(18));
            const state = applyMoves(new CubieCube(), path);
            assert.ok(cornerThreePositionEoLowerBound(state, pdb) <= length);
        }
    }
});

test("分层下界取最大值，缺层或层错误时安全降级", async () => {
    const tables = await getTables();
    const pdb = buildCornerPermutationPdb();
    const cube = applyMoves(new CubieCube(), stringToMoves("R U F2 L D B2"));
    const errors = [];
    const layered = createLayeredHtmBound({
        layers: [
            existingTablesBoundLayer(tables),
            cornerPermutationBoundLayer(pdb),
            { name: "temporarily-unavailable", admissible: true, query: () => null },
            { name: "damaged-layer", admissible: true, query: () => Number.NaN },
            { name: "throwing-layer", admissible: true, query: () => { throw new Error("unavailable"); } },
        ],
        onLayerError: ({ layer }) => errors.push(layer),
    });

    assert.equal(layered.lowerBound(cube), Math.max(
        htmLowerBound(cube, tables),
        cornerPermutationLowerBound(cube, pdb),
    ));
    assert.deepEqual(errors, ["damaged-layer", "throwing-layer"]);
    assert.deepEqual(layered.layers, [
        "twist-flip-slice",
        "corner-permutation",
        "temporarily-unavailable",
        "damaged-layer",
        "throwing-layer",
    ]);
    assert.equal(createLayeredHtmBound({ layers: [] }).lowerBound(cube), 0);
    assert.throws(() => createLayeredHtmBound({
        layers: [{ name: "not-proven", admissible: false, query: () => 10 }],
    }), /admissible/);
    assert.throws(() => createLayeredHtmBound({
        layers: [
            { name: "duplicate", admissible: true, query: () => 1 },
            { name: "duplicate", admissible: true, query: () => 2 },
        ],
    }), /重复/);
});

test("最优搜索可直接使用三阶剪枝表和角排列下界", async () => {
    const tables = await getTables();
    const pdb = buildCornerPermutationPdb();
    const start = applyMoves(new CubieCube(), stringToMoves("R U F2 L D B2"));
    const lowerBound = createHtmOptimalLowerBound(tables, pdb);
    const answer = searchHtmOptimal(start, {
        tables,
        cornerPdb: pdb,
        maxDepth: 8,
        nodeLimit: 1_000_000,
        timeLimitMs: 10_000,
    });

    assert.equal(answer.status, "optimal");
    assert.equal(answer.provenOptimal, true);
    assert.ok(answer.length >= lowerBound(start));
    assert.equal(isSolved(applyMoves(start, answer.moves)), true);
});

test("HTM 原型区分深度上限与搜索中断", () => {
    const start = applyMoves(new CubieCube(), stringToMoves("R U F"));
    const lowerBound = () => 0;

    const tooShallow = searchHtmOptimal(start, {
        lowerBound,
        maxDepth: 0,
        timeLimitMs: 0,
    });
    assert.equal(tooShallow.status, "no-solution-within-limit");
    assert.equal(tooShallow.provenOptimal, false);
    assert.equal(tooShallow.completedDepth, 0);

    const outOfNodes = searchHtmOptimal(start, {
        lowerBound,
        maxDepth: 8,
        nodeLimit: 1,
        timeLimitMs: 0,
    });
    assert.equal(outOfNodes.status, "incomplete");
    assert.equal(outOfNodes.provenOptimal, false);
    assert.equal(outOfNodes.reason, "node-limit");
    assert.equal(outOfNodes.nodes, 1);
    assert.equal(outOfNodes.moves, null);

    const controller = new AbortController();
    controller.abort();
    const cancelled = searchHtmOptimal(start, {
        lowerBound,
        maxDepth: 8,
        signal: controller.signal,
        timeLimitMs: 0,
    });
    assert.equal(cancelled.status, "incomplete");
    assert.equal(cancelled.reason, "cancelled");
    assert.equal(cancelled.nodes, 0);

    const before = start.clone();
    const progress = [];
    const duringSearch = new AbortController();
    const interrupted = searchHtmOptimal(start, {
        lowerBound,
        maxDepth: 8,
        timeLimitMs: 0,
        signal: duringSearch.signal,
        onProgress: (entry) => {
            progress.push(entry);
            if (entry.completedDepth === 1) duringSearch.abort();
        },
    });
    assert.equal(interrupted.status, "incomplete");
    assert.equal(interrupted.reason, "cancelled");
    assert.equal(interrupted.completedDepth, 1);
    assert.deepEqual(progress.map((entry) => entry.completedDepth), [0, 1]);
    assert.deepEqual(start, before);

    const timedOut = searchHtmOptimal(start, {
        lowerBound,
        timeLimitMs: Number.MIN_VALUE,
    });
    assert.equal(timedOut.status, "incomplete");
    assert.equal(timedOut.reason, "time-limit");
    assert.equal(timedOut.provenOptimal, false);
});

// 查询函数在搜索热路径中内联了排名计算，用独立参考实现逐例核对索引。
function referenceRank(positions, radices) {
    let rank = 0;
    let available = (1 << 16) - 1;
    for (let index = 0; index < positions.length; index++) {
        let lower = 0;
        for (let bit = 0; bit < positions[index]; bit++) {
            if (available & (1 << bit)) lower++;
        }
        rank = rank * radices[index] + lower;
        available &= ~(1 << positions[index]);
    }
    return rank;
}

test("投影下界查询与独立参考排名逐例一致", () => {
    const cornerPdb = buildCornerThreePositionEoPdb();
    const edgePdb = buildSixEdgePermutationPdb();
    const rng = createSeededRng(20261213);
    const cubes = [];
    for (let index = 0; index < 200; index++) {
        cubes.push(randomCube((max) => rng.nextInt(max)));
        const length = rng.nextInt(26);
        cubes.push(applyMoves(new CubieCube(), Array.from({ length }, () => rng.nextInt(18))));
    }

    for (const cube of cubes) {
        const cornerPositions = [0, 0, 0];
        const edgePositions = [0, 0, 0, 0, 0, 0];
        for (let position = 0; position < 8; position++) {
            const corner = cube.cp[position];
            if (corner < 3) cornerPositions[corner] = position;
        }
        for (let position = 0; position < 12; position++) {
            const edge = cube.ep[position];
            if (edge < 6) edgePositions[edge] = position;
        }
        let eoRank = 0;
        for (let index = 0; index < 11; index++) eoRank = eoRank * 2 + cube.eo[index];

        const cornerIndex = referenceRank(cornerPositions, [8, 7, 6]) * 2048 + eoRank;
        const edgeIndex = referenceRank(edgePositions, [12, 11, 10, 9, 8, 7]);
        assert.equal(cornerThreePositionEoLowerBound(cube, cornerPdb), cornerPdb.distance[cornerIndex]);
        assert.equal(sixEdgePermutationLowerBound(cube, edgePdb), edgePdb.distance[edgeIndex]);
    }
});
