// 教程板块课程内容：四条学习路线的理论、示例公式与对应训练入口。
// 公式本身不在这里重复：LBL 引用 data/lbl.js，2-Look 引用 data/cfop-2look.js，
// CFOP / 桥式 / 高阶异形引用现有 FormulaDB 分类；本文件只维护课程结构与讲解。
export const TUTORIAL_LESSONS = {
    version: 1,
    tracks: [
        {
            id: "lbl",
            name: "层先",
            tagline: "社区通用七步入门",
            intro: "先把魔方分成一层一层来还原：底层十字、底层角块、中层棱块，再处理顶层。公式少、目标明确，适合第一次完整还原。",
            lessons: [
                {
                    id: "lbl-cross",
                    title: "底十字",
                    brief: "在底面拼出一个四棱都正确归位的十字。",
                    goal: "底面中心与四个底棱连成十字，且每个底棱的侧面颜色与相邻侧面中心一致。",
                    points: [
                        "先找黄色中心朝上，把白色十字放在心算里的‘底面’。",
                        "十字的四个棱块不仅要到底面，还要和四个侧面中心颜色对齐。",
                        "底棱先看目标位置，再决定直接转下去还是先让开再转。",
                    ],
                    steps: [
                        "在顶层找到带白色的棱块，把它转到与侧面中心同色。",
                        "把该侧面转到正对自己，直接转 180° 把棱块送到底面。",
                        "四个底棱都到底面后，整体检查侧面颜色是否一一对齐。",
                    ],
                    mistakes: [
                        "只对齐白色面、不对齐侧面中心颜色。",
                        "为了接一个底棱把已经排好的底棱又转乱了。",
                    ],
                    formulas: [{ name: "底棱插入示例", alg: "F2" }],
                    training: [],
                },
                {
                    id: "lbl-corners",
                    title: "底层角块",
                    brief: "把四个白色角块送进底层对应位置。",
                    goal: "底层一面完整，且底层四条侧边颜色都对齐。",
                    points: [
                        "把要还原的角块转到目标槽位正上方，让白色贴纸朝右或朝前。",
                        "白色朝右时反复做右手公式，直到角块落位。",
                        "白色朝前时改用左手公式，减少多余的整体转动。",
                    ],
                    steps: [
                        "在顶层找一个带白色的角块，转到它目标槽位的上方。",
                        "观察白色贴纸朝向：朝右做右手公式，朝前做左手公式。",
                        "每做一遍就检查角块是否已经进入底层；必要时先转 U 让开。",
                    ],
                    mistakes: [
                        "角块放错槽位还继续做公式。",
                        "白色朝上时没有先调整朝向，直接套公式导致来回循环。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "底角" }],
                    training: [{ label: "训练：底层角块", puzzle: "3x3", group: "层先", cat: "底角" }],
                },
                {
                    id: "lbl-middle",
                    title: "中层棱块",
                    brief: "把不含黄色的四个中层棱块送入左右槽位。",
                    goal: "底层与中层全部完成，只剩顶层需要处理。",
                    points: [
                        "在顶层找不含黄色的棱块，它一定能去中层某个槽。",
                        "侧面颜色对齐目标中心后，看顶面颜色决定往右还是往左入槽。",
                        "顶层没有可用的中层棱时，先用公式把槽里的错棱换出来。",
                    ],
                    steps: [
                        "找不含黄色的顶层棱块，转顶层让它侧面颜色和中心对齐。",
                        "顶面颜色朝向右侧时做右棱入槽，朝向左侧时做左棱入槽。",
                        "四个中层棱都入槽后，底层和中层保持不动。",
                    ],
                    mistakes: [
                        "顶面颜色和中心颜色看反，结果把棱块送到另一侧。",
                        "槽位里卡着错误棱块时不知道先把它换出来。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "中层棱" }],
                    training: [{ label: "训练：中层棱块", puzzle: "3x3", group: "层先", cat: "中层棱" }],
                },
                {
                    id: "lbl-top-cross",
                    title: "顶面十字",
                    brief: "让顶层四个棱块都翻成顶面颜色。",
                    goal: "顶面四个棱块朝向正确，形成顶面十字；不要求棱块位置正确。",
                    points: [
                        "只看顶面棱块的黄色分布：点、折角、一字、十字。",
                        "折角用折角公式，一字用一字公式；点可以先做一遍变成折角或一字。",
                        "每做一遍公式前，先把图案转到公式要求的方向。",
                    ],
                    steps: [
                        "观察顶面棱块的黄色图案。",
                        "点形任选一个方向做一遍，转成折角或一字。",
                        "按折角 / 一字的方向做对应公式，直到形成顶面十字。",
                    ],
                    mistakes: [
                        "图案方向没转对就套公式，顶面又变回点形。",
                        "把顶面角块也一起看进去，误判当前阶段。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "顶面十字" }],
                    training: [{ label: "训练：顶面十字", puzzle: "3x3", group: "层先", cat: "顶面十字" }],
                },
                {
                    id: "lbl-top-corners-orient",
                    title: "顶面角朝向",
                    brief: "把顶面四个角块的顶面颜色翻上来。",
                    goal: "顶面九格同色，角块与棱块的位置暂不要求正确。",
                    points: [
                        "先找顶面已经是完整小鱼的图案。",
                        "小鱼图案按方向用小鱼公式，反小鱼用反小鱼公式。",
                        "其他角朝向图案都可以通过一两次小鱼公式转成顶面同色。",
                    ],
                    steps: [
                        "观察顶面黄色角块分布，辨认小鱼或反小鱼。",
                        "把鱼头转到指定方向，执行对应公式。",
                        "重复直到顶面九格全部同色。",
                    ],
                    mistakes: [
                        "鱼头方向没摆正就做公式。",
                        "把顶面同色误当成整层已经归位。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "顶面角朝向" }],
                    training: [{ label: "训练：顶面角朝向", puzzle: "3x3", group: "层先", cat: "顶面角朝向" }],
                },
                {
                    id: "lbl-corner-perm",
                    title: "顶角归位",
                    brief: "让顶层四个角块回到各自正确位置。",
                    goal: "四个顶角的颜色都与相邻侧面中心对应，位置全部正确。",
                    points: [
                        "先找一对已经位置正确的角块，把这对角块放在同一侧面。",
                        "把已对齐的侧面朝后，按顺时针 / 逆时针三循环公式调整另外三个角。",
                        "如果四个角都不对，先任选一侧做一次，通常会出现一对已对齐的角。",
                    ],
                    steps: [
                        "检查顶层四个角块的位置，找出一对已对齐的角块。",
                        "把已对齐的一侧放在后面，面对需要循环的方向选择公式。",
                        "做完后检查四个角是否都落到正确槽位。",
                    ],
                    mistakes: [
                        "只看顶面颜色，忽略侧面颜色是否对齐中心。",
                        "已对齐的一侧没有放到后面就套公式。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "顶角归位" }],
                    training: [{ label: "训练：顶角归位", puzzle: "3x3", group: "层先", cat: "顶角归位" }],
                },
                {
                    id: "lbl-edge-perm",
                    title: "顶棱归位",
                    brief: "把顶层四个棱块送回最后的位置，完成还原。",
                    goal: "顶层所有块位置正确，魔方完全复原。",
                    points: [
                        "此时只差顶层棱块位置，角块和顶面颜色都不应再动。",
                        "找一个已经位置正确的棱块，把它放在后面。",
                        "按剩余三个棱的循环方向选择顺时针或逆时针公式。",
                    ],
                    steps: [
                        "观察顶层四个棱块，找一个已经在正确位置的棱。",
                        "把正确棱放在后面，判断需要顺时针还是逆时针三循环。",
                        "执行对应公式；若四个棱都不对，先做一次再观察。",
                    ],
                    mistakes: [
                        "正确棱没有放在后面，循环方向判断反了。",
                        "公式中途整体转体，导致方向错乱。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "顶棱归位" }],
                    training: [{ label: "训练：顶棱归位", puzzle: "3x3", group: "层先", cat: "顶棱归位" }],
                },
            ],
        },
        {
            id: "cfop",
            name: "CFOP",
            tagline: "主流速拧四步法",
            intro: "Cross → F2L → OLL → PLL。先把前两层成对还原，再用两条公式处理顶层；入门可先用两步 OLL / PLL 降低记忆量。",
            lessons: [
                {
                    id: "cfop-cross",
                    title: "Cross 底十字",
                    brief: "CFOP 的第一步，目标是底面四棱正确归位。",
                    goal: "在 15 秒观察内规划好底十字路线，减少换手与停顿。",
                    points: [
                        "十字不是只把四个底棱转到底面，而是同时对齐侧面中心。",
                        "练习时先追求规划完整路线，再逐步追求步数和手速。",
                        "底十字的常见技巧是先把棱块放到方便的位置，再一记转下去。",
                    ],
                    steps: [
                        "观察四个底棱的当前位置和朝向。",
                        "决定先做哪一条棱、后做哪一条，避免互相挡路。",
                        "总步数控制在 8 步以内，并尽量不整体转体。",
                    ],
                    mistakes: [
                        "边转边找棱块，导致后面几步把前面做好的棱又转乱。",
                        "只追求做完，不记录每条棱的路线，练习收益低。",
                    ],
                    formulas: [{ name: "底棱插入示例", alg: "F2" }],
                    training: [],
                },
                {
                    id: "cfop-f2l",
                    title: "F2L 基础",
                    brief: "把角块和对应棱块成对送入槽位，一次完成两层。",
                    goal: "理解角棱配对与入槽的基本思路，掌握 41 个基础 case 的常见形态。",
                    points: [
                        "先找目标角块和棱块，把它们在顶层拼成一对，再一起送入槽位。",
                        "基础 case 多为三步或四步公式；先看清角棱相对位置再选公式。",
                        "训练时关注‘识别 case → 选公式 → 执行’的连贯性。",
                    ],
                    steps: [
                        "确定当前要处理的槽位，找到该槽的角块与棱块。",
                        "观察角棱在顶层的相对位置和朝向，对应到基础 case。",
                        "执行公式把角棱对插入槽位，保持其他已还原块不动。",
                    ],
                    mistakes: [
                        "只看角块或只看棱块，忽略两者的相对位置。",
                        "公式会做但认不出 case，实战中停顿过久。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "F2L", names: ["A+", "A-", "B+", "B-"] }],
                    training: [{ label: "训练：F2L 41 式", puzzle: "3x3", group: "CFOP", cat: "F2L" }],
                },
                {
                    id: "cfop-f2l-adv",
                    title: "F2L 进阶：非标与伪槽",
                    brief: "处理角棱没有同时出现在顶层、或槽位被占用的进阶情况。",
                    goal: "遇到非标与伪槽时能先把块抽出来或转成标准 case。",
                    points: [
                        "非标指角棱不在标准顶层位置，需要先调整或抽出。",
                        "伪槽指目标槽位里已有其他块，需要先把它换出来。",
                        "进阶 F2L 的核心是少做无用功，而不是死记更多公式。",
                    ],
                    steps: [
                        "判断当前情况属于标准、非标还是伪槽。",
                        "非标先调整顶层或转体，把角棱带到可处理位置。",
                        "伪槽先把槽内错块换出，再按标准 case 插入。",
                    ],
                    mistakes: [
                        "把非标硬套标准公式，结果破坏已还原块。",
                        "忘记观察槽位占用情况，做到一半才发现槽是满的。",
                    ],
                    formulaRefs: [
                        { puzzle: "3x3", cat: "非标", limit: 4 },
                        { puzzle: "3x3", cat: "伪槽", limit: 4 },
                    ],
                    training: [
                        { label: "训练：非标 F2L", puzzle: "3x3", group: "CFOP", cat: "非标" },
                        { label: "训练：伪槽 F2L", puzzle: "3x3", group: "CFOP", cat: "伪槽" },
                    ],
                },
                {
                    id: "cfop-2look-oll",
                    title: "2-Look OLL 入门",
                    brief: "用两步完成顶层朝向：先十字，再角块朝向。",
                    goal: "不背 57 条 OLL 也能先稳定处理顶层朝向。",
                    points: [
                        "第一步只看棱块朝向，用两条公式把顶面十字做出来。",
                        "第二步只看角块朝向，用七条角朝向公式把顶面补齐。",
                        "2-Look 的公式和完整 OLL 有重叠，后续升级不需要推倒重来。",
                    ],
                    steps: [
                        "观察顶面棱块图案，先用顶面十字的两条公式之一。",
                        "十字完成后观察顶面角块朝向，选择对应的角朝向公式。",
                        "两层保持不动，只调整顶层。",
                    ],
                    mistakes: [
                        "棱块和角块朝向混在一起看，选错公式。",
                        "顶面十字做完后没有重新观察角朝向。",
                    ],
                    formulaRefs: [
                        { puzzle: "3x3", cat: "2-Look OLL" },
                        { puzzle: "3x3", cat: "2-Look OLL 角" },
                    ],
                    training: [
                        { label: "训练：顶面十字（2 式）", puzzle: "3x3", group: "CFOP 入门", cat: "2-Look OLL" },
                        { label: "训练：顶面角朝向（7 式）", puzzle: "3x3", group: "CFOP 入门", cat: "2-Look OLL 角" },
                    ],
                },
                {
                    id: "cfop-oll",
                    title: "OLL 完整 57 式",
                    brief: "一步完成顶层朝向，把 2-Look 的两步压缩成一步。",
                    goal: "看到顶面图案就能直接选出对应 OLL，减少一次停顿。",
                    points: [
                        "按图案形状分组记忆：十字、点、折角、一字等家族更容易成组掌握。",
                        "先熟悉出现频率高的 OLL，再补低频图案。",
                        "每条公式要同时关注起始朝向与 U 转调整。",
                    ],
                    steps: [
                        "观察顶面黄色图案，忽略角块位置。",
                        "把图案转到公式对应的朝向，执行 OLL。",
                        "做完后顶面同色，进入 PLL。",
                    ],
                    mistakes: [
                        "图案朝向不对就套公式，结果顶层没有同色。",
                        "只看顶面不看侧面黄色条纹，误判 OLL 编号。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "OLL", names: ["OLL 27", "OLL 26", "OLL 21", "OLL 22"] }],
                    training: [{ label: "训练：OLL 57 式", puzzle: "3x3", group: "CFOP", cat: "OLL" }],
                },
                {
                    id: "cfop-2look-pll",
                    title: "2-Look PLL 入门",
                    brief: "用两步完成顶层归位：先角块位置，再棱块位置。",
                    goal: "用 6 条左右的公式处理顶层角块与棱块的排列。",
                    points: [
                        "先看角块位置：是否已有对齐的一对角，或需要相邻 / 对角交换。",
                        "角块位置正确后，再看棱块是 Ua、Ub、H 还是 Z 等情况。",
                        "两步 PLL 是完整 PLL 的子集，进阶时可以逐步替换。",
                    ],
                    steps: [
                        "观察顶层侧面，判断角块是否需要交换。",
                        "先做角块归位公式，把角块位置处理正确。",
                        "再观察棱块排列，用对应棱块公式完成顶层。",
                    ],
                    mistakes: [
                        "角块还没归位就急着处理棱块。",
                        "没有先调整顶层方向，导致公式作用在错误位置。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "2-Look PLL" }],
                    training: [
                        { label: "训练：2-Look PLL", puzzle: "3x3", group: "CFOP 入门", cat: "2-Look PLL" },
                    ],
                },
                {
                    id: "cfop-pll",
                    title: "PLL 完整 21 式",
                    brief: "一步完成顶层归位，是 CFOP 的最后一步。",
                    goal: "辨认顶层侧面图案，直接选出一条 PLL 复原。",
                    points: [
                        "PLL 只看顶层侧面颜色图案：角块与棱块的位置关系决定 case。",
                        "先掌握高频的 T、Y、Ua、Ub、Jb 等，再补其余。",
                        "很多 PLL 可以通过换手方向和预判 AUF 提速。",
                    ],
                    steps: [
                        "观察顶层四个侧面的颜色分布，找相同颜色的角块对。",
                        "把图案转到公式对应方向，执行 PLL。",
                        "最后按需要补一个 U 转对齐侧面。",
                    ],
                    mistakes: [
                        "侧面图案方向没摆对，做到一半发现不对。",
                        "把角块图案和棱块图案混在一起判断。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "PLL", names: ["T", "Y", "Ua", "Ub"] }],
                    training: [{ label: "训练：PLL 21 式", puzzle: "3x3", group: "CFOP", cat: "PLL" }],
                },
                {
                    id: "cfop-adv",
                    title: "CFOP 进阶方向",
                    brief: "在 CFOP 基础上继续压缩观察与步骤：COLL、OLLCP、WV / VLS。",
                    goal: "知道不同进阶体系的适用场景，按自己的薄弱环节选择练习。",
                    points: [
                        "COLL 在顶面十字完成后直接处理角块朝向与位置，再配合棱块公式。",
                        "OLLCP 把 OLL 与角块位置合并处理，公式量较大，适合追求极限。",
                        "WV / VLS 把最后一组 F2L 与顶层朝向合并，需要较强的预判能力。",
                    ],
                    steps: [
                        "先稳定 CFOP 四步的识别和公式执行。",
                        "统计自己最常停顿的环节，再选择对应进阶体系。",
                        "每次只引入一个进阶分类，避免同时改动太多判断。",
                    ],
                    mistakes: [
                        "基础 F2L / PLL 还不稳定就大量背进阶公式。",
                        "只背公式不理解触发条件，实战中认不出 case。",
                    ],
                    formulaRefs: [
                        { puzzle: "3x3", cat: "COLL", limit: 4 },
                        { puzzle: "3x3", cat: "WV", limit: 4 },
                    ],
                    training: [
                        { label: "训练：COLL", puzzle: "3x3", group: "CFOP 进阶", cat: "COLL" },
                        { label: "训练：OLLCP", puzzle: "3x3", group: "CFOP 进阶", cat: "OLLCP" },
                        { label: "训练：WV", puzzle: "3x3", group: "CFOP 进阶", cat: "WV" },
                    ],
                },
            ],
        },
        {
            id: "roux",
            name: "桥式",
            tagline: "Roux 双桥 + CMLL + LSE",
            intro: "先搭左右两条 1×2×3 的桥，再用 CMLL 处理顶层四角，最后用中层转动 M 和顶层 U 完成剩余六条棱。强调块构建与手指效率。",
            lessons: [
                {
                    id: "roux-fb",
                    title: "第一桥 FB",
                    brief: "在左侧搭出 1×2×3 的第一块桥。",
                    goal: "完成左桥：左侧九个块（左面全部 + 相邻中层左列）还原。",
                    points: [
                        "第一桥通常先做左底棱 LD，再补 DLF 角与对应棱，逐步组成 1×2×3 块。",
                        "块构建优先观察现有配对，尽量用少步数把已有块组合起来。",
                        "左桥不要求固定顺序，按当前局面选择最省步的搭建顺序。",
                    ],
                    steps: [
                        "先在左侧找出容易配对的角棱，决定搭建顺序。",
                        "用 R / U / L 等动作把目标块送入左桥区域。",
                        "第一桥完成后检查左面和左前、左后两列是否完整。",
                    ],
                    mistakes: [
                        "只顾着转块，没有先观察现成配对。",
                        "搭第二桥时把第一桥碰乱。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "桥式第一桥", limit: 4 }],
                    training: [{ label: "训练：第一桥（左桥逐槽公式）", bridge: true, cat: "第一桥公式" }],
                },
                {
                    id: "roux-sb",
                    title: "第二桥 SB",
                    brief: "在右侧搭出第二块 1×2×3 桥，同时保持左桥不动。",
                    goal: "左右两桥全部完成，只剩下顶层四角与中层六棱。",
                    points: [
                        "第二桥只用右桥相关的 R、U、M 动作，尽量不要转 L。",
                        "先把右底棱 RD 放好，再处理两个右桥槽位。",
                        "第二桥完成后只剩中间层和顶层，马上进入 CMLL。",
                    ],
                    steps: [
                        "观察右桥目标块在顶层的分布。",
                        "先放右底棱，再按前槽、后槽顺序插入角棱对。",
                        "每完成一个槽位检查左桥和中层是否被破坏。",
                    ],
                    mistakes: [
                        "为了接右桥角块而转动左面，破坏第一桥。",
                        "槽位顺序不固定，做到后面发现目标块被藏到错误位置。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "桥式第二桥", limit: 4 }],
                    training: [{ label: "训练：第二桥（右桥逐槽公式）", bridge: true, cat: "第二桥公式" }],
                },
                {
                    id: "roux-cmll",
                    title: "CMLL 顶层四角",
                    brief: "在双桥完成后，一次处理顶层四个角块的朝向与位置。",
                    goal: "顶层四个角块方向与位置都正确，棱块暂不处理。",
                    points: [
                        "CMLL 只处理四个顶层角块，不会破坏已经完成的双桥。",
                        "入门先用 2-Look CMLL：先角朝向，再角位置。",
                        "完整 CMLL 共 42 式，按角块图案分组记忆更高效。",
                    ],
                    steps: [
                        "观察顶层四个角块的朝向与相对位置。",
                        "先用 2-Look 分解处理，熟悉后再替换成完整 CMLL。",
                        "CMLL 完成后顶层四角全部归位，注意不要动到两桥。",
                    ],
                    mistakes: [
                        "把 CMLL 和 CFOP 的 OLL / PLL 混用，忘记 CMLL 不会处理棱块。",
                        "转体时找不到正确的顶层朝向，导致公式作用位置偏移。",
                    ],
                    formulaRefs: [
                        { puzzle: "3x3", cat: "2-Look CMLL", limit: 6 },
                        { puzzle: "3x3", cat: "CMLL", limit: 4 },
                    ],
                    training: [
                        { label: "训练：2-Look CMLL", bridge: true, cat: "2-Look CMLL" },
                        { label: "训练：CMLL 完整 42 式", bridge: true, cat: "CMLL" },
                        { label: "训练：OH CMLL", bridge: true, cat: "OH CMLL" },
                    ],
                },
                {
                    id: "roux-lse",
                    title: "LSE 中层与顶层棱",
                    brief: "用 M 与 U 动作处理剩余六条棱，收尾还原。",
                    goal: "完成最后六条棱的朝向与归位，魔方整体复原。",
                    points: [
                        "LSE 全程基本只用 M 和 U，不破坏双桥与顶层角块。",
                        "常见拆分：先做棱块朝向 EO，再处理左 / 右棱与最后四棱。",
                        "EO4A 与 LSE-EOLR 是桥式常见的入门与进阶棱块处理体系。",
                    ],
                    steps: [
                        "观察中层与顶层六条棱的朝向，先把朝向全部翻正。",
                        "用 EO4A / EOLR 的思路把棱块送入正确轨道。",
                        "最后处理剩余棱块位置，必要时只做 U 与 M 调整。",
                    ],
                    mistakes: [
                        "用了 R / L 动作，破坏已经还原的桥与角块。",
                        "中层与顶层棱混在一起看，判断不出当前 EO 状态。",
                    ],
                    formulaRefs: [
                        { puzzle: "3x3", cat: "EO4A", limit: 4 },
                        { puzzle: "3x3", cat: "LSE-EOLR", limit: 4 },
                    ],
                    training: [
                        { label: "训练：EO4A", bridge: true, cat: "EO4A" },
                        { label: "训练：LSE-EOLR", bridge: true, cat: "LSE-EOLR" },
                    ],
                },
                {
                    id: "roux-sbls",
                    title: "SBLS 与桥式进阶",
                    brief: "在第二桥最后一组角棱时直接处理顶层影响，减少后续步骤。",
                    goal: "理解 SBLS 与 OH CMLL 等桥式进阶体系的定位，按需练习。",
                    points: [
                        "SBLS 用于第二桥最后一组槽位，把后续 CMLL 或棱块情况提前处理。",
                        "OH CMLL 面向单手桥式，公式和转体更少。",
                        "先稳定双桥与基础 CMLL / LSE，再扩展 SBLS。",
                    ],
                    steps: [
                        "先确认第二桥只剩最后一组角棱。",
                        "观察顶层角块分布，选择对应 SBLS case。",
                        "完成后继续按 CMLL 与 LSE 流程收尾。",
                    ],
                    mistakes: [
                        "第二桥还没稳定就大量练 SBLS，实战中认不出触发条件。",
                        "把 SBLS 与普通 F2L 插入混在一起判断。",
                    ],
                    formulaRefs: [{ puzzle: "3x3", cat: "SBLS", limit: 4 }],
                    training: [
                        { label: "训练：SBLS", bridge: true, cat: "SBLS" },
                        { label: "训练：OH CMLL", bridge: true, cat: "OH CMLL" },
                    ],
                },
            ],
        },
        {
            id: "bigcube",
            name: "高阶",
            tagline: "二阶 / 四阶 / 五阶 / 六阶",
            intro: "从二阶到六阶：低阶练习角块公式，高阶先降阶再按三阶处理。每个项目挑对应的公式分类练习。",
            lessons: [
                {
                    id: "var-222-ortega",
                    title: "2×2：Ortega 入门",
                    brief: "先还原一层，再用 OLL 与 PBL 两步完成二阶。",
                    goal: "理解 2×2 的角块模型，掌握 Ortega 的 OLL 与 PBL。",
                    points: [
                        "二阶没有棱块和中心块，完全由 8 个角块决定。",
                        "Ortega 先做一面（不要求侧面同色），再用 OLL 翻色、PBL 调整上下层。",
                        "OLL 7 式与 PBL 9 式是二阶入门最常用的公式集。",
                    ],
                    steps: [
                        "先在第一层拼出一个完整面，底角位置可以暂不严格对齐。",
                        "用 OLL 把顶面颜色翻正。",
                        "用 PBL 同时调整顶层与底层角块位置。",
                    ],
                    mistakes: [
                        "把二阶当成三阶去找棱块。",
                        "第一层做完后没有检查上下层角块对应关系。",
                    ],
                    formulaRefs: [
                        { puzzle: "2x2", cat: "OLL", limit: 4 },
                        { puzzle: "2x2", cat: "PBL", limit: 4 },
                    ],
                    training: [
                        { label: "训练：2×2 OLL", puzzle: "2x2", group: "Ortega", cat: "OLL" },
                        { label: "训练：2×2 PBL", puzzle: "2x2", group: "Ortega", cat: "PBL" },
                    ],
                },
                {
                    id: "var-222-cll",
                    title: "2×2：CLL 与 EG",
                    brief: "一步处理顶层角块，进阶可学习 EG 系列。",
                    goal: "了解 CLL、EG1、EG2 的适用前提与练习路径。",
                    points: [
                        "CLL 在底面完全复原的前提下，一步完成顶层角块朝向与位置。",
                        "EG 系列允许底面不做完整一层，前提是底面颜色已统一。",
                        "先练熟 Ortega，再按 EG1 / EG2 顺序扩展。",
                    ],
                    steps: [
                        "确认当前底面状态是完整一层还是仅颜色统一。",
                        "按对应体系选择 CLL 或 EG 公式。",
                        "训练时关注公式后的整体换手与观察。",
                    ],
                    mistakes: [
                        "底面还没统一颜色就套 EG 公式。",
                        "CLL 与 EG 混背，实战中分不清前提。",
                    ],
                    formulaRefs: [
                        { puzzle: "2x2", cat: "CLL", limit: 3 },
                        { puzzle: "2x2", cat: "EG1", limit: 3 },
                    ],
                    training: [
                        { label: "训练：CLL", puzzle: "2x2", group: "CLL", cat: "CLL" },
                        { label: "训练：EG1", puzzle: "2x2", group: "EG", cat: "EG1" },
                        { label: "训练：EG2", puzzle: "2x2", group: "EG", cat: "EG2" },
                    ],
                },
                {
                    id: "var-444-parity",
                    title: "4×4：降阶与奇偶",
                    brief: "先组中心、再拼棱，按三阶方法还原并处理奇偶。",
                    goal: "掌握四阶降阶流程，能识别并处理 OLL Parity 与 PLL Parity。",
                    points: [
                        "四阶降阶：先拼六个面的 2×2 中心，再把十二条棱两两合并。",
                        "合并后按三阶还原，遇到单棱翻转用 OLL Parity。",
                        "只剩两条棱互换时用 PLL Parity。",
                    ],
                    steps: [
                        "按面拼中心，注意相对面颜色顺序。",
                        "用宽层动作把成对棱块合并。",
                        "按三阶完成，遇到奇偶用对应公式修正。",
                    ],
                    mistakes: [
                        "中心块颜色顺序拼错，后面棱块怎么都对不上。",
                        "看到顶层异常直接继续做三阶公式，没有先判断奇偶。",
                    ],
                    formulaRefs: [
                        { puzzle: "4x4", cat: "OLL Parity", limit: 2 },
                        { puzzle: "4x4", cat: "PLL Parity", limit: 3 },
                    ],
                    training: [
                        { label: "训练：四阶 OLL Parity", puzzle: "4x4", group: "奇偶", cat: "OLL Parity" },
                        { label: "训练：四阶 PLL Parity", puzzle: "4x4", group: "奇偶", cat: "PLL Parity" },
                    ],
                },
                {
                    id: "var-555",
                    title: "5×5：中心与棱",
                    brief: "五阶降阶的核心是最后两个中心与最后两组棱。",
                    goal: "理解五阶 L2C / L2E 的处理思路，减少降阶阶段卡顿。",
                    points: [
                        "五阶中心是 3×3，最后两个中心（L2C）需要成对处理。",
                        "最后两组棱（L2E）是五阶提速的关键难点。",
                        "降阶完成后按三阶处理，注意五阶奇偶与四阶不同。",
                    ],
                    steps: [
                        "先做前四个中心，保留相邻两个中心最后处理。",
                        "按 L2C 公式收尾中心，再合并棱块。",
                        "最后两组棱用 L2E 公式处理。",
                    ],
                    mistakes: [
                        "前面中心做得太随意，导致最后两个中心难以配对。",
                        "棱块合并顺序混乱，把已经拼好的棱又拆开。",
                    ],
                    formulaRefs: [
                        { puzzle: "5x5", cat: "L2C", limit: 3 },
                        { puzzle: "5x5", cat: "L2E", limit: 3 },
                    ],
                    training: [
                        { label: "训练：五阶 L2C", puzzle: "5x5", group: "中心与棱", cat: "L2C" },
                        { label: "训练：五阶 L2E", puzzle: "5x5", group: "中心与棱", cat: "L2E" },
                    ],
                },
                {
                    id: "var-666",
                    title: "6×6：中心与棱",
                    brief: "六阶的降阶思路与五阶相近，但内层更多、中心更复杂。",
                    goal: "掌握六阶 L2C 与 L2E 的基本公式与观察方法。",
                    points: [
                        "六阶中心是 4×4，内层动作记号（2R、3Rw 等）要准确。",
                        "L2C 与 L2E 的公式更长，训练时优先保证动作准确。",
                        "六阶没有四阶式单棱奇偶，降阶后直接按三阶思路收尾。",
                    ],
                    steps: [
                        "先完成四个中心，再集中处理最后两个中心。",
                        "按 L2C 公式把中心补齐。",
                        "用 L2E 公式完成最后几条棱的合并。",
                    ],
                    mistakes: [
                        "宽层与内层记号混淆，执行后才发现转错层。",
                        "中心块颜色顺序错误，后面无法按三阶还原。",
                    ],
                    formulaRefs: [
                        { puzzle: "6x6", cat: "L2C", limit: 3 },
                        { puzzle: "6x6", cat: "L2E", limit: 3 },
                    ],
                    training: [
                        { label: "训练：六阶 L2C", puzzle: "6x6", group: "中心与棱", cat: "L2C" },
                        { label: "训练：六阶 L2E", puzzle: "6x6", group: "中心与棱", cat: "L2E" },
                    ],
                },
            ],
        },
        {
            id: "variants",
            name: "异形",
            tagline: "五魔方 / 金字塔 / 斜转 / SQ1",
            intro: "非立方体项目：先搭底形或底层，再按各自项目的顶层公式与形状/奇偶规则收尾。每个项目挑对应的公式分类练习。",
            lessons: [
                {
                    id: "var-megaminx",
                    title: "五魔方：顶层与 PLL",
                    brief: "五魔方最后一步与三阶顶层类似，但棱角更多。",
                    goal: "按 CO、CP、EO、EP 顺序理解五魔顶层，再接触完整 PLL。",
                    points: [
                        "五魔方常用流程：先角朝向 CO，再角位置 CP，再棱朝向 EO，最后棱位置 EP。",
                        "顶层公式与三阶有相似逻辑，但注意五魔的转动记号和面名。",
                        "PLL 分类是更进阶的一步顶层公式集。",
                    ],
                    steps: [
                        "先完成前几层，留下顶层。",
                        "按 CO → CP → EO → EP 顺序处理顶层。",
                        "熟悉分层流程后，再学习完整 PLL 公式。",
                    ],
                    mistakes: [
                        "五魔公式里的 R- 写法没转换就执行，方向做反。",
                        "CO / EO 看混，朝向阶段去处理位置。",
                    ],
                    formulaRefs: [
                        { puzzle: "megaminx", cat: "CO", limit: 2 },
                        { puzzle: "megaminx", cat: "EO", limit: 3 },
                    ],
                    training: [
                        { label: "训练：五魔 CO", puzzle: "megaminx", group: "顶层", cat: "CO" },
                        { label: "训练：五魔 CP", puzzle: "megaminx", group: "顶层", cat: "CP" },
                        { label: "训练：五魔 EO", puzzle: "megaminx", group: "顶层", cat: "EO" },
                        { label: "训练：五魔 EP", puzzle: "megaminx", group: "顶层", cat: "EP" },
                        { label: "训练：五魔 PLL", puzzle: "megaminx", group: "PLL", cat: "PLL" },
                    ],
                },
                {
                    id: "var-pyraminx",
                    title: "金字塔：顶层棱块",
                    brief: "金字塔还原的最后一层主要靠 L3E 与 L4E。",
                    goal: "能识别金字塔顶层棱块情况，并选择 L3E / L4E 公式。",
                    points: [
                        "金字塔先还原底面三层，再处理顶层棱块。",
                        "L3E 是三条棱的循环，L4E 是四条棱的翻转与循环。",
                        "转法以 R、L、U 为主，注意小写 / 宽转记号不要看错。",
                    ],
                    steps: [
                        "先把底层三面颜色还原。",
                        "观察顶层棱块是三条循环还是四条翻转。",
                        "选择 L3E 或 L4E 公式完成收尾。",
                    ],
                    mistakes: [
                        "底面还没对齐就套顶层公式。",
                        "棱块翻转和循环看混，选错分类。",
                    ],
                    formulaRefs: [
                        { puzzle: "pyraminx", cat: "L3E", limit: 5 },
                        { puzzle: "pyraminx", cat: "L4E", limit: 4 },
                    ],
                    training: [
                        { label: "训练：金字塔 L3E", puzzle: "pyraminx", group: "顶层", cat: "L3E" },
                        { label: "训练：金字塔 L4E", puzzle: "pyraminx", group: "顶层", cat: "L4E" },
                    ],
                },
                {
                    id: "var-skewb",
                    title: "斜转：Sarah Advanced",
                    brief: "斜转以块位置与朝向为主，Sarah 进阶公式集覆盖常见情况。",
                    goal: "理解斜转的转动特点，按 Sarah Advanced 分类逐组练习。",
                    points: [
                        "斜转只有角块与中心块，转动时半个魔方一起转。",
                        "Sarah Advanced 按 1、2、3 等阶段组织 case，先掌握低编号阶段。",
                        "公式里的 S / H 是复合触发，展示时已转换为标准转动。",
                    ],
                    steps: [
                        "先用基础方法完成第一面。",
                        "按阶段识别顶层角块与中心块情况。",
                        "选择对应 Sarah Advanced 公式收尾。",
                    ],
                    mistakes: [
                        "把斜转动作当作普通三阶面转，转错层。",
                        "跳过低编号基础 case 直接背高阶公式。",
                    ],
                    formulaRefs: [{ puzzle: "skewb", cat: "Sarah Advanced", limit: 4 }],
                    training: [
                        { label: "训练：斜转 Sarah Advanced", puzzle: "skewb", group: "Sarah Advanced", cat: "Sarah Advanced" },
                    ],
                },
                {
                    id: "var-sq1-basic",
                    title: "SQ1：形状与角棱",
                    brief: "SQ1 先复形，再依次处理角块与棱块。",
                    goal: "理解 SQ1 的复形、角块、棱块三个阶段及对应公式分类。",
                    points: [
                        "SQ1 转动以 (上层,下层) 加 / 翻转中层表示。",
                        "先复形（CS）回到正方体形状，再处理角块（CO、CP），最后棱块（EO、EP）。",
                        "复形阶段先观察上下层形状，再选公式。",
                    ],
                    steps: [
                        "观察上下层形状，用 CS 公式复形。",
                        "复形后按 CO → CP → EO → EP 顺序处理。",
                        "每阶段只关注当前目标，不要同时看所有块。",
                    ],
                    mistakes: [
                        "形状还没复原就执行角棱公式。",
                        "括号内两个数字看反，上层和下层转错。",
                    ],
                    formulaRefs: [
                        { puzzle: "sq1", cat: "CS", limit: 2 },
                        { puzzle: "sq1", cat: "CO", limit: 2 },
                        { puzzle: "sq1", cat: "EO", limit: 2 },
                    ],
                    training: [
                        { label: "训练：SQ1 形状 CS", puzzle: "sq1", group: "形状", cat: "CS" },
                        { label: "训练：SQ1 角朝向 CO", puzzle: "sq1", group: "角块", cat: "CO" },
                        { label: "训练：SQ1 角位置 CP", puzzle: "sq1", group: "角块", cat: "CP" },
                        { label: "训练：SQ1 棱朝向 EO", puzzle: "sq1", group: "棱块", cat: "EO" },
                        { label: "训练：SQ1 棱位置 EP", puzzle: "sq1", group: "棱块", cat: "EP" },
                    ],
                },
                {
                    id: "var-sq1-adv",
                    title: "SQ1：CSP、PBL 与奇偶",
                    brief: "进阶 SQ1 把复形与角块处理合并，并处理奇偶情况。",
                    goal: "了解 CSP、PBL、OBL 与 Parity 的用途，按需选择进阶训练。",
                    points: [
                        "CSP 在复形同时处理角块奇偶，减少后续步骤。",
                        "PBL 一次性处理上下层角块排列。",
                        "Parity 处理 SQ1 的奇偶交换，是完整还原必须掌握的分支。",
                    ],
                    steps: [
                        "先确认基础 CS / CO / CP / EO / EP 已经熟悉。",
                        "按瓶颈选择 CSP 或 PBL，不要同时扩张太多分类。",
                        "遇到奇偶情况时单独训练 Parity 分类。",
                    ],
                    mistakes: [
                        "基础角棱阶段还不稳定就大量练进阶公式。",
                        "没有先判断奇偶就继续按普通流程做。",
                    ],
                    formulaRefs: [
                        { puzzle: "sq1", cat: "CSP", limit: 2 },
                        { puzzle: "sq1", cat: "Parity", limit: 2 },
                    ],
                    training: [
                        { label: "训练：SQ1 CSP", puzzle: "sq1", group: "CSP", cat: "CSP" },
                        { label: "训练：SQ1 PBL", puzzle: "sq1", group: "PBL", cat: "PBL" },
                        { label: "训练：SQ1 OBL", puzzle: "sq1", group: "OBL / 奇偶", cat: "OBL" },
                        { label: "训练：SQ1 Parity", puzzle: "sq1", group: "OBL / 奇偶", cat: "Parity" },
                    ],
                },
            ],
        },
    ],
};

if (typeof window !== "undefined") window.TUTORIAL_LESSONS = TUTORIAL_LESSONS;
