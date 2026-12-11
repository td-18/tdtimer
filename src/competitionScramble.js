// 模拟比赛打乱：一次生成 5 条三阶 WCA 随机状态打乱。
// 正常走本地 worker；本地失败才回退 cubing.js，不使用非 WCA 的短打乱兜底。
import { settleWithin } from "./loadGuard.js";
import { getScrambleService } from "./scramble/wca/index.js";

const EVENT_ID = "333";
const COUNT = 5;
let cubingScramblePromise = null;

export function preloadCompetitionScrambler() {
    return getScrambleService()
        .init(EVENT_ID, { timeoutMs: 30000 })
        .then(() => true)
        .catch((error) => {
            console.log("模拟比赛：三阶打乱引擎预热失败", error);
            return false;
        });
}

function loadCubingScramble() {
    if (!cubingScramblePromise) {
        cubingScramblePromise = settleWithin(
            import("https://cdn.cubing.net/v0/js/cubing/scramble"),
            5000,
            "cubing.js 打乱器"
        )
            .then((module) => {
                if (!module.randomScrambleForEvent) {
                    throw new Error("cubing.js 未导出 randomScrambleForEvent");
                }
                return module.randomScrambleForEvent;
            })
            .catch((error) => {
                cubingScramblePromise = null;
                throw error;
            });
    }
    return cubingScramblePromise;
}

async function generateWithCubing(onProgress) {
    const randomScrambleForEvent = await loadCubingScramble();
    const scrambles = [];
    const seen = new Set();
    for (let attempt = 0; attempt < COUNT * 8 && scrambles.length < COUNT; attempt += 1) {
        const scramble = (await randomScrambleForEvent(EVENT_ID)).toString();
        if (seen.has(scramble)) continue;
        seen.add(scramble);
        scrambles.push(scramble);
        if (onProgress) onProgress({ phase: "legacy", current: scrambles.length, total: COUNT });
    }
    if (scrambles.length !== COUNT) {
        throw new Error("无法生成 5 条不重复的三阶打乱");
    }
    return scrambles;
}

export async function generateCompetitionScrambles(onProgress) {
    try {
        const result = await getScrambleService().generate(EVENT_ID, {
            timeoutMs: 30000,
            count: COUNT,
            maxTotal: 21,
            timeLimitMs: 1200,
            onProgress,
        });
        if (Array.isArray(result.scrambles) && result.scrambles.length === COUNT) {
            return { scrambles: result.scrambles, fallback: false };
        }
        throw new Error("本地三阶打乱数量不足");
    } catch (error) {
        console.log("模拟比赛：本地三阶打乱失败，回退 cubing.js", error);
    }

    const scrambles = await generateWithCubing(onProgress);
    return { scrambles, fallback: true };
}
