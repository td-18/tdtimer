import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CubieCube, moveInto } from "../src/scramble/wca/puzzles/333/cubie.js";
import { getTables } from "../src/scramble/wca/puzzles/333/tables.js";
import {
    buildCornerPermutationPdb,
    cornerPermutationLowerBound,
} from "../src/solver/optimal/cornerPermutationPdb.js";
import {
    buildCornerThreePositionEoPdb,
    cornerThreePositionEoLowerBound,
} from "../src/solver/optimal/cornerThreePositionEoPdb.js";
import { createCpermSlicePdb, cpermSliceLowerBound } from "../src/solver/optimal/jointPdb.js";
import { htmLowerBound } from "../src/solver/optimal/lowerBound.js";
import {
    buildSixEdgePermutationPdb,
    sixEdgePermutationLowerBound,
} from "../src/solver/optimal/sixEdgePermutationPdb.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_DEPTH = 5;
const MOVE_COUNT = 18;
// 距复原 ≤5 步的全部状态数：1 + 18 + 243 + 3,240 + 43,239 + 574,908
const EXPECTED_STATES = 621_649;

// 20 个字符唯一编码一个状态：8 个角（下标*4+朝向）+ 12 个棱（下标*2+朝向）。
function encode(cube) {
    let text = "";
    for (let index = 0; index < 8; index++) text += String.fromCharCode(cube.cp[index] * 4 + cube.co[index]);
    for (let index = 0; index < 12; index++) text += String.fromCharCode(cube.ep[index] * 2 + cube.eo[index]);
    return text;
}

function decode(key, cube) {
    for (let index = 0; index < 8; index++) {
        const value = key.charCodeAt(index);
        cube.cp[index] = value >> 2;
        cube.co[index] = value & 3;
    }
    for (let index = 0; index < 12; index++) {
        const value = key.charCodeAt(8 + index);
        cube.ep[index] = value >> 1;
        cube.eo[index] = value & 1;
    }
    return cube;
}

test("距复原 ≤5 步的全部状态下，各投影下界都不超过真实距离", async () => {
    const tables = await getTables();
    const cornerPdb = buildCornerPermutationPdb();
    const sixEdgePdb = buildSixEdgePermutationPdb();
    const cornerEoPdb = buildCornerThreePositionEoPdb();
    const jointPdb = createCpermSlicePdb(new Uint8Array(
        await readFile(path.join(repoRoot, "data/333-joint-pdb/cperm-slice.bin")),
    ));

    const check = (cube, distance) => {
        const bounds = {
            基础: htmLowerBound(cube, tables),
            角排列: cornerPermutationLowerBound(cube, cornerPdb),
            六棱排列: sixEdgePermutationLowerBound(cube, sixEdgePdb),
            三角位置加EO: cornerThreePositionEoLowerBound(cube, cornerEoPdb),
            角排列乘slice: cpermSliceLowerBound(cube, jointPdb),
        };
        for (const [name, bound] of Object.entries(bounds)) {
            assert.ok(
                bound <= distance,
                `${name} 下界 ${bound} 超过真实距离 ${distance}（状态 ${encode(cube)}）`,
            );
        }
    };

    const seen = new Set();
    const solved = new CubieCube();
    seen.add(encode(solved));
    check(solved, 0);

    const cube = new CubieCube();
    const next = new CubieCube();
    let frontier = [encode(solved)];
    let checked = 1;

    for (let depth = 1; depth <= MAX_DEPTH; depth++) {
        const layer = [];
        for (const key of frontier) {
            decode(key, cube);
            for (let move = 0; move < MOVE_COUNT; move++) {
                moveInto(cube, move, next);
                const encoded = encode(next);
                if (seen.has(encoded)) continue;
                seen.add(encoded);
                check(next, depth);
                checked++;
                layer.push(encoded);
            }
        }
        frontier = layer;
    }

    assert.equal(checked, EXPECTED_STATES, "BFS 覆盖的状态数与公式不一致");
});
