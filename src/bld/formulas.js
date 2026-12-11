// 盲拧公式库：常用基础公式 + 经面片模拟器逐条验证的彳亍（交换子）公式。
//
// 字母沿用彳亍编码（见 letterScheme.js，黄顶红前）：
//   角块缓冲 URF=J（与 CubeRoot 三循环公式库一致），其余角块字母 A(UFL) D(ULB) G(UBR) X(DFR) W(DLF) O(DBL) R(DRB)；
//   棱块缓冲 UF=A，其余棱块字母 G(UR) C(UL) E(UB) O(DR) I(DF) K(DL) M(DB)
//     Q(FR) S(FL) W(BL) Y(BR)。
// 每条的 letters 为“缓冲在前”的三循环顺序。
// 全部条目由 applyAlgToFacelets 实际执行验证，tests/bld-formulas.test.mjs 负责回归。
// 记号约定：[A, B] = A B A' B'（交换子），comm 字段即该记法。

export const BLD_FORMULAS = Object.freeze([
    // ── 常用基础公式（冻结集）──────────────────────────────
    {
        id: "tperm",
        name: "T-perm",
        tag: "奇偶",
        kind: "basic",
        alg: "R U R' U' R' F R2 U' R' U' R U R' F'",
        note: "交换 URF / UBR 两个角块和 UR / UL 两条棱，其余块原位原向；用于角块收尾后的奇偶。",
    },
    {
        id: "yperm",
        name: "Y-perm",
        tag: "奇偶",
        kind: "basic",
        alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
        note: "交换 URF / ULB 两个角块和 UL / UB 两条棱，其余块原位原向；另一条常用奇偶公式。",
    },
    {
        id: "edge-flip",
        name: "两棱翻",
        tag: "翻棱",
        kind: "basic",
        alg: "M' U M' U M' U2 M U M U M U2",
        note: "UF 与 UB 两条棱原地翻面，其余块保持不动；该式是对合（做两遍复原）。",
    },
    {
        id: "corner-twist",
        name: "两角翻",
        tag: "翻角",
        kind: "basic",
        alg: "R U R' U R U2 R' U2 R' U' R U' R' U2 R U2",
        note: "UFL 逆时针、ULB 顺时针各扭一次（一逆一顺正好抵消），棱块与其余角块原位原向。",
    },
    {
        id: "aperm",
        name: "A-perm",
        tag: "角三循环",
        kind: "basic",
        alg: "R' F R' B2 R F' R' B2 R2",
        note: "角块三循环 URF → UBR → ULB，只动这 3 个角；全部棱块原位原向。",
    },
    {
        id: "uperm",
        name: "U-perm",
        tag: "棱三循环",
        kind: "basic",
        alg: "R U' R U R U R U' R' U' R2",
        note: "棱块三循环 UR → UF → UL，只动这 3 条棱；全部角块原位原向。",
    },

    // ── 棱块彳亍（缓冲 A；纯三循环、零翻棱、角块不动）──────────
    {
        id: "comm-edge-aem",
        name: "棱A→E→M",
        tag: "棱",
        kind: "comm-edge",
        letters: "AEM",
        comm: "[U2, M]",
        alg: "U2 M U2 M'",
        note: "三循环 A(UF) → E(UB) → M(DB) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-ami",
        name: "棱A→M→I",
        tag: "棱",
        kind: "comm-edge",
        letters: "AMI",
        comm: "[D2, M]",
        alg: "D2 M D2 M'",
        note: "三循环 A(UF) → M(DB) → I(DF) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-aei",
        name: "棱A→E→I",
        tag: "棱",
        kind: "comm-edge",
        letters: "AEI",
        comm: "[F2, M]",
        alg: "F2 M F2 M'",
        note: "三循环 A(UF) → E(UB) → I(DF) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-ame",
        name: "棱A→M→E",
        tag: "棱",
        kind: "comm-edge",
        letters: "AME",
        comm: "[M, U2]",
        alg: "M U2 M' U2",
        note: "三循环 A(UF) → M(DB) → E(UB) → A，零翻棱，角块不受影响。与「两棱翻」只差一处符号，注意区分。",
    },
    {
        id: "comm-edge-aim",
        name: "棱A→I→M",
        tag: "棱",
        kind: "comm-edge",
        letters: "AIM",
        comm: "[M, D2]",
        alg: "M D2 M' D2",
        note: "三循环 A(UF) → I(DF) → M(DB) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-aie",
        name: "棱A→I→E",
        tag: "棱",
        kind: "comm-edge",
        letters: "AIE",
        comm: "[M, F2]",
        alg: "M F2 M' F2",
        note: "三循环 A(UF) → I(DF) → E(UB) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-aek",
        name: "棱A→E→K",
        tag: "棱",
        kind: "comm-edge",
        letters: "AEK",
        comm: "[U S, U2]",
        alg: "U S U2 S' U",
        note: "三循环 A(UF) → E(UB) → K(DL) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-aoe",
        name: "棱A→O→E",
        tag: "棱",
        kind: "comm-edge",
        letters: "AOE",
        comm: "[U S', U2]",
        alg: "U S' U2 S U",
        note: "三循环 A(UF) → O(DR) → E(UB) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-ake",
        name: "棱A→K→E",
        tag: "棱",
        kind: "comm-edge",
        letters: "AKE",
        comm: "[U' S, U2]",
        alg: "U' S U2 S' U'",
        note: "三循环 A(UF) → K(DL) → E(UB) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-aeo",
        name: "棱A→E→O",
        tag: "棱",
        kind: "comm-edge",
        letters: "AEO",
        comm: "[U' S', U2]",
        alg: "U' S' U2 S U'",
        note: "三循环 A(UF) → E(UB) → O(DR) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-ako",
        name: "棱A→K→O",
        tag: "棱",
        kind: "comm-edge",
        letters: "AKO",
        comm: "[U S', D2]",
        alg: "U S' D2 S U' D2",
        note: "三循环 A(UF) → K(DL) → O(DR) → A，零翻棱，角块不受影响。",
    },
    {
        id: "comm-edge-aok",
        name: "棱A→O→K",
        tag: "棱",
        kind: "comm-edge",
        letters: "AOK",
        comm: "[U' S, D2]",
        alg: "U' S D2 S' U D2",
        note: "三循环 A(UF) → O(DR) → K(DL) → A，零翻棱，角块不受影响。",
    },
]);

// 公式块展示用的基础条目（保持旧页面行为）。
export const BLD_BASIC_FORMULAS = Object.freeze(
    BLD_FORMULAS.filter((item) => item.kind === "basic"),
);
