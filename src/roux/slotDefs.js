// 桥式双桥逐槽定义（P1：只到双桥搭完）
//
// 当前拆分顺序：
//   1. base-edges 底棱 LD / RD：先完成 DL、DR 两条底棱
//   2. fb-fl      第一桥 FL 槽：DLF 角 + FL 棱，保持 DL / DR
//   3. fb-lb      第一桥 LB 槽：DBL 角 + BL 棱，保持 DL / DR 与 FL 槽
//   4. sb-fr      第二桥 FR 槽：DFR 角 + FR 棱，保持底棱与左桥
//   5. sb-rb      第二桥 RB 槽：DRB 角 + BR 棱，保持底棱、左桥与 FR 槽
//
// pieces 是该槽完成时必须全部归位的块（包含前面槽位要保留的块）；
// ownPieces 是公式表做 case 索引时只看当前槽自身的块。

import { ROUX_FACE_MOVES } from "./moves.js";

const SB_MOVES = Object.freeze([0, 1, 2, 3, 4, 5, 18, 19, 20]); // U, R, M

function piece(type, id, name) {
    return Object.freeze({ type, id, name });
}

const E_DL = piece("edge", 6, "DL");
const E_DR = piece("edge", 4, "DR");
const E_FL = piece("edge", 9, "FL");
const E_BL = piece("edge", 10, "BL");
const E_FR = piece("edge", 8, "FR");
const E_BR = piece("edge", 11, "BR");
const C_DLF = piece("corner", 5, "DLF");
const C_DBL = piece("corner", 6, "DBL");
const C_DFR = piece("corner", 4, "DFR");
const C_DRB = piece("corner", 7, "DRB");

export const ROUX_SLOTS = Object.freeze([
    Object.freeze({
        id: "base-edges",
        stage: "base",
        title: "底棱 LD / RD",
        hint: "先完成 DL 与 DR 两条底棱",
        pieces: Object.freeze([E_DL, E_DR]),
        ownPieces: Object.freeze([E_DL, E_DR]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "fb-fl",
        stage: "fb",
        title: "第一桥 · FL 槽",
        hint: "DLF 角 + FL 棱，保持 LD / RD",
        pieces: Object.freeze([E_DL, E_DR, C_DLF, E_FL]),
        ownPieces: Object.freeze([C_DLF, E_FL]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "fb-lb",
        stage: "fb",
        title: "第一桥 · LB 槽",
        hint: "DBL 角 + BL 棱，保持 LD / RD 与 FL 槽",
        pieces: Object.freeze([E_DL, E_DR, C_DLF, E_FL, C_DBL, E_BL]),
        ownPieces: Object.freeze([C_DBL, E_BL]),
        moveSet: ROUX_FACE_MOVES,
        preserveLeft: false,
    }),
    Object.freeze({
        id: "sb-fr",
        stage: "sb",
        title: "第二桥 · FR 槽",
        hint: "DFR 角 + FR 棱，保持底棱与左桥",
        pieces: Object.freeze([E_DL, E_DR, C_DFR, E_FR]),
        ownPieces: Object.freeze([C_DFR, E_FR]),
        moveSet: SB_MOVES,
        preserveLeft: true,
    }),
    Object.freeze({
        id: "sb-rb",
        stage: "sb",
        title: "第二桥 · RB 槽",
        hint: "DRB 角 + BR 棱，保持底棱、左桥与 FR 槽",
        pieces: Object.freeze([E_DL, E_DR, C_DFR, E_FR, C_DRB, E_BR]),
        ownPieces: Object.freeze([C_DRB, E_BR]),
        moveSet: SB_MOVES,
        preserveLeft: true,
    }),
]);
