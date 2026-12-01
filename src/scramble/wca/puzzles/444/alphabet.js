// SPDX-License-Identifier: GPL-3.0-only
//
// 4x4 打乱池的唯一动作字母表。
// 指纹使用紧凑、无依赖的 FNV-1a 32 位算法，Node 与浏览器结果一致。

export const MOVE_NAMES = Object.freeze([
    "U", "U2", "U'",
    "R", "R2", "R'",
    "F", "F2", "F'",
    "D", "D2", "D'",
    "L", "L2", "L'",
    "B", "B2", "B'",
    "Uw", "Uw2", "Uw'",
    "Rw", "Rw2", "Rw'",
    "Fw", "Fw2", "Fw'",
    "Dw", "Dw2", "Dw'",
    "Lw", "Lw2", "Lw'",
    "Bw", "Bw2", "Bw'",
]);

export function moveNamesFingerprint(names = MOVE_NAMES) {
    let hash = 0x811c9dc5;
    const text = names.join(" ");
    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}
