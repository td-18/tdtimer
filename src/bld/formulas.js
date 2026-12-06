// 盲拧常用基础公式：每条都按“作用前后其余块不变”挑选，供公式块展示。
export const BLD_FORMULAS = Object.freeze([
    {
        id: "tperm",
        name: "T-perm",
        tag: "奇偶",
        alg: "R U R' U' R' F R2 U' R' U' R U R' F'",
        note: "交换 URF / UBR 两个角块和 UR / UL 两条棱，用于角块收尾后的奇偶。",
    },
    {
        id: "yperm",
        name: "Y-perm",
        tag: "奇偶",
        alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
        note: "交换 URF / ULB 两个角块和 UL / UB 两条棱，另一条常用奇偶公式。",
    },
    {
        id: "edge-flip",
        name: "两棱翻",
        tag: "翻棱",
        alg: "M' U M' U M' U2 M U M U M U2",
        note: "UF 与 UB 两条棱原地翻面，其余块保持不动。",
    },
    {
        id: "corner-twist",
        name: "两角翻",
        tag: "翻角",
        alg: "R U R' U R U2 R' U2 R' U' R U' R' U2 R U2",
        note: "UFL 与 ULB 两个角块原地扭转，其余块保持不动。",
    },
    {
        id: "aperm",
        name: "A-perm",
        tag: "角三循环",
        alg: "R' F R' B2 R F' R' B2 R2",
        note: "URF → UBR → ULB 的角块三循环，可作为基础交换子示例。",
    },
    {
        id: "uperm",
        name: "U-perm",
        tag: "棱三循环",
        alg: "R U' R U R U R U' R' U' R2",
        note: "UR → UF → UL 的棱块三循环，可作为基础交换子示例。",
    },
]);
