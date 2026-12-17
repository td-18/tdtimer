// 模拟比赛打乱：走赛事辅助「近官方」三阶 Ao5 生成（与 eventAssistGenerate 同一套）。
// 不改计时主路径 scramble.js；正式 WCA 比赛仍只能用官网 TNoodle JAR。
import { getScrambleService } from "./scramble/wca/index.js";
import { generateNearOfficialPack } from "./eventAssistGenerate.js";
import { NEAR_OFFICIAL_DISCLAIMER } from "./eventAssistModel.js";

const EVENT_ID = "333";
const COUNT = 5;

export function preloadCompetitionScrambler() {
    return getScrambleService()
        .init(EVENT_ID, { timeoutMs: 30000 })
        .then(() => true)
        .catch((error) => {
            console.log("模拟比赛：三阶打乱引擎预热失败", error);
            return false;
        });
}

export async function generateCompetitionScrambles(onProgress) {
    const pack = await generateNearOfficialPack({
        competitionName: "TDtimer 模拟比赛",
        eventId: EVENT_ID,
        format: "a",
        groupCount: 1,
        extraCount: 0,
        timeoutMs: 60000,
        onProgress,
    });

    const scrambles = pack.interchange?.wcif?.events?.[0]?.rounds?.[0]?.scrambleSets?.[0]?.scrambles;
    if (!Array.isArray(scrambles) || scrambles.length !== COUNT) {
        throw new Error("近官方三阶 Ao5 打乱数量不足");
    }

    return {
        scrambles: scrambles.map(String),
        fallback: false,
        nearOfficial: true,
        disclaimer: pack.disclaimer || NEAR_OFFICIAL_DISCLAIMER,
        interchange: pack.interchange,
    };
}
