# CFOP 多阶段求解器

Cross / XCross / XXCross / XXXCross / F2L 五个阶段全部求最少步。 Lehmer 排列编码紧凑表示;共轭变换让 4 个 F2L 槽位共用一份剪枝表; 阶段间下界传播跳过低于前置阶段最优的所有无效迭代。 1,200,000 条 WCA 历史打乱 × 5 阶段 × 6 视角 = 3,600 万次最优搜索, 量化颜色中性的边际收益。

`Cross → XCross → F2L`


## 问题定义

3×3×3 魔方有 8 个角块、12 个棱块和 6 个固定中心块,中心面相对方位固定。排除上层中心三色对应的等价旋转后,合法状态总数为

`|Cube| = 8! · 3^{8} · 12! · 2^{12} / 12 ≈ 4.3252 × 10^{19}.`

分母 12 来自"绕上层中心三色的整体方位"等价类:每个魔方状态可绕 z 轴 (4 个 90° 朝向) 配合上下层选择 (3 种垂直定向) 得到 12 个物理上相同但表示不同的拷贝,故除掉。

CFOP (Fridrich method) 把还原分成四步:**C**ross (底层十字)、**F2L** (First Two Layers,前两层完成)、**O**LL (Orientation of Last Layer,顶层色向归一)、**P**LL (Permutation of Last Layer,顶层归位)。前两步是几何性最强、状态空间最大、对解法长度最敏感的部分。CubeRoot 的 std solver 把第一块从底十字到完整 F2L 切成五个最优子目标:

- **Cross**:设底面颜色为 D。把 4 条底层棱块各自归位且色向正确,底面呈十字形。完成后该 4 棱状态固定,记作集合 **X₀**。状态空间 |Cross| = 190,080(见 §05)。
- **XCross**:Cross 加 1 对 F2L (1 角 + 1 棱),即第一对 F2L 与十字同时完成。
- **XXCross** / **XXXCross**:Cross 加 2 / 3 对 F2L,槽位组合在 4 选 2 / 4 选 3。
- **F2L (XXXXCross)**:Cross 加 4 对 F2L,整个底两层完成。

距离度量采用 HTM (Half-Turn Metric):U / U' / U2 都算 1 步。给定打乱 s 和目标集 G,我们要求最小步数

`d(s, G) = min { |alg| : alg(s) ∈ G }`

5 个阶段的精确最优、不是近似;6 视角全跑用于颜色中性分析;单解平均 5 ns 摊销,可在一台 PC 上 24 小时内跑完 240 万样本 × 5 阶段 × 6 视角 = 7,200 万次最优搜索。

### 主要工作四项

1. 把 Cross / XCross / F2L 的最少步数问题**建模为子状态空间上的最短路径搜索**,并设计紧凑的整数索引编码方案。
2. 构造移动表与剪枝表的**预计算流水线**,分析 4-bit 紧凑存储与逆向 BFS 填充的具体实现。
3. 剖析 std 求解器在多槽位 F2L 阶段的实现细节 —— **共轭变换 (Conjugation)、槽位排序与早退 (Early Exit)、邻接/对角两类 Huge 剪枝表协同使用,以及 5 阶段间的下界传播**。
4. 在 1,200,000 条 WCA 历史打乱 + 1,271,727 条 WY 轴困难子集 (合计 ~240 万样本) 上做大样本统计,**量化颜色中性的边际收益**,并经验上验证立方对称性。


## 为什么暴力搜索不可行

朴素 BFS 在每个节点扩展 18 个动作 (6 面 × 3 旋转)。考虑邻接动作之间的合法性约束 (同面连续动作合并、对面动作排序去重) 后,实际分支因子约 **13 ~ 15**。Cross 的最优步数在 **4 ~ 8** 之间,XCross 在 **5 ~ 9** 之间,F2L 最多可达 15。指数估算:

`13^{8} ≈ 8.16 × 10^{8},   13^{12} ≈ 2.33 × 10^{13},   13^{15} ≈ 5.12 × 10^{16}.`

深度 12 时已达 **23 万亿** 节点,即使单节点处理只需 1 ns,也要 **6 小时**以上 — 而这只是一条打乱、一个阶段、一个视角的成本。240 万打乱 × 5 阶段 × 6 视角 = 7,200 万次最优搜索的实验规模下纯暴力法不可行。两个杠杆把它压回可行:

1. 把动作下一步的 **状态转移** 预计算成移动表,运行时 O(1)。
2. 把每个状态到目标的 **真实最优下界** 预计算成剪枝表,IDA* 据此剪枝。下界严格 admissible,所以保证返回最优。


## 图论建模

令动作集合

`M = { U, U', U2, D, D', D2, R, R', R2, L, L', L2, F, F', F2, B, B', B2 }.`

每个合法状态 s ∈ V,边 (s, s') ∈ E 当且仅当存在 m ∈ M 使 m(s) = s'。**18 种基础转动两两形成 9 对互逆**(U 与 U' 互逆,U2 自身互逆,以此类推):从 s 可达 s' 必能反向回到 s,因此 G = (V, E) **可视为无向图,边权全为 1**。求 Cross 最优步数等价于在该图中,从初始状态 s 到目标顶点集 `G_cross`(所有 Cross 已完成的状态)的最短路径长度。可达性约束在合法子集上 (双面合并、对面动作排序),实际分支降到 12 ~ 15。

合法分支过滤的源代码 (cube_common.cpp):

```cpp
// 编号约定: 0:U 1:D 2:L 3:R 4:F 5:B; face = i / 3
// 同面 (i/3 == prev/3) 直接禁掉 — 后一个动作会和前面合并;
// 对面 (axis 相同) 强制 prev 编号大 — 给对面对儿排个序去重。
for (int prev = 0; prev <= 18; ++prev) {
  for (int i = 0; i < 18; ++i) {
    bool bad = (prev < 18) && (
        i/3 == prev/3 ||
        ((i/3)/2 == (prev/3)/2 && (prev/3) % 2 > (i/3) % 2));
    if (!bad) valid_moves_flat[prev][cnt++] = i;
  }
}
```

结果是 `valid_moves_count[prev]` 落在 12 ~ 15,比朴素 18 节省 17 ~ 33% 的节点扩展;在 IDA* 深度 12 ~ 15 时这是 1 ~ 2 个数量级的整体减少。prev = 18 是"无前驱"哨兵,起始节点直接给 18 个完整选择。


## 五种分析器变体

同一份移动表 + 剪枝表基础设施,通过修改目标定义产生五种分析器:

| 变体 | 可执行文件 | Cross 目标 | 差异说明 |
| --- | --- | --- | --- |
| `std` | `std_analyzer.exe` | 标准 Cross | 本文主目标(无附加约束),5 阶段精确最优 |
| `pseudo` | `pseudo_analyzer.exe` | 伪 Cross | 允许底面 D 层任意转动 (90/180/270°),目标更松 |
| `pair` | `pair_analyzer.exe` | Cross + 1 Pair | Cross 同时完成 1 组 F2L,目标更严 |
| `pseudo_pair` | `pseudo_pair_analyzer.exe` | 伪 Cross + Pair | 上述两者结合 |
| `eo_cross` | `eo_cross_analyzer.exe` | EO + Cross | Cross 同时使所有 12 棱块色向归零 |

本页聚焦 `std` 求解器:其目标定义最贴近实际竞速场景中的 Cross / XCross 概念,也是其他变体的**基线**。其他变体仅在最后做简要对比 (见下表)。

WCA 1.2M 样本下五个变体在 Cross / XCross 阶段的均值对比 (BGORWY 完全色中性):

| 变体 | Cross 均值 | Cross 中位 | XCross 均值 | XCross 中位 | Δ vs std/Cross |
| --- | --- | --- | --- | --- | --- |
| std | 4.811 | 5 | 6.536 | 7 | 0 |
| pseudo | 4.308 | 4 | 5.530 | 6 | −0.503 |
| pseudo_pair | 4.506 | 5 | 5.806 | 6 | −0.305 |
| pair | 5.371 | 5 | 7.124 | 7 | +0.560 |
| eo_cross | 6.427 | 7 | 7.813 | 8 | +1.616 |

变体的应用场景与等价关系:

- **pseudo** 把"D 层任意 90/180/270° 转动"算作完成,平均比 std 节省 ~0.5 步。在某些进阶速拧体系 (例如允许 D 层错位的 **EOCross+1**、**转板盲拧**) 中作为预备阶段使用。
- **pair** 在 std Cross 基础上还要求同时完成 1 组 F2L 配对 —— 事实上等价于 std 的 XCross 阶段固定槽位的子目标。三元不等式严格成立:`std/Cross < pair/Cross < std/XCross` (4.811 < 5.371 < 6.536)。
- **eo_cross** 在 std 基础上额外要求所有 12 棱块色向归零 (Edge Orientation),约束最严,平均步数比 std 多 1.6 步。这是 ZZ 体系 (由 **Zbigniew Zborowski** 提出的速拧体系) 的标准首块定义。
- 4 类变体的算法骨架与 std **完全一致**,差异仅在剪枝表的目标状态、状态空间维度,以及部分专用移动表 (例如 EO 涉及 mt_eo12)。同一份 Lehmer / 移动表 / 剪枝表 / IDA* / 共轭 / 阶段间传播的脚手架在四个变体上零修改复用。


## 子状态空间精确大小

Cross 关注 4 条底棱 (在标准方位下为 E8, E9, E10, E11)。每条棱有 12 个位置 × 2 个朝向 = 24 个 slot/orientation,且 4 条棱互不相同,所以

`|Cross| = 24 · 22 · 20 · 18 = 190,080.`

XCross 在 Cross 基础上添加 1 对 F2L 块 (1 角 + 1 棱),分别 24 个状态:

`|XCross| = 190,080 · 24 · 24 = 109,486,080 ≈ 1.09 × 10^{8}.`

XXCross 加 2 对 F2L:

`|XXCross| = 190,080 · 24^{2} · 24^{2} ≈ 6.30 × 10^{10}.`

到 XXXCross / F2L 全状态空间已经过大,无法存为单一表。这是为什么后面要引入 "Huge 邻接 / 对角剪枝表" + 共轭变换让 4 个槽位共用一份预计算 (§10 / §12)。


## Lehmer 排列编码

### 单棱、单角的状态值

每个棱块的状态由它**当前所在的槽位编号 p** 与**色向 o** 联合决定:

`v_edge = 2p + o,   p ∈ {0, ..., 11},  o ∈ {0, 1}.`

这编码下单棱共 12 × 2 = 24 种状态,对应代码常量 `StateSpace::EDGE = 24`。单角类似:

`v_corn = 3p + o,   p ∈ {0, ..., 7},  o ∈ {0, 1, 2}.`

同样是 8 × 3 = 24 种状态 (`StateSpace::CORNER = 24`) — Cross / XCross / F2L 阶段用到的所有单块编码都建立在这两个 24 之上。

### 多块组合:Lehmer 编码

稀疏数组直接索引浪费严重:Cross 4 条棱朴素索引 24^{4} = 331,776 个槽,实际只有 190,080 个合法状态 (利用率 ~57%)。Lehmer 编码 (factorial number system) 把"从 n 个元素中按顺序选 k 个排列"压成 [0, P(n,k)) 的紧凑整数。对 Cross:

`|Cross| = P(12, 4) · 2^{4} = 11,880 · 16 = 190,080.`

具体规则:对长度 n 的部分排列 (a₀, ..., a_{n−1}) 按字典序排好,Lehmer 编码就是这段排列在字典里的"页码"。一个最小的例子:从 {0, 1, 2} 中取 2 个元素的有序排列共 P(3, 2) = 6 种,字典序:

`(0,1) → 0,  (0,2) → 1,  (1,0) → 2,  (1,2) → 3,  (2,0) → 4,  (2,1) → 5.`

编码无须逐个翻查:对每一位 a_i,先数出"该位左侧已使用、且比 a_i 小"的元素个数 t_i;则 a_i 在"剩余可选元素列表"中的排名是 a_i − t_i,把这一排名乘以"剩余位数对应的阶乘权重",累加即得整数秩。例如对排列 (1, 2):a₀ = 1 排名 1,权重 P(2,1) = 2,得 1×2 = 2;a₁ = 2(左侧已用 1,排名为 2 − 1 = 1),权重 P(1, 0) = 1,得 1;合计 3,与字典序 (1, 2) → 3 一致。

一般形式 (从 n 个元素中选 k 个排列):

`index = Σᵢ (aᵢ − tᵢ) · P(n − 1 − i, k − 1 − i).`

实现把"位置编码"与"朝向编码"分开:n 个朝向位 (c = 2 或 3) 直接做 c 进制位编码;然后从原数组里把朝向位除掉,再对剩下的"位置数组"按 Lehmer 累加得到位置编码;最后线性合成。三个参数:

- `c` = 朝向基数(棱 c = 2,角 c = 3)
- `pn` = 该类型块的总数(棱 pn = 12,角 pn = 8)
- `n` = 参与编码的块数(Cross 用 4 条棱,XCross 加 1 角 + 1 棱)

`base_array` 与 `c_array` 是预计算的阶乘进制权重表 (在程序启动时初始化),分别给出"剩余位数对应的排列权重"与"剩余位数对应的朝向 c 进制权重"。

```cpp
int array_to_index(const vector<int>& a, int n, int c, int pn) {
  int idx_p = 0, idx_o = 0, tmp;
  // (1) orientation: low c-ary digits
  for (int i = 0; i < n; ++i)
    idx_o += (a[i] % c) * c_array[c][n - i - 1];
  // (2) position: Lehmer code over a[i] / c
  vector<int> pa = a;
  for (int i = 0; i < n; ++i) pa[i] /= c;
  for (int i = 0; i < n; ++i) {
    tmp = 0;
    for (int j = 0; j < i; ++j)
      if (pa[j] < pa[i]) tmp++;
    idx_p += (pa[i] - tmp) * base_array[24 / pn][i];
  }
  return idx_p * c_array[c][n] + idx_o;
}
```

解码是逆过程:取出 c 进制朝向位,再用一个递减的"剩余元素列表"按 Lehmer 系数还原原排列。整个编码-解码是双射,因此剪枝表的每一格都对应唯一一个真实状态,无空洞,无碰撞。

### Cross 的双半组拆分

整体把 4 棱编码 190,080 用作单一索引,剪枝表 ~93 KB 单看可行;但在更高阶搜索中要把它与 Corner / Edge 维度做笛卡尔积,加上 mt_edge4 的 24 步幅形态后体积会迅速膨胀。Cross 求解器换用轻量替代:把 4 棱分成两个互不相交的半组 {E8, E9} 与 {E10, E11},各用 EDGE2 编码独立索引:

`|S_Edge2| = 24 · 22 = 528,   528 · 528 = 278,784 ≈ 140 KB.`

```cpp
constexpr int EDGE2          = 528;     // 单半组的状态空间大小
constexpr int EDGE2_A_SOLVED = 416;     // {E8, E9}   的 Lehmer 秩 × 2² = 104×4
constexpr int EDGE2_B_SOLVED = 520;     // {E10, E11} 的 Lehmer 秩 × 2² = 130×4
constexpr int CROSS_SOLVED   = 187520;  // 整 Cross 已解状态的整体索引
```

Cross 阶段的剪枝表 pt_cross 直接以二元索引 (i₁, i₂) 编址:

`idx_cross = i₁ · EDGE2 + i₂,   i₁, i₂ ∈ [0, 528).`

拆分的合理性在于两个半组占据互不相交的槽位集 (E8、E9 vs E10、E11),不存在"位置冲突",所以可以独立编码而不丢失任何信息;同时大幅降低与 Corner / Edge 维度联合时的存储压力。


## 移动表 (Move tables)

每次状态转移用物理几何变换计算的复杂度是 O(n)(n 是被追踪的块数),IDA* 深度 12 时累计可达 10¹³ 量级,几何变换在这一规模下不可接受。把"状态索引 + 动作 → 新状态索引"提前打表成数组,**用 O(|S|·|M|) 的额外内存换 O(1) 的转移速度**:

`mt[s · |M| + m] = T(s, m).`

在 IDA* 内层循环常见的访问模式是"读完表立刻进入下一层":下次查表时 s 是上次 mt[...] 的返回值。若每次都做 s × |M| 乘法,18 这种非 2 的幂数无法位移优化,引入非必要开销。源码 `createMultiMoveTable` 让移动表存储"**已乘 |M| 的偏移量**"而非原始索引,链式查表只剩加法:

`s_next = mt[s_cur + m].`

其中 s 始终保持"已乘 |M|"状态。源码 `createMultiMoveTable` 中 `mt[18·tmp + inv[j]] = i` (反向填充时使用) 即体现这一约定,每个状态实际占用 18 个数组槽位。

### mt_edge4 的特殊步幅

对 std 求解器的**搜索热路径** (XCross search_1),每个节点需查三张表:Cross 4 棱联合表 mt_edge4 + F2L 1 角 mt_corn + F2L 1 棱 mt_edge。若三者均为 18 步幅,索引合成时还要做几次乘法。源码把 mt_edge4 设计成 **24-步幅**(由 `createMultiMoveTable2` 而非 `createMultiMoveTable` 生成):每条 cell 存 `next_index × 24`。

之所以选 24 这个数字,是因为 **24 恰好等于单角块状态数,也等于单棱块状态数**(见 §06 的 EDGE = 24 / CORNER = 24)。这样在 search_1 中,Cross 状态的下一值 `n_i1` 已经预乘了 24,可以直接与 [0, 24) 的 Corner 索引相加,得到「Cross_idx × 24 + Corner_idx」的联合坐标;再乘 24 加 Edge 索引,即可得到三维联合索引,**全程仅一次乘法**。代价是 mt_edge4 比同形态的 18 步幅版本多用 (24 − 18) / 18 ≈ 33% 的内存,约 4.3 MB,可以接受。

| 表 | 追踪对象 | \|S\| | 步幅 | 条目数 |
| --- | --- | --- | --- | --- |
| mt_edge | 单棱块 | 24 | 18 | 432 |
| mt_corn | 单角块 | 24 | 18 | 432 |
| mt_edge2 | 2 棱块组 (Cross 半组) | 528 | 18 | 9,504 |
| mt_edge3 | 3 棱块组 | 10,560 | 18 | 190,080 |
| mt_corn2 | 2 角块组 | 504 | 18 | 9,072 |
| mt_corn3 | 3 角块组 | 9,072 | 18 | 163,296 |
| mt_edge4 (× 24) | 4 棱块组 (整 Cross) | 190,080 | 24 | 4,561,920 |
| mt_edge6 | 6 棱块组 (Huge 表配合) | 42,577,920 | 18 | 766,402,560 |

mt_edge6 单表约 3 GB,运行时通过 mmap 映入只读地址空间,避免一次性塞进 RAM 又能享受 OS 页缓存。**其余 7 张表全部常驻内存**。所有 `.bin` 文件由 `table_generator.exe` 离线一次性预生成,存放在 `tables/` 目录下;搜索器启动时直接 load,无需运行时计算。


## 剪枝表 (Prune tables)

对每个 (索引化的) 子状态 s,存"它到目标集的真实最短路径长度" h(s)。在 IDA* 的某次深度 D 迭代里,若已经走了 g 步且 g + h(s) ≥ D,则当前分支不可能在 D 步内到达目标,直接剪枝并回溯。条件叫 **admissibility**:

`∀ s: h(s) ≤ d(s, goal).`

若 h 永不高估真实距离 (admissible),IDA* 在第一个找到的解处必为全局最优解;**否则只能保证近似解**。这是本求解器在所有阶段使用"逆向 BFS 算出的精确子状态距离"作为 h 的根本原因 —— 距离值即是该子空间内的真实最短路径,严格 ≤ 真实距离。

逆向 BFS 填表 (源码 `prune_create.cpp::createPTCrossCE`):从目标集开始标 0,每轮把所有"标了 d 且邻居还未标"的 **18 种逆操作**邻居赋 d+1,直到表满。并发用 OpenMP + CAS 写入避免锁,新增计数为 0 时提前终止:

```cpp
tmp[start_idx] = 0;
for (int d = 0; d < depth; ++d) {
  int nd = d + 1;
  #pragma omp parallel for reduction(+ : cnt)
  for (long long i = 0; i < total; ++i) {
    if (tmp[i] != d) continue;
    // expand 18 neighbours of i
    for (int j = 0; j < 18; ++j) {
      long long ni = move_table_lookup(i, j);
      unsigned char expected = 255;
      __sync_val_compare_and_swap(&tmp[ni], expected, nd);
    }
  }
}
```

std 各阶段实际最大距离都 ≤ 12 (F2L 也只在 W 视角下能达到 15),4-bit (0 ~ 15) 足够表示,**一个字节存两格,存储减半** — 对动辄数十 MB 到 10 GB 的剪枝表非常关键。源码 `prune_tables.h` 中的访问宏:

```cpp
inline int get_prune(const unsigned char* table, long long index) {
  return (table[index >> 1] >> ((index & 1) << 2)) & 0xF;
}

inline void set_prune(vector<unsigned char>& table, long long index, int value) {
  int shift = (index & 1) << 2;
  table[index >> 1] &= ~(0xF << shift);
  table[index >> 1] |= (value & 0xF) << shift;
}
```

`index >> 1` 是字节地址,`(index & 1) << 2` 是 0 或 4 的左移量,决定使用低 4 位还是高 4 位;`& 0xF` 取出 4-bit 值。

| 剪枝表 | 子状态 | 索引空间 | 存储 (4-bit) | 加载方式 |
| --- | --- | --- | --- | --- |
| pt_cross | Cross 4 条棱 | 278,784 | ~ 140 KB | 常驻内存 |
| pt_cross_C4E0 | Cross + 1 角 + 1 棱 (XCross) | 1.09 × 10^{8} | ~ 52 MB | 常驻内存 |
| pt_cross_C4C5E0E1
(Huge NB) | Cross + 邻接 2 角 2 棱 | ~ 2.14 × 10^{10} | ~ 10 GB | mmap 按需访问 |
| pt_cross_C4C6E0E2
(Huge DG) | Cross + 对角 2 角 2 棱 | ~ 2.14 × 10^{10} | ~ 10 GB | mmap 按需访问 |

### Admissibility 与最优性证明

由于剪枝表存储的是**子状态空间内的精确最短距离**,记为 `h*`。对完整魔方状态 s,投影到子状态空间上得 `s_sub`,我们使用 `h(s) = h*(s_sub)` 作为启发值。原空间的最短路径只会比子空间长(因为原空间有**更多**约束 — 子空间忽略了部分块),所以:

`h(s) = h*(s_sub) ≤ d(s, G).`

即 h 永不高估,admissibility 严格成立。再结合 IDA* 的迭代加深性质(从初始下界开始,每轮深度上限 +1 重做 DFS),可以证明:**第一次成功找到目标的 D 即为该打乱的最优步数**。这正是本求解器结果可信赖性的数学基石。


## IDA* 搜索循环

IDA* (Iterative Deepening A*) 由 Korf 于 1985 年提出,用以解决 A* 算法在大状态空间上内存开销过大的问题。其核心思想是把**深度优先搜索 (DFS) 的线性内存占用**与 **A* 的启发式剪枝**相结合:

- 每轮设定深度上限 D,执行带启发式剪枝的 DFS;
- 若深度 D 内未找到解,令 D ← D + 1,重新搜索;
- 由于搜索是单链路 DFS,空间复杂度仅 O(D)。

对每个节点 s,递归前先查 h(s),若 g + h(s) ≥ D 则剪枝。表面看每轮 D 都从根重做搜索似乎冗余,**但实际由于搜索深度按指数增长,最深一轮通常占总用时 95% 以上,重做开销可忽略**。

### 算法伪代码

```cpp
function IDA_STAR(s_root):
  D ← h(s_root)                     // 初始深度上限
  while True:
    found, new_D ← DFS(s_root, 0, D)
    if found: return D              // 找到解, 即为最优
    if new_D = ∞: return None       // 不可达
    D ← new_D

function DFS(s, g, D):
  if g = D and s ∈ goal: return (True, _)
  f ← g + h(s)
  if f > D: return (False, f)       // 超出深度, 记录下次的最小 f
  next_D ← ∞
  for m in valid_moves[prev]:
    s' ← move_table[s, m]
    found, t ← DFS(s', g + 1, D)
    if found:    return (True, _)
    next_D ← min(next_D, t)
  return (False, next_D)
```

源码中并未显式记录 `next_D`,而是直接以 `D = h(s_root); D ≤ MAX; D++` 的 `for` 循环递增,因为各阶段的最大深度有先验上界 (Cross ≤ 8, XCross ≤ 12, F2L ≤ 15)。这一简化牺牲了"精确跳过中间无效深度"的小优化,换取实现的极度简洁。第一次命中即是最优解,因为剪枝下界 admissible。

### Cross 求解器:cross_solver.h

把上面三件事 (移动表、剪枝表、IDA*) 落到 71 行 C++ 上,就是 std_analyzer 里最简洁的组件 `CrossSolver`:

```cpp
struct CrossSolver {
  const int *p_mt_edge2;
  const unsigned char *p_pt;          // Cross 剪枝表

  CrossSolver() {
    p_mt_edge2 = MoveTableManager::getInstance().getMTEdge2Ptr();
    p_pt       = PruneTableManager::getInstance().getCrossPTPtr();
  }

  bool search(int i1, int i2, int depth, int prev) {
    const int *moves = valid_moves_flat[prev];
    const int  count = valid_moves_count[prev];
    for (int k = 0; k < count; ++k) {
      int m    = moves[k];
      int n_i1 = p_mt_edge2[i1 + m];                              // (a)
      int n_i2 = p_mt_edge2[i2 + m];                              // (a)
      long long idx = (long long)n_i1 * StateSpace::EDGE2 + n_i2; // (b)
      if (get_prune(p_pt, idx) >= depth)  continue;               // (c)
      if (depth == 1)                     return true;            // (d)
      if (search(n_i1 * 18, n_i2 * 18, depth - 1, m))             // (e)
        return true;
    }
    return false;
  }
};
```

- **(a) 双查表**:i₁、i₂ 已经预乘 18,直接 + m 得新偏移量,无乘法。
- **(b) 索引合成**:idx = n_i₁ × 528 + n_i₂,得到剪枝表的一维偏移。n_i₁ 是除以 18 后的真实索引,这里需要一次乘法。
- **(c) 启发式剪枝**:若 h(s') ≥ depth,路径不可能在剩余步数内完成,跳过。
- **(d) 提前判断**:当 depth = 1 且 h = 0(在 (c) 处即被检测出),意味着当前转动恰好把状态送到 Cross 完成态,直接返回成功。
- **(e) 递归**:状态偏移再乘 18 (变回"已乘步幅"形态),depth 减 1,prev 设为 m。

### 逆向编码:get_stats 怎么把打乱变成初值

调用 `search` 之前要把打乱公式对应的魔方状态编码为 (i₁, i₂)。最自然的做法是模拟出乱序后的物理状态再编码,但 std_analyzer 用了一个更简洁的逆向技巧:**从已解 Cross 状态 (i₁, i₂) = (EDGE2_A_SOLVED, EDGE2_B_SOLVED) 出发,依次对打乱公式的每一步走移动表** —— 这与"先施加打乱再编码"等价,因为移动表本身就是状态空间内的双射。

```cpp
vector<int> get_stats(const vector<int>& base_alg,
                      const vector<string>& rots) {
  vector<int> res(rots.size(), 0);
  for (size_t i = 0; i < rots.size(); ++i) {
    auto alg = alg_rotation(base_alg, rots[i]);
    int i1 = StateSpace::EDGE2_A_SOLVED;     // 416
    int i2 = StateSpace::EDGE2_B_SOLVED;     // 520
    for (int m : alg) {                       // 逐步施加打乱
      i1 = p_mt_edge2[i1 * 18 + m];
      i2 = p_mt_edge2[i2 * 18 + m];
    }
    long long idx = (long long)i1 * StateSpace::EDGE2 + i2;
    int d_min = get_prune(p_pt, idx);         // 启发式下界
    if (d_min == 0) continue;                 // Cross 已完成
    for (int d = d_min; d <= 8; ++d) {        // IDA* 迭代加深
      if (search(i1 * 18, i2 * 18, d, 18)) {  // prev=18 表示无上一步
        res[i] = d;
        break;
      }
    }
  }
  return res;
}
```

这一手的好处是**不需要再写"物理状态 → 编码"的转换代码**,整个分析器都可以基于"初始状态 + 打乱序列"这一抽象。rots 参数是颜色中性 6 视角列表 (见 §15)。

### search_1:XCross 的三维搜索

把上面的 Cross 求解器升级到 XCross,需要同时追踪 (i₁ Cross 半组、i₂ Cross 半组、F2L 1 角、F2L 1 棱)。代码里抽象成 search_1,槽位用 s1 表示;(a) 共轭变换、(b) mt_edge4 24 步幅、(c) 三表索引合成 是三个关键点:

```cpp
bool search_1(int i1, int i2, int i3, int s1, int depth, int prev) {
  const int *moves = valid_moves_flat[prev];
  const int  count = valid_moves_count[prev];
  for (int k = 0; k < count; ++k) {
    int m  = moves[k];
    int m1 = conj_moves_flat[m][s1];                 // (a) 共轭
    int n_i1 = p_mt_edge4[i1 + m1];                  // (b) Edge4: 24-步幅
    int n_i2 = p_mt_corn [i2 + m1];                  //     Corner: 18-步幅
    int n_i3 = p_mt_edge [i3 + m1];                  //     Edge:   18-步幅
    long long idx = (long long)(n_i1 + n_i2) * 24 + n_i3;  // (c)
    if (get_prune(p_pt_cross_C4E0, idx) >= depth) continue;
    if (depth == 1) return true;
    if (search_1(n_i1, n_i2 * 18, n_i3 * 18, s1, depth - 1, m))
      return true;
  }
  return false;
}
```

- **(a) 共轭变换**:m₁ = conj_moves_flat[m][s₁],把转动 m 在 s₁ 槽位视角下映射为该视角下的等价转动,使全部 4 个 F2L 槽位都可以共用同一份剪枝表。详 §10。
- **(b) 三表查询**:mt_edge4 是步幅 24 的特殊表,直接返回「下一个 Cross 状态 × 24」;mt_corn 与 mt_edge 都是步幅 18 的标准表,返回原始索引。
- **(c) 索引合成**:n_i₁ 已含 ×24 因子,加 n_i₂ (角 0..23) 即「Cross_idx × 24 + corner_idx」的复合,再乘 24 加 n_i₃ (棱 0..23) 即三维索引,全程仅一次乘法。


## 共轭变换 (conjugation)

F2L 有 4 个槽位:BL / BR / FR / FL。如果给每个槽分别建一份剪枝表,Huge 表就要 4 份 × 10 GB = 40 GB。利用 y 轴 90° 旋转把所有槽位映射到同一个"参考槽 (槽 0)":

`m' = conj_moves_flat[m][k],   k ∈ {0, 1, 2, 3}.`

对槽位 k 求解时不改打乱、不改表,只把走的动作 m 替换成共轭动作 m'。映射规则非常具体:

- `y`: F→L→B→R→F (侧面循环 90°)
- `y2`: F↔B,L↔R
- `y'`: F→R→B→L→F (逆向)
- U / D 面动作不变

整张 `conj_moves_flat` 是 18 × 4 的预计算表,在 `cube_common.cpp::init_matrix` 中通过遍历 18 种 move 配合 y / y² / y' 的转换规则一次性算出。运行时一次索引解决。其几何意义可表述为:**U → U,D → D**(顶 / 底面动作不变),而 **R / L / F / B** 在每次 90° 顶面旋转下按 **R → F → L → B → R** 循环映射,具体保留 **90° / 180° / -90° 后缀类型不变**(例如 R2 映射到 F2 而不是 F)。这是 std 求解器最关键的一个对称性利用,把 4 × Huge 砍到 1 × Huge。


## 槽位排序 + 早退

XCross 在 4 个槽位中取最小:实际只想要 min_k h(s, k)。先用 O(1) 的剪枝表查询为每个槽位拿到下界 h_k,把 4 个候选按 h_k 升序排序,然后顺序跑 IDA*:

```cpp
sort(tasks, [](auto& a, auto& b){ return a.h < b.h; });
int current_best = 99;
for (auto& t : tasks) {
  if (t.h >= current_best) break;          // (1) 下界已超过现存最优,跳过
  int max_search = min(12, current_best - 1);
  int res = 99;
  if (t.h > 0) {
    for (int d = t.h; d <= max_search; ++d) {
      if (search_1(...)) { res = d; break; }
    }
  } else res = 0;
  if (res < current_best) current_best = res;
}
xc_min[r] = current_best;
```

(1) 行是早退:已经找到某槽 7 步解,后续槽位下界 ≥ 7 就完全跳过。 数据:WCA XCross 均值 6.54、std 0.69,在 BGORWY 视角下 mode = 7 占 54.20%。**约 50% 的打乱在第 1 个槽位就找到 ≤ 7 的解,后续 3 个槽位的 IDA* 深度被 `min(12, current_best - 1)` 压到 6,大量节点被排除。**绝大多数样本只跑 1 ~ 2 个槽位就拿到答案。


## Huge 邻接 / 对角剪枝表

XXCross 在 4 个槽位中两两组合 = 6 对。F2L 4 槽 = 4 选 2 = 6 对;XXXCross 4 选 3 = 4 选 1 (剩下的) 也是 4 种情况。怎样让这"任意一对"都共享一份预计算?根据两槽位的相对几何关系,把所有对儿分成两类:

- **Neighbour (邻接, NB)**:两槽相邻 (slot 差为 ±1 mod 4)。例 BL+BR,FR+FL。共 4 对。
- **Diagonal (对角, DG)**:两槽对角 (slot 差为 2 mod 4)。例 BL+FR,BR+FL。共 2 对。

各做一张 Huge 剪枝表:NB 用 pt_cross_C4C5E0E1 (Cross + 邻接 2 对),DG 用 pt_cross_C4C6E0E2 (Cross + 对角 2 对)。配合共轭变换,每对都能对齐到参考几何。空间:

`|Huge| = |EDGE6| · |CORNER2| = 42,577,920 · 504 ≈ 2.14 × 10^{10}.`

4-bit 紧凑存 + mmap 后,每张约 10 GB。**对每条打乱的每个槽位对,先用对应 Huge 表给出一个紧的初始下界,随后 search_2 中每展开一个节点都重新查询该 Huge 表;若返回值 ≥ 当前剩余深度则剪枝。**由于 Huge 表对"整 Cross + 2 槽 F2L 块"联合建模,其给出的**下界比每个槽位单独查 pt_cross_C4E0 之和更紧**,因此能在更浅深度截断大量分支。XXCross 起 search_2 直接走 Huge,后续 XXXCross / F2L 也能复用上界 (作为更弱的下界)。如果机器内存不够,退化到只用 pt_cross_C4E0 也可以,只是剪枝弱,搜索深度变深。

### `search_3` 与 `search_4`:进一步扩展到 3 / 4 槽位

XXCross 已经把整 Cross + 2 个 F2L 槽块联合建模。再往下,槽位数继续增加,几何组合数也增加,但每对槽位之间永远只有 NB 与 DG 两种关系,Huge 表本身不需要新建,只需要枚举所有"槽对"配组。

- **`search_3` (XXXCross, 3 个槽位)**:维护 3 视角的常规 pt_cross_C4E0 剪枝 + **3 对 Huge 表** 查询(C(3,2) = 3 个槽位对)。每对的 NB / DG 类别决定查哪张 Huge。
- **`search_4` (F2L, 4 个槽位)**:同时维护 **4 对相邻 Huge + 2 对对角 Huge = 6 个槽位对**(C(4,2) = 6),完整覆盖 4 槽间所有几何关系。每个搜索节点共做 4 (基础剪枝) + 6 (Huge) ≈ 14 次查表。

从 search_2 到 search_4,每节点的剪枝表查询次数从 **4 张**线性增至 **14 张**;但每加一张更紧的下界,有效剪枝率单调上升,使整体搜索节点数随阶段呈**缓慢增长而非指数爆炸**。这是"用多次精确启发查询换取激进剪枝"的折衷 —— std_analyzer 在 8 核机器上 OpenMP 并行下,几秒钟即可完成单条打乱的 5 阶段 × 6 视角 = 30 次完整最优搜索。

> 5 阶段均值跨越 4.81 / 6.54 / 8.49 / 10.57 / 12.90 步,每对 F2L 平均增加约 2 步


## 阶段间下界传播

关键观察:Cross 是 XCross 的子目标,XCross 又是 XXCross 的子目标,因此

`d(Cross) ≤ d(XCross) ≤ d(XXCross) ≤ d(XXXCross) ≤ d(F2L).`

源码 `get_stats` 按阶段顺序求解,前一阶段的当前视角最优值保存为 `xc_min[r]` / `xxc_min[r]` / `xxxc_min[r]` 三个数组,在下一阶段中作为搜索起始深度的下界。到 XXCross 阶段时,XCross 最优值已经算出;让 IDA* 起步深度 max(h_prune, xc_min[r]) 而不是 h_prune,直接跳过所有"比上一阶段最优还短"的徒劳迭代。XCross = 7 时,XXCross 从 7 起搜,跳过 0 ~ 6 的全部 7 个轮次;**最坏情况下 (XCross = 3 而 XXCross = 14) 可节省 11 轮**。统计 (WCA 数据)上 XCross 与 XXCross 模差通常 ≤ 2,所以 IDA* 在 95% 样本上只跑 1 ~ 3 轮就命中:

```cpp
// XXCross 起搜深度: 不低于前一阶段最优,也不低于自己的剪枝下界
int startD = std::max(h_prune, xc_min[r]);
for (int d = startD; d <= 14; ++d) {
  if (search_2(..., d, ...)) { res = d; break; }
}
```

整体观感:每多一阶段,IDA* 起步深度都接近终点,迭代次数从经典的 ~D 轮压成 ~2 轮。**即使 IDA* 重做的代价中最深一轮通常占 95% 以上(指数级搜索树压在最后一层),跨阶段传播仍能在中等难度打乱上带来约 30% ~ 40% 的额外加速** — 通过把"最后一层"也压在更高的深度起点。这是 std 求解器在 F2L 阶段也能跑得快的核心原因。


## 大样本实验

两个数据集:

- **Set 1 (WCA)**:1,200,000 条来自 WCA 历届比赛的 3×3 打乱 (3×3、单手、盲拧、多盲、最少步、脚拧 6 个项目聚合)。代表真实赛场分布。
- **Set 2 (困难子集)**:1,271,727 条 WY 轴 dual-color XCross 恰好 = 10 步的打乱 (即在白底和黄底都需要满 10 步)。U/D 轴求解器的最坏情况压力测试。

每条打乱跑 5 阶段 × 6 视角 = 30 次最优搜索。总搜索次数 (1.20M + 1.27M) × 5 × 6 ≈ 7,400 万次。结果以 CSV 格式输出,**每行 1 (打乱 ID) + 5 (阶段) × 6 (视角) = 31 列**,后续聚合脚本对 6 个底色子集取 min,推导出 14 种色中性配置 (6 单色 + 3 双色 + 3 四色 + 1 全 CN + 1 基线)。

### WCA std 五阶段汇总

| 阶段 | 子集 | min | max | 均值 | std | p10 | p50 | p90 | p99 | 众数 (占比) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cross | W | 0 | 8 | 5.813 | 0.83 | 5 | 6 | 7 | 7 | 6 (51.24) |
| Cross | WY | 0 | 8 | 5.388 | 0.79 | 4 | 5 | 6 | 7 | 6 (45.27) |
| Cross | BGORWY | 0 | 7 | 4.811 | 0.76 | 4 | 5 | 6 | 6 | 5 (55.40) |
| XCross | W | 1 | 9 | 7.355 | 0.73 | 6 | 7 | 8 | 9 | 8 (44.60) |
| XCross | WY | 1 | 9 | 6.987 | 0.71 | 6 | 7 | 8 | 8 | 7 (58.49) |
| XCross | BGORWY | 1 | 8 | 6.536 | 0.69 | 6 | 7 | 7 | 8 | 7 (54.20) |
| XXCross | W | 4 | 11 | 9.233 | 0.70 | 8 | 9 | 10 | 10 | 9 (51.08) |
| XXCross | BGORWY | 3 | 10 | 8.493 | 0.67 | 8 | 9 | 9 | 10 | 9 (53.00) |
| XXXCross | W | 6 | 13 | 11.314 | 0.68 | 11 | 11 | 12 | 12 | 11 (48.71) |
| XXXCross | BGORWY | 5 | 12 | 10.572 | 0.65 | 10 | 11 | 11 | 12 | 11 (57.93) |
| F2L | W | 8 | 15 | 13.639 | 0.63 | 13 | 14 | 14 | 15 | 14 (61.88) |
| F2L | WY | 8 | 15 | 13.344 | 0.65 | 13 | 13 | 14 | 14 | 13 (49.03) |
| F2L | BGORWY | 8 | 15 | 12.900 | 0.63 | 12 | 13 | 14 | 14 | 13 (66.75) |

> 图 01:WCA 1.2M 样本下,单色白底 Cross 步数分布。众数 6 步占 51.24%,7 步占 18.40%,最大 8 步。

> 图 02:Cross 同打乱 W / WY / BGORWY 三种视角分布并排对比。颜色组扩大,分布整体左移。

> 图 03:XCross BGORWY 分布,众数 7 步占 54.20%,上界 8 步。每条打乱 4 个槽位取 min 之后再 6 视角取 min。

> 图 04:F2L (XXXXCross) BGORWY 分布,众数 13 步占 66.75%,长尾延伸到 15。

> 图 05:5 阶段 BGORWY 分布堆叠对比。相邻阶段均值差呈递增 (+1.73 → +1.96 → +2.08 → +2.33),每加一对 F2L 越来越贵。

读图三个观察:

- **极尖锐的单峰**:45 ~ 67% 样本集中在众数,标准差仅 0.6 ~ 0.8。普通快拧手凭感觉做的"差不多 7 ~ 8 步十字"在统计上是真的 — 但 std 给出的是数学下界。
- **每阶段平均加 ~2 步**:4.81 → 6.54 → 8.49 → 10.57 → 12.90。每加一对 F2L 都比前一对略贵 (+1.73, +1.96, +2.08, +2.33)。
- **Cross 直径 ≤ 8** (单色)、**F2L 直径 = 15**。Cross 8 是 HTM 的 Cross-完美打乱上界,跟历史文献一致;F2L 长尾比 Cross 宽,因为 4 对独立棋子方差累加。

### 阶段递增量 (BGORWY)

| 过渡 | 均值差 |
| --- | --- |
| XCross − Cross | +1.726 |
| XXCross − XCross | +1.957 |
| XXXCross − XXCross | +2.078 |
| F2L − XXXCross | +2.328 |


## 颜色中性的边际收益

颜色中性 (CN) 指"快拧手在 6 个底面颜色里挑最有利的一个开始"。std solver 对每条打乱跑全部 6 视角,然后按子集大小取 min,可量化每加一个轴 / 每加几个颜色具体省多少步。

### 6 视角的物理意义

"以另一颜色为底"等价于对整个打乱公式做一次立方体旋转。源码 std_analyzer.cpp 的旋转列表为:

`rots = { (无), z², z', z, x', x }.`

对应输出 CSV 的 6 列后缀 _z0 / _z2 / _z3 / _z1 / _x3 / _x1,底面颜色分别为 **Y、W、O、R、G、B**。同一条打乱在这 6 个视角下分别求最少步,就拿到一个 6 元组,任何颜色中性子集(单色 / 双色 / 四色 / 全 CN)都对此取 min 即可。

在 alg_rotation 函数中,8 种基本旋转按以下规则变换 move 编号(把每一步打乱重映射,无需触碰状态本身):

```cpp
y  : F→L→B→R→F    (顶面顺时针 90°)
y2 : F↔B,  L↔R
y' : F→R→B→L→F   (逆向)
z  : U→R→D→L→U
z2 : U↔D,  L↔R
z' : U→L→D→R→U
x  : U→F→D→B→U    (右侧顺时针 90°)
x' : U→B→D→F→U
```

### 实现细节:旋转打乱而非旋转状态

两条可能路径:(1) 在状态空间内对索引做对称变换;(2) 直接对输入打乱公式做转动序列变换。后者更易于实现,且与缓存友好 —— std_analyzer 采用后者。`alg_rotation(base_alg, rot)` 把每个 move 编号 i (0..17) 映射为旋转视角下的等价 move,得到的新公式与 base_alg 等价但底色不同,直接交给 search 即可。整个分析器都基于"初始状态 + 打乱序列"这一抽象,不需要再写"物理状态 → 编码"的转换代码。

### 6 → 14 个颜色中性配置的派生

得到 6 元组之后,对 6 个底色子集类型派生 14 种配置:6 个单色 / 3 个双色 (WY, BG, OR) / 3 个四色 (BGOR, ORWY, BGWY) / 1 个三对色 (BGORWY 全 CN) / 还有 1 个保留为基线。每种配置对 6 元组取 min,统计的就是该色中性策略下的真实步数分布。

| 子集 | 基数 | Cross 均值 | 对 W 节省 |
| --- | --- | --- | --- |
| W (单色) | 1 | 5.813 | 0 |
| WY (对色双中性) | 2 | 5.388 | −0.425 |
| BGOR / ORWY / BGWY (四色) | 4 | ~5.020 | −0.793 |
| BGORWY (全 CN) | 6 | 4.811 | −1.002 |

边际收益递减:

- 1 → 2 色 (W → WY):省 **0.425** 步。
- 2 → 4 色 (WY → ORWY):再省 **0.368** 步。
- 4 → 6 色 (ORWY → BGORWY):仅再省 **0.210** 步。

> 图 06:颜色中性节省随子集大小的曲线。第一步增益最大,后续呈典型递减。

结论:dual-axis 颜色中性 (任意一对对色,例如 W-Y 或 B-G) 是性价比最高的训练目标 — 单步学习投入只有 1/3,却拿到 4 色总节省的 53%。从 dual 升到 full CN 平均仅再省 0.58 步,但需要把所有 6 视角的肌肉记忆全部建立。


## 立方对称性的经验验证

理论上 6 个单色底视角 (B / G / O / R / W / Y) 在均匀打乱下应当统计无差。WCA 打乱并非严格均匀 (TNoodle 生成器 + 历史项目加权),所以测出的偏差能用作生成器质量的间接信号。Cross 阶段 6 单色均值:

| 底色 | 均值 | std | p99 |
| --- | --- | --- | --- |
| B | 5.8135 | 0.8258 | 7 |
| G | 5.8115 | 0.8266 | 7 |
| O | 5.8111 | 0.8262 | 7 |
| R | 5.8125 | 0.8262 | 7 |
| W | 5.8129 | 0.8254 | 7 |
| Y | 5.8123 | 0.8261 | 7 |

6 单色均值极差 **0.0025** 步;理论上 3 对对色 (W-Y / B-G / O-R) 也是立方体的轴线,选 W-Y 作双底面与选 B-G、O-R 应当统计上等价。项目对 1,200,000 条 WCA 打乱在 std/Cross 阶段的均值如下 (论文表 10-1):

| 双底面子集 | 均值 | 中位数 | p99 | 样本 |
| --- | --- | --- | --- | --- |
| WY | 5.388 | 5 | 7 | 1,200,000 |
| BG | 5.388 | 5 | 7 | 1,200,000 |
| OR | 5.388 | 5 | 7 | 1,200,000 |

三组均值偏差不超过 **0.001 步**,在 120 万样本的统计噪声范围之内。这从数据上印证了立方对称性,也说明 WCA 历史打乱在 6 个底色方向上的分布是均匀的。

> 图 10:对色双中性 WY / BG / OR 的 Cross 均值分布。三条曲线几乎完美重合。


## 困难子集压力测试

第二个数据集 (xcross_2_col_10f) 是定向收集的"WY-极困难"样本:筛选条件为单白 XCross = 10 且单黄 XCross = 10。这逼着仅 U/D 轴中性的求解器在所有 127 万样本上拿满分 10 步;BG / OR 轴并未受限,因此六色全 CN 下还有缓冲。

| 阶段 | WCA 均值 | 困难均值 | Δ | WCA min | 困难 min |
| --- | --- | --- | --- | --- | --- |
| Cross | 4.811 | 7.678 | +2.867 | 0 | 2 |
| XCross | 6.536 | 8.829 | +2.292 | 1 | 6 |
| XXCross | 8.493 | 10.049 | +1.555 | 3 | 8 |
| XXXCross | 10.572 | 11.808 | +1.236 | 5 | 9 |
| F2L | 12.900 | 13.824 | +0.924 | 8 | 10 |

有意思的"衰减":过滤条件定义在 XCross,但 Cross 阶段的均值偏移 (+2.87) 反而最大 — 因为强制 W-XCross = 10 几乎也强制 W-Cross 触顶 (单白 Cross = 8 占 1,271,514 / 1,271,727 ≈ 99.98%)。后续阶段越向 F2L 偏移越小;F2L 阶段只剩 +0.92,说明 XCross 阶段的长尾不会等比例传递到 F2L。这是 std 求解器的 admissible 下界在实战中"上界传播"的另一面证据。

> 图 07:WCA vs 困难子集,BGORWY 视角下 5 阶段并排。困难集相对偏移在 Cross 处最大,F2L 趋零。

> 图 08:WCA XCross 众数 7 步占 54.20% (绿) vs 困难子集 XCross 众数 9 步占 82.91% (红);整体右移 2 步,正好等于表 11-3 中 XCross 行的 Δ = +2.292。


## 一个具体样本

WCA 历史 ID = 22001 的打乱:

```cpp
B2 U' L2 U F2 L2 D2 L2 U F2 L F2 L D U L' D2 F2' U2 B
```

std 求解器分别对 6 个底面方位求解,得 5 阶段最优步数:

| 阶段 | Y | W | O | R | G | B | min |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Cross | 6 | 6 | 6 | 5 | 7 | 5 | 5 |
| XCross | 7 | 7 | 8 | 7 | 9 | 7 | 7 |
| XXCross | 9 | 10 | 10 | 9 | 10 | 9 | 9 |
| XXXCross | 11 | 11 | 11 | 12 | 12 | 10 | 10 |
| F2L | 14 | 14 | 14 | 13 | 14 | 14 | 13 |

全 CN 下五阶段为 5 / 7 / 9 / 10 / 13。R 视角下 Cross 仅需 5 步;G 视角下 Cross 要 7 步,差出 2 步 — 真实赛场上 CN 选手会在 Pre-inspection 阶段挑出 R 底。F2L 整体 13 步,Cross 占其中 5 ~ 8 步;F2L − Cross = 8 步,大约等于"3 个 F2L pair 加 1 个 XCross 收尾"的几何代价。


## 工程性能 + 结论

四个设计选择决定了 std 求解器既精确又快:

1. **移动表 O(1) 查询**:把 5 ns 摊销到每个搜索节点。
2. **剪枝表 admissible 下界**:既保证最优,又把 IDA* 起步深度顶到几乎接近解。
3. **共轭变换**:把 4 槽位的预计算压成 1 份。
4. **阶段间下界传播**:F2L 的搜索深度被 XXXCross 的最优值顶死,只跑 1 ~ 3 轮。

8 线程 OpenMP 下,std_analyzer 在 1000 条 WCA 打乱上跑完 5 阶段 × 6 视角 ≈ 6 秒;120 万样本约 2 小时 (含 Huge 表 mmap 冷启动)。表预生成阶段约 1 小时,落盘约 25 GB (Huge 表占 20 GB,可在内存吃紧时复制到 SSD 通过 mmap 使用)。**Huge 表通过 mmap 按需载入,绝大部分查询命中操作系统页缓存,不构成瓶颈** — 这是搜索热路径仍能维持 ~5 ns/节点的关键。

1. **正确性**:240 余万条打乱 × 5 阶段 × 6 视角 ≈ 7,400 万次最优搜索中未出现失败或精度异常,实现的正确性得到验证。
2. **颜色中性边际收益**:Cross 阶段从单色到全色平均节省 **1.00 步**。其中**第 1 个新增轴贡献 0.43 步**,后续 4 个轴累计仅贡献 **0.59 步** — 呈典型的边际递减。dual-axis CN 是性价比最高的训练目标。
3. **立方对称性**:120 万样本下 3 对色 (W-Y / B-G / O-R) Cross 均值偏差 < 0.001 步,严格成立。这反过来印证 WCA 打乱生成器在 Cross 子状态空间上经验对称。
4. **困难子集表现**:127 万 WY 轴困难样本上,求解器与 WCA 基线的均值差异随阶段单调收窄 (Cross +2.87 → F2L +0.92);5 阶段均给出最优解,搜索时间随难度上升而上升,但 admissibility 不受影响。

方法工具箱可平移到其它子目标:把目标集换成"全部 12 棱定向"就得到 EOCross 求解器,只需要再生成一份 mt_eo12 + 配套剪枝表;把目标集放松成"D 层允许 90/180/270° 偏移"就得到 pseudo 系列,与标准 CFOP 比平均省 0.5 步。同一份 Lehmer / 移动表 / 剪枝表 / IDA* / 共轭 / 阶段间传播的脚手架在四个变体上零修改复用。

3×3 求解作为算法练手并不新鲜 — Kociemba 二阶段、Rokicki 的 20-step diameter 证明、Korf 的 pattern database + IDA* 都在这条线上。std solver 的差异化在两点:把"多阶段最优"挂在同一份基础设施上,并用百万级真实 WCA 打乱量化每个阶段的分布尾部和颜色中性边际收益 — 这是过去普遍用 ~10 万样本估计的量。

### 未来可拓展方向

算法层面:

- 探索更激进的 **Pattern Database 剪枝**:把现有 (整 Cross + 2 槽) Huge 表扩展到 (整 Cross + 3 槽) 或加入立方体对称等价类紧缩,进一步压低剪枝表体积同时给出更紧下界。
- 用 **GPU 加速剪枝表的逆向 BFS 构建**:Huge 表 ~20 GB 单机生成约 1 小时,GPU 上的并行 frontier 算法可降一个数量级。
- 用 **神经网络估计非可接受 (non-admissible) 但平均更紧的启发式**:经典 PDB 必须保证 h ≤ d* 才能给出最优解,而平均更紧的 h̃ 可以让 IDA* 在大部分样本上更快收敛,**代价是放弃严格最优性**(回到"近似 + 验证"的 metasolver 框架)。在不要求绝对最优的应用场景(例如训练系统的难度评估)中是有利的折衷。

应用层面:

- 把求解器封装为**实时打乱分析工具**,嵌入选手训练系统,为客观评估打乱难度与训练进度提供数据支撑。
- 在 5 阶段管线之上构造**解的可视化与 trainer**:逐阶段播放最优解、对比选手输入与最优,作为高强度的 Cross / F2L 训练反馈。
