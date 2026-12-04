// 一步 LSLL 按 CubeRoot 的 41 个大类存放在独立文件中，按需加载。
export function lsllOneStepFamilies() {
    const meta = (window.LSLLDB && Array.isArray(window.LSLLDB.families)) ? window.LSLLDB.families : [];
    return meta
        .filter((family) => family && family.key && family.slug && family.file)
        .map((family) => ({
            key: family.key,
            slug: family.slug,
            file: family.file,
            facelets: family.facelets || "",
            count: Number(family.count) || 0,
        }));
}

export function lsllOneStepTotal(families = lsllOneStepFamilies()) {
    return families.reduce((sum, family) => sum + family.count, 0);
}

// 默认保持原训练语义：先按族均匀，再在族内均匀。
// 这也意味着各族条目数不相等时，小族里的单条 case 概率更高。
// "case" 是显式的全 case 均匀模式：先按 count_i / total 抽族，再在族内均匀。
export function chooseLsllOneStepFamily(
    families = lsllOneStepFamilies(),
    random = Math.random,
    distribution = "family"
) {
    if (distribution !== "family" && distribution !== "case") {
        throw new Error(`未知 LSLL 抽样分布: ${distribution}`);
    }
    if (!families.length) throw new Error("LSLL 一步没有可抽样大类");

    if (distribution === "family") {
        return families[Math.floor(random() * families.length)];
    }

    const total = lsllOneStepTotal(families);
    if (total <= 0) throw new Error("LSLL 一步没有可抽样条目");
    const target = random() * total;
    let cumulative = 0;
    for (const family of families) {
        cumulative += family.count;
        if (target < cumulative) return family;
    }
    return families[families.length - 1];
}

const lsllFamilyLoads = {};

export function loadLsllOneStepFamily(family) {
    if (window.LSLLOneStep && Array.isArray(window.LSLLOneStep[family.slug])) {
        return Promise.resolve(window.LSLLOneStep[family.slug]);
    }
    if (lsllFamilyLoads[family.slug]) return lsllFamilyLoads[family.slug];

    lsllFamilyLoads[family.slug] = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = family.file;
        script.async = true;
        script.onload = () => {
            const rows = window.LSLLOneStep && window.LSLLOneStep[family.slug];
            if (Array.isArray(rows)) resolve(rows);
            else reject(new Error(`LSLL ${family.key} 数据为空`));
        };
        script.onerror = () => reject(new Error(`LSLL ${family.key} 加载失败`));
        document.head.appendChild(script);
    }).catch((err) => {
        delete lsllFamilyLoads[family.slug];
        throw err;
    });

    return lsllFamilyLoads[family.slug];
}

// 训练页只加载随机抽中的一族；族内再均匀抽 case。
export async function pickLsllOneStepCase(options = {}) {
    const families = options.families || lsllOneStepFamilies();
    const random = options.random || Math.random;
    const loadFamily = options.loadFamily || loadLsllOneStepFamily;
    const distribution = options.distribution || "family";
    const family = chooseLsllOneStepFamily(families, random, distribution);
    const rows = await loadFamily(family);
    if (!Array.isArray(rows) || !rows.length) {
        throw new Error(`LSLL ${family.key} 数据为空`);
    }

    // 避免连续同题只在已选中的族内重抽，与原训练逻辑一致；
    // 不重新抽族，避免改变两级抽样的概率分布。
    let caseRow = null;
    for (let attempt = 0; attempt < 8; attempt++) {
        const index = Math.floor(random() * rows.length);
        caseRow = rows[index];
        if (!options.avoid || !options.avoid(caseRow)) break;
    }
    return { family, caseRow, rows };
}

let lsllAllLoadPromise = null;

export function loadAllLsllOneStep() {
    if (lsllAllLoadPromise) return lsllAllLoadPromise;

    lsllAllLoadPromise = (async () => {
        const families = lsllOneStepFamilies();
        const rows = [];
        for (let i = 0; i < families.length; i += 4) {
            const batch = families.slice(i, i + 4);
            const loaded = await Promise.all(batch.map(loadLsllOneStepFamily));
            loaded.forEach((list) => rows.push(...list));
        }
        if (window.FormulaDB && window.FormulaDB["3x3"]) {
            window.FormulaDB["3x3"]["LSLL 一步"] = rows;
        }
        return rows;
    })().catch((err) => {
        lsllAllLoadPromise = null;
        throw err;
    });

    return lsllAllLoadPromise;
}
