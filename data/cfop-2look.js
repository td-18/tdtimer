// CFOP 两步 OLL 的角块朝向分类：复用 data/cuberoot.js 的 OLL 21–27，
// 不复制公式；只在 FormulaDB["3x3"] 里另挂一个便于入门训练的小分类。
(function () {
    var db = window.FormulaDB && window.FormulaDB["3x3"];
    if (!db || !Array.isArray(db.OLL)) return;

    var rowsByName = {};
    db.OLL.forEach(function (row) {
        if (row && row[0]) rowsByName[row[0]] = row[1];
    });

    var cases = [
        ["OLL 27", "小鱼 Sune"],
        ["OLL 26", "反小鱼 Anti-Sune"],
        ["OLL 24", "T 形"],
        ["OLL 23", "U 形"],
        ["OLL 25", "L 形"],
        ["OLL 22", "Pi 形"],
        ["OLL 21", "H 形"],
    ];

    var out = [];
    cases.forEach(function (item) {
        var alg = rowsByName[item[0]];
        if (alg) out.push([item[1], alg]);
    });
    if (out.length) db["2-Look OLL 角"] = out;
})();
