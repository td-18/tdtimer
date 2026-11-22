import test from "node:test";
import assert from "node:assert/strict";

import {
    applyAlgToFacelets,
    cubeThumbSVG,
    isTopLayerOnly,
    SOLVED_FACELETS,
} from "../src/cubeThumb.js";

function invertAlg(alg) {
    return alg
        .trim()
        .split(/\s+/)
        .reverse()
        .map((token) => {
            if (token.endsWith("2")) return token;
            if (token.endsWith("'")) return token.slice(0, -1);
            return token + "'";
        })
        .join(" ");
}

test("LSLL 贴纸模拟器：基础转动与逆序", () => {
    assert.equal(applyAlgToFacelets(""), SOLVED_FACELETS);

    const u = applyAlgToFacelets("U");
    assert.equal(u.slice(9, 12), "bbb");
    assert.equal(u.slice(18, 21), "rrr");
    assert.equal(u.slice(36, 39), "fff");
    assert.equal(u.slice(45, 48), "lll");

    assert.equal(applyAlgToFacelets("R U R' U' ".repeat(6)), SOLVED_FACELETS);
    assert.equal(applyAlgToFacelets("x x'"), SOLVED_FACELETS);
    assert.equal(applyAlgToFacelets("M M'"), SOLVED_FACELETS);

    // [U] 是注释/抵消标记，不执行。
    assert.equal(applyAlgToFacelets("U [U]"), applyAlgToFacelets("U"));
});

test("LSLL 缩略图：顶面 case 用平面图，其余用 3D 折叠", () => {
    // PLL Ua：只涉及顶层。
    const pllAlg = "R2 U' S' U2 S U' R2";
    const pllState = applyAlgToFacelets(invertAlg(pllAlg));
    assert.equal(isTopLayerOnly(pllState), true);
    assert.match(cubeThumbSVG(pllState, 64), /aria-label="LSLL 顶面状态"/);

    // ZBLS A+ EO：涉及底层/最后槽。
    const zblsAlg = "U R U' R'";
    const zblsState = applyAlgToFacelets(invertAlg(zblsAlg));
    assert.equal(isTopLayerOnly(zblsState), false);
    assert.match(cubeThumbSVG(zblsState, 64), /aria-label="LSLL 立体状态"/);
});
