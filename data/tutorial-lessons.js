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
                {
                    id: "roux-route-compare",
                    title: "路线对比：双桥+CMLL控EO vs SBLS+LSE-1",
                    brief: "对比两条桥式进阶路线的步数上限、观察停顿与公式记忆成本，按需选择主力方案。",
                    goal: "明确「双桥 + CMLL 控 EO」与「SBLS + LSE-1」各自的理论上限与实战边界。",
                    points: [
                        "理论步数与单次 PB 上限：SBLS + LSE-1 更低（后半程可压到约 16–22 STM）。",
                        "实战平均与 TPS 稳定性上限：双桥 + CMLL 控 EO（接 EOLR）更易触顶，容错高、停顿少。",
                        "顶级实战通常不二选一：以双桥 + CMLL 控 EO + EOLR 为主干，遇顺手末槽用 SBLS，遇好认 6 棱直出 LSE-1。",
                    ],
                    steps: [
                        "先看下方两项路线对比表，定位自己当前的瓶颈是步数还是观察停顿。",
                        "点击「查看具体数据论证」，核对本库实测的 STM 均值与公式量。",
                        "从桥式板块的 CMLL+EO 或 SBLS / LSE-1 入口按层级专项练习。",
                    ],
                    mistakes: [
                        "LSE-1 观察还没做到低停顿就强行套用，停顿时间大于省下的 2–4 步。",
                        "忽视 CMLL 保 EO（仅比标准 CMLL 多 0.11 STM），把原本 0 坏棱的局面打散。",
                    ],
                    formulas: [
                        { name: "CMLL 保 EO 示例（Sune）", alg: "R U R' U R U2 R'" },
                        { name: "LSE-1 示例（EO0 一步收尾）", alg: "U2 M2 U2 M2" },
                    ],
                    comparison: {
                        headers: ["维度", "双桥 + CMLL 控 EO（+ EOLR）", "SBLS + LSE-1"],
                        rows: [
                            ["后半程步数", "约 21–26 STM（CMLL 10.9–11.6 + LSE 11–14）", "约 16–22 STM（SBLS 省步 + LSE-1 10.33）"],
                            ["观察与停顿", "低：双桥无负担，CMLL 前看一眼坏棱即可衔接 EOLR", "高：SBLS 拖慢右桥末槽，LSE-1 需一眼看穿 6 棱"],
                            ["手法与 TPS", "高：CMLL 全用顺手高速公式，LSE 纯 M/U 爆发", "中高：SBLS 偶有别扭手法，LSE-1 易卡观察"],
                            ["公式 / 记忆成本", "低（42 态控 EO 共 126 条，保 EO 42 条）", "高（SBLS 65 条 + LSE-1 181 规范类及变体识别）"],
                            ["适用场景", "主力实战提速、稳定平均成绩", "追求极限步数、冲单次 PB、顶尖深挖"],
                        ],
                        evidenceTitle: "本库公式表实测数据论证（STM 口径）",
                        evidence: [
                            { label: "标准 CMLL", value: "42 态 · 均值 10.79 STM", detail: "范围 7–17 STM，只复原顶角，不约束 6 棱 EO。" },
                            { label: "CMLL 保 EO", value: "42 态 · 均值 10.90 STM", detail: "范围 7–16 STM，仅比标准 CMLL 多 0.11 STM，即可在 0 坏棱时直接进 ULUR。" },
                            { label: "CMLL 控 EO", value: "42 态 / 126 条 · 均值 11.60 STM", detail: "每态 3 条不同 EO 效果公式（范围 7–17 STM），可避开 6 坏棱并直接衔接 EOLR。" },
                            { label: "LSE-EOLR", value: "46 条 · 均值 7.30 STM", detail: "范围 1–11 STM，叠加 4c 收尾（约 4–6 STM）后 LSE 合计约 11.3–13.3 STM。" },
                            { label: "SBLS", value: "65 条 · 均值 6.71 STM", detail: "范围 3–11 STM，在右桥末槽顺带处理顶层角/棱影响，可省后续 3–6 STM。" },
                            { label: "LSE-1", value: "181 规范类 · 均值 10.33 STM", detail: "范围 4–18 STM（仅 M/U 最优解），理论步数最短，但一步识别 6 棱门槛最高。" },
                        ],
                    },
                    training: [
                        { label: "训练：CMLL 控 EO", bridge: true, cat: "CMLL 控 EO" },
                        { label: "训练：CMLL 保 EO", bridge: true, cat: "CMLL 保 EO" },
                        { label: "训练：SBLS", bridge: true, cat: "SBLS" },
                        { label: "训练：LSE-1", bridge: true, cat: "LSE-1" },
                    ],
                },
            ],
        },
        {
            id: "bigcube",
            name: "NxN",
            tagline: "二阶 / 四阶 / 五阶 / 六阶",
            intro: "从二阶到六阶：低阶练习角块公式，高阶先降阶再按三阶处理。每个项目挑对应的公式分类练习。",
            filters: [
                { id: "2x2", name: "二阶" },
                { id: "4x4", name: "四阶" },
                { id: "5x5", name: "五阶" },
                { id: "6x6", name: "六阶" },
            ],
            lessons: [
                {
                    id: "var-222-ortega",
                    project: "2x2",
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
                    project: "2x2",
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
                    id: "var-222-eg",
                    project: "2x2",
                    title: "2×2：EG 进阶",
                    brief: "在底面同色的基础上，用一条公式完成顶层角块的朝向与位置。",
                    goal: "掌握 EG1 / EG2 的适用前提，了解 LEG-1 并按顶层朝向家族选择公式。",
                    points: [
                        "EG 与 CLL 的区别：CLL 要求底面已是完整一层，EG 只要求底面同色。",
                        "EG1 处理底面相邻角块互换，EG2 处理底面对角角块互换；每套按 AS / H / L / Pi / S / T / U 七个顶层朝向家族分组。",
                        "公式库的 EG 大类还收录 LEG-1，可与 EG1 / EG2 分开练习。",
                    ],
                    steps: [
                        "先完成一个底面同色的面，判断底面角块排列属于 EG1 还是 EG2。",
                        "对照顶层朝向家族选择对应公式。",
                        "用公式竖列逐条切换演示，核对公式与状态。",
                    ],
                    mistakes: [
                        "底面还没统一颜色就套 EG 公式。",
                        "把 EG1 与 EG2 的底面排列前提混淆。",
                    ],
                    formulaRefs: [
                        { puzzle: "2x2", cat: "EG1", limit: 3 },
                        { puzzle: "2x2", cat: "EG2", limit: 3 },
                        { puzzle: "2x2", cat: "LEG1", limit: 2 },
                    ],
                    training: [
                        { label: "训练：EG1", puzzle: "2x2", group: "EG", cat: "EG1" },
                        { label: "训练：EG2", puzzle: "2x2", group: "EG", cat: "EG2" },
                        { label: "训练：LEG-1", puzzle: "2x2", group: "EG", cat: "LEG1" },
                    ],
                },
                {
                    id: "var-222-teg",
                    project: "2x2",
                    title: "2×2：TEG 扭曲 EG",
                    brief: "底面带扭转时的一条公式解法，覆盖 TCLL+、TCLL- 与 TEG2+。",
                    goal: "理解 TEG 的底面前提，能区分 TCLL+、TCLL- 与 TEG2+ 并进入对应训练。",
                    points: [
                        "TEG（Twisted EG）不要求底面是完整一层，允许底角处于扭转状态。",
                        "公式库把 TEG 相关公式按形态拆成 TCLL+、TCLL- 与 TEG2+ 三套，按 Gun / Hammer / Pinwheel / Spaceship / Stollery / Turtle / Two-Face 等形态分家族。",
                        "先练熟 EG 的观察方式，再按扭转方向选择 TCLL+ 或 TCLL-。",
                    ],
                    steps: [
                        "确认底面颜色已统一，检查扭转角块的方向。",
                        "按方向与角块形态在 TCLL+、TCLL-、TEG2+ 中选择对应公式。",
                        "在公式详情里对照形态家族，逐条验证公式演示。",
                    ],
                    mistakes: [
                        "把底面扭转状态当成 CLL 或普通 EG1 / EG2 处理。",
                        "只背公式不记形态家族，实战中无法定位。",
                    ],
                    formulaRefs: [
                        { puzzle: "2x2", cat: "TCLL+", limit: 3 },
                        { puzzle: "2x2", cat: "TCLL-", limit: 3 },
                        { puzzle: "2x2", cat: "TEG2+", limit: 3 },
                    ],
                    training: [
                        { label: "训练：TCLL+", puzzle: "2x2", group: "EG", cat: "TCLL+" },
                        { label: "训练：TCLL-", puzzle: "2x2", group: "EG", cat: "TCLL-" },
                        { label: "训练：TEG2+", puzzle: "2x2", group: "EG", cat: "TEG2+" },
                    ],
                },
                {
                    id: "var-222-ls",
                    project: "2x2",
                    title: "2×2：LS1–LS9",
                    brief: "二阶最后一格（Last Slot）九套体系，按情况分组练习。",
                    goal: "了解 LS1–LS9 的定位，能在公式库与训练中按套练习。",
                    points: [
                        "LS（Last Slot）把二阶最后一格相关情况按九套体系划分，每套 54 条公式，并按各自形态家族再分组。",
                        "公式库 LS 大类包含 LS1–LS9，每套公式按对应形态家族组织。",
                        "九套公式量较大，建议先选定一套练熟，再扩展其他套。",
                    ],
                    steps: [
                        "先确认当前属于哪一套 LS，再在 LS1–LS9 中进入对应分类。",
                        "在家族列表里按形态找到状态卡，逐条切换公式演示。",
                        "用对应分类的训练入口练习，成绩按分类单独记录。",
                    ],
                    mistakes: [
                        "把九套 LS 混在一起背，没按形态家族整理。",
                        "基础层先 / Ortega 还没稳定就直接铺开全部 LS。",
                    ],
                    formulaRefs: [
                        { puzzle: "2x2", cat: "LS1", limit: 1 },
                        { puzzle: "2x2", cat: "LS2", limit: 1 },
                        { puzzle: "2x2", cat: "LS3", limit: 1 },
                        { puzzle: "2x2", cat: "LS4", limit: 1 },
                        { puzzle: "2x2", cat: "LS5", limit: 1 },
                        { puzzle: "2x2", cat: "LS6", limit: 1 },
                        { puzzle: "2x2", cat: "LS7", limit: 1 },
                        { puzzle: "2x2", cat: "LS8", limit: 1 },
                        { puzzle: "2x2", cat: "LS9", limit: 1 },
                    ],
                    training: [
                        { label: "训练：LS1", puzzle: "2x2", group: "LS", cat: "LS1" },
                        { label: "训练：LS2", puzzle: "2x2", group: "LS", cat: "LS2" },
                        { label: "训练：LS3", puzzle: "2x2", group: "LS", cat: "LS3" },
                        { label: "训练：LS4", puzzle: "2x2", group: "LS", cat: "LS4" },
                        { label: "训练：LS5", puzzle: "2x2", group: "LS", cat: "LS5" },
                        { label: "训练：LS6", puzzle: "2x2", group: "LS", cat: "LS6" },
                        { label: "训练：LS7", puzzle: "2x2", group: "LS", cat: "LS7" },
                        { label: "训练：LS8", puzzle: "2x2", group: "LS", cat: "LS8" },
                        { label: "训练：LS9", puzzle: "2x2", group: "LS", cat: "LS9" },
                    ],
                },
                {
                    id: "big-444-centers",
                    project: "4x4",
                    title: "4×4 入门：降阶拼中心",
                    brief: "四阶没有固定中心块，第一步按标准配色拼出六个 2×2 中心。",
                    goal: "掌握偶数阶配色规律，能用‘造条—合并’与 L2C 思路完成全部六个中心。",
                    points: [
                        "标准配色：白对黄、蓝对绿、红对橙；白底绿前时，红在右、橙在左、蓝在后。",
                        "先拼一对相对中心（通常白、黄），再按固定配色顺序拼四个侧面中心。",
                        "最后两个相邻中心（L2C）用‘上—转—下’换条或 L2C 公式收尾，不破坏已拼好的四个中心。",
                    ],
                    steps: [
                        "先在底面拼一个 2×2 白色中心，再在对面拼 2×2 黄色中心。",
                        "把白、黄中心放到左右两侧，依次拼出两个相邻侧面中心。",
                        "确认配色顺序无误后，用 L2C 换条/换点完成最后两个中心。",
                    ],
                    mistakes: [
                        "没记配色顺序，拼完中心才发现红橙或蓝绿位置装反。",
                        "做最后两个中心时忘记把已拼好的中心避开，导致前面白做。",
                    ],
                    formulaRefs: [{ puzzle: "4x4", cat: "L2C", limit: 4 }],
                    training: [
                        { label: "训练：四阶 L2C", puzzle: "4x4", group: "Yau 中心与组棱", cat: "L2C" },
                    ],
                },
                {
                    id: "big-444-edges",
                    project: "4x4",
                    title: "4×4 入门：基础组棱与三阶还原",
                    brief: "把 24 个翼棱两两合并为 12 条棱，再按三阶方法还原。",
                    goal: "掌握单棱配对与最后两棱（L2E）收尾，顺利过渡到三阶阶段。",
                    points: [
                        "基础组棱思路：把一对同色翼棱放到前左/前右错位，Uw 合并后用顶层未拼好的棱换出，再 Uw' 还原中心。",
                        "最后两条棱（L2E）无法再借用第三条未拼棱，需要用翻棱公式 R U R' F R' F' R 配合 Uw / Uw' 收尾。",
                        "12 条棱全部拼好后，把每条双棱当作三阶单棱，用层先或 CFOP 还原即可。",
                    ],
                    steps: [
                        "找一对同色翼棱，摆到前左、前右槽位的不同层。",
                        "执行 Uw 合并成一条棱，转到顶层换入一条未拼好的棱，再 Uw' 还原中心。",
                        "剩最后两条棱时，用 L2E 公式对齐并合并，随后按三阶步骤还原。",
                    ],
                    mistakes: [
                        "换出已拼好的棱时，不小心把另一条已拼好的棱换进槽里拆散。",
                        "最后两棱摆位方向看反，导致 Uw 合并后无法对齐。",
                    ],
                    formulaRefs: [{ puzzle: "4x4", cat: "L2E", limit: 4 }],
                    training: [
                        { label: "训练：四阶 L2E", puzzle: "4x4", group: "Yau 中心与组棱", cat: "L2E" },
                    ],
                },
                {
                    id: "var-444-parity",
                    project: "4x4",
                    title: "4×4 入门：奇偶校验（OLL / PLL Parity）",
                    brief: "四阶按三阶还原时可能遇到三阶不存在的特殊情况，需要用奇偶公式修正。",
                    goal: "能第一时间识别 OLL Parity 与 PLL Parity，并稳定执行对应公式。",
                    points: [
                        "OLL Parity（单棱翻转）：顶面棱块朝向呈奇数个翻正（如 1 条或 3 条），概率 50%。",
                        "PLL Parity（两棱互换）：只剩两条对棱或邻棱需要互换，三阶公式无法解决，概率 50%。",
                        "奇偶公式涉及宽层（Rw / Uw）与内层（2R）动作，练习时优先保证层数准确。",
                    ],
                    steps: [
                        "做到顶层 OLL 时先数顶面已翻正的棱块数：若是奇数，先做 OLL Parity。",
                        "完成 OLL 后观察 PLL：若出现三阶不存在的形态（如纯两棱换），先做 PLL Parity。",
                        "修正奇偶后再按正常三阶 OLL / PLL 完成还原。",
                    ],
                    mistakes: [
                        "看到顶层异常不判断奇偶，反复套三阶公式原地打转。",
                        "把内层 2R 误做成宽层 Rw，导致中心块被打乱。",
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
                    id: "big-444-yau-centers",
                    project: "4x4",
                    title: "4×4 进阶：Yau 前两中心与三底棱",
                    brief: "社区主流速拧体系 Yau：提前完成白底十字，大幅优化后续组棱与 F2L 观察。",
                    goal: "掌握 Yau 前半段流程：前两中心 → 三条底棱 → 后四中心 → 第四条底棱。",
                    points: [
                        "先拼白、黄两中心，随后把白色放左侧，拼出 3 条白底棱并按正确配色装到 L 面。",
                        "保留 L 面第 4 个空槽，在只用 Rw / R / U 动作的前提下拼完后四个中心（Half-Centers 思路）。",
                        "后四中心完成后补齐第 4 条白底棱，白底十字直接就位，无需在三阶阶段再找底棱。",
                    ],
                    steps: [
                        "拼完白、黄两中心，按标准配色拼出 3 条白底棱并归位到左侧。",
                        "把空槽转到方便操作的位置，用 Rw 与 U 系列动作逐个拼出后四个中心。",
                        "拼好第 4 条白底棱并对齐底面中心，形成完整白底十字。",
                    ],
                    mistakes: [
                        "拼后四中心时转错 L 层，把已经排好的三条白底棱破坏。",
                        "三条白底棱的相对配色放错，拼完后四中心才发现十字对不上。",
                    ],
                    formulaRefs: [{ puzzle: "4x4", cat: "L2C", limit: 4 }],
                    training: [
                        { label: "训练：四阶 L2C", puzzle: "4x4", group: "Yau 中心与组棱", cat: "L2C" },
                    ],
                },
                {
                    id: "big-444-yau-323",
                    project: "4x4",
                    title: "4×4 进阶：Yau 3-2-3 组棱与特殊情况",
                    brief: "白底朝下一次切层连续拼 3 条、2 条、3 条棱，是四阶速拧的核心提速步骤。",
                    goal: "熟练运用 3-2-3 组棱节奏，并能快速处理卡槽与最后两棱/三棱特殊情况。",
                    points: [
                        "白底十字朝下，先做 Uw 错开中心，依次把 3 个目标翼棱塞进前右槽，再 Uw' 一次性产出 3 条完整棱。",
                        "接着用同样思路处理接下来的 2 条棱，最后 3 条（或 2 条）直接收尾。",
                        "遇到翼棱卡在槽内或同层同向时，用原地翻棱 R U R' F R' F' R 快速调整。",
                    ],
                    steps: [
                        "确认白底十字朝下，做 Uw 切层并观察前右槽底层的翼棱颜色。",
                        "连续从顶层找对应翼棱插入前右槽，装满 3 对后做 Uw' 还原中心。",
                        "按 2 条、3 条的节奏完成剩余棱块，遇到卡槽或末两棱用 3-2-3 特殊公式收尾。",
                    ],
                    mistakes: [
                        "Uw 切层后把已经拼好的白底十字棱块误当成未拼棱换出。",
                        "装棱时提前破坏了前一对还没还原中心的翼棱。",
                    ],
                    formulaRefs: [{ puzzle: "4x4", cat: "3-2-3 特殊", limit: 4 }],
                    training: [
                        { label: "训练：3-2-3 特殊", puzzle: "4x4", group: "Yau 中心与组棱", cat: "3-2-3 特殊" },
                    ],
                },
                {
                    id: "big-444-pll-parity",
                    project: "4x4",
                    title: "4×4 进阶：PLL + Parity 一步处理",
                    brief: "把常见 PLL 与奇偶校验合并识别，减少二次判断与换手停顿。",
                    goal: "掌握 Adj / Opp 等高频 PLL + Parity 组合，提升四阶顶层收尾速度。",
                    points: [
                        "入门做法是先做 PLL Parity 再认一次 PLL，会多一次观察和一次公式衔接。",
                        "进阶直接识别常见 PLL + Parity 形态（如纯邻棱换、纯对棱换、W/O/Y + Parity）。",
                        "优先掌握 Adj Parity、Opp Parity 以及高频角块完整型组合，再逐步扩展。",
                    ],
                    steps: [
                        "完成 OLL 后观察顶层角块与棱块关系，判断是否带 PLL Parity。",
                        "若是高频组合形态，直接调整 AUF 执行对应的 PLL + Parity 公式。",
                        "生僻形态可先做最顺手的 PLL 转为纯对棱/邻棱换，再一步收尾。",
                    ],
                    mistakes: [
                        "没有先确认 AUF 方向就执行组合公式，做完反而多出一次 PLL。",
                        "一次贪多背全套，导致实战中识别变慢。",
                    ],
                    formulaRefs: [{ puzzle: "4x4", cat: "PLL + Parity", limit: 4 }],
                    training: [
                        { label: "训练：PLL + Parity", puzzle: "4x4", group: "奇偶", cat: "PLL + Parity" },
                    ],
                },
                {
                    id: "big-555-centers",
                    project: "5x5",
                    title: "5×5 入门：降阶拼中心与 L2C",
                    brief: "五阶中心是 3×3，通过‘造条—拼面’完成前四中心，再用 L2C 收尾最后两中心。",
                    goal: "掌握 1×3 中心条拼法与最后两个相邻中心（L2C）的换条、换点技巧。",
                    points: [
                        "五阶有固定中心块，不需要背配色，直接以每面正中块为准。",
                        "每个 3×3 中心按‘中间 1×3 条 + 两侧 1×3 条’拼成；先做相对两中心（白、黄），再做前两个侧面中心。",
                        "最后两个相邻中心（L2C）保持前四个中心不动，用标准 L2C 公式与单点换、换条技巧收尾。",
                    ],
                    steps: [
                        "先在底面拼出中间 1×3 白条，再拼两条外侧 1×3 白条组成白色中心，对面同理拼黄色中心。",
                        "把白、黄中心放左右两侧，依次拼出两个相邻的侧面中心。",
                        "剩余两个相邻中心先拼出完整 1×3 条，最后用 L2C 公式处理剩余角心与棱心。",
                    ],
                    mistakes: [
                        "拼侧面中心时只顾当前面，没有用避让动作把已拼好的中心转回来。",
                        "L2C 阶段盲目乱转，把已经拼好的 1×3 中心条反复拆散。",
                    ],
                    formulaRefs: [
                        { puzzle: "5x5", cat: "L2C", limit: 3 },
                        { puzzle: "5x5", cat: "中心技巧", limit: 3 },
                    ],
                    training: [
                        { label: "训练：五阶 L2C", puzzle: "5x5", group: "中心", cat: "L2C" },
                        { label: "训练：五阶中心技巧", puzzle: "5x5", group: "中心", cat: "中心技巧" },
                    ],
                },
                {
                    id: "big-555-edges",
                    project: "5x5",
                    title: "5×5 入门：基础组棱与三阶还原",
                    brief: "把每条棱的 1 个中棱与 2 个翼棱合并为完整棱，再按三阶还原。",
                    goal: "理解五阶三块合一的组棱逻辑，能独立完成前八棱并过渡到三阶阶段。",
                    points: [
                        "五阶每条棱由 1 个中棱和 2 个翼棱组成，需要把三块颜色与朝向全部对齐。",
                        "入门可用单棱配对法：Uw 合并翼棱与中棱 → 换到顶层存好 → Uw' 还原中心。",
                        "12 条棱全部拼好后直接按三阶还原，五阶不存在四阶那种 PLL Parity。",
                    ],
                    steps: [
                        "选一条中棱，找到它的第一个同色翼棱，通过切层合并成‘半棱’。",
                        "再找到第二个同色翼棱，合并成完整的一条 3 块棱，存入顶层或底层。",
                        "依次完成全部 12 条棱后，按三阶方法完成复原。",
                    ],
                    mistakes: [
                        "翼棱朝向看反，切层合并后颜色反了。",
                        "存棱时不小心把已经拼好的棱换回中层拆散。",
                    ],
                    formulaRefs: [{ puzzle: "5x5", cat: "Freeslice / L4E", limit: 4 }],
                    training: [
                        { label: "训练：Freeslice / L4E", puzzle: "5x5", group: "组棱", cat: "Freeslice / L4E" },
                    ],
                },
                {
                    id: "big-555-freeslice",
                    project: "5x5",
                    title: "5×5 进阶：Freeslice 自由切层组棱",
                    brief: "社区主流五阶速拧方法：前八棱不急着还原中心，大幅减少无效步数。",
                    goal: "掌握 Freeslice 前八棱节奏：自由切层拼棱、上下层存棱、八棱后统一还原中心。",
                    points: [
                        "把白、黄中心放在 U / D 面，拼前 8 条棱时可以自由转动 Uw / Dw / E 层，不必每次都还原侧面中心。",
                        "每拼好一条完整棱就存入 U 层或 D 层（先存满底层 4 条，再存顶层 4 条）。",
                        "8 条棱全部存好后，一次性对齐四个侧面中心，直接进入最后四棱（L4E）。",
                    ],
                    steps: [
                        "把白、黄中心置于上下两面，自由切中层快速拼出一条完整棱。",
                        "用 R / L 动作把拼好的棱存入 D 层空位，集齐 4 条后继续存满 U 层 4 条。",
                        "确认上下两层已存满 8 条完整棱后，对齐四个侧面中心，准备处理中层最后 4 条棱。",
                    ],
                    mistakes: [
                        "存棱时把已存好的棱又转回中层，导致八棱完成后中心无法直接对齐。",
                        "忘记控制存棱顺序，顶底混存导致观察混乱。",
                    ],
                    formulaRefs: [{ puzzle: "5x5", cat: "Freeslice / L4E", limit: 4 }],
                    training: [
                        { label: "训练：Freeslice / L4E", puzzle: "5x5", group: "组棱", cat: "Freeslice / L4E" },
                    ],
                },
                {
                    id: "var-555",
                    project: "5x5",
                    title: "5×5 进阶：L4E 与 L2E（最后四棱与两棱）",
                    brief: "中心还原后，集中处理中层最后四条棱与最后两条棱，是五阶提速的关键。",
                    goal: "掌握 L4E 递进收尾与 L2E 高频公式，消除组棱末段卡顿。",
                    points: [
                        "L4E 阶段中心已经对齐，每次切层合并后都需要通过顶层换出或翻棱再还原中心。",
                        "先把 4 条棱消减为 2 条棱（L2E），尽量在过程中顺手做好半棱。",
                        "L2E 常见 13 种形态建议按‘同侧/异侧、翻翼/对换’分组记忆，实战中一眼识别。",
                    ],
                    steps: [
                        "中层留 4 条未拼棱，先挑最顺手的一条用切层 + 翻棱合并并存到侧面。",
                        "再解决第 2 条棱，把剩余问题收敛到前左、前右两条棱（L2E）。",
                        "识别 L2E 形态，执行对应公式一步完成最后两条棱。",
                    ],
                    mistakes: [
                        "L4E 阶段忘记还原中心，做到最后两棱才发现侧面中心错位。",
                        "L2E 摆位不对就套公式，结果两棱互换失败。",
                    ],
                    formulaRefs: [{ puzzle: "5x5", cat: "L2E", limit: 4 }],
                    training: [
                        { label: "训练：五阶 L2E", puzzle: "5x5", group: "组棱", cat: "L2E" },
                    ],
                },
                {
                    id: "big-555-parity",
                    project: "5x5",
                    title: "5×5 进阶：末棱奇偶与三阶衔接",
                    brief: "识别并快速处理五阶单棱翻棱（Edge Parity），流畅衔接三阶阶段。",
                    goal: "熟练掌握五阶末棱奇偶公式，并养成末棱阶段提前观察十字的习惯。",
                    points: [
                        "五阶奇偶出现在组棱最后一条棱：中棱正常、两侧翼棱翻转互换（Edge Parity）。",
                        "单棱翻棱公式与四阶 OLL Parity 结构相近，注意宽层 Rw / Lw / 3Rw 的层数。",
                        "做最后一条棱或奇偶公式时，顺带观察白底棱块位置，无缝进入三阶 Cross 与 F2L。",
                    ],
                    steps: [
                        "完成倒数第二条棱后，检查最后一条棱是否出现两翼翻转（单棱奇偶）。",
                        "把奇偶棱摆到前上槽（UF），执行顺手的五阶单棱翻棱公式。",
                        "奇偶修正后立即按三阶 CFOP 还原，尽量减少整体转体。",
                    ],
                    mistakes: [
                        "末棱奇偶没处理完就直接进入三阶阶段，做到顶层才发现棱块翻不过来。",
                        "公式中 3Rw 与 Rw 混淆，导致中心块错位。",
                    ],
                    formulaRefs: [{ puzzle: "5x5", cat: "五阶奇偶", limit: 4 }],
                    training: [
                        { label: "训练：五阶奇偶", puzzle: "5x5", group: "奇偶", cat: "五阶奇偶" },
                    ],
                },
                {
                    id: "var-666",
                    project: "6x6",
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
            filters: [
                { id: "megaminx", name: "五魔方" },
                { id: "pyraminx", name: "金字塔" },
                { id: "skewb", name: "斜转" },
                { id: "sq1", name: "SQ1" },
            ],
            lessons: [
                {
                    id: "var-megaminx",
                    project: "megaminx",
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
                    project: "pyraminx",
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
                    project: "skewb",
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
                    project: "sq1",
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
                    project: "sq1",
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
