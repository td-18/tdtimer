import test from "node:test";
import assert from "node:assert/strict";

import {
    FTO_FACE_ORDER,
    ftoFacelets,
    ftoNetSVG,
    ftoScrambleSVG,
} from "../src/ftoFlatView.js";
import {
    FTO_FACES,
    FTO_MOVE_NAMES,
    applyFtoScramble,
} from "../src/scramble/wca/puzzles/fto/fto.js";
import { renderFlatCube } from "../src/flatCubeView.js";
import { normalizeFormulaAlg } from "../src/algNotation.js";

const SCRAMBLE = "U F BR' BL D' B R L' U' F' BR BL' D B' R' L";

function invertAlg(alg) {
    return alg.split(/\s+/).filter(Boolean).reverse()
        .map((token) => (token.endsWith("'") ? token.slice(0, -1) : `${token}'`))
        .join(" ");
}

test("面序与本地 FTO 模型一致", () => {
    assert.deepEqual([...FTO_FACE_ORDER], [...FTO_FACES]);
});

test("复原态每面 9 个位置同色", () => {
    const facelets = ftoFacelets("");
    assert.equal(facelets.length, 72);
    FTO_FACE_ORDER.forEach((_, face) => {
        const slice = facelets.slice(face * 9, face * 9 + 9);
        assert.ok(slice.every((value) => value === face), `第 ${face} 面未复原`);
    });
});

test("16 个面动作与本地 FTO 模型逐位置一致", () => {
    for (const move of FTO_MOVE_NAMES) {
        assert.deepEqual(
            ftoFacelets(move),
            applyFtoScramble(move).toFaceCube(),
            `${move} 与本地模型不一致`,
        );
    }
});

test("多步打乱与本地 FTO 模型逐位置一致", () => {
    for (const alg of [SCRAMBLE, "R U R' U' L B' BR BL' D", "U U U", "F' F' F'"]) {
        assert.deepEqual(
            ftoFacelets(alg),
            applyFtoScramble(alg).toFaceCube(),
            `${alg} 与本地模型不一致`,
        );
    }
});

test("切片 2X 与小写宽层和本地 FTO 模型逐位置一致", () => {
    for (const face of FTO_FACES) {
        const wide = face.toLowerCase();
        for (const token of [`${wide}`, `${wide}'`, `2${face}`, `2${face}'`]) {
            assert.deepEqual(
                ftoFacelets(token),
                applyFtoScramble(token).toFaceCube(),
                `${token} 与本地模型不一致`,
            );
        }
    }
    for (const alg of ["U 2U bl", "u 2R' br'", "R U' 2BR' bl r'"]) {
        assert.deepEqual(
            ftoFacelets(alg),
            applyFtoScramble(alg).toFaceCube(),
            `${alg} 与本地模型不一致`,
        );
    }
});

test("宽层 = 面转 + 切片，且两者同向", () => {
    for (const face of FTO_FACES) {
        const wide = face.toLowerCase();
        assert.deepEqual(ftoFacelets(wide), ftoFacelets(`${face} 2${face}`), `${wide} 不等于 ${face} 2${face}`);
        assert.deepEqual(ftoFacelets(`2${face}`), ftoFacelets(`${wide} ${face}'`), `2${face} 不等于 ${wide} ${face}'`);
        assert.deepEqual(ftoFacelets(`${wide} ${wide} ${wide}`), ftoFacelets(""), `${wide}³ 未复原`);
        assert.deepEqual(ftoFacelets(`2${face} 2${face} 2${face}`), ftoFacelets(""), `2${face}³ 未复原`);
        assert.deepEqual(ftoFacelets(`${wide} ${wide}'`), ftoFacelets(""), `${wide} 与逆未抵消`);
    }
});

test("打乱与逆序列恢复全部贴纸", () => {
    assert.deepEqual(ftoFacelets(`${SCRAMBLE} ${invertAlg(SCRAMBLE)}`), ftoFacelets(""));
});

test("同一动作转三次回到复原态", () => {
    for (const face of FTO_FACES) {
        assert.deepEqual(ftoFacelets(`${face} ${face} ${face}`), ftoFacelets(""), `${face}³ 未复原`);
    }
});

test("动作与逆动作抵消", () => {
    for (const [move, inverse] of [["U", "U'"], ["BR'", "BR"], ["L", "L'"]]) {
        assert.deepEqual(ftoFacelets(`${move} ${inverse}`), ftoFacelets(""));
    }
});

test("面动作只改动帽层覆盖的贴纸", () => {
    const solved = ftoFacelets("");
    const scrambled = ftoFacelets("U");
    const changed = FTO_FACE_ORDER.filter((_, face) => (
        solved.slice(face * 9, face * 9 + 9).some((value, i) => value !== scrambled[face * 9 + i])
    ));
    // U 面自身只是整体转 120°（同色看不出变化），对面 D 不在帽层里，其余六面都被带动。
    assert.deepEqual(changed, ["F", "BR", "BL", "B", "R", "L"]);
    const uIndex = FTO_FACE_ORDER.indexOf("U");
    assert.ok(
        scrambled.slice(uIndex * 9, uIndex * 9 + 9).every((value) => value === uIndex),
        "U 面自身应保持同色",
    );
});

test("复原态展开图有八个面、每面 9 张贴纸", () => {
    const svg = ftoScrambleSVG("", 220);
    assert.match(svg, /data-layout="fto-net"/);
    assert.equal((svg.match(/data-face="/g) || []).length, 8);
    // 72 张贴纸 + 8 个面外框。
    assert.equal((svg.match(/<polygon /g) || []).length, 80);
});

test("打乱状态随动作变化且与复原态不同", () => {
    assert.notEqual(ftoScrambleSVG(SCRAMBLE, 220), ftoScrambleSVG("", 220));
});

test("尺寸参数控制 SVG 宽高", () => {
    const svg = ftoScrambleSVG("", 300);
    assert.match(svg, /width="300"/);
    const height = Number(/height="(\d+)"/.exec(svg)[1]);
    assert.ok(height > 100 && height < 300, `高度异常: ${height}`);
});

test("展开图是两个并排正方形，每簇四个面在公共角上对齐", () => {
    const frames = {};
    for (const match of ftoScrambleSVG("", 220).matchAll(/<g data-face="([A-Z]+)"[^>]*>([\s\S]*?)<\/g>/g)) {
        const frame = /<polygon points="([^"]+)" fill="none"/.exec(match[2]);
        frames[match[1]] = frame[1].split(" ").map((point) => point.split(",").map(Number));
    }
    assert.equal(Object.keys(frames).length, 8);
    const key = (point) => point.map((value) => value.toFixed(3)).join(",");
    const sharesCorner = (a, b) => frames[a].some((p) => frames[b].some((q) => key(p) === key(q)));
    for (const [a, b] of [["U", "R"], ["R", "F"], ["F", "L"], ["L", "U"],
        ["B", "BR"], ["BR", "D"], ["D", "BL"], ["BL", "B"]]) {
        assert.ok(sharesCorner(a, b), `${a} 与 ${b} 应共用一个角`);
    }
    const maxX = (label) => Math.max(...frames[label].map((point) => point[0]));
    const minX = (label) => Math.min(...frames[label].map((point) => point[0]));
    assert.ok(maxX("U") < minX("B"), "左簇应整体在右簇左侧");
});

test("配色可用 options.colors 覆盖", () => {
    const svg = ftoNetSVG(ftoFacelets(""), 220, { colors: { U: "#123456" } });
    assert.match(svg, /fill="#123456"/);
});

test("本地模型不支持的记法抛错", () => {
    for (const alg of ["X", "U2", "Rw", "Uw", "Us"]) {
        assert.throws(() => ftoScrambleSVG(alg, 220), undefined, `${alg} 应抛错`);
    }
});

test("公式 setup 含宽层时仍能画出 FTO 平面图", () => {
    const setup = invertAlg(normalizeFormulaAlg("fto", "F Rw F R' F' R"));
    assert.match(setup, /f'/);
    const stage = { dataset: {}, innerHTML: "" };
    renderFlatCube(stage, { puzzle: "fto", alg: setup });
    assert.equal(stage.dataset.flatLayout, "fto-net");
    assert.match(stage.innerHTML, /data-layout="fto-net"/);
});

test("只有渲染出 FTO 平面图时才标记 data-flat-layout", () => {
    const makeStage = () => ({ dataset: {}, innerHTML: "" });

    const fto = makeStage();
    renderFlatCube(fto, { puzzle: "fto", alg: "U F BR'" });
    assert.equal(fto.dataset.flatLayout, "fto-net");

    const unsupported = makeStage();
    renderFlatCube(unsupported, { puzzle: "fto", alg: "Uw" });
    assert.equal(unsupported.dataset.flatLayout, undefined);
    assert.match(unsupported.innerHTML, /flatStateUnavailable/);

    const cube = makeStage();
    renderFlatCube(cube, { puzzle: "3x3x3", alg: "R U R'" });
    assert.equal(cube.dataset.flatLayout, undefined);

    // 同一容器从 FTO 切到别的项目时必须清掉标记，否则会一直套用 FTO 的放宽样式。
    renderFlatCube(fto, { puzzle: "3x3x3", alg: "" });
    assert.equal(fto.dataset.flatLayout, undefined);
});
