// 由 tools/build-roux-slot-alg-sets.mjs 生成，请勿手改。
// 基础公式来自 data/cuberoot.js 的 F2L 41 条（CubeRoot 公式库），
// 按绕 y 轴转体映射到桥式四槽；triggers 为底层/异槽块抽到顶层的触发公式。
export const ROUX_SLOT_ALG_SETS = Object.freeze(    {
      "source": "CubeRoot F2L 41（按 y 转体映射到 FL / LB / FR / RB 四槽）",
      "baseCount": 41,
      "slots": {
        "sb-fr": {
          "formulas": [
            {
              "name": "A-",
              "alg": "F R' F' R"
            },
            {
              "name": "A+",
              "alg": "U R U' R'"
            },
            {
              "name": "B-",
              "alg": "F' U' F"
            },
            {
              "name": "B+",
              "alg": "R U R'"
            },
            {
              "name": "C-",
              "alg": "R U' R' r U' r' U2 r U r'"
            },
            {
              "name": "C+",
              "alg": "r U' r' U2 r U r' R U R'"
            },
            {
              "name": "D-",
              "alg": "R U' R' U R U2 R' U R U' R'"
            },
            {
              "name": "D+",
              "alg": "R U' R' U' R U R' U2 R U' R'"
            },
            {
              "name": "E-",
              "alg": "U R U' R' F R' F' R"
            },
            {
              "name": "E+",
              "alg": "U' R' F R F' R U R'"
            },
            {
              "name": "F",
              "alg": "R2 U2 F R2 F' U2 R' U R'"
            },
            {
              "name": "G-",
              "alg": "F U R U' R' F' R U' R'"
            },
            {
              "name": "G+",
              "alg": "U R U' R' U' R U' R' U R U' R'"
            },
            {
              "name": "H-",
              "alg": "F' U2 F U F' U' F"
            },
            {
              "name": "H+",
              "alg": "R U2 R' U' R U R'"
            },
            {
              "name": "I-",
              "alg": "R U' R' U2 F' U' F"
            },
            {
              "name": "I+",
              "alg": "R' D' R U' R' D R U R U' R'"
            },
            {
              "name": "J-",
              "alg": "R U R' U' F R' F' R"
            },
            {
              "name": "J+",
              "alg": "R U' R' U R U' R'"
            },
            {
              "name": "K-",
              "alg": "M' U' R U R' U2 R U' r'"
            },
            {
              "name": "K+",
              "alg": "U' R U' R' U R U R'"
            },
            {
              "name": "L-",
              "alg": "R' F R F' U R U' R'"
            },
            {
              "name": "L+",
              "alg": "R U R' U' R U R'"
            },
            {
              "name": "M-",
              "alg": "r' U2 R2 U R2 U r"
            },
            {
              "name": "M+",
              "alg": "U' R U2 R' U' R U2 R'"
            },
            {
              "name": "P-",
              "alg": "r U' r' U2 r U r'"
            },
            {
              "name": "P+",
              "alg": "U2 R U R' U R U' R'"
            },
            {
              "name": "Q-",
              "alg": "U' R U' R2 F R F' R U' R'"
            },
            {
              "name": "Q+",
              "alg": "U R U2 R' U R U' R'"
            },
            {
              "name": "R-",
              "alg": "U' R U' R' U F' U' F"
            },
            {
              "name": "R+",
              "alg": "U' R U R' U R U R'"
            },
            {
              "name": "S",
              "alg": "U R U' R' U R U' R' U R U' R'"
            },
            {
              "name": "T",
              "alg": "U' R' F R F' R U' R'"
            },
            {
              "name": "U-",
              "alg": "U R U R' U2 R U R'"
            },
            {
              "name": "U+",
              "alg": "U' R U' R' U2 R U' R'"
            },
            {
              "name": "V-",
              "alg": "U F' U' F U' R U R'"
            },
            {
              "name": "V+",
              "alg": "U' R U R' U F' U' F"
            },
            {
              "name": "W-",
              "alg": "U' r U' R' U R U r'"
            },
            {
              "name": "W+",
              "alg": "U' R U R' U2 R U' R'"
            },
            {
              "name": "X-",
              "alg": "U' R U2 R' U F' U' F"
            },
            {
              "name": "X+",
              "alg": "R U' R' U R U' R' U2 R U' R'"
            }
          ]
        },
        "fb-fl": {
          "formulas": [
            {
              "name": "A-",
              "alg": "L F' L' F"
            },
            {
              "name": "A+",
              "alg": "U F U' F'"
            },
            {
              "name": "B-",
              "alg": "L' U' L"
            },
            {
              "name": "B+",
              "alg": "F U F'"
            },
            {
              "name": "C-",
              "alg": "F U' F' f U' f' U2 f U f'"
            },
            {
              "name": "C+",
              "alg": "f U' f' U2 f U f' F U F'"
            },
            {
              "name": "D-",
              "alg": "F U' F' U F U2 F' U F U' F'"
            },
            {
              "name": "D+",
              "alg": "F U' F' U' F U F' U2 F U' F'"
            },
            {
              "name": "E-",
              "alg": "U F U' F' L F' L' F"
            },
            {
              "name": "E+",
              "alg": "U' F' L F L' F U F'"
            },
            {
              "name": "F",
              "alg": "F2 U2 L F2 L' U2 F' U F'"
            },
            {
              "name": "G-",
              "alg": "L U F U' F' L' F U' F'"
            },
            {
              "name": "G+",
              "alg": "U F U' F' U' F U' F' U F U' F'"
            },
            {
              "name": "H-",
              "alg": "L' U2 L U L' U' L"
            },
            {
              "name": "H+",
              "alg": "F U2 F' U' F U F'"
            },
            {
              "name": "I-",
              "alg": "F U' F' U2 L' U' L"
            },
            {
              "name": "I+",
              "alg": "F' D' F U' F' D F U F U' F'"
            },
            {
              "name": "J-",
              "alg": "F U F' U' L F' L' F"
            },
            {
              "name": "J+",
              "alg": "F U' F' U F U' F'"
            },
            {
              "name": "K-",
              "alg": "S U' F U F' U2 F U' f'"
            },
            {
              "name": "K+",
              "alg": "U' F U' F' U F U F'"
            },
            {
              "name": "L-",
              "alg": "F' L F L' U F U' F'"
            },
            {
              "name": "L+",
              "alg": "F U F' U' F U F'"
            },
            {
              "name": "M-",
              "alg": "f' U2 F2 U F2 U f"
            },
            {
              "name": "M+",
              "alg": "U' F U2 F' U' F U2 F'"
            },
            {
              "name": "P-",
              "alg": "f U' f' U2 f U f'"
            },
            {
              "name": "P+",
              "alg": "U2 F U F' U F U' F'"
            },
            {
              "name": "Q-",
              "alg": "U' F U' F2 L F L' F U' F'"
            },
            {
              "name": "Q+",
              "alg": "U F U2 F' U F U' F'"
            },
            {
              "name": "R-",
              "alg": "U' F U' F' U L' U' L"
            },
            {
              "name": "R+",
              "alg": "U' F U F' U F U F'"
            },
            {
              "name": "S",
              "alg": "U F U' F' U F U' F' U F U' F'"
            },
            {
              "name": "T",
              "alg": "U' F' L F L' F U' F'"
            },
            {
              "name": "U-",
              "alg": "U F U F' U2 F U F'"
            },
            {
              "name": "U+",
              "alg": "U' F U' F' U2 F U' F'"
            },
            {
              "name": "V-",
              "alg": "U L' U' L U' F U F'"
            },
            {
              "name": "V+",
              "alg": "U' F U F' U L' U' L"
            },
            {
              "name": "W-",
              "alg": "U' f U' F' U F U f'"
            },
            {
              "name": "W+",
              "alg": "U' F U F' U2 F U' F'"
            },
            {
              "name": "X-",
              "alg": "U' F U2 F' U L' U' L"
            },
            {
              "name": "X+",
              "alg": "F U' F' U F U' F' U2 F U' F'"
            }
          ]
        },
        "fb-lb": {
          "formulas": [
            {
              "name": "A-",
              "alg": "B L' B' L"
            },
            {
              "name": "A+",
              "alg": "U L U' L'"
            },
            {
              "name": "B-",
              "alg": "B' U' B"
            },
            {
              "name": "B+",
              "alg": "L U L'"
            },
            {
              "name": "C-",
              "alg": "L U' L' l U' l' U2 l U l'"
            },
            {
              "name": "C+",
              "alg": "l U' l' U2 l U l' L U L'"
            },
            {
              "name": "D-",
              "alg": "L U' L' U L U2 L' U L U' L'"
            },
            {
              "name": "D+",
              "alg": "L U' L' U' L U L' U2 L U' L'"
            },
            {
              "name": "E-",
              "alg": "U L U' L' B L' B' L"
            },
            {
              "name": "E+",
              "alg": "U' L' B L B' L U L'"
            },
            {
              "name": "F",
              "alg": "L2 U2 B L2 B' U2 L' U L'"
            },
            {
              "name": "G-",
              "alg": "B U L U' L' B' L U' L'"
            },
            {
              "name": "G+",
              "alg": "U L U' L' U' L U' L' U L U' L'"
            },
            {
              "name": "H-",
              "alg": "B' U2 B U B' U' B"
            },
            {
              "name": "H+",
              "alg": "L U2 L' U' L U L'"
            },
            {
              "name": "I-",
              "alg": "L U' L' U2 B' U' B"
            },
            {
              "name": "I+",
              "alg": "L' D' L U' L' D L U L U' L'"
            },
            {
              "name": "J-",
              "alg": "L U L' U' B L' B' L"
            },
            {
              "name": "J+",
              "alg": "L U' L' U L U' L'"
            },
            {
              "name": "K-",
              "alg": "M U' L U L' U2 L U' l'"
            },
            {
              "name": "K+",
              "alg": "U' L U' L' U L U L'"
            },
            {
              "name": "L-",
              "alg": "L' B L B' U L U' L'"
            },
            {
              "name": "L+",
              "alg": "L U L' U' L U L'"
            },
            {
              "name": "M-",
              "alg": "l' U2 L2 U L2 U l"
            },
            {
              "name": "M+",
              "alg": "U' L U2 L' U' L U2 L'"
            },
            {
              "name": "P-",
              "alg": "l U' l' U2 l U l'"
            },
            {
              "name": "P+",
              "alg": "U2 L U L' U L U' L'"
            },
            {
              "name": "Q-",
              "alg": "U' L U' L2 B L B' L U' L'"
            },
            {
              "name": "Q+",
              "alg": "U L U2 L' U L U' L'"
            },
            {
              "name": "R-",
              "alg": "U' L U' L' U B' U' B"
            },
            {
              "name": "R+",
              "alg": "U' L U L' U L U L'"
            },
            {
              "name": "S",
              "alg": "U L U' L' U L U' L' U L U' L'"
            },
            {
              "name": "T",
              "alg": "U' L' B L B' L U' L'"
            },
            {
              "name": "U-",
              "alg": "U L U L' U2 L U L'"
            },
            {
              "name": "U+",
              "alg": "U' L U' L' U2 L U' L'"
            },
            {
              "name": "V-",
              "alg": "U B' U' B U' L U L'"
            },
            {
              "name": "V+",
              "alg": "U' L U L' U B' U' B"
            },
            {
              "name": "W-",
              "alg": "U' l U' L' U L U l'"
            },
            {
              "name": "W+",
              "alg": "U' L U L' U2 L U' L'"
            },
            {
              "name": "X-",
              "alg": "U' L U2 L' U B' U' B"
            },
            {
              "name": "X+",
              "alg": "L U' L' U L U' L' U2 L U' L'"
            }
          ]
        },
        "sb-rb": {
          "formulas": [
            {
              "name": "A-",
              "alg": "R B' R' B"
            },
            {
              "name": "A+",
              "alg": "U B U' B'"
            },
            {
              "name": "B-",
              "alg": "R' U' R"
            },
            {
              "name": "B+",
              "alg": "B U B'"
            },
            {
              "name": "C-",
              "alg": "B U' B' b U' b' U2 b U b'"
            },
            {
              "name": "C+",
              "alg": "b U' b' U2 b U b' B U B'"
            },
            {
              "name": "D-",
              "alg": "B U' B' U B U2 B' U B U' B'"
            },
            {
              "name": "D+",
              "alg": "B U' B' U' B U B' U2 B U' B'"
            },
            {
              "name": "E-",
              "alg": "U B U' B' R B' R' B"
            },
            {
              "name": "E+",
              "alg": "U' B' R B R' B U B'"
            },
            {
              "name": "F",
              "alg": "B2 U2 R B2 R' U2 B' U B'"
            },
            {
              "name": "G-",
              "alg": "R U B U' B' R' B U' B'"
            },
            {
              "name": "G+",
              "alg": "U B U' B' U' B U' B' U B U' B'"
            },
            {
              "name": "H-",
              "alg": "R' U2 R U R' U' R"
            },
            {
              "name": "H+",
              "alg": "B U2 B' U' B U B'"
            },
            {
              "name": "I-",
              "alg": "B U' B' U2 R' U' R"
            },
            {
              "name": "I+",
              "alg": "B' D' B U' B' D B U B U' B'"
            },
            {
              "name": "J-",
              "alg": "B U B' U' R B' R' B"
            },
            {
              "name": "J+",
              "alg": "B U' B' U B U' B'"
            },
            {
              "name": "K-",
              "alg": "S' U' B U B' U2 B U' b'"
            },
            {
              "name": "K+",
              "alg": "U' B U' B' U B U B'"
            },
            {
              "name": "L-",
              "alg": "B' R B R' U B U' B'"
            },
            {
              "name": "L+",
              "alg": "B U B' U' B U B'"
            },
            {
              "name": "M-",
              "alg": "b' U2 B2 U B2 U b"
            },
            {
              "name": "M+",
              "alg": "U' B U2 B' U' B U2 B'"
            },
            {
              "name": "P-",
              "alg": "b U' b' U2 b U b'"
            },
            {
              "name": "P+",
              "alg": "U2 B U B' U B U' B'"
            },
            {
              "name": "Q-",
              "alg": "U' B U' B2 R B R' B U' B'"
            },
            {
              "name": "Q+",
              "alg": "U B U2 B' U B U' B'"
            },
            {
              "name": "R-",
              "alg": "U' B U' B' U R' U' R"
            },
            {
              "name": "R+",
              "alg": "U' B U B' U B U B'"
            },
            {
              "name": "S",
              "alg": "U B U' B' U B U' B' U B U' B'"
            },
            {
              "name": "T",
              "alg": "U' B' R B R' B U' B'"
            },
            {
              "name": "U-",
              "alg": "U B U B' U2 B U B'"
            },
            {
              "name": "U+",
              "alg": "U' B U' B' U2 B U' B'"
            },
            {
              "name": "V-",
              "alg": "U R' U' R U' B U B'"
            },
            {
              "name": "V+",
              "alg": "U' B U B' U R' U' R"
            },
            {
              "name": "W-",
              "alg": "U' b U' B' U B U b'"
            },
            {
              "name": "W+",
              "alg": "U' B U B' U2 B U' B'"
            },
            {
              "name": "X-",
              "alg": "U' B U2 B' U R' U' R"
            },
            {
              "name": "X+",
              "alg": "B U' B' U B U' B' U2 B U' B'"
            }
          ]
        }
      },
      "triggers": {
        "fb-fl": {
          "corner": {
            "4": "R U R'",
            "6": "L U L'",
            "7": "B U B'"
          },
          "edge": {
            "5": "M' U M",
            "7": "M U M'",
            "8": "R U R'",
            "10": "L U L'",
            "11": "B U B'"
          }
        },
        "fb-lb": {
          "corner": {
            "4": "R U R'",
            "7": "B U B'"
          },
          "edge": {
            "5": "M' U M",
            "7": "M U M'",
            "8": "R U R'",
            "11": "B U B'"
          }
        },
        "sb-fr": {
          "corner": {
            "7": "R' U R"
          },
          "edge": {
            "5": "M' U M",
            "7": "M U M'",
            "11": "R' U R"
          }
        },
        "sb-rb": {
          "corner": {},
          "edge": {
            "5": "M' U M",
            "7": "M U M'"
          }
        }
      }
    }
);
