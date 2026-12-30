// 层先法基础公式：社区通用七步入门解法的小型题库。
// 挂进 window.FormulaDB["3x3"]，供公式库、训练页的「层先」分组与教程演示共用。
// 只收录入门阶段需要反复做的公式，不替代 CFOP 完整公式库。
(function () {
    var db = window.FormulaDB = window.FormulaDB || {};
    var cube = db["3x3"] = db["3x3"] || {};

    cube["底角"] = [
        ["右手公式", "R U R' U'"],
        ["左手公式", "L' U' L U"],
    ];

    cube["中层棱"] = [
        ["右棱入槽", "U R U' R' U' F' U F"],
        ["左棱入槽", "U' L' U L U F U' F'"],
    ];

    cube["顶面十字"] = [
        ["一字", "F R U R' U' F'"],
        ["折角", "F U R U' R' F'"],
    ];

    cube["顶面角朝向"] = [
        ["小鱼（Sune）", "R U R' U R U2 R'"],
        ["反小鱼（Anti-Sune）", "R U2 R' U' R U' R'"],
    ];

    cube["顶角归位"] = [
        ["顺时针三循环", "U R U' L' U R' U' L"],
        ["逆时针三循环", "L' U R U' L U R' U'"],
    ];

    cube["顶棱归位"] = [
        ["顺时针（Ua）", "R U' R U R U R U' R' U' R2"],
        ["逆时针（Ub）", "R2 U R U R' U' R' U' R' U R'"],
    ];
})();
