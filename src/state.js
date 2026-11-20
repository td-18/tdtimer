// 全局常量与共享状态
export const pList = [
    { key: "3x3x3", name: "三阶", eventId: "333" },
    { key: "2x2x2", name: "二阶", eventId: "222" },
    { key: "4x4x4", name: "四阶", eventId: "444" },
    { key: "pyraminx", name: "金字塔", eventId: "pyraminx" },
    { key: "skewb", name: "斜转", eventId: "skewb" },
];

// cubing.js 不可用时的本地兜底打乱
export const fData = {
    "333": ["R U R' U R U2 R'", "F R U R' U' F'"],
    "default": ["R U R' U'"],
};

export const state = {
    puzzle: pList[0],
    trainMode: null,   // [p, c]，例如 ["3x3", "OLL"]
    trainCase: "",
    scramble: "",
    observe: false,
};

export function getRandomAUF() {
    const aufs = ["", "U ", "U' ", "U2 "];
    return aufs[Math.floor(Math.random() * aufs.length)];
}
