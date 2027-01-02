// 由 tools/build-arch-map.mjs 生成，请勿手改；改完 src 模块后重跑脚本。
// 「架构与依赖」板块的数据快照；过期时 tests/arch-map-drift.test.mjs 会失败。
export const ARCH_MAP_DATA = {
  "meta": {
    "generated": "2027-01-02",
    "srcCount": 179,
    "srcLoc": 48736,
    "testCount": 120,
    "guardCount": 21,
    "lockDeps": 138
  },
  "tree": {
    "label": "TDtimer",
    "note": "纯静态 · 无构建 · 原生 ES Module · 179 个 src 模块",
    "kind": "root",
    "children": [
      {
        "label": "页面入口",
        "note": "16 个 HTML 页面、首页 11 个板块分上下两组，功能页用普通链接跳转",
        "kind": "pages",
        "children": [
          {
            "label": "index.html",
            "note": "首页：上下两组功能入口",
            "kind": "pages",
            "children": null
          },
          {
            "label": "timer.html",
            "note": "计时页 → src/timer-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "formula.html",
            "note": "公式页 → src/formula-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "training.html",
            "note": "训练广场 → src/training-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "tutorial.html",
            "note": "教程页 → src/tutorial-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "fmc.html",
            "note": "FMC 训练页 → src/fmc-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "competition.html",
            "note": "模拟比赛 → src/competition-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "event-assist.html",
            "note": "赛事辅助 → src/eventAssist-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "zbll.html",
            "note": "ZB 编码 → src/zbll/main.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "bld.html",
            "note": "盲拧页 → src/bld-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "bridge.html",
            "note": "桥式板块（公式 / 训练）→ src/roux-board-entry.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "arch.html",
            "note": "架构与依赖 → src/archMap.js",
            "kind": "pages",
            "children": null
          },
          {
            "label": "solver.html",
            "note": "开发工具：求解器候选与自检",
            "kind": "pages",
            "children": null
          },
          {
            "label": "roux.html",
            "note": "开发工具：桥式解法量化与双桥逐槽公式",
            "kind": "pages",
            "children": null
          },
          {
            "label": "sq1-preview.html",
            "note": "开发工具：SQ1 3D 缩略图调试",
            "kind": "pages",
            "children": null
          },
          {
            "label": "main.js",
            "note": "旧入口兼容，转发到 timer-entry",
            "kind": "pages",
            "children": null,
            "meta": {
              "file": "src/main.js"
            }
          },
          {
            "label": "archMap.js",
            "note": "架构与依赖页装配与渲染",
            "kind": "pages",
            "children": null,
            "meta": {
              "file": "src/archMap.js"
            }
          },
          {
            "label": "leaveGuard.js",
            "note": "训练 / 比赛进行中离开确认与 beforeunload",
            "kind": "pages",
            "children": null,
            "meta": {
              "file": "src/leaveGuard.js"
            }
          },
          {
            "label": "theme.js",
            "note": "全站深浅主题：默认深色、偏好存储与切换按钮",
            "kind": "pages",
            "children": null,
            "meta": {
              "file": "src/theme.js"
            }
          },
          {
            "label": "offlineNotice.js",
            "note": "全站离线与 cubing.js CDN 失败页顶提示条",
            "kind": "pages",
            "children": null,
            "meta": {
              "file": "src/offlineNotice.js"
            }
          }
        ],
        "layer": "access"
      },
      {
        "label": "计时 · 成绩",
        "note": "状态机、记录、统计与界面装配",
        "kind": "timer",
        "children": [
          {
            "label": "timer-entry.js",
            "note": "计时页装配",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/timer-entry.js"
            }
          },
          {
            "label": "timer.js",
            "note": "计时状态机：idle → readyCount → running",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/timer.js"
            }
          },
          {
            "label": "records.js",
            "note": "成绩存取 / +2 / DNF / 删除 / 备份与补录",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/records.js"
            }
          },
          {
            "label": "recordBackup.js",
            "note": "当前成绩分组备份校验与去重",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/recordBackup.js"
            }
          },
          {
            "label": "recordChart.js",
            "note": "当前成绩序列折线",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/recordChart.js"
            }
          },
          {
            "label": "stats.js",
            "note": "WCA 时间规则：+2 / DNF、mo3 / aoN、近窗与按日汇总",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/stats.js"
            }
          },
          {
            "label": "state.js",
            "note": "全局状态、17 个项目、常量与兜底公式",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/state.js"
            }
          },
          {
            "label": "ui.js",
            "note": "页签与项目下拉",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/ui.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "模拟比赛",
        "note": "三阶 5 次平均、观察罚时与独立历史",
        "kind": "timer",
        "children": [
          {
            "label": "competition-entry.js",
            "note": "模拟比赛页装配",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/competition-entry.js"
            }
          },
          {
            "label": "competition.js",
            "note": "比赛状态机、记录与成绩卡",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/competition.js"
            }
          },
          {
            "label": "competitionModel.js",
            "note": "时间解析 / ao5 / 历史归一化",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/competitionModel.js"
            }
          },
          {
            "label": "competitionScramble.js",
            "note": "5 条三阶 WCA 打乱生成",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/competitionScramble.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "赛事辅助",
        "note": "近官方生成大字展示与导出核对",
        "kind": "timer",
        "children": [
          {
            "label": "eventAssist-entry.js",
            "note": "赛事辅助页装配",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/eventAssist-entry.js"
            }
          },
          {
            "label": "eventAssist.js",
            "note": "近官方生成主路径 + 导出核对 UI",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/eventAssist.js"
            }
          },
          {
            "label": "eventAssistModel.js",
            "note": "Interchange 解析与记法校验",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/eventAssistModel.js"
            }
          },
          {
            "label": "eventAssistGenerate.js",
            "note": "近官方打乱包生成",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/eventAssistGenerate.js"
            }
          },
          {
            "label": "eventAssistZip.js",
            "note": "从 TNoodle ZIP 取出 Interchange JSON",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/eventAssistZip.js"
            }
          },
          {
            "label": "eventAssistState.js",
            "note": "打乱状态模型核对",
            "kind": "timer",
            "children": null,
            "meta": {
              "file": "src/eventAssistState.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "打乱引擎",
        "note": "本地 WCA 引擎 + cubing.js 兜底",
        "kind": "scramble",
        "children": [
          {
            "label": "index.js",
            "note": "统一 API：generateScramble / capabilities",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/index.js"
            }
          },
          {
            "label": "client.js",
            "note": "worker 客户端与请求序号 genToken",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/client.js"
            }
          },
          {
            "label": "protocol.js",
            "note": "worker 消息协议",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/protocol.js"
            }
          },
          {
            "label": "providers.js",
            "note": "按需注册 provider",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/providers.js"
            }
          },
          {
            "label": "rules.js",
            "note": "WCA 项目规则与动作约束",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/rules.js"
            }
          },
          {
            "label": "events.js",
            "note": "17 个 WCA 事件定义",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/events.js"
            }
          },
          {
            "label": "notation.js",
            "note": "打乱记号",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/notation.js"
            }
          },
          {
            "label": "rng.js",
            "note": "可注入随机源",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/rng.js"
            }
          },
          {
            "label": "legacy.js",
            "note": "cubing.js CDN 兜底",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/legacy.js"
            }
          },
          {
            "label": "worker.js",
            "note": "worker 入口",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/worker.js"
            }
          },
          {
            "label": "scramble.js",
            "note": "计时页打乱调度、超时与本地降级",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble.js"
            }
          },
          {
            "label": "loadGuard.js",
            "note": "Promise 超时保护（打乱与 3D 共用）",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/loadGuard.js"
            }
          },
          {
            "label": "puzzles/index.js",
            "note": "按项目注册 provider",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/puzzles/index.js"
            }
          },
          {
            "label": "lib/perm.js",
            "note": "排列工具",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/puzzles/lib/perm.js"
            }
          },
          {
            "label": "scaffold.js",
            "note": "占位 provider 模板",
            "kind": "scramble",
            "children": null,
            "meta": {
              "file": "src/scramble/wca/puzzles/scaffold.js"
            }
          },
          {
            "label": "333 三阶",
            "note": "二阶段求解器 + 随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "analyze.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/333/analyze.js"
                }
              },
              {
                "label": "cubie.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/333/cubie.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/333/provider.js"
                }
              },
              {
                "label": "search.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/333/search.js"
                }
              },
              {
                "label": "tables.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/333/tables.js"
                }
              }
            ]
          },
          {
            "label": "222 二阶",
            "note": "随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "cubie.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/222/cubie.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/222/provider.js"
                }
              },
              {
                "label": "tables.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/222/tables.js"
                }
              }
            ]
          },
          {
            "label": "444 四阶",
            "note": "三子阶段运行时 + 10,000 条离线兜底池",
            "kind": "scramble",
            "children": [
              {
                "label": "alphabet.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/alphabet.js"
                }
              },
              {
                "label": "first-pool-data.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/first-pool-data.js"
                }
              },
              {
                "label": "first-pool.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/first-pool.js"
                }
              },
              {
                "label": "pool-format.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/pool-format.js"
                }
              },
              {
                "label": "pool.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/pool.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/provider.js"
                }
              },
              {
                "label": "three-phase-client.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/three-phase-client.js"
                }
              },
              {
                "label": "three-phase-solver.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/three-phase-solver.js"
                }
              },
              {
                "label": "three-phase-worker.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/three-phase-worker.js"
                }
              },
              {
                "label": "verify.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/444/verify.js"
                }
              }
            ]
          },
          {
            "label": "pyra 金字塔",
            "note": "随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "cubie.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/pyra/cubie.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/pyra/provider.js"
                }
              },
              {
                "label": "tables.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/pyra/tables.js"
                }
              }
            ]
          },
          {
            "label": "skewb 斜转",
            "note": "随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "cubie.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/skewb/cubie.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/skewb/provider.js"
                }
              },
              {
                "label": "tables.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/skewb/tables.js"
                }
              }
            ]
          },
          {
            "label": "clock 魔表",
            "note": "随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "clock.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/clock/clock.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/clock/provider.js"
                }
              }
            ]
          },
          {
            "label": "sq1 SQ1",
            "note": "随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/sq1/provider.js"
                }
              },
              {
                "label": "sq1.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/sq1/sq1.js"
                }
              }
            ]
          },
          {
            "label": "bigcube 大魔方公共层",
            "note": "5/6/7 阶共享随机状态与协议",
            "kind": "scramble",
            "children": [
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/bigcube/provider.js"
                }
              },
              {
                "label": "random.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/bigcube/random.js"
                }
              }
            ]
          },
          {
            "label": "555 五阶",
            "note": "复用 bigcube provider",
            "kind": "scramble",
            "children": [
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/555/provider.js"
                }
              }
            ]
          },
          {
            "label": "666 六阶",
            "note": "复用 bigcube provider",
            "kind": "scramble",
            "children": [
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/666/provider.js"
                }
              }
            ]
          },
          {
            "label": "777 七阶",
            "note": "复用 bigcube provider",
            "kind": "scramble",
            "children": [
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/777/provider.js"
                }
              }
            ]
          },
          {
            "label": "minx 五魔方",
            "note": "随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/minx/provider.js"
                }
              },
              {
                "label": "random.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/minx/random.js"
                }
              }
            ]
          },
          {
            "label": "fto FTO",
            "note": "启发式随机状态",
            "kind": "scramble",
            "children": [
              {
                "label": "fto.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/fto/fto.js"
                }
              },
              {
                "label": "mathlib.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/fto/mathlib.js"
                }
              },
              {
                "label": "provider.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/fto/provider.js"
                }
              },
              {
                "label": "solver.js",
                "note": "",
                "kind": "scramble",
                "children": null,
                "meta": {
                  "file": "src/scramble/wca/puzzles/fto/solver.js"
                }
              }
            ]
          }
        ],
        "layer": "business"
      },
      {
        "label": "公式 · 训练",
        "note": "公式库、按需加载与专项训练",
        "kind": "formula",
        "children": [
          {
            "label": "formula-entry.js",
            "note": "公式页装配",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/formula-entry.js"
            }
          },
          {
            "label": "formula.js",
            "note": "公式浏览、状态卡与 3D 演示",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/formula.js"
            }
          },
          {
            "label": "formulaSets.js",
            "note": "项目分组 / 套元数据",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/formulaSets.js"
            }
          },
          {
            "label": "formulaFamilies.js",
            "note": "ZBLL / COLL 等家族分类规则",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/formulaFamilies.js"
            }
          },
          {
            "label": "rouxCategories.js",
            "note": "桥式生成器公式表注册为公式库 / 训练页正式分类",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/rouxCategories.js"
            }
          },
          {
            "label": "algNotation.js",
            "note": "公式记号、视角与项目映射",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/algNotation.js"
            }
          },
          {
            "label": "algInverse.js",
            "note": "不依赖 CDN 的公式求逆",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/algInverse.js"
            }
          },
          {
            "label": "lsllLoader.js",
            "note": "一步 LSLL 按族按需加载",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/lsllLoader.js"
            }
          },
          {
            "label": "training-entry.js",
            "note": "训练页装配",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/training-entry.js"
            }
          },
          {
            "label": "training.js",
            "note": "训练分组、套选择与出题",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/training.js"
            }
          },
          {
            "label": "sixStickerTraining.js",
            "note": "六格 PLL 观察训练",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/sixStickerTraining.js"
            }
          },
          {
            "label": "cornerRecognitionTraining.js",
            "note": "角块识别专项训练",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/cornerRecognitionTraining.js"
            }
          },
          {
            "label": "dualZbllTraining.js",
            "note": "双面 ZBLL 专项训练",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/dualZbllTraining.js"
            }
          },
          {
            "label": "aufTraining.js",
            "note": "提前观察 AUF（PLL / ZBLL）纯逻辑与本地偏好",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/aufTraining.js"
            }
          },
          {
            "label": "aufTrainingUI.js",
            "note": "提前观察 AUF（PLL / ZBLL）界面",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/aufTrainingUI.js"
            }
          },
          {
            "label": "fourTraining.js",
            "note": "四阶 Yau 训练纯逻辑（分段 / 阶段 / 奇偶）",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fourTraining.js"
            }
          },
          {
            "label": "fourTrainingUI.js",
            "note": "四阶 Yau 训练界面",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fourTrainingUI.js"
            }
          },
          {
            "label": "fiveTraining.js",
            "note": "五阶 Redux / Freeslice 训练纯逻辑（分段 / 阶段 / 末棱奇偶）",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fiveTraining.js"
            }
          },
          {
            "label": "fiveTrainingUI.js",
            "note": "五阶 Redux / Freeslice 训练界面",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fiveTrainingUI.js"
            }
          },
          {
            "label": "视图模块",
            "note": "缩略图、平面图与 3D 降级",
            "kind": "formula",
            "children": [
              {
                "label": "cubeThumb.js",
                "note": "平面缩略图 / 六面展开 / 贴纸模拟",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/cubeThumb.js"
                }
              },
              {
                "label": "flatCubeView.js",
                "note": "本地六面平面展开图",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/flatCubeView.js"
                }
              },
              {
                "label": "twistyView.js",
                "note": "cubing.js 3D 异步加载与降级",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/twistyView.js"
                }
              },
              {
                "label": "sq1Thumb.js",
                "note": "SQ1 自绘缩略图",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/sq1Thumb.js"
                }
              },
              {
                "label": "sq1FlatView.js",
                "note": "SQ1 打乱平面图（上下两层俯视）",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/sq1FlatView.js"
                }
              },
              {
                "label": "skewbFlatView.js",
                "note": "Skewb 打乱平面图（贴纸级几何模拟）",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/skewbFlatView.js"
                }
              },
              {
                "label": "pyraFlatView.js",
                "note": "Pyraminx 打乱平面图（四面展开）",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/pyraFlatView.js"
                }
              },
              {
                "label": "minxFlatView.js",
                "note": "Megaminx 打乱平面图（十二面展开）",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/minxFlatView.js"
                }
              },
              {
                "label": "ftoFlatView.js",
                "note": "FTO 打乱平面图（八面展开）",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/ftoFlatView.js"
                }
              },
              {
                "label": "puzzleIcons.js",
                "note": "WCA 项目图标",
                "kind": "formula",
                "children": null,
                "meta": {
                  "file": "src/puzzleIcons.js"
                }
              }
            ]
          }
        ],
        "layer": "business"
      },
      {
        "label": "教程板块",
        "note": "四条学习路线的理论、交互演示与训练入口",
        "kind": "formula",
        "children": [
          {
            "label": "tutorial-entry.js",
            "note": "教程页装配：路线 / 课程目录、理论内容与训练入口",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/tutorial-entry.js"
            }
          },
          {
            "label": "tutorialModel.js",
            "note": "课程校验、公式解析、演示步骤与训练链接纯逻辑",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/tutorialModel.js"
            }
          },
          {
            "label": "tutorialDemo.js",
            "note": "交互演示：3D twisty-player + 平面图降级与逐步播放",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/tutorialDemo.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "FMC 分步训练",
        "note": "EO / DR / HTR 识别与出题",
        "kind": "formula",
        "children": [
          {
            "label": "fmc-entry.js",
            "note": "FMC 训练页装配",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fmc-entry.js"
            }
          },
          {
            "label": "fmcTraining.js",
            "note": "六面展开图、坏棱点击与判分 UI",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fmcTraining.js"
            }
          },
          {
            "label": "fmc/stages.js",
            "note": "EO / DR / HTR 判定与随机状态出题",
            "kind": "formula",
            "children": null,
            "meta": {
              "file": "src/fmc/stages.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "盲拧",
        "note": "彳亍编码、公式查询与三循环公式库，不写存储",
        "kind": "bld",
        "children": [
          {
            "label": "bld-entry.js",
            "note": "盲拧页装配",
            "kind": "bld",
            "children": null,
            "meta": {
              "file": "src/bld-entry.js"
            }
          },
          {
            "label": "letterScheme.js",
            "note": "位置字母表、循环编码与出题",
            "kind": "bld",
            "children": null,
            "meta": {
              "file": "src/bld/letterScheme.js"
            }
          },
          {
            "label": "formulas.js",
            "note": "基础公式静态数据",
            "kind": "bld",
            "children": null,
            "meta": {
              "file": "src/bld/formulas.js"
            }
          },
          {
            "label": "commFormulas.js",
            "note": "CubeRoot 三循环公式库条目转换",
            "kind": "bld",
            "children": null,
            "meta": {
              "file": "src/bld/commFormulas.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "ZB 编码",
        "note": "状态出码、出码向导与全量编码表",
        "kind": "zbll",
        "children": [
          {
            "label": "main.js",
            "note": "页面装配：出码工具、出码向导与编码表",
            "kind": "zbll",
            "children": null,
            "meta": {
              "file": "src/zbll/main.js"
            }
          },
          {
            "label": "code.js",
            "note": "状态读取、角码 / 棱码、归一化与由码拼状态",
            "kind": "zbll",
            "children": null,
            "meta": {
              "file": "src/zbll/code.js"
            }
          },
          {
            "label": "actions.js",
            "note": "动作读法：白话与箭头图",
            "kind": "zbll",
            "children": null,
            "meta": {
              "file": "src/zbll/actions.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "求解器",
        "note": "离线开发工具：候选生成 / 完整解 / DR / HTM 最优搜索实验",
        "kind": "solver",
        "children": [
          {
            "label": "index.js",
            "note": "候选生成入口与端点解析",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/index.js"
            }
          },
          {
            "label": "bidirectional.js",
            "note": "动作族内双向 BFS",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/bidirectional.js"
            }
          },
          {
            "label": "complete.js",
            "note": "任意 A→B 完整解",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/complete.js"
            }
          },
          {
            "label": "dr.js",
            "note": "任意状态 → DR (G1)",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/dr.js"
            }
          },
          {
            "label": "optimal/",
            "note": "全局 HTM 最优搜索实验；离线产出最优解，未接入页面，产物落盘后可删除",
            "kind": "solver",
            "children": [
              {
                "label": "lowerBound.js",
                "note": "全局 HTM 投影下界",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/lowerBound.js"
                }
              },
              {
                "label": "layeredBound.js",
                "note": "可插拔下界层组合与安全回退",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/layeredBound.js"
                }
              },
              {
                "label": "cornerPermutationPdb.js",
                "note": "40,320 状态角排列 HTM 小表",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/cornerPermutationPdb.js"
                }
              },
              {
                "label": "sixEdgePermutationPdb.js",
                "note": "665,280 状态六棱位置 HTM 表",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/sixEdgePermutationPdb.js"
                }
              },
              {
                "label": "cornerThreePositionEoPdb.js",
                "note": "688,128 状态三角位置与完整棱朝向 HTM 表",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/cornerThreePositionEoPdb.js"
                }
              },
              {
                "label": "cornerPermutationOrientationPdb.js",
                "note": "88,179,840 状态角排列与朝向 HTM 表",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/cornerPermutationOrientationPdb.js"
                }
              },
              {
                "label": "sixEdgePermutationOrientationPdb.js",
                "note": "42,577,920 状态六棱位置与朝向 HTM 表",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/sixEdgePermutationOrientationPdb.js"
                }
              },
              {
                "label": "referencePdbData.js",
                "note": "参考口径三张大表的落盘数据入口",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/referencePdbData.js"
                }
              },
              {
                "label": "shardedTable.js",
                "note": "分片读取：Promise 去重、字节预算、校验与降级",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/shardedTable.js"
                }
              },
              {
                "label": "referencePdbShards.js",
                "note": "参考三表的 Range 分片装配与预算预载",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/referencePdbShards.js"
                }
              },
              {
                "label": "jointPdb.js",
                "note": "cperm × slice 联合投影：坐标、查询与动作指纹",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/jointPdb.js"
                }
              },
              {
                "label": "jointPdbShards.js",
                "note": "联合表的 Range 分片装配与预算预载",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/jointPdbShards.js"
                }
              },
              {
                "label": "nativeH48Pdb.js",
                "note": "原生 Opt1–Opt5 2-bit 解码、坐标映射与按需加载校验",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/nativeH48Pdb.js"
                }
              },
              {
                "label": "nativeH48Search.js",
                "note": "原生 H48 纯 JS 20 字节快路径与单线程 WASM SIMD128 调度",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/nativeH48Search.js"
                }
              },
              {
                "label": "nativeH48Parallel.js",
                "note": "原生 H48 多线程共享内存并行 IDA* 调度器",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/nativeH48Parallel.js"
                }
              },
              {
                "label": "nativeH48ParallelWorker.js",
                "note": "原生 H48 并行子任务 Worker（共享 SharedArrayBuffer）",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/nativeH48ParallelWorker.js"
                }
              },
              {
                "label": "symmetryCornerPdb.js",
                "note": "对称压缩角表：16 对称转移、位图 rank 查询与按需加载校验",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/symmetryCornerPdb.js"
                }
              },
              {
                "label": "symmetryCornerShards.js",
                "note": "对称角表的 rank 前缀与位图 / 距离分片查询",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/symmetryCornerShards.js"
                }
              },
              {
                "label": "search.js",
                "note": "IDA* 搜索实现",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/search.js"
                }
              },
              {
                "label": "searchBudget.js",
                "note": "迭代加深的节点 / 时间预算预测与提前停止",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/searchBudget.js"
                }
              },
              {
                "label": "upperBound.js",
                "note": "二阶段 + 最佳优先贪心的已复核上界候选",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/upperBound.js"
                }
              },
              {
                "label": "worker.js",
                "note": "最优搜索 Worker 入口",
                "kind": "solver",
                "children": null,
                "meta": {
                  "file": "src/solver/optimal/worker.js"
                }
              }
            ]
          },
          {
            "label": "capacity.js",
            "note": "搜索规模估算与长度上限",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/capacity.js"
            }
          },
          {
            "label": "moveset.js",
            "note": "动作集解析与化简",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/moveset.js"
            }
          },
          {
            "label": "filter.js",
            "note": "候选筛选（允许面 / 长度）",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/filter.js"
            }
          },
          {
            "label": "cases.js",
            "note": "公式与状态互转",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/cases.js"
            }
          },
          {
            "label": "llcases.js",
            "note": "OLL / PLL / COLL / ELL 类别",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/llcases.js"
            }
          },
          {
            "label": "selftest.js",
            "note": "solver.html 自检",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/selftest.js"
            }
          },
          {
            "label": "threeByThreeUI.js",
            "note": "solver.html 三阶求解器面板交互（HTM 最优 / 完整解 / DR / 候选）",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/threeByThreeUI.js"
            }
          },
          {
            "label": "twoByTwo.js",
            "note": "二阶多解 IDA*、动作集限定与手感特征筛选",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/twoByTwo.js"
            }
          },
          {
            "label": "twoByTwoMethods.js",
            "note": "二阶分阶段/方法向求解（一面 / 一层 / Ortega / CLL / EG）",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/twoByTwoMethods.js"
            }
          },
          {
            "label": "twoByTwoUI.js",
            "note": "solver.html 二阶求解器面板交互",
            "kind": "solver",
            "children": null,
            "meta": {
              "file": "src/solver/twoByTwoUI.js"
            }
          }
        ],
        "layer": "engineering"
      },
      {
        "label": "桥式量化",
        "note": "桥式板块与开发工具：记号、阶段判定、双桥公式、成套公式与训练",
        "kind": "roux",
        "children": [
          {
            "label": "roux-board-entry.js",
            "note": "桥式板块页装配（公式 / 训练）",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux-board-entry.js"
            }
          },
          {
            "label": "board.js",
            "note": "桥式公式浏览（顶部选择 + 单内容区）与训练控制",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux/board.js"
            }
          },
          {
            "label": "roux-entry.js",
            "note": "桥式量化开发工具页装配",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux-entry.js"
            }
          },
          {
            "label": "moves.js",
            "note": "27 个基础动作、M / E / S 与宽层 / 转体展开、STM 口径与紧凑动作编码",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux/moves.js"
            }
          },
          {
            "label": "stages.js",
            "note": "FB / SB / CMLL / LSE 判定与解法分段量化",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux/stages.js"
            }
          },
          {
            "label": "slotDefs.js",
            "note": "双桥五槽定义（完成块与自身 case 索引块）",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux/slotDefs.js"
            }
          },
          {
            "label": "slots.js",
            "note": "双桥逐槽公式查表、补充公式入口与块级复核",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux/slots.js"
            }
          },
          {
            "label": "algSets.js",
            "note": "四槽可背诵成套公式：抽块 → AUF → F2L 41 执行与公式清单",
            "kind": "roux",
            "children": null,
            "meta": {
              "file": "src/roux/algSets.js"
            }
          }
        ],
        "layer": "business"
      },
      {
        "label": "蓝牙硬件",
        "note": "GAN 计时器 / 魔方，按需加载",
        "kind": "hardware",
        "children": [
          {
            "label": "ui.js",
            "note": "蓝牙弹窗与计时联动",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/ui.js"
            }
          },
          {
            "label": "session.js",
            "note": "连接流程、事件流、设备状态",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/session.js"
            }
          },
          {
            "label": "registry.js",
            "note": "名称前缀 + 服务 UUID → 设备画像",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/registry.js"
            }
          },
          {
            "label": "profiles.js",
            "note": "服务、特征、编解码器工厂",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/profiles.js"
            }
          },
          {
            "label": "transport.js",
            "note": "Web Bluetooth 封装",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/transport.js"
            }
          },
          {
            "label": "mac.js",
            "note": "MAC 解析与 localStorage 缓存",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/mac.js"
            }
          },
          {
            "label": "aes.js",
            "note": "同步 AES-128-CBC",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/aes.js"
            }
          },
          {
            "label": "codec",
            "note": "通用位读取与校验",
            "kind": "hardware",
            "children": [
              {
                "label": "bit-reader.js",
                "note": "位读取",
                "kind": "hardware",
                "children": null,
                "meta": {
                  "file": "src/hardware/codec/bit-reader.js"
                }
              },
              {
                "label": "crc.js",
                "note": "CRC 校验",
                "kind": "hardware",
                "children": null,
                "meta": {
                  "file": "src/hardware/codec/crc.js"
                }
              }
            ]
          },
          {
            "label": "protocols",
            "note": "设备协议解码",
            "kind": "hardware",
            "children": [
              {
                "label": "gan-timer.js",
                "note": "GAN 计时器帧解析",
                "kind": "hardware",
                "children": null,
                "meta": {
                  "file": "src/hardware/protocols/gan-timer.js"
                }
              },
              {
                "label": "gan.js",
                "note": "GAN 魔方解码",
                "kind": "hardware",
                "children": null,
                "meta": {
                  "file": "src/hardware/protocols/gan.js"
                }
              }
            ]
          },
          {
            "label": "replay.js",
            "note": "fixture 回放，与真机同解码路径",
            "kind": "hardware",
            "children": null,
            "meta": {
              "file": "src/hardware/replay.js"
            }
          }
        ],
        "layer": "runtime"
      },
      {
        "label": "本机存储与备份",
        "note": "IndexedDB 成绩主库 · localStorage 设置 / 偏好 · 全量备份导入导出",
        "kind": "data",
        "children": [
          {
            "label": "storage.js",
            "note": "IndexedDB 事务、旧数组迁移、保存重试与备份读写",
            "kind": "data",
            "children": null,
            "meta": {
              "file": "src/storage.js"
            }
          },
          {
            "label": "backup.js",
            "note": "全量成绩备份 JSON 格式、校验与导入导出",
            "kind": "data",
            "children": null,
            "meta": {
              "file": "src/backup.js"
            }
          },
          {
            "label": "rawExport.js",
            "note": "紧急排障导出：原样导出 localStorage / IndexedDB / pending（不可导入）",
            "kind": "data",
            "children": null,
            "meta": {
              "file": "src/rawExport.js"
            }
          },
          {
            "label": "timerPrefs.js",
            "note": "观察、隐藏数字与提示音偏好",
            "kind": "data",
            "children": null,
            "meta": {
              "file": "src/timerPrefs.js"
            }
          }
        ],
        "layer": "storage"
      },
      {
        "label": "数据文件",
        "note": "公式、打乱池等静态数据，按页面边界按需加载",
        "kind": "data",
        "children": [
          {
            "label": "data/cuberoot/cuberoot.js",
            "note": "CubeRoot 公式数据",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/cuberoot/lsll.js",
            "note": "LSLL 两步数据与分类元数据",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/lbl.js",
            "note": "层先法七步基础公式（注册「层先」分组）",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/cfop-2look.js",
            "note": "CFOP 两步 OLL 角朝向分类（派生自 OLL 21–27）",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/tutorial-lessons.js",
            "note": "教程课程内容、公式引用与训练目标",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/cuberoot/lsll-one-step/",
            "note": "41 个族文件，按需加载",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/zbll-codes.js",
            "note": "ZBLL 编码表",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/roux-slot-formulas.js",
            "note": "桥式双桥五槽最短公式表（1,884 个可达状态）",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/roux-slot-alg-sets.js",
            "note": "桥式四槽可背诵成套公式（F2L 41 映射 + 抽块触发）",
            "kind": "data",
            "children": null
          },
          {
            "label": "formulas.js",
            "note": "旧公式数据，挂 window.FormulaDB",
            "kind": "data",
            "children": null
          },
          {
            "label": "data/scramble-pools/444/",
            "note": "manifest + 20 个 .bin 分片",
            "kind": "data",
            "children": null
          }
        ],
        "layer": "storage"
      },
      {
        "label": "测试 · 守卫",
        "note": "node:test 纯逻辑测试 + 防漂移守卫",
        "kind": "tests",
        "children": [
          {
            "label": "纯逻辑测试",
            "note": "计时、成绩、打乱、求解器、蓝牙解码",
            "kind": "tests",
            "children": null
          },
          {
            "label": "架构对账",
            "note": "architecture-tree / module-references / arch-map-drift",
            "kind": "tests",
            "children": null
          },
          {
            "label": "页面守卫",
            "note": "标题、菜单名、嵌套链接、假按钮、首页板块顺序",
            "kind": "tests",
            "children": null
          },
          {
            "label": "视觉守卫",
            "note": "tokens 漂移、下拉越界、降级图",
            "kind": "tests",
            "children": null
          },
          {
            "label": "数据对账",
            "note": "444 manifest / 分片 SHA、LSLL 文件集合",
            "kind": "tests",
            "children": null
          }
        ],
        "layer": "engineering"
      },
      {
        "label": "工具链",
        "note": "本地服务、数据生成与校验",
        "kind": "tools",
        "children": [
          {
            "label": "serve.ps1 / serve.mjs",
            "note": "本地静态服务，端口 8903",
            "kind": "tools",
            "children": null
          },
          {
            "label": "generate-444-pool.mjs",
            "note": "离线生成四阶随机状态池",
            "kind": "tools",
            "children": null
          },
          {
            "label": "verify-444-pool.mjs",
            "note": "校验 manifest / SHA / 指纹",
            "kind": "tools",
            "children": null
          },
          {
            "label": "bench-444-pool.mjs",
            "note": "池性能基准",
            "kind": "tools",
            "children": null
          },
          {
            "label": "fetch-lsll-full.mjs",
            "note": "刷新一步 LSLL 全量数据",
            "kind": "tools",
            "children": null
          },
          {
            "label": "build-arch-map.mjs",
            "note": "重新生成本页数据快照",
            "kind": "tools",
            "children": null
          },
          {
            "label": "worker/",
            "note": "云端 API，暂缓，不参与前端构建",
            "kind": "tools",
            "children": null
          }
        ],
        "layer": "engineering"
      },
      {
        "label": "外部运行时",
        "note": "cubing.js CDN：打乱兜底 / 3D 演示 / SQ1 状态，5 秒超时降级",
        "kind": "external",
        "children": [
          {
            "label": "cubing.js (CDN)",
            "note": "打乱兜底 / 3D 演示 / SQ1 状态，5 秒超时降级",
            "kind": "external",
            "children": null
          }
        ],
        "layer": "runtime"
      },
      {
        "label": "开发依赖",
        "note": "零运行时 npm 依赖；ESLint / Knip 仅开发期使用",
        "kind": "external",
        "children": [
          {
            "label": "eslint ^10.15.0",
            "note": "开发期静态检查（devDependency）",
            "kind": "external",
            "children": null
          },
          {
            "label": "@eslint/js ^10.0.1",
            "note": "ESLint 官方配置（devDependency）",
            "kind": "external",
            "children": null
          },
          {
            "label": "globals ^17.14.0",
            "note": "浏览器全局变量定义（devDependency）",
            "kind": "external",
            "children": null
          },
          {
            "label": "knip",
            "note": "未引用文件 / 依赖 / 漏声明检查（devDependency）",
            "kind": "external",
            "children": null
          }
        ],
        "layer": "engineering"
      }
    ]
  },
  "modules": [
    {
      "file": "src/algInverse.js",
      "size": 739,
      "out": [],
      "inDegree": 11
    },
    {
      "file": "src/algNotation.js",
      "size": 8851,
      "out": [],
      "inDegree": 7
    },
    {
      "file": "src/archMap.js",
      "size": 22452,
      "out": [],
      "inDegree": 0
    },
    {
      "file": "src/aufTraining.js",
      "size": 16771,
      "out": [
        "src/algInverse.js",
        "src/formulaFamilies.js",
        "src/storage.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/aufTrainingUI.js",
      "size": 32848,
      "out": [
        "src/aufTraining.js",
        "src/state.js",
        "src/twistyView.js",
        "src/cubeThumb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/backup.js",
      "size": 7192,
      "out": [
        "src/storage.js",
        "src/timerPrefs.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/bld-entry.js",
      "size": 25371,
      "out": [
        "src/bld/letterScheme.js",
        "src/bld/formulas.js",
        "src/bld/commFormulas.js",
        "src/twistyView.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/bld/commFormulas.js",
      "size": 10475,
      "out": [
        "src/algInverse.js",
        "src/cubeThumb.js",
        "src/bld/letterScheme.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/bld/formulas.js",
      "size": 6390,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/bld/letterScheme.js",
      "size": 9515,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/competition-entry.js",
      "size": 101,
      "out": [
        "src/competition.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/competition.js",
      "size": 61326,
      "out": [
        "src/state.js",
        "src/storage.js",
        "src/flatCubeView.js",
        "src/competitionScramble.js",
        "src/competitionModel.js",
        "src/stats.js",
        "src/leaveGuard.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/competitionModel.js",
      "size": 16209,
      "out": [
        "src/state.js",
        "src/stats.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/competitionScramble.js",
      "size": 5851,
      "out": [
        "src/scramble/wca/legacy.js",
        "src/scramble/wca/index.js",
        "src/scramble/wca/events.js",
        "src/eventAssistGenerate.js",
        "src/eventAssistModel.js",
        "src/competitionModel.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/cornerRecognitionTraining.js",
      "size": 18105,
      "out": [
        "src/twistyView.js",
        "src/state.js",
        "src/leaveGuard.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/cubeThumb.js",
      "size": 26314,
      "out": [],
      "inDegree": 15
    },
    {
      "file": "src/dualZbllTraining.js",
      "size": 40215,
      "out": [
        "src/cubeThumb.js",
        "src/algInverse.js",
        "src/loadGuard.js",
        "src/storage.js",
        "src/state.js",
        "src/stats.js",
        "src/leaveGuard.js",
        "src/aufTraining.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/eventAssist-entry.js",
      "size": 101,
      "out": [
        "src/eventAssist.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/eventAssist.js",
      "size": 28656,
      "out": [
        "src/state.js",
        "src/flatCubeView.js",
        "src/scramble/wca/events.js",
        "src/eventAssistState.js",
        "src/eventAssistModel.js",
        "src/eventAssistGenerate.js",
        "src/eventAssistZip.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/eventAssistGenerate.js",
      "size": 5892,
      "out": [
        "src/scramble/wca/index.js",
        "src/scramble/wca/events.js",
        "src/eventAssistModel.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/eventAssistModel.js",
      "size": 16526,
      "out": [
        "src/scramble/wca/events.js",
        "src/scramble/wca/rules.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/eventAssistState.js",
      "size": 4774,
      "out": [
        "src/cubeThumb.js",
        "src/scramble/wca/events.js",
        "src/scramble/wca/puzzles/pyra/cubie.js",
        "src/scramble/wca/puzzles/skewb/cubie.js",
        "src/scramble/wca/puzzles/444/verify.js",
        "src/scramble/wca/puzzles/clock/clock.js",
        "src/scramble/wca/puzzles/sq1/sq1.js",
        "src/scramble/wca/puzzles/fto/fto.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/eventAssistZip.js",
      "size": 14344,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/fiveTraining.js",
      "size": 17238,
      "out": [
        "src/algInverse.js",
        "src/scramble/wca/puzzles/bigcube/random.js",
        "src/state.js",
        "src/stats.js",
        "src/storage.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/fiveTrainingUI.js",
      "size": 34344,
      "out": [
        "src/fiveTraining.js",
        "src/flatCubeView.js",
        "src/leaveGuard.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/flatCubeView.js",
      "size": 4250,
      "out": [
        "src/cubeThumb.js",
        "src/sq1FlatView.js",
        "src/skewbFlatView.js",
        "src/pyraFlatView.js",
        "src/minxFlatView.js",
        "src/ftoFlatView.js"
      ],
      "inDegree": 10
    },
    {
      "file": "src/fmc-entry.js",
      "size": 105,
      "out": [
        "src/fmcTraining.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/fmc/stages.js",
      "size": 13217,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/cubeThumb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/fmcTraining.js",
      "size": 18713,
      "out": [
        "src/cubeThumb.js",
        "src/twistyView.js",
        "src/fmc/stages.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/formula-entry.js",
      "size": 93,
      "out": [
        "src/formula.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/formula.js",
      "size": 78394,
      "out": [
        "src/formulaSets.js",
        "src/formulaFamilies.js",
        "src/algNotation.js",
        "src/cubeThumb.js",
        "src/sq1Thumb.js",
        "src/puzzleIcons.js",
        "src/algInverse.js",
        "src/twistyView.js",
        "src/ftoFlatView.js",
        "src/lsllLoader.js",
        "src/aufTraining.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/formulaFamilies.js",
      "size": 6105,
      "out": [],
      "inDegree": 3
    },
    {
      "file": "src/formulaSets.js",
      "size": 4927,
      "out": [],
      "inDegree": 4
    },
    {
      "file": "src/fourTraining.js",
      "size": 17645,
      "out": [
        "src/algInverse.js",
        "src/scramble/wca/puzzles/444/alphabet.js",
        "src/scramble/wca/puzzles/444/first-pool-data.js",
        "src/scramble/wca/puzzles/444/pool-format.js",
        "src/state.js",
        "src/stats.js",
        "src/storage.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/fourTrainingUI.js",
      "size": 33781,
      "out": [
        "src/fourTraining.js",
        "src/flatCubeView.js",
        "src/leaveGuard.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/ftoFlatView.js",
      "size": 13796,
      "out": [
        "src/cubeThumb.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/hardware/aes.js",
      "size": 6207,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/hardware/codec/bit-reader.js",
      "size": 1028,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/hardware/codec/crc.js",
      "size": 607,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/hardware/mac.js",
      "size": 4032,
      "out": [
        "src/storage.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/hardware/profiles.js",
      "size": 4285,
      "out": [
        "src/hardware/protocols/gan.js",
        "src/hardware/protocols/gan-timer.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/hardware/protocols/gan-timer.js",
      "size": 3730,
      "out": [
        "src/hardware/codec/crc.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/hardware/protocols/gan.js",
      "size": 20649,
      "out": [
        "src/hardware/aes.js",
        "src/hardware/codec/bit-reader.js",
        "src/hardware/mac.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/hardware/registry.js",
      "size": 1438,
      "out": [
        "src/hardware/protocols/gan.js",
        "src/hardware/protocols/gan-timer.js",
        "src/hardware/transport.js",
        "src/hardware/profiles.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/hardware/replay.js",
      "size": 4118,
      "out": [
        "src/hardware/mac.js",
        "src/hardware/profiles.js",
        "src/hardware/transport.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/hardware/session.js",
      "size": 14687,
      "out": [
        "src/hardware/transport.js",
        "src/hardware/registry.js",
        "src/hardware/mac.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/hardware/transport.js",
      "size": 8941,
      "out": [],
      "inDegree": 4
    },
    {
      "file": "src/hardware/ui.js",
      "size": 6626,
      "out": [
        "src/hardware/session.js",
        "src/hardware/transport.js",
        "src/hardware/mac.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/leaveGuard.js",
      "size": 3847,
      "out": [],
      "inDegree": 8
    },
    {
      "file": "src/loadGuard.js",
      "size": 1003,
      "out": [],
      "inDegree": 3
    },
    {
      "file": "src/lsllLoader.js",
      "size": 4581,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/main.js",
      "size": 116,
      "out": [],
      "inDegree": 0
    },
    {
      "file": "src/minxFlatView.js",
      "size": 15982,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/offlineNotice.js",
      "size": 3281,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/puzzleIcons.js",
      "size": 747,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/pyraFlatView.js",
      "size": 7892,
      "out": [
        "src/scramble/wca/puzzles/pyra/cubie.js",
        "src/cubeThumb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/rawExport.js",
      "size": 7795,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/recordBackup.js",
      "size": 5411,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/recordChart.js",
      "size": 4081,
      "out": [
        "src/stats.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/records.js",
      "size": 22790,
      "out": [
        "src/state.js",
        "src/storage.js",
        "src/stats.js",
        "src/recordChart.js",
        "src/recordBackup.js"
      ],
      "inDegree": 5
    },
    {
      "file": "src/roux-board-entry.js",
      "size": 96,
      "out": [
        "src/roux/board.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/roux-entry.js",
      "size": 13423,
      "out": [
        "src/roux/stages.js",
        "src/roux/algSets.js",
        "src/roux/slots.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/roux/algSets.js",
      "size": 10038,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/roux/moves.js",
        "src/roux/slotDefs.js",
        "src/roux/stages.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/roux/board.js",
      "size": 33687,
      "out": [
        "src/state.js",
        "src/timer.js",
        "src/records.js",
        "src/algInverse.js",
        "src/algNotation.js",
        "src/flatCubeView.js",
        "src/formula.js",
        "src/formulaFamilies.js",
        "src/twistyView.js",
        "src/formulaSets.js",
        "src/roux/slotDefs.js",
        "src/roux/slots.js",
        "src/tutorialModel.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/roux/moves.js",
      "size": 9281,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 5
    },
    {
      "file": "src/roux/slotDefs.js",
      "size": 2924,
      "out": [
        "src/roux/moves.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/roux/slots.js",
      "size": 15095,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/roux/moves.js",
        "src/roux/slotDefs.js",
        "src/roux/algSets.js",
        "src/roux/stages.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/roux/stages.js",
      "size": 7120,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/roux/moves.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/rouxCategories.js",
      "size": 2465,
      "out": [
        "src/roux/moves.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/scramble.js",
      "size": 9886,
      "out": [
        "src/state.js",
        "src/scramble/wca/index.js",
        "src/scramble/wca/legacy.js",
        "src/flatCubeView.js",
        "src/offlineNotice.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/client.js",
      "size": 10871,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/events.js",
        "src/scramble/wca/legacy.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/events.js",
      "size": 10352,
      "out": [],
      "inDegree": 9
    },
    {
      "file": "src/scramble/wca/index.js",
      "size": 1336,
      "out": [
        "src/scramble/wca/events.js",
        "src/scramble/wca/notation.js",
        "src/scramble/wca/rules.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/legacy.js",
        "src/scramble/wca/client.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/scramble/wca/legacy.js",
      "size": 1601,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/loadGuard.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/scramble/wca/notation.js",
      "size": 7074,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/protocol.js",
      "size": 2595,
      "out": [],
      "inDegree": 15
    },
    {
      "file": "src/scramble/wca/providers.js",
      "size": 1147,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/222/cubie.js",
      "size": 11629,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/scramble/wca/puzzles/222/provider.js",
      "size": 3725,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/222/cubie.js",
        "src/scramble/wca/puzzles/222/tables.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/222/tables.js",
      "size": 10932,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js",
        "src/scramble/wca/puzzles/222/cubie.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/333/analyze.js",
      "size": 4769,
      "out": [
        "src/scramble/wca/puzzles/333/tables.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/scramble/wca/puzzles/333/cubie.js",
      "size": 11391,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 32
    },
    {
      "file": "src/scramble/wca/puzzles/333/provider.js",
      "size": 5003,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/scramble/wca/puzzles/333/tables.js",
        "src/scramble/wca/puzzles/333/search.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/333/search.js",
      "size": 7798,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/scramble/wca/puzzles/333/tables.js",
      "size": 9119,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 5
    },
    {
      "file": "src/scramble/wca/puzzles/444/alphabet.js",
      "size": 819,
      "out": [],
      "inDegree": 3
    },
    {
      "file": "src/scramble/wca/puzzles/444/first-pool-data.js",
      "size": 12566,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/444/first-pool.js",
      "size": 1854,
      "out": [
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/444/alphabet.js",
        "src/scramble/wca/puzzles/444/first-pool-data.js",
        "src/scramble/wca/puzzles/444/pool-format.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/444/pool-format.js",
      "size": 4642,
      "out": [],
      "inDegree": 3
    },
    {
      "file": "src/scramble/wca/puzzles/444/pool.js",
      "size": 21004,
      "out": [
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/444/alphabet.js",
        "src/scramble/wca/puzzles/444/pool-format.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/444/provider.js",
      "size": 6706,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/puzzles/444/pool.js",
        "src/scramble/wca/puzzles/444/first-pool.js",
        "src/scramble/wca/puzzles/444/three-phase-client.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/444/three-phase-client.js",
      "size": 5283,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/444/three-phase-solver.js",
      "size": 3394,
      "out": [],
      "inDegree": 0
    },
    {
      "file": "src/scramble/wca/puzzles/444/three-phase-worker.js",
      "size": 2764,
      "out": [],
      "inDegree": 0
    },
    {
      "file": "src/scramble/wca/puzzles/444/verify.js",
      "size": 17605,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/555/provider.js",
      "size": 230,
      "out": [
        "src/scramble/wca/puzzles/bigcube/provider.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/666/provider.js",
      "size": 228,
      "out": [
        "src/scramble/wca/puzzles/bigcube/provider.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/777/provider.js",
      "size": 233,
      "out": [
        "src/scramble/wca/puzzles/bigcube/provider.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/bigcube/provider.js",
      "size": 1737,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/bigcube/random.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/scramble/wca/puzzles/bigcube/random.js",
      "size": 2114,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/clock/clock.js",
      "size": 11788,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/clock/provider.js",
      "size": 2538,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/clock/clock.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/fto/fto.js",
      "size": 8572,
      "out": [
        "src/scramble/wca/puzzles/fto/solver.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/puzzles/fto/mathlib.js",
      "size": 12614,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/fto/provider.js",
      "size": 3576,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/fto/fto.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/fto/solver.js",
      "size": 27945,
      "out": [
        "src/scramble/wca/puzzles/fto/mathlib.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/index.js",
      "size": 5699,
      "out": [
        "src/scramble/wca/providers.js",
        "src/scramble/wca/puzzles/333/provider.js",
        "src/scramble/wca/puzzles/222/provider.js",
        "src/scramble/wca/puzzles/444/provider.js",
        "src/scramble/wca/puzzles/pyra/provider.js",
        "src/scramble/wca/puzzles/skewb/provider.js",
        "src/scramble/wca/puzzles/clock/provider.js",
        "src/scramble/wca/puzzles/sq1/provider.js",
        "src/scramble/wca/puzzles/555/provider.js",
        "src/scramble/wca/puzzles/666/provider.js",
        "src/scramble/wca/puzzles/777/provider.js",
        "src/scramble/wca/puzzles/minx/provider.js",
        "src/scramble/wca/puzzles/fto/provider.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/lib/perm.js",
      "size": 1417,
      "out": [],
      "inDegree": 9
    },
    {
      "file": "src/scramble/wca/puzzles/minx/provider.js",
      "size": 1523,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/minx/random.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/minx/random.js",
      "size": 1116,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/pyra/cubie.js",
      "size": 9850,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/scramble/wca/puzzles/pyra/provider.js",
      "size": 3825,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/pyra/cubie.js",
        "src/scramble/wca/puzzles/pyra/tables.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/pyra/tables.js",
      "size": 3916,
      "out": [
        "src/scramble/wca/puzzles/pyra/cubie.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/scaffold.js",
      "size": 829,
      "out": [
        "src/scramble/wca/protocol.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/scramble/wca/puzzles/skewb/cubie.js",
      "size": 11683,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/scramble/wca/puzzles/skewb/provider.js",
      "size": 3759,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/skewb/cubie.js",
        "src/scramble/wca/puzzles/skewb/tables.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/skewb/tables.js",
      "size": 3807,
      "out": [
        "src/scramble/wca/puzzles/skewb/cubie.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/sq1/provider.js",
      "size": 3776,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/rng.js",
        "src/scramble/wca/puzzles/sq1/sq1.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/scramble/wca/puzzles/sq1/sq1.js",
      "size": 22735,
      "out": [
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/scramble/wca/rng.js",
      "size": 2648,
      "out": [],
      "inDegree": 12
    },
    {
      "file": "src/scramble/wca/rules.js",
      "size": 3679,
      "out": [
        "src/scramble/wca/events.js",
        "src/scramble/wca/notation.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/scramble/wca/worker.js",
      "size": 10294,
      "out": [
        "src/scramble/wca/protocol.js",
        "src/scramble/wca/events.js",
        "src/scramble/wca/providers.js",
        "src/scramble/wca/rules.js",
        "src/scramble/wca/puzzles/index.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/sixStickerTraining.js",
      "size": 12657,
      "out": [
        "src/cubeThumb.js",
        "src/algInverse.js",
        "src/algNotation.js",
        "src/state.js",
        "src/leaveGuard.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/skewbFlatView.js",
      "size": 8588,
      "out": [
        "src/scramble/wca/puzzles/skewb/cubie.js",
        "src/cubeThumb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/bidirectional.js",
      "size": 9974,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/moveset.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/capacity.js",
      "size": 1923,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/solver/cases.js",
      "size": 2377,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/solver/complete.js",
      "size": 7536,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/scramble/wca/puzzles/333/search.js",
        "src/scramble/wca/puzzles/333/tables.js",
        "src/solver/cases.js",
        "src/solver/optimal/lowerBound.js",
        "src/solver/optimal/search.js",
        "src/solver/moveset.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/dr.js",
      "size": 5138,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/scramble/wca/puzzles/333/search.js",
        "src/scramble/wca/puzzles/333/tables.js",
        "src/solver/cases.js",
        "src/solver/moveset.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/filter.js",
      "size": 1921,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/solver/index.js",
      "size": 14321,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/cases.js",
        "src/solver/bidirectional.js",
        "src/solver/capacity.js",
        "src/solver/moveset.js",
        "src/solver/llcases.js",
        "src/solver/complete.js",
        "src/solver/dr.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/llcases.js",
      "size": 5871,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/moveset.js",
      "size": 2209,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 5
    },
    {
      "file": "src/solver/optimal/cornerPermutationOrientationPdb.js",
      "size": 3888,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/optimal/cornerPermutationPdb.js",
      "size": 1838,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/cornerThreePositionEoPdb.js",
      "size": 6125,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/jointPdb.js",
      "size": 3112,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/optimal/jointPdbShards.js",
      "size": 2523,
      "out": [
        "src/solver/optimal/jointPdb.js",
        "src/solver/optimal/shardedTable.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/layeredBound.js",
      "size": 3179,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/lowerBound.js",
      "size": 2727,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/optimal/cornerPermutationPdb.js",
        "src/solver/optimal/sixEdgePermutationPdb.js",
        "src/solver/optimal/cornerThreePositionEoPdb.js",
        "src/solver/optimal/cornerPermutationOrientationPdb.js",
        "src/solver/optimal/sixEdgePermutationOrientationPdb.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/solver/optimal/nativeH48Parallel.js",
      "size": 20028,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/optimal/nativeH48Pdb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/nativeH48ParallelWorker.js",
      "size": 3729,
      "out": [],
      "inDegree": 0
    },
    {
      "file": "src/solver/optimal/nativeH48Pdb.js",
      "size": 21696,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/solver/optimal/nativeH48Search.js",
      "size": 16541,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/optimal/nativeH48Pdb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/referencePdbData.js",
      "size": 4610,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/solver/optimal/referencePdbShards.js",
      "size": 3711,
      "out": [
        "src/solver/optimal/shardedTable.js",
        "src/solver/optimal/referencePdbData.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/search.js",
      "size": 13342,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/optimal/lowerBound.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/optimal/searchBudget.js",
      "size": 3744,
      "out": [],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/shardedTable.js",
      "size": 23735,
      "out": [],
      "inDegree": 4
    },
    {
      "file": "src/solver/optimal/sixEdgePermutationOrientationPdb.js",
      "size": 8084,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/optimal/sixEdgePermutationPdb.js",
      "size": 5132,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/symmetryCornerPdb.js",
      "size": 11100,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/optimal/symmetryCornerShards.js",
      "size": 8112,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/optimal/symmetryCornerPdb.js",
        "src/solver/optimal/shardedTable.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/upperBound.js",
      "size": 9084,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/scramble/wca/puzzles/333/search.js",
        "src/solver/moveset.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/optimal/worker.js",
      "size": 34087,
      "out": [
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/scramble/wca/puzzles/333/tables.js",
        "src/solver/optimal/cornerPermutationOrientationPdb.js",
        "src/solver/optimal/jointPdb.js",
        "src/solver/optimal/jointPdbShards.js",
        "src/solver/optimal/layeredBound.js",
        "src/solver/optimal/lowerBound.js",
        "src/solver/optimal/nativeH48Pdb.js",
        "src/solver/optimal/nativeH48Parallel.js",
        "src/solver/optimal/nativeH48Search.js",
        "src/solver/optimal/referencePdbData.js",
        "src/solver/optimal/referencePdbShards.js",
        "src/solver/optimal/shardedTable.js",
        "src/solver/optimal/search.js",
        "src/solver/optimal/searchBudget.js",
        "src/solver/optimal/sixEdgePermutationOrientationPdb.js",
        "src/solver/optimal/symmetryCornerPdb.js",
        "src/solver/optimal/symmetryCornerShards.js",
        "src/solver/optimal/upperBound.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/solver/selftest.js",
      "size": 10496,
      "out": [
        "src/solver/index.js",
        "src/solver/filter.js",
        "src/solver/cases.js",
        "src/solver/capacity.js",
        "src/solver/llcases.js",
        "src/scramble/wca/puzzles/333/cubie.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/threeByThreeUI.js",
      "size": 39497,
      "out": [
        "src/scramble/wca/puzzles/333/provider.js",
        "src/scramble/wca/puzzles/333/cubie.js",
        "src/solver/index.js",
        "src/solver/filter.js",
        "src/solver/selftest.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/solver/twoByTwo.js",
      "size": 16526,
      "out": [
        "src/scramble/wca/puzzles/222/cubie.js",
        "src/scramble/wca/puzzles/222/tables.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/solver/twoByTwoMethods.js",
      "size": 25674,
      "out": [
        "src/scramble/wca/puzzles/222/cubie.js",
        "src/solver/twoByTwo.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/solver/twoByTwoUI.js",
      "size": 12762,
      "out": [
        "src/scramble/wca/puzzles/222/provider.js",
        "src/solver/twoByTwo.js",
        "src/solver/twoByTwoMethods.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/sq1FlatView.js",
      "size": 6129,
      "out": [
        "src/algNotation.js",
        "src/sq1Thumb.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/sq1Thumb.js",
      "size": 21379,
      "out": [],
      "inDegree": 2
    },
    {
      "file": "src/state.js",
      "size": 4500,
      "out": [],
      "inDegree": 17
    },
    {
      "file": "src/stats.js",
      "size": 18329,
      "out": [],
      "inDegree": 8
    },
    {
      "file": "src/storage.js",
      "size": 22318,
      "out": [],
      "inDegree": 11
    },
    {
      "file": "src/theme.js",
      "size": 3095,
      "out": [],
      "inDegree": 0
    },
    {
      "file": "src/timer-entry.js",
      "size": 11085,
      "out": [
        "src/state.js",
        "src/ui.js",
        "src/timer.js",
        "src/records.js",
        "src/scramble.js",
        "src/flatCubeView.js",
        "src/timerPrefs.js",
        "src/backup.js",
        "src/rawExport.js",
        "src/storage.js",
        "src/hardware/ui.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/timer.js",
      "size": 13919,
      "out": [
        "src/state.js",
        "src/records.js",
        "src/stats.js",
        "src/timerPrefs.js"
      ],
      "inDegree": 3
    },
    {
      "file": "src/timerPrefs.js",
      "size": 934,
      "out": [
        "src/storage.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/training-entry.js",
      "size": 2315,
      "out": [
        "src/rouxCategories.js",
        "src/timer.js",
        "src/records.js",
        "src/training.js",
        "src/sixStickerTraining.js",
        "src/cornerRecognitionTraining.js",
        "src/dualZbllTraining.js",
        "src/aufTrainingUI.js",
        "src/fourTrainingUI.js",
        "src/fiveTrainingUI.js",
        "src/flatCubeView.js",
        "src/state.js",
        "src/timerPrefs.js",
        "src/leaveGuard.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/training.js",
      "size": 12627,
      "out": [
        "src/state.js",
        "src/formulaSets.js",
        "src/algNotation.js",
        "src/records.js",
        "src/lsllLoader.js",
        "src/flatCubeView.js",
        "src/algInverse.js",
        "src/leaveGuard.js",
        "src/aufTraining.js",
        "src/tutorialModel.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/tutorial-entry.js",
      "size": 16627,
      "out": [
        "src/algNotation.js",
        "src/storage.js",
        "src/tutorialDemo.js",
        "src/tutorialModel.js",
        "src/rouxCategories.js"
      ],
      "inDegree": 0
    },
    {
      "file": "src/tutorialDemo.js",
      "size": 10450,
      "out": [
        "src/algNotation.js",
        "src/flatCubeView.js",
        "src/twistyView.js",
        "src/tutorialModel.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/tutorialModel.js",
      "size": 10672,
      "out": [
        "src/algInverse.js",
        "src/formulaSets.js"
      ],
      "inDegree": 4
    },
    {
      "file": "src/twistyView.js",
      "size": 5399,
      "out": [
        "src/loadGuard.js",
        "src/cubeThumb.js",
        "src/ftoFlatView.js",
        "src/offlineNotice.js"
      ],
      "inDegree": 7
    },
    {
      "file": "src/ui.js",
      "size": 4683,
      "out": [
        "src/state.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/zbll/actions.js",
      "size": 8920,
      "out": [
        "src/zbll/code.js"
      ],
      "inDegree": 1
    },
    {
      "file": "src/zbll/code.js",
      "size": 17063,
      "out": [
        "src/cubeThumb.js",
        "src/algInverse.js",
        "src/scramble/wca/puzzles/lib/perm.js"
      ],
      "inDegree": 2
    },
    {
      "file": "src/zbll/main.js",
      "size": 31971,
      "out": [
        "src/cubeThumb.js",
        "src/scramble/wca/puzzles/lib/perm.js",
        "src/zbll/code.js",
        "src/zbll/actions.js"
      ],
      "inDegree": 0
    }
  ],
  "topDepended": [
    [
      "src/scramble/wca/puzzles/333/cubie.js",
      32
    ],
    [
      "src/state.js",
      17
    ],
    [
      "src/cubeThumb.js",
      15
    ],
    [
      "src/scramble/wca/protocol.js",
      15
    ],
    [
      "src/scramble/wca/rng.js",
      12
    ],
    [
      "src/algInverse.js",
      11
    ],
    [
      "src/storage.js",
      11
    ],
    [
      "src/flatCubeView.js",
      10
    ],
    [
      "src/scramble/wca/events.js",
      9
    ],
    [
      "src/scramble/wca/puzzles/lib/perm.js",
      9
    ],
    [
      "src/leaveGuard.js",
      8
    ],
    [
      "src/stats.js",
      8
    ]
  ]
};
