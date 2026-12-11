// 三盲三循环公式库（CubeRoot 数据）→ 本项目公式条目。
//
// 数据由 tools/build-cuberoot-bld.mjs 生成：每条都在面片模型上实际执行验证过，
// 字母为本项目彳亍编码（角块缓冲 J(URF)、棱块缓冲 A(UF)，黄顶红前），
// 与 data/cuberoot-bld.js 的头部说明一致。
// 行格式：[letters, alg, extra]，extra：twist = 带扭角，flip = 带翻棱，"" = 纯块三循环。

const DB = (typeof window !== "undefined" && window.CubeRootBLD) || { corner: [], edge: [] };

function noteText(letters, extra, kind) {
    const cycle = `${letters[0]}→${letters[1]}→${letters[2]}`;
    const bufferDesc = kind === "comm-corner" ? "J(URF)" : "A(UF)";
    const extraDesc = extra === "twist"
        ? "，伴随目标角块扭角"
        : extra === "flip"
            ? "，带两处翻棱"
            : "";
    return `贴纸三循环 ${cycle}（缓冲 ${bufferDesc}）${extraDesc}。`;
}

function toEntries(rows, kind, tag, label) {
    return (Array.isArray(rows) ? rows : [])
        .filter((row) => Array.isArray(row) && /^[A-Z]{3}$/.test(row[0]) && row[1])
        .map((row) => {
            const [letters, alg, extra] = row;
            return {
                id: `${kind}-${letters}`,
                name: `${label} ${letters[0]}→${letters[1]}→${letters[2]}`,
                tag,
                kind,
                letters,
                alg,
                note: noteText(letters, extra || "", kind),
            };
        });
}

// 与 src/bld/formulas.js 的 BLD_FORMULAS 同构，直接拼进公式查询列表。
export const BLD_COMM_FORMULAS = Object.freeze([
    ...toEntries(DB.corner, "comm-corner", "角", "角"),
    ...toEntries(DB.edge, "comm-edge", "棱", "棱"),
]);
