// 桥式双桥逐槽定义（P1：只到双桥搭完）
//
// 第一桥拆成左后 1×2×2 槽 + 左前槽，第二桥拆成右后 1×2×2 槽 + 右前槽。
// pieces 是该槽完成时必须全部归位的块（包含前面槽位要保留的块）；
// ownPieces 是公式表做 case 索引时只看当前槽自身的块。

import { ROUX_FACE_MOVES } from "./moves.js";

const SB_MOVES = Object.freeze([0, 1, 2, 3, 4, 5, 18, 19, 20]); // U, R, M

function piece(type, id, name) {
    return Object.freeze({ type, id, name });
}

const C_DBL = piece("corner", 6, "DBL");
const C_DLF = piece("corner", 5, "DLF");
const C_DRB = piece("corner", 7, "DRB");
const C_DFR = piece("corner", 4, "DFR");
const E_BL = piece("edge", 10, "BL");
const E_DL = piece("edge", 6, "DL");
const E_FL = piece("edge", 9, "FL");
const E_BR = piece("edge", 11, "BR");
const E_DR = piece("edge", 4, "DR");
const E_FR = piece("edge", 8, "FR");

export const ROUX_SLOTS = Object.freeze([
    Object.freeze({
        id: "fb-back",
        stage: "fb",
        title: "第一桥 · 左后槽",
        hint: "DBL 角 + BL / DL 棱",
        pieces: Object.freeze([C_DBL, E_BL, E_DL]),
        ownPieces: Object.freeze([C_DBL, E_BL, E_DL]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "fb-front",
        stage: "fb",
        title: "第一桥 · 左前槽",
        hint: "DLF 角 + FL 棱，保持左后槽",
        pieces: Object.freeze([C_DBL, C_DLF, E_BL, E_DL, E_FL]),
        ownPieces: Object.freeze([C_DLF, E_FL]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "sb-back",
        stage: "sb",
        title: "第二桥 · 右后槽",
        hint: "DRB 角 + BR / DR 棱，保持第一桥",
        pieces: Object.freeze([C_DRB, E_BR, E_DR]),
        ownPieces: Object.freeze([C_DRB, E_BR, E_DR]),
        moveSet: SB_MOVES,
        preserveLeft: true,
    }),
    Object.freeze({
        id: "sb-front",
        stage: "sb",
        title: "第二桥 · 右前槽",
        hint: "DFR 角 + FR 棱，保持第一桥与右后槽",
        pieces: Object.freeze([C_DRB, C_DFR, E_BR, E_DR, E_FR]),
        ownPieces: Object.freeze([C_DFR, E_FR]),
        moveSet: SB_MOVES,
        preserveLeft: true,
    }),
]);
