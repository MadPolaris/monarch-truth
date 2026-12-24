# Monarch 基线每模块故事提炼区（2026-12-23 Barry 定）

基线信息量不足的根源：只留结论，丢了讨论多天的故事与理由。本文把三天调研全部写进故事提炼区，按四模块组织，每模块四样齐：Fab 业务模型、去 Fab 化 Monarch 模型、顾虑点、调研线索与结论。素材逐份读原文，未查到留空不编。防回退靠故事不靠结论。

---
# Monarch 工单管理模块故事提炼区草稿

> 提炼范围：activationKey、Feeder、currentNode、Capacity 四个主题。
> 素材仅限以下四份原文，逐份读过后提炼；未在素材中查到的内容留空并标注「未查到」，不编造。
>
> 1. `monarch-design-proposals-research-2026-12-23.md`（下称「调研件」）——2026-12-22 晚覆盖审计后未答设计项的业界调研，七条为 Lora 提案，逐条核业界支持/反例。**注意状态：调研件的结论是提案与修正建议，不是 Barry 已拍板的裁决。** 本草稿引用时一律标「调研结论/建议」，不写成已定。
> 2. `monarch-capacity-protocol-addendum-2026-12-22.md`（下称「容量增补件」）——Barry 2026-12-22 当面核对后定的容量协议完整细节与一处纠正，容量协议细节为现行口径。
> 3. `monarch-lot-data-volume-2026-12-22.md`（下称「数据量件」）——真实 fab lot 级数据量级与 S2 单聚合根内存弹性评估，事实与推算分界在原文第 6 节明示。
> 4. `monarch-six-focus-decision-ledger-2026-12-22.md`（下称「六焦点账」）——Barry 逐条拍完的裁决账，[已定] 为亲口定，[Lora 判断] 为建议不是定案。
>
> 冲突处理沿用原文口径：冲突时以日期晚且经 Barry 拍板者为准（容量增补件语）。

---

## 一、Fab 业务模型

这一节只写 fab 现实本身：货是什么、怎么走、量有多大、哪里堵、谁决定下一步。Monarch 的抽象词（WorkOrder、ProcessBatch、activationKey 等）不在这一节提前出现；素材里 fab 现实没有对应物的地方，明说没有。

### 1.1 货的身份与封顶：lot 是 25 片，一个 FOUP 一盒

- 标准 lot 是 25 片晶圆，一个 FOUP 一盒，身份从投片到出厂不变（数据量件 §1.1）。
- MES 在 wafer start 给 lot 编号、记录 wafer、挂 route（数百步）；每步 dispatch、track-in 前校验 step/tool/recipe/Q-time、hold、track-out 记录 tool/chamber/recipe/时间（数据量件 §1.1）。
- 每步记录的字段：equipment ID、recipe、起止时间戳、operator、inline 量测、pass/fail disposition，400–700 步每步都有（数据量件 §1.1）。
- 拆合批频繁（检验后拆、不同封装拆、批处理合、多客户拆），谱系树可达数百节点（数据量件 §1.1）。也就是说，一个 lot 在物理上不是永远一整盒走完：它会拆成子批分头走、再合回来，身份谱系是一棵树而不是一条线。
- lot 天然封顶这一点后面反复用到：25 片封顶、子批几十个封顶，离通用工单的内存边界差两到三个数量级（数据量件 §5、六焦点账 Concern 一）。

**与 activationKey 的关系（留空标注）**：fab 现实里 lot 身份在 wafer start 由 MES 编号产生、终身不变；素材中**未查到** fab 侧与 activationKey 直接对应的概念（即「外部调用方带一个 key 来激活工单、重复激活要幂等」这种入口形态在 fab MES 里长什么样）。activationKey 是工单管理入口的幂等身份问题，fab 模型这一节只能给出「lot 身份一次产生、终身不变」这个背景事实，不能替它编一个 fab 对应物。

### 1.2 路线：数百到上千步，周期数周到数月，大部分时间在等

- 步数随节点涨：28nm 约 350 步/约 8 周，7nm 约 700 步/约 12 周，3nm 约 1,000 步/约 14 周（行业估算表）；先进逻辑 600 到 1,000+ 步，5nm 有报 1,100 步以上；周期按每层掩膜 1–1.5 天算，28nm 约 40 天、7nm 约 80–85 天（数据量件 §1.1）。
- 欧洲一家 300mm 功率/模拟 fab：400–500 步/产品，周期 8–12 周，月投片数万片；「到终测时，单片晶圆的事实记录已是数千条」（数据量件 §1.1）。
- route 长度真实锚点：Seagate 200mm 线真实 MES 日志，22 个 lot、61 天观察窗内共 10,865 条 step 级记录，route 长度中位数 646 步，折合约 494 条/lot（只是窗口内的，不是全生命周期）（数据量件 §1.3）。
- 周期绝大部分是排队而非加工，cycle time 由 queue time 主导；任一时刻真正在设备里加工的 lot 受设备台数封顶，其余数千 lot 在等待区（数据量件 §3）。这是 Barry 说的「大部分在等待区」，原文核实属实。等待 lot 在 MES 里只是投影表里的一行，不需要实体醒着——这句话是 fab 现实对后面 Feeder 与调度形态的直接约束：等待量与内存量必须解耦。

### 1.3 在制品规模：数千到一万多 lot 同时在制

Little's Law：WIP = 投片率 × 周期（数据量件 §1.2、§3 推算）：

| 场景 | 月投片 | 周期 | WIP 片 | WIP lot |
|---|---|---|---|---|
| 中型成熟 fab | 20,000 | 2.5 月 | 50,000 | 2,000 |
| 大型 fab（Barry 的例子） | 50,000 | 3 月 | 150,000 | 6,000 |
| Gigafab | 100,000 | 4 月 | 400,000 | 16,000 |

- Gigafab 量级示例：月投 100,000 片、1,500 步、周期 4 个月 → WIP 400,000 片；每分钟完成 240 个 process step（240 个 25 片 lot 被加工）、下载 300 个 recipe、搬运 600 个 FOUP（数据量件 §1.2）。原文注：该例步数与投片的乘积和 240/分钟不完全自洽，作量级参考。
- 大型 300mm fab 月投可达 50,000 片，另一来源说大型 fab 100,000 片以上（数据量件 §1.2）。
- Moves 构造例（非真实 fab）：日出 400 片、450 步/片、WIP 36,000 片 → 日 moves 180,000（wafer 级），每片每天平均走 5 步，周期 90 天（数据量件 §1.2）。

### 1.4 数据量级：条数千、字节 MB、速率个位数/秒

数据量件的核心反直觉结论：lot 级 MES 数据条数看着大，字节和速率都不大。fab 真正的大数据是 FDC/传感器流，那部分本来就不进工单管理；工单管理的数据量级对内存从来不是瓶颈，瓶颈只在状态形状设计错。

- 单 lot 全生命周期记录条数（推算，步数 S=700 档）：lot 级核心（dispatch/queue、track-in、track-out、recipe select）每步 2–4 条，合计 1,400–2,800；搬运/位置每步 1–2 条，700–1,400；hold/release、rework、拆合批、优先级变更全程合计 10–100；量测结果引用约 80–330。lot 级合计约 2,300–4,500 条（S=400 约 1,300–2,600，S=1,000 约 3,200–6,400）。wafer 级明细若每片每步一行，S=700 是 17,500 行（数据量件 §2.1）。
- 字节量级（推算，假设 payload 200–500 B、落库一行含索引约 0.5–2 KB）：lot 级历史约 1.5–3 MB/lot（S=700），S=1,000 约 2–6 MB；含 wafer 级明细总计约 10–15 MB/lot。量测原始数据、缺陷图、FDC 曲线不在此列，存 yield/FDC 系统，MES 只存引用（数据量件 §2.2）。
- 全 fab 落库速率（推算）：月产 5 万片 = 2,000 lot/月投片，每 lot 历史 3 MB → 约 6 GB/月 lot 级 journal 增量（含 wafer 级约 25 GB/月），这是磁盘量不是内存量。事务速率：日出约 1,667 片 = 67 lot/天完成，每 lot 700 步 → lot-step 约 47,000 次/天 ≈ 0.54 次/秒，每 step 3 条事件 ≈ 1.6 条/秒；gigafab 量级约 4 次/秒（数据量件 §2.3）。
- **未查到**：任何真实 fab 公开的 MES 数据库总容量或单 lot 历史字节数（厂商不公开）；字节数全部按字段构成推算，不是实测（数据量件 §6）。

### 1.5 fab 里的「现在在哪一步」：currentNode 的现实形状

fab 现实里 lot 的位置不是一个标量，这一点从三处事实拼得出来：

1. **拆批后子批分头走**：拆合批频繁、谱系树可达数百节点（§1.1）。拆开之后，不同子批在不同步、不同设备区，父 lot「现在在哪一步」没有单值答案。
2. **等待与加工是两种在场方式**：数千 lot 在等待区、数百到一两千在设备里加工（§1.2、§3）。「在某一步」还要区分是在等这一步的设备、正在这一步加工、还是被 hold 住。
3. **hold/release、rework 是常态事件**：hold 后 release、返工回环（rework）意味着同一步可以来多次（§2.1 记录类型）。位置之外还要知道「这一节点来过几次了、超限没有」——六焦点账 §6a 把这点说透：RouteFactory 答下一跳时真正要问的是这个节点来过几次、超限没有（查证环回环、超限转人工），字典一查就有，不用翻流水账。

素材中 fab 侧没有出现 currentNode 这个词；currentNode 是 Monarch 侧的字段名（调研件 §4）。fab 现实给出的约束是：位置多值、带等待/执行区分、带回环计数。这三条正是调研件 §4 对「currentNode 改 Set 够不够」的修正来源（见第四节）。

### 1.6 fab 里的容量：腔体、设备区、等待队列都是物理的

- fab 有 lot 25 片、设备容量、Q-time 等时空约束，须显式声明（六焦点账「库先行」节）。容量增补件 §3：fab 的 lot 25 片，腔体容量、Q-time、等待队列是物理约束，显式声明，走 ConstrainedFlowFacade；回拉数量受腔体容量切锅。
- 区批容量 fab 按腔体容量（容量增补件 §3）。一锅装多少片由腔体物理尺寸定，不是软件参数随便调的。
- Q-time（排队时间上限，track-in 前校验项之一，数据量件 §1.1）是时间维度的容量约束：等太久这一批就废了或要返工，容量不只是「装得下」，还有「等得起」。
- 跨 Lot 攒批（批处理设备一锅装多个 lot 的片）在 fab 是真实形态；容量增补件定的边界是：跨 Lot 攒批归 Manager 入口，跨工单改 lotId 合批永久禁止（§3）。同配方跨工单组批不改身份（六焦点账 §1）。

### 1.7 fab 里的喂料：dispatch 读投影选批，只唤醒被选中的

- 真 fab 的既有做法：dispatch 读 MES 数据表（WIP 投影：谁等了多久、Q-time、优先级）做决定，只唤醒被选中的 lot（数据量件 §5 条件 3、六焦点账 Concern 一）。
- 若调度每分钟扫一遍全部等待 lot 并给每个发消息，passivation 被打穿，数千根全常驻（数据量件 §5）。这是 fab 现实直接给出的反例形状：喂料/派发这一头如果无界扫、无界唤醒，内存先爆。
- 老工程反例同理（银行侧，六焦点账 Concern 一银行场景）：并发无封顶，内存 = 并发批数 × 批大小 × 单条字节 × 副本数，老代码并发批数被总批数顶替，只有批大小一维封顶。容量增补件 §4 引此为 feeder 入口必须有背压的理由，并指出老工程 SmsService 的有界队列 + 欠账计数是 feeder 入口这一头的雏形。

---

## 二、去 Fab 化 Monarch 模型

这一节把 fab 现实抽成 Monarch 的通用模型：哪些是 fab 特有、抽掉之后剩下什么；银行存工资场景作为第二个锚点对照（素材里两场景同协议、参数不同，不硬拉平）。

### 2.1 四层实体：工单只剩账目，真正需要设备的是 ProcessBatch

六焦点账 §1 [已定]，容量增补件 §1 同口径：

- **WorkOrder**（工单）：入口与全局守恒总账。工单只剩账目，靠投影看（容量增补件 §1）。
- **Lot**：路线位置权威、逻辑拆合宿主。originalLotId 作单聚合根（S2，六焦点账 §5 [已定]），S1（每 SubLot 独立实体加 StrictSaga）不取。
- **ProcessBatch**：单跳加工委托、EquipmentManager 的 Client。真正需要设备的是 ProcessBatch，不是工单。
- **EquipmentAreaBatch**：区内一锅、不改 lotId；五点收口命名锁定，撤回简写 EquipmentBatch；按设备区容量切批、含缓冲排队区，与 ProcessBatch 对仗。

去 fab 化的读法：fab 的 lot/FOUP/腔体一锅，抽掉物理名词后剩下「守恒总账 → 路线位置权威 → 单跳委托 → 区内装载切分」四层。银行映射在六焦点账 Concern 一有亲查对照：WorkOrder=Job（单根只装账，子 actor 全由它创建，单聚合根先例在老工程成立）；Lot=Batch（5000 item/批）；ProcessBatch=每阶段每批一个 actor；EquipmentAreaBatch=文件批 5000 / P2B 200 / EAMS 20（只有配置数字、无实体）。

两场景扩展不对等、不硬拉平 [已定]：银行只有数据流/信息流，无时间与空间的物理约束，许多东西可给默认值，走 PipelineFlowFacade；fab 有时空约束须显式声明，走 ConstrainedFlowFacade。同一引擎两套接口门面，底下同一套引擎，业务只看到自己需要的最小接口（六焦点账「库先行」节；容量增补件 §3 双场景同协议、参数不同，默认值只是参数，不是协议豁免）。

### 2.2 activationKey：工单激活的业务身份，不是 HTTP 重试

调研件 §3 的定位句是这一节的题眼：**activationKey 是业务身份非 HTTP 重试，24 小时窗口太短，工单运行数天迟到重复激活被当新请求正是事故形态。**

去 fab 化之后，工单入口的形状是：外部调用方带一个 activationKey 来激活一张工单；同一 key 的重复到达（重试、重投、对账补发）必须认出是同一张工单，而不是再开一张。fab 里 lot 身份由 MES 在 wafer start 一次编号（§1.1 留空标注），没有这个入口问题；activationKey 是把工单管理做成可被外部系统调用的模块后才出现的身份问题，它的保留期要按工单业务生命周期算，不按 HTTP 请求算。

调研件 §3 给出的模型修正（提案，未拍板）：

- **不能字面永久保留**。「归档」须定义为墓碑可查回终态回执，归档即删除则与目标矛盾。业界无一承诺永久幂等，都是有界保留 + 过期可复用。
- **同 key 异参带码拒绝**是共识；应存参数指纹不只存 key。
- **运行中同 key 同参回现有句柄**（Use Existing），不引入 TerminateIfRunning。
- **终态回已终结回执**比报错友好，等价 Stripe 保留期内回保存响应，只是窗口换成业务生命周期。
- **两段保留**：热保留到终态 + 明确宽限期（参考 Temporal 30 天、Step Functions 90 天，覆盖最长重投/对账窗口），之后转轻量墓碑（key + 指纹 + 终态回执引用 + 终态时间）随审计期，只回回执永不执行；墓碑若也过期，契约明说过期等同新激活。
- **失败终态与成功终态不应无区分**（Temporal 专设 AllowDuplicateFailedOnly 为据）；失败再激活用新 key 链回原 key（attempt 谱系）。

素材边界：四份素材里 activationKey 只出现在调研件 §3；六焦点账、容量增补件、数据量件均未提 activationKey。也就是说它在已定裁决里**未查到**落点——保留期多长、墓碑随审计期多久、宽限期取 30 天还是 90 天量级，都还是待拍项，本草稿不替它定数。

### 2.3 Feeder：注册协议之外的喂料入口，credit 只留在这里

容量增补件 §4 是这一节的定案文本（Barry 当面核对后定），先说清它纠正了什么：实施计划 v3 把 feeder credit 窗口放在 ProcessBatch 派发层，并列为待拍项——这说明容量协议本身没有被完整读进去。派发层已有注册—准入—回拉协议管住数量，再叠一层 credit 是同一件事管两遍。纠正后：

- **credit 窗口从 ProcessBatch 派发层撤掉**，计划 v3 里「credit 窗口归 WorkOrder→Lot 派发层还是 Lot→ProcessBatchDispatcher 层」的待拍项作废——两个选项都不对，问题本身不成立。
- **credit 真正的位置：工单 feeder 入口。** feeder 从库里扫货、派 Lot 的那一头，在注册协议之外：扫多少、派多少，在 ProcessBatch 注册之前没有任何协议管它。无界扫货的后果是内存先爆（内存 = 并发批数 × 批大小 × 单条 × 副本数，老工程并发无封顶就是反例）。
- 一句话分工：**feeder 入口的 credit 管「还没注册的货别无界涌进来」；注册—扣额—回拉管「已注册的货按确定数量进区」。** 两者不重叠、不互相替代。

feeder 入口的形态（容量增补件 §4，形态不变、位置唯一）：

- **有界窗口**：扫货与派发在途量有上限，窗口满就停扫，不是扫完再排队。
- **拒收可见**：窗口满时明确停/拒，不静默丢弃、不无界排队装作没事。
- **五计数对账**：派发总数 = 完成 + 失败 + 不确定 + 在途 + 待信用，五数可核对（口径以计划与规格 REQ-12.2 为准，增补件只改位置不改计数定义）。
- **feeder 查询不绑任务状态、走游标**保切片相邻可重复不重不漏；业务总量归业务算（WO-12 / WO-13 已定）。

落地状态留空标注：规格 U-6「feeder 背压落地顺序未拍」仍未拍；增补件定的是位置与形态，不是落地 Wave，不许默认排进某个 Wave 就当定了（容量增补件 §4）。

调研件 §7 对 feeder 的拆分与最小形态建议（提案，未拍板），与增补件分工不冲突、是往细里走一层：

- 拆分四件事：注册报量 = 总量；回拉/credit = 此刻最多在途；游标 = 扫到哪；五计数 = 已扫物互斥状态账。回拉已按容量扫一片立即交出、不预扫不竞争时，回拉本身即 credit 发放，再叠一层只多漂移死锁状态机；预扫/多区竞争/处理长时 credit 有独立价值。
- 最小形态（供裁决）：Register(epoch, lotId, total) 总量账；Pull(areaId, maxCount, maxBytes) 即 credit 申请；Slice(epoch, cursorFrom, cursorTo, manifest) 幂等键 epoch+sliceId；Accept/NotAccepted(capacity) 未接受不推进游标；BusinessReject(itemId, code) 落账推进；Settle 归还 in-flight credit。可扫量取四界最小；批次 ≤ 窗口；游标推进只认 Accept/BusinessReject；五计数账本派生；Akka Streams 内部用 demand 表达、跨进程那跳才显式 credit。

### 2.4 容量协议：注册报量 → 准入扣额入队原子 → 设备区反向回拉 → FeedbackAck 释放

Capacity 在 Monarch 里首先是一套协议，其次才是一个类型。容量增补件 §1–§3 [现行口径]：

**谁向谁注册（§1）**：

- ProcessBatch 是 EquipmentManager 的客户；submit 给 Manager，不给 Area。EquipmentArea 是地方（含等待队列与多种 equipment），不是对外接口；准入、扣额、入队、拒绝语义全在 EquipmentManager。客户不直接向 Area 递货、不直接问 Area 要容量。
- delegate 是区内 equipment 的代理面（读法 B 已定）：delegate 住在区内，是 equipment 对区内调度暴露的面；client 不直接持有 delegate、不绕过 Manager 直接指挥设备。Manager 准入之后，区内怎么把货派给哪台 equipment，是区内事务，经 delegate 走，不回头找客户协商。
- **没确定发货不注册、不占坑。** 注册关系只活在 ProcessBatch 生命周期内（register / unregister 随这一跳生灭）；没有工单级长期 session、没有提前注册占位。长期 session 是已否定的旧口径，不要以任何形式复活（包括「预注册」「保活登记」）。

**注册时报什么（§2）**：先报货量，再谈容量。货量是这一跳确定数量（件数；fab 是片数、银行是笔数），数量是确定的，不是估算、不是上限申报；身份是哪个 Lot、哪一跳、货的清单引用（SliceRef + 摘要，名单本体走数据面，不塞进注册消息、不塞进根状态）；目标设备区由路线决定，不是客户挑设备。报货量在先的意义：Manager 拿到的是确定数量，才能做准入与扣额的算术。没有「先占个坑、货量后补」这条路。

**顺序不可换（§3）**：

1. 注册报量：ProcessBatch 向 Manager 注册，报确定货量与身份。
2. 准入 + 扣额 + 入队，原子完成：够则同一步扣额度并入区等待队列；不够则带码拒绝（拒绝语义在 Manager，客户拿到明确拒绝，不是静默排队、不是无界等待）。不许出现「准入了但没扣额」「扣了额但没入队」的中间态被别人看见或被崩溃留下来。
3. 注册成功后，设备区反向回拉确定数量：货不是客户推给设备的。拉多少在注册时就已经定死，区内按 EquipmentAreaBatch 容量切锅是区内装载切分，不改变总量、不改变 lot 身份。回拉数量不需要再协商、不需要第二套窗口来限流，因为它本来就是确定的。
4. 完工释放：终局上报后进等确认状态（AwaitingFeedbackAck），容量继续占用；收到 FeedbackAck 才回 Idle 并释放容量（五点收口已定）。释放前不接下一单。容量账进出两端都以确定数量记账，可对账。

**参数与待拍项（§3）**：区批容量先固定配置（银行申购 1000/文件、P2P 2000 为现口径；fab 按腔体容量），批在工单内按下一区容量重划、不沿用旧批次；多设备动态调度后做。**容量默认上限 1194 口径仍待 Barry 拍（PR #3），未拍之前不许在代码里写死成既定事实，标注待拍。**

**双场景参数差（§3）**：存工资一个 Lot 可有 5000 笔甚至更多，区内一锅是文件批 / P2B 批，只有数据流、无物理时空约束，容量维度多可给默认值；但注册—扣额—回拉的顺序与原子性不打折。fab 回拉数量受腔体容量切锅，跨 Lot 攒批归 Manager 入口，跨工单改 lotId 合批永久禁止。

时序图源文件 `monarch-capacity-protocol-sequence-2026-12-22.puml` 随增补件交付为一等交付，图与正文冲突时以正文裁决为准（增补件 §3.1）。

### 2.5 Capacity 的类型归属：值对象 / 约束，占用账归 Manager

调研件 §5 结论（提案，未拍板）：**支持 Capacity 是值对象非实体，拆三层：Capacity 本身值对象/约束；占用账属 EquipmentManager；容量策略若需独立生命周期另设 CapacityPolicy 实体。**

- DDD 判据是 identity 与生命周期：容量 1000 换 1000 无差别，改 1200 是替换值非同一 Capacity 变了。论证以 identity 为主、账本归属为辅；「不独占状态」单独不够，那更接近 aggregate root 判据。
- 修正形态：Capacity（或 CapacityLimit/AreaCapacity）不可变值对象，量 + 维度 + 校验；used/reserved/available 是 Manager 账本或派生快照，不进 Capacity；需身份的是 reservation/占用记录。容量随上下线/班次变是当前值替换或派生重算，不构成实体理由。将来需版本/生效期/审批/审计则新增 CapacityPolicy 实体持有 Capacity 值。
- 与已定协议的衔接：增补件里扣额、释放、拒绝语义全在 Manager，容量账进出两端以确定数量记账——这与「占用账属 Manager、Capacity 只是量」正好对上；但类型层面的三层拆分本身在六焦点账与增补件中**未查到**已定落点，仍是调研提案。

### 2.6 currentNode：从单值到 token 集合，位置权威在 Lot 根

已定部分（六焦点账）：

- Lot 是路线位置权威（§1）；根状态 A+ 五样含「当前步（路线位置权威值）」，投影留副本供 dispatch；一致性要求强一致：下一跳与 track-in 校验读权威值，dispatch 读投影副本（Concern 一字段总清单矩阵）。
- HistorySummary 按节点分格 [已定，§6a]：`HistorySummary = Map[NodeId, NodeSummary]`，NodeSummary = 次数 / 最近结果类别 / 累计成功·失败·不确定 / 首次入时间 / 最近出时间。摘要大小被节点个数封顶，不随历史长度涨；完整 Visit 流水落投影，信封只带摘要，EnvelopeBudget 默认 32 MiB 是整个信封的上限。代价是摘要丢了顺序，序列判断查投影——信息不对齐、不是降格。
- 转换位置 [已定，§2]：Classifier 只产本区出口事实；RouteEdge 挂纯转换函数，把 outcome 变成下一跳输入。解决 Fork 同一成功组去两个异构下游、避免 classifier 反向耦合下游。也就是说 Fork 在已定模型里是真实存在的形状（同一成功组分去两个下游），不是假想。

调研件 §4 对 currentNode 字段形状的结论（提案，未拍板）：**单值不成立必须多值；只改 Set[nodeId] 不够，权威状态应是 token/execution 集合，inFlightNodes 只是投影。**

- 集合丢三类信息：多重性（同节点多 token，循环重入、多子批，Set 压成 1，join 等齐判断错）；token 身份与配对（join 须知哪条 incoming、哪次 fork、父 scope）；等待 vs 执行（join 等待/执行中/等外部事件含义不同）。
- 修正：权威 token 集合含 tokenId、nodeId、fork/branch 或 parent、状态；join 基于 incoming 到达集合/计数；单值访问 fail-closed（集合=1 才取，0 或 >1 明确空/报错；空集与生命周期区分未启动/已终态）。
- 另一自洽形态：fork 拆独立子批各自单值、父持子批集合；只要 Lot 本体承载并行路线位置必须多值。

与已定 A+ 的关系（提炼时标明，不替裁决）：A+ 根里已有「当前步 + 在途子批 id 集 + HistorySummary 按节点分格」。调研件的 token 集合若采纳，落点大概率是把「当前步单值」换成 token 集合、inFlightNodes 降为投影；但四份素材中**未查到** Barry 对 currentNode 多值形态的拍板记录，此项保持提案状态。

### 2.7 根状态装什么：A+ 纪律是工单管理内存故事的地基

六焦点账 §5 [已定]：单根 S2，条件 A+ 纪律——根只装 A+ 五样（守恒计数、当前步、在途子批 id 集、token/epoch、HistorySummary 按节点分格），明细走投影、设备拿在途明细；passivation+snapshot 开着、调度走投影不轮询唤醒。

字段归属判据：**看读者不看大小——根做一致性判断要读的进根，别人读的进投影，审计读的进 journal。** 强一致只有两个场景必须当场拿到准确值：① 路线决策（重入时下一步去哪、查证/返工环转了几圈、超限没有，靠 HistorySummary）；② 合批守恒（同源子批到齐没有、总数对不对，靠守恒计数 + 在途 id 集）。其余字段投影时延秒级不伤决策。

银行大 Lot 分流同纪律：根守 A+ 只核计数/金额守恒与不可变 SliceRef + 摘要（带算法版本），名单数据面按引用交接、保留到下一跳终局确认，不读投影凑名单（六焦点账五点收口）。

这条纪律与四个主题的接口：activationKey 的墓碑只回回执不执行、feeder 的 SliceRef/manifest 走数据面、currentNode 的 token 集合只装在途索引、Capacity 的占用账归 Manager——都是「根/入口只装判断要读的账，明细与历史走投影/journal/数据面」同一条判据的四个落点。此句为提炼归纳，原文判据见上。

---

## 三、顾虑点

按主题列。来源标注到件与节；已定裁决里已经用负例探针或纪律封住的，标「已封」；调研件指出的、尚待拍板的，标「待拍」。

### 3.1 activationKey 顾虑

1. **迟到重复激活被当新请求（事故形态）**：工单运行数天，24 小时窗口太短，迟到的重复激活若被当新请求，就是重复开工单。activationKey 是业务身份不是 HTTP 重试，保留期必须按业务生命周期算（调研件 §3）。状态：待拍（保留期长度未定）。
2. **「留到终态归档」是悬崖**：归档即删，删除后同 key 从回回执跳变当新激活，调用方无感知；终态后恰是迟到重试/重投/对账最易到达时点（调研件 §3）。「归档」若不定义为墓碑可查回终态回执，与目标矛盾。状态：待拍。
3. **字面永久保留的成本**：存储无界、key 空间永久占用、合法复用（周期工单）被堵（调研件 §3）。业界无一承诺永久幂等。状态：待拍（墓碑是否也过期、过期语义是否明说等同新激活）。
4. **失败终态与成功终态无区分**：失败后同 key 再激活该不该放行，与成功终态不是一回事；调研建议失败再激活用新 key 链回原 key（attempt 谱系）（调研件 §3）。状态：待拍。
5. **只存 key 不存参数指纹**：同 key 异参无法识别，会把参数不同的第二次激活误认成重复。共识是同号异参带码拒绝、存指纹（调研件 §3）。状态：待拍（指纹算法/字段范围素材未查到）。
6. **TerminateIfRunning 误引入**：运行中同 key 到达若做成「终止旧的跑新的」，是另一套语义；调研建议只回现有句柄（Use Existing）（调研件 §3）。状态：待拍。

### 3.2 Feeder 顾虑

1. **credit 放错层、同一数量管两遍**：派发层已有注册—准入—回拉管住数量，再叠 credit 两套账迟早对不上。此顾虑已由容量增补件 §4 定案封住：credit 只留 feeder 入口，派发层出现 credit 窗口类/配置残留扫描应为零（增补件 §5 负例）。状态：已封。
2. **无界扫货内存先爆**：feeder 在注册协议之外，扫多少派多少没人管；内存 = 并发批数 × 批大小 × 单条 × 副本数，老工程并发无封顶是反例（增补件 §4；六焦点账银行场景无封顶清单：并发批数、HttpHostClient 无界请求队列、quota map 窗口、ReBatch 重组批数）。状态：形态已定（有界窗口、窗口满停扫、拒收可见），落地顺序 U-6 未拍。
3. **游标扫可变业务表不是 append-only log**：行后变 eligible 本轮漏、排序键更新致重/漏、筛选状态变集合不稳；游标只能选 at-most/at-least-once，不能凭空 exactly-once。修正：每轮冻结 epoch/slice 定义、新货进下一 epoch；复合键 (sortKey, uniqueId)；at-least-once + epoch + itemId/sliceId 幂等去重；游标按分片/区域/Lot 分开（调研件 §7）。状态：待拍。
4. **限每片派多少 ≠ 限已扫进内存多少**：Kafka max.poll.records 不影响底层 fetching 为据；内存界落在扫描入口，可扫量 = min(剩余 credit 件数, 字节/单件上界, 区域片容量, epoch 剩余)，credit 双维件数 + 字节（调研件 §7）。状态：待拍。
5. **credit 与注册报量/回拉重复**：四问全同即重复删一层——回答问题（总量 vs 瞬时在途）、单位、归还事件、作用范围。注册报量是总量账，credit 是瞬时占用账，回拉是 credit 发放方式非第三套机制；协议只留一套发放/归还语义（调研件 §7）。归还事件须定死并命名：接受即还只界出口缓冲、开始才还界排队、完成才还界全程在途，acceptedCredit 与 inFlightCredit 分开。状态：待拍（归还事件选哪个，素材未查到已定口径）。
6. **窗口定值无交集与整批死锁**：窗口须同时满足吞吐 × 归还时延 ≤ 窗口、窗口 × 单件上界 ≤ 内存预算；无交集改单件体积/归还路径/并行/落盘。整批大于窗口且等整批到齐才释放 credit 是死锁反例：批次不得大于窗口，不得要求整批到齐才释放（调研件 §7）。状态：待拍。
7. **五计数混账丢货**：容量未接受（backpressure，游标不越过）与业务终局拒绝（带码落账、游标可越）混一计数，配平也丢货；计数须由账本派生非独立 increment；件数外对金额/字节/身份集合；按 epoch/Lot/区域对账；对账时点要定义（epoch 关闭/静默/版本快照）（调研件 §7）。状态：待拍。注：增补件 §4 的五计数口径（完成 + 失败 + 不确定 + 在途 + 待信用）与调研件 §7 的守恒式写法（已扫 = 已派 + 业务拒绝 + 缓冲；已派 = 已完成 + 在途 + 派后失败；注册总量 = 已扫 + 未扫 + 下一 epoch 新增）是两个口径，前者以规格 REQ-12.2 为准，后者是调研修正建议，两者如何对齐素材未查到，提炼时并列保留、不合并。
8. **drop 类 overflow 对货钱工单不可用**：只能 backpressure 或 fail 可见（调研件 §7，Akka Streams overflow 策略语境）。状态：调研结论，待拍。
9. **调度轮询唤醒打穿 passivation**：每分钟扫全部等待 lot 并逐个发消息，数千根全常驻；A 装法几十 MB 还扛得住，B 装法开始吃 GB。设计纪律禁止，调度走投影（数据量件 §5、六焦点账 Concern 一）。状态：已封（纪律已定）。

### 3.3 currentNode 顾虑

1. **单值装不下并行位置**：Fork 后同一 Lot 同时在多个节点（已定模型里 Fork 同一成功组去两个异构下游是真实形状，六焦点账 §2），单值 currentNode 必然丢位置。状态：调研结论单值不成立，字段形态待拍。
2. **Set[nodeId] 丢多重性**：同节点多 token（循环重入、多子批）压成 1，join 等齐判断错（调研件 §4）。状态：待拍。
3. **Set 丢 token 身份与配对**：join 须知哪条 incoming、哪次 fork、父 scope，集合里没有（调研件 §4）。状态：待拍。
4. **等待与执行不分**：join 等待/执行中/等外部事件含义不同，压成一个 nodeId 后分不清（调研件 §4）。fab 侧对应事实：等待区与加工中是两种在场方式（数据量件 §3）。状态：待拍。
5. **单值访问的 fail-closed**：集合 = 1 才取单值，0 或 >1 明确空/报错；空集要与生命周期区分未启动/已终态，否则「不在任何节点」会被误读（调研件 §4）。状态：待拍。
6. **HistorySummary 丢顺序**：按节点分格看不出「先在 A 失败、再到 B 成功」的序列模式；需要序列判断时查投影，不往信封里塞（六焦点账 §6a）。状态：已封（代价已明示并拍板接受）。
7. **动态路线节点数无界**：路线若动态生成，HistorySummary 字典随节点数涨；但那时先出问题的是边表装配期校验（F-09），不是摘要。固定路线下节点数有界，分格成立（六焦点账 §6a 反例检验）。状态：已评估。

### 3.4 Capacity 顾虑

1. **准入/扣额/入队非原子**：出现「准入了但没扣额」「扣了额但没入队」中间态被别人看见或被崩溃留下来；并发注册下额度超发。增补件 §3 定原子一步，§5 负例探针须能抓住。状态：已封（协议已定，探针为实现要求）。
2. **没确定发货先占坑**：预注册/保活登记复活长期 session。增补件 §1 明令禁止，§5 负例：没注册直接 submit / 直接找 Area 递货带码拒绝；注册不报货量或报估算量后补带码拒绝、不占坑。状态：已封。
3. **客户绕过 Manager**：直接向 Area 递货、直接持有 delegate 指挥设备。增补件 §1 定 submit 给 Manager、delegate 区内代理面 client 不持有；§5 要求结构上不成立、编译/装配期排除，不靠运行时自觉。状态：已封。
4. **回拉数量与注册货量不一致**：对账失败带码停，不静默按小量继续（增补件 §5）。状态：已封（负例已定）。
5. **FeedbackAck 未到就释放容量接下一单**：终局上报后容量继续占用，Ack 到才回 Idle 释放；提前释放会超发容量（增补件 §3、§5；六焦点账五点收口：Ack 超时重发幂等、等 Ack 不接下一单）。状态：已封。
6. **1194 默认上限未拍被写死**：容量默认上限 1194 口径仍待 Barry 拍（PR #3），未拍之前不许在代码里写死成既定事实（增补件 §3、§6）。状态：待拍。
7. **Capacity 误建成实体**：给容量独立身份会引出「同一个 Capacity 变了」这类无意义问题；占用账与容量值混装，used/reserved 进了值对象就不再是值。调研件 §5 三层拆分（值对象 / Manager 账本 / CapacityPolicy 实体）为修正建议。状态：待拍。
8. **容量随上下线/班次变的归属**：当前值替换或派生重算即可，不构成实体理由；但若将来要版本/生效期/审批/审计，须另设 CapacityPolicy 实体持有 Capacity 值，不能把这些塞回值对象（调研件 §5）。状态：待拍（将来条件触发）。
9. **多设备动态调度后做**：区批容量先固定配置，批在工单内按下一区容量重划、不沿用旧批次；动态调度未做之前，容量利用率上限由固定配置决定（增补件 §3）。状态：已定分期，未做部分留空——动态调度形态素材未查到。
10. **根装历史/明细的内存爆炸**（Capacity 的邻接顾虑，工单管理整体）：装全部历史单根 1.5–6 MB × 数千 WIP = 9–36 GB 不可承受；装全部子批明细 0.3–1.2 GB 可承受但恢复/snapshot 变贵；A+ 只装账全常驻几十 MB。弹性不在 Akka 给不给，在根状态装什么（数据量件 §4–§5、六焦点账 Concern 一）。S2 边界：通用工单若要求全部 item 明细在根参与一致性判断，单根 item 上限约 5,000–20,000（2 GB 预算、200 活跃根口径），超了要明细移出根、S1 或按 originalLotId 分片。状态：已封（A+ 纪律为 S2 条件），边界已量化。

### 3.5 跨主题顾虑

1. **提案与裁决混写**：调研件四条（activationKey、currentNode、Capacity 类型、Feeder 细化）都是 Lora 提案 + 业界核查，未经 Barry 拍板；容量协议与六焦点是已定。故事提炼与后续实现若把提案当定案，会重演「设计没定的拍下来、设计已定代码写错的自己修」这条分界被抹掉（调研件背景）。状态：本草稿已逐条标注。
2. **单根串行等待**：单 actor 逐条串行，fab 消息速率个位数/秒、单条毫秒级，突发几十子批同时 report 等待几十到一两百毫秒；银行峰值排满 400 条约 0.4–2 秒（推算）。瓶颈来自根里装明细做重活，守 A+ 则等待可忽略；将来某根消息速率逼近百条/秒再议分片/S1（六焦点账 Concern 二）。状态：已评估，单条处理时长为推算假设非实测，原文已明示。
3. **未批准设计不写死**：ControlPlane 独持私钥/HMAC、DurableFileSliceStore（已被 P1–P6 覆盖）、WorkOrderEntity 直接承载 HTTP 均须先提案拍板（六焦点账「库先行」节计划修正保留）。与本草稿四主题的接口：feeder 的 SliceStore 形态、activationKey 的存储落点都受此约束，素材未查到已定形态，留空。

---

## 四、调研线索与结论

只收四主题相关的调研（调研件 §3、§4、§5、§7），外加数据量件与六焦点账里支撑判断的量级证据。每条结论先行，证据与反例分开，未查到留空。

### 4.1 activationKey 幂等保留期（调研件 §3）

**结论：方向支持，且比通用 API 短窗口更适合工单激活；修正：不能字面永久保留，「归档」须定义为墓碑可查回终态回执，归档即删除则与目标矛盾。业界无一承诺永久幂等，都是有界保留 + 过期可复用。**

业界证据表（原文照录）：

| 系统 | 保留期 | 过期/终态后 | 同 key 异参 |
|---|---|---|---|
| Stripe v1 | 至少 24 小时后移除 | 复用当新请求；保留期内回首次响应（含 500） | 报错 |
| Temporal WorkflowId | Reuse Policy 只管 Closed，且在 namespace retention 内（举例 30 天） | AllowDuplicate / AllowDuplicateFailedOnly / RejectDuplicate / TerminateIfRunning（已降格） | 靠 WorkflowId 业务身份 |
| AWS Step Functions | 关闭后 90 天不可复用 | 运行中同名同 input 回原响应；已关闭或异 input 回 ExecutionAlreadyExists | 报错 |
| AWS ECS | token TTL 24h 与资源生命周期+1h 取小 | TTL 后不受保护 | ConflictException |

来源：Stripe idempotent_requests 文档；Temporal WorkflowId/RunId 文档；Step Functions StartExecution API；ECS Idempotency 文档（链接见调研件 §3）。

支持面：同号异参带码拒绝是共识，应存参数指纹不只存 key；终态不复活有先例（Temporal RejectDuplicate/AllowDuplicateFailedOnly 对 Completed、Step Functions 关闭后 90 天报错）；activationKey 是业务身份非 HTTP 重试，24 小时窗口太短；终态回已终结回执比报错友好。

反例/修正面：永久保留成本（存储无界、key 空间永久占用、周期工单合法复用被堵）；「留到终态归档」悬崖（归档即删后同 key 跳变当新激活，终态后恰是迟到重试/重投/对账最易到达时点）；失败与成功终态不应无区分。修正为两段保留：热保留到终态 + 明确宽限期（参考 Temporal 30 天、Step Functions 90 天），之后转轻量墓碑（key + 指纹 + 终态回执引用 + 终态时间）随审计期，只回回执永不执行；墓碑过期契约明说过期等同新激活；运行中同 key 同参回现有句柄，不引入 TerminateIfRunning；失败再激活用新 key 链回原 key。

**未查到**：Stripe v2 具体保留时长，留空（调研件 §3、未查到汇总）。

### 4.2 currentNode 多值 Fork（调研件 §4）

**结论：单值不成立必须多值；修正：只改 Set[nodeId] 不够，权威状态应是 token/execution 集合，inFlightNodes 只是投影。**

支持面：

- BPMN 并行网关 fork 每条 outgoing 各生 token，join 等每条 incoming 到达；实例天然同时位于多节点（Camunda Parallel Gateway 文档）。
- Camunda 多 concurrent executions 构成 execution tree；Flowable getActiveActivityIds 返回列表，官方答复一实例可同时在很多节点（Camunda Concepts、Flowable forum）。
- Petri net marking 是 place→token 数多重集，同 place 可多 token；单值只是无并发特例（Petri net 条目）。

反例/修正面：集合丢三类信息——多重性（同节点多 token Set 压成 1，join 等齐判断错）、token 身份与配对（join 须知哪条 incoming、哪次 fork、父 scope，Camunda 用 execution tree 正为此）、等待 vs 执行（join 等待/执行中/等外部事件含义不同）。修正：权威 token 集合含 tokenId、nodeId、fork/branch 或 parent、状态；join 基于 incoming 到达集合/计数；单值访问 fail-closed（集合=1 才取，0 或 >1 明确空/报错，空集与生命周期区分未启动/已终态）。另一自洽形态：fork 拆独立子批各自单值、父持子批集合；只要 Lot 本体承载并行路线位置必须多值。

**未查到/未直接打开**：OMG BPMN 规范原文 token 条款未直接打开，以 Camunda 官方语义为据，留空标注（调研件 §4、未查到汇总）。

### 4.3 Capacity 值对象非实体（调研件 §5）

**结论：支持，拆三层：Capacity 本身值对象/约束；占用账属 EquipmentManager；容量策略若需独立生命周期另设 CapacityPolicy 实体。**

支持面：

- DDD 判据是 identity 与生命周期：Entity 跨时间同身份属性可变，Value Object 无身份、由属性定义、不可变等值互换。容量 1000 换 1000 无差别，改 1200 是替换值非同一 Capacity 变了（ThoughtWorks DDD、DDD aggregates/entities/value objects）。
- Fab capacity 文献建模为 capacity bounds/constraints 与 resource pooling，不给产能独立身份（Product Mix Optimization for a Semiconductor Fab）。
- Kubernetes Node Capacity/Allocatable 是挂 Node 的资源量，身份属 Node；ResourceQuota 语义是限制聚合消费的约束，超限准入拒绝（K8s reserve resources、Resource Quotas 文档）。

反例/修正面：K8s ResourceQuota 作为 API 对象有 metadata/spec/status 可创建更新查询——限额值是值，配额策略载体可以是实体，两者不矛盾（ResourceQuota API）。「不独占状态」单独不够：Evans 判据 identity/生命周期，独占状态更接近 aggregate root 判据，论证以 identity 为主、账本归属为辅。修正：Capacity（或 CapacityLimit/AreaCapacity）不可变值对象量 + 维度 + 校验；used/reserved/available 是 Manager 账本或派生快照不进 Capacity；需身份的是 reservation/占用记录；容量随上下线/班次变是当前值替换或派生重算；将来需版本/生效期/审批/审计则新增 CapacityPolicy 实体持有 Capacity 值。

本条无「未查到」项（调研件未查到汇总未列 §5）。

### 4.4 Feeder 游标加信用窗口五计数（调研件 §7）

**结论：游标 + 有界拉取强支持；信用窗口有条件支持，不能与注册报量回拉在同一跳同一单位同一归还事件重复；五计数无业界标准，只能作 Monarch 自有守恒不变量且须由账本派生。**

拆分先行：注册报量 = 总量；回拉/credit = 此刻最多在途；游标 = 扫到哪；五计数 = 已扫物互斥状态账。

**游标**：Kafka 分区单调 offset + poll 批量 + 处理后 commit 得 at-least-once，下游须承受重复；keyset 游标避 OFFSET 并发偏移，前提排序键稳定唯一 tie-breaker（Kafka Consumer Configs）。反例：feeder 扫可变业务表非 append-only log——行后变 eligible 本轮漏、排序键更新致重/漏、筛选状态变集合不稳；游标只能选 at-most/at-least-once 不能凭空 exactly-once。修正：每轮冻结 epoch/slice 定义新货进下一 epoch；复合键 (sortKey, uniqueId)；at-least-once + epoch + itemId/sliceId 幂等去重；游标按分片/区域/Lot 分开。

**拉取批量与内存界**：Kafka max.poll.records 默认 500 且有字节界，件数 + 字节双管；但官方明说它不影响底层 fetching——限每片派多少不等于限已扫进内存多少。内存界落在扫描入口：可扫量 = min(剩余 credit 件数, 字节/单件上界, 区域片容量, epoch 剩余)。credit 双维件数 + 字节；Akka Streams 每异步边界 buffer 默认 16，总内存各阶段之和（Akka Streams rate 文档）。

**Reactive Streams / Akka**：request(n) demand 下游发、Publisher 不得超发，正是区域回拉形态；但 request(MAX) 无界失效须设上限，demand 不管业务确认/拒绝/结算且不持久化，跨进程重启须自有持久协议。feeder 内部若 Akka Streams 一条流 demand 已传播，再叠手工 credit 重复——用 buffer(n, backpressure)/Source.queue/mapAsync 现成界。drop 类 overflow 对货钱工单不可用，只能 backpressure 或 fail 可见（Reactive Streams Subscriber、Akka OverflowStrategy）。

**AMQP credit 与 HTTP/2 窗口**：AMQP link credit 一 credit 一消息，0 停发，flow frame 补充；credit 是许可非批次非总量预订，与报量分界正在此。归还事件须定死并命名：接受即还只界出口缓冲、开始才还界排队、完成才还界全程在途（窗口须按时延放大），acceptedCredit 与 inFlightCredit 分开（RabbitMQ AMQP flow control）。HTTP/2 RFC 9113 credit-based，stream + connection 双层窗口支持单 Lot/区域 credit + feeder 全局 credit 双界。窗口定值须同时满足吞吐 × 归还时延 ≤ 窗口、窗口 × 单件上界 ≤ 内存预算；无交集改单件体积/归还路径/并行/落盘。死锁反例：整批大于窗口且等整批到齐才释放 credit——批次不得大于窗口，不得要求整批到齐才释放（RFC 9113）。

**五计数**：**未查到五计数业界标准，留空。** 最接近 Kafka lag = log-end − committed，其盲区正是反例：基于 committed 非处理进度、在途与未开始不可分、partition 求和掩盖最差。修正：状态互斥完备写守恒式（已扫 = 已派 + 业务拒绝 + 缓冲；已派 = 已完成 + 在途 + 派后失败；注册总量 = 已扫 + 未扫 + 下一 epoch 新增）；区分容量未接受（backpressure，游标不越过）与业务终局拒绝（带码落账游标可越），混一计数配平也丢货；计数由账本派生非独立 increment；件数外对金额/字节/身份集合；按 epoch/Lot/区域对账；对账时点定义（epoch 关闭/静默/版本快照）。

**Credit 与报量重复判定**：四问全同即重复删一层——回答问题（总量 vs 瞬时在途）、单位、归还事件、作用范围。注册报量是总量账，credit 是瞬时占用账，回拉是 credit 发放方式非第三套机制；协议只留一套发放/归还语义。

**最小形态（供裁决）**：Register(epoch, lotId, total) 总量账；Pull(areaId, maxCount, maxBytes) 即 credit 申请；Slice(epoch, cursorFrom, cursorTo, manifest) 幂等键 epoch+sliceId；Accept/NotAccepted(capacity) 未接受不推进游标；BusinessReject(itemId, code) 落账推进；Settle 归还 in-flight credit。可扫量取四界最小；批次 ≤ 窗口；游标推进只认 Accept/BusinessReject；五计数账本派生；Akka Streams 内部用 demand 表达、跨进程那跳才显式 credit。

### 4.5 量级证据：fab 数据量与单根内存（数据量件、六焦点账 Concern 一/二）

这部分不是外部调研提案，而是已用于拍板 S2 的量级账，四主题的内存与容量判断都压在它上面，提炼时保留关键数字与事实/推算分界。

- 事实（公开来源）：25 片/lot、步数 350–1,000+ 与周期 8–14 周对应、400–500 步/8–12 周欧洲 fab、gigafab 10 万片/月与 40 万片 WIP、Little's Law 及示例、Seagate 22 lot/10,865 条/646 步、每步记录字段构成、拆合批谱系可达数百节点、Akka passivation 机制（数据量件 §6）。
- 推算（假设明示）：每步记录条数（2–4 条核心 + 1–2 条搬运）、单条字节（payload 200–500 B、落库 0.5–2 KB、JVM 明细 0.5–2 KB/条），乘出的 MB/lot、GB/月、次/秒、全 fab 常驻内存各档；换假设线性缩放，量级结论不变（数据量件 §6）。
- 四装法全常驻（6,000 WIP 口径）：A 只装守恒账 12–120 MB；A+ 同量级几十 MB（单根约 5 KB，开在途明细约 8 KB）；B 装全部子批明细 0.3–1.2 GB；C 装全部历史 9–36 GB。A 与 B 差 10–50 倍，A 与 C 差约 1,000 倍（六焦点账 Concern 一表）。
- 银行对照（老工程亲查，200 万用户口径）：400 批无封顶，明细峰值 1–4 GB，quota map 400–600 MB；A+ 对照内存 = EquipmentManager 并发窗口（每区 4–16、约 30–110 个并发 ProcessBatch）× 窗口明细 ≈ 3–44 MB，与并发挂钩、不与 200 万用户总量挂钩（六焦点账 Concern 一银行场景）。
- 串行等待（推算）：fab 突发几十到一两百毫秒，银行峰值秒级，都远小于业务时间尺度（六焦点账 Concern 二）。
- 结论（已拍）：S2 弹性够、余量约两个数量级，条件四条缺一不可——根只装 A+ 五样、passivation+snapshot 开着、调度走投影不轮询唤醒、wafer 级/量测/已完成明细只存引用。弹性不在 Akka 给不给，在根状态装什么；装历史则 S1 也救不了（数据量件 §5、六焦点账 Concern 一结论）。

### 4.6 未查到/留空汇总

- Stripe v2 保留时长：未查到（调研件 §3）。
- OMG BPMN 规范原文 token 条款：未直接打开，以 Camunda 官方语义为据（调研件 §4）。
- 五计数业界标准：未查到（调研件 §7）。
- fab 侧与 activationKey 直接对应的入口概念：四份素材未查到（本草稿 §1.1 标注）。
- activationKey 在已定裁决（六焦点账、容量增补件）中的落点：未查到，保留期/宽限期/墓碑期限均待拍。
- currentNode token 集合形态、Capacity 三层类型拆分在已定裁决中的落点：未查到，均为调研提案待拍。
- feeder credit 归还事件选哪个（接受/开始/完成）：素材未查到已定口径，调研件要求定死并命名。
- 五计数两口径（增补件 §4 的 REQ-12.2 口径 vs 调研件 §7 守恒式）如何对齐：素材未查到，并列保留。
- 真实 fab 公开的 MES 数据库总容量或单 lot 历史字节数：未查到，字节数为推算（数据量件 §6）。
- 多设备动态调度形态：增补件只定「后做」，形态未查到。
- 容量默认上限 1194：待 Barry 拍，未定（增补件 §3）。
- feeder 背压落地顺序（U-6）：未拍（增补件 §4）。
# Monarch 工艺路线管理模块 · 故事提炼区草稿

> 素材范围（逐份读原文后提炼，只取路线 / classifier 相关内容）：
> 1. `~/workspace/goals/goal/files/monarch-fab-mes-classifier-research-2026-12-22.md`——Fab MES 的 classifier 到底是哪一种
> 2. `~/workspace/goals/goal/files/monarch-fab-fdc-latency-research-2026-12-22.md`——Fab 异常判定到底多快
> 3. `~/workspace/goals/goal/files/monarch-fab-classifier-contract-research-2026-12-22.md`——classifier 契约：无状态、同步异步、超时与重复判定
> 4. `~/workspace/goals/goal/files/monarch-fab-recipe-verification-research-2026-12-22.md`——Fab 配方校验时机（只取与路线/dispatch/准入相关的引用核对部分，配方本体细节从略）
>
> 提炼纪律：不编造；原文未查到的，本文明确留空并标注「未查到 / 留空」；原文标注为厂商宣称、行业科普、示意数字的，本文保留其证据等级，不升级为实证。Monarch 侧术语（ProcessBatch、EquipmentArea、EquipmentManager、Lot、Held、RouteFactory / RouteEdge、FeedbackAck、settledFeedbackIds 等）均取自上述原文的「对 Monarch 的含义/建议」部分，未另行引入新概念。

---

## 一、Fab 业务模型

### 1.1 一句话总图：路线预定、默认放行、例外拦截、判定异步而阻断同步

四份原文收敛出的 fab 路线模型，不是「每一步加工完，由一个 classifier 判成功/失败，再决定放不放行」。

真实形态是三层混合，关键区分不在「同步还是异步」，而在**「判定可以异步，但阻断是同步的」**（mes-classifier 报告结论先行）：

1. **正常路径没有 classifier 卡关。**路线是预先定死的，设备报 process complete 事件，MES 做 track-out，lot 按路线去下一步 dispatch。没人每一步都判一次「成功还是失败」才放行——**放行是默认，拦截才是例外**。
2. **异常路径是「异步判定 + 同步阻断」。**SPC 失控、FDC 告警、量测超限触发自动 hold / future hold / nonconformance，lot 被 MES 停住、不许 dispatch 到下一步；然后 disposition（release / rework / scrap / split）由规则或工程师（process engineer、process integration、MRB）在几分钟到几小时甚至更久之后给出。判定者在环外、判定时刻异步，但 lot 在判定出来之前一步都走不了——**控制流上是同步的，时间上是异步的，中间状态就是 Held**。
3. **外部分析层（yield 分析、APC run-to-run）不判当前 lot 的去留。**APC 调的是下一 run 的 recipe 参数；yield 分析是回顾性的，发现 excursion 后通过 containment 把已经流走的 sister lots 追回来 hold。它们通过「发 hold 事件给 MES」影响流转，不直接坐在 lot 的下一步门口。

混合形态总图（mes-classifier 报告原文文字版）：

```
设备层（毫秒-秒）   interlock 当场停机；GEM 事件/告警上报
        ↓ 事实事件
MES 环内（秒-分钟） track-in/out 记账；路线推进；dispatch；
                   hold/future-hold 状态机阻断流转
        ↑ hold 请求 / disposition 结果
判定层（分钟-小时） SPC 规则、FDC 分类、metrology 结果、工程师/MRB 处置
        ↑ 数据
分析层（小时-天）   yield 分析、excursion containment 追回、APC R2R 调下一 run
```

三条回路时延差三个数量级，靠 MES 的 hold 状态把它们缝在一起：**判定可以慢，货必须先停住。**

### 1.2 路线本身：预先定死的一串步，MES 记账推进，dispatch 决定下一步落点

- **路线是预定的。**lot 沿预定路线逐步前进；「下一步去哪由预定路线 + dispatch 规则决定」（mes-classifier 报告 §1 判读）。学术文献的分层说法：MES 协调，RTD（real-time dispatcher）在 lot 完成一步时决定下一步，EAP 控制设备防误操作并采集加工数据，APC 采集量测与 recipe 设定点提良率（MDPI 分层，证明结构存在）。
- **process complete 是设备报的事实事件；track-in / track-out 是 MES 记的账。**SEMI E30（GEM）定义设备与 host 之间的行为与消息：设备报 collection events、alarms、trace reports，host 下 remote commands（start/stop/abort）、下 recipe；标准范围只管「通过通信链路看到的设备行为」，不管 lot 处置。Track-in / track-out 是 MES 事务，不是设备事件本身：Siemens Opcenter Execution Semiconductor 的 WIP 主界面把 MoveIn、TrackIn、TrackOut、MoveOut 列为带电子签名的 MES 事务（厂商宣称）。
- **分工的通俗说法**（行业博客，非标准原文）：设备知道物理上发生了什么（idle / processing / alarm、腔体压力越限的瞬间），host（MES / EAP / FDC）决定怎么办（告警后 hold lot、调 recipe、喂分析系统）。设备发 S6F11 事件报告与 S5F1 告警报告，host 必须 ack。
- **量级参考**（厂商材料，数字为示意量级）：Gigafab 中 GEM 消息每分钟支撑约 240 个 process step 完成、300 次 recipe 下载，MES 被「即时」通知。

由此，正常路径的故事是：设备报事实 → MES 记账（track-out）→ 按预定路线 dispatch 下一步。**没有「classifier 判定成功才放行」这一环。**

### 1.3 路线与配方的接点：product × step × equipment 查表定引用，dispatch 前四查

路线走到某一步时「该用哪个配方」，在 fab 里是路线管理与配方管理之间的引用接点（recipe-verification 报告）：

- **引用核对（选对配方没有）——dispatch / 准入期就能验。**MES 按 product × step × equipment 查表定 PPID（recipe reference），lot 还没到设备就能核对这个组合有没有批准的配方、目标设备能不能跑。
- **PPID（名字锁）与 checksum（本体锁）双锁分工。**每个配方一个 ASCII 名 PPID，host 与设备用它做所有配方操作；MES 管 PPID 与 product / step / equipment 的映射——「该用哪个配方」由 MES 回答，本体文件另由 RMS 管（Synopsys/BISTel eRMS 厂商文档）。配方本体常是二进制、只有设备懂，且常在设备本地被改，所以用 CRC / checksum 保完整性（Critical Manufacturing）。
- **Dispatch 前（MES 侧）四查**（行业科普，fab24hr）：MES 在 lot 进设备之前查 step、tool、recipe、Q-time，四样都对才放行进 tool；量测超限或 Q-time 过期则 hold、停止 dispatch。配方引用在这一层就已确定：CIM/MES 只管 Recipe ID（PPID）与 product、step、equipment 的关联。
- **Setup（track-in 之前）**：Critical Manufacturing 允许在 track-in 之前对选定 material 做 Resource setup，把选定配方设为 Resource Current Recipe（厂商文档）。
- **Track-in 时**：Critical Manufacturing 在 track-in 时创建 Recipe Instance（记录所用版本与参数，供追溯）；若启用 Verify Material Recipe at Track-In，校验 Resource Current Recipe 是否与 RecipeContext 定义一致。其 semi 模板 runtime behavior 更具体：track-in 时校验配方在 tool 上存在且匹配，不存在/不匹配时按资源属性 AllowRecipeDownloadAtTrackIn 决定是当场下载设置配方，还是 fail track-in；之后 200mm 走 PP-Select + Start，300mm 走建 Process Job + Control Job，成功才完成 track-in（厂商文档）。
- **Process start 前**：E40 Process Job 状态机 QUEUED → SETTING_UP（loading recipe, reserving resources）→ WAITING_FOR_START → PROCESSING，recipe 加载在 setup 阶段、processing 之前；E40 标准原文：process job 带 recipe identifier，RecipeID and Variables 方式在 job 创建时给 tuning 变量，变量值必须落在定义范围内。E139 建议设备在执行前对完整配方做 checksum 全量验证（verifyType=checksum, verifyDepth=all）。

路线含义：**「走哪条路线、到哪一步」与「这一步用哪个配方引用」在 dispatch/准入期就已绑定核对；配方本体校验与设备适配校验是另外两个时机**（见 1.8 与第三节顾虑点）。

### 1.4 异常拦截：hold / future hold / nonconformance——先停后判

- **Hold 的定义就是阻断**：lot 停在原地、不许进下一步，直到有人决定；MES 里 lot 被 hold 后系统不会 dispatch 它去下一步（行业科普站，非厂商/标准）。MES 提供的是「停住并等」的机制（hold 状态机），不是判定本身——这正是 Monarch Held 状态的真实原型。
- **Future hold 是预置的异步阻断**：工程师预先告诉 MES「这批到第 50 站自动 hold 住等我看」，防止缺陷品继续往下走（行业博客）。Siemens Opcenter 侧对应形态：future hold 矩阵按 criteria 配置，状态在 container（classifier-contract 报告）。
- **Nonconformance 与自动质量控制**（Siemens Camstar 厂商材料）：movement 与 processing 可由 time limits、future holds、test results 等业务逻辑控制；nonconformance management 强制结构化失效分析、隔离与最终处置，在问题解决前阻止产品出货或越过指定步加工；automatic quality control 可基于 SPC fail / yield limit fail 自动 future hold 或生成 nonconformance 报告。Critical Manufacturing 侧：open exception 关联的 material 可被阻止离开当前 step 或出货——判定未闭环前物理阻断（classifier-contract 报告）。
- **多重 hold 并存**：hold 是控制状态不是报废决定；lot 可有多重限制，清除一个理由不等于全部放行、也不等于可跑所有工序；release 需授权且不抹除历史（classifier-contract 报告）。
- **先停后判的时序**（OCAP，classifier-contract / fdc-latency 两份报告一致）：信号出现先停机 + hold 相关 lot，再核数、划边界（上次确认正常以来该设备跑过的所有 lot 全 hold）、逐片 disposition。判定滞后于阻断；判定慢是常态，所以阻断必须先行且不依赖判定完成。
- **处置时长量级**（行业文章口径，非厂商实测）：人工工作流 OOC disposition 平均 3–6 小时；OCAP 分诊 0–15 分钟、调查 15–60 分钟、根因 1–4 小时。

### 1.5 Disposition：去留判定与路线执行分开，出口四种，可逐片不同

- **出口**：release / rework / scrap，同一 lot 内不同 wafer 可以不同处置（split）。classifier-contract 报告的四出口表述：MES 拒绝 lot 走下一步，直到具名人员签四种出口之一（release / rework / scrap / split）；无判定 = 无出口 = 停。fdc-latency 报告另列 release with deviation（签字）。
- **谁判**：该步 process engineer 看数据与设备，process integration 逐片看历史决定继续 / rework / scrap，跨部门评审叫 MRB（行业科普）。fdc-latency 报告：决策者通常是该步工艺工程师与 process integration，质量侧管 hold 释放；按预先写好的 OCAP（out-of-control action plan）逐条执行，OCAP 覆盖不了的叫 on-call 工程师。
- **Rework 有物理边界**：可逆步可 rework（如光刻胶 strip 重做），etch、implant 不可逆（fdc-latency 报告）。ADI（显影后量测）发现 CD 超限还能 strip resist 重做 litho（rework）；ACI（刻蚀后量测）看到真实几何但 wafer 已不可逆、不能 rework。**量测点放哪决定还有没有补救机会**（行业术语站）。
- **判定与路线分工**（fdc-latency 报告原文判读）：classifier / FDC 只负责检出与分类、触发阻断；去留处置由 OCAP 规则或工程师在 MES 里定，路线（rework 回哪步、scrap 出列、release 继续）由 MES 路线执行。判定快、阻断快、处置可以慢——lot 被 hold 住等处置，不占设备。
- **签名与审计**：disposition 是带签字的事务，带理由进审计（classifier-contract 报告）；fab 的 disposition 要签名、记理由、记谁判的（规则版本或工程师）（mes-classifier 报告建议 5）。

### 1.6 量测 / 检验是路线内的正式步，且抽样——判定点是声明出来的，不是每步都有

- **量测本身是路线上的一步，且抽样**：metrology 操作昂贵，不是每个 lot / wafer 每次都测；lot 级抽样（时间或计数策略，如每 10 个 lot 测 1 个）与 wafer 级抽样（测哪几片）由 MES 评估指派（Critical Manufacturing 厂商白皮书）。学术侧：量测容量有限、只测有限 lot，选哪些 lot 测叫 sampling，未测期间在同一设备加工的 wafer 数叫 wafers-at-risk，sampling 优化就是在控制成本与 rework / scrap 风险间权衡（WSC 2020）。
- **被抽中与未被抽中的命运不同**：结果出来之前被抽中的 lot 就停在该步等结果；没被抽中的 lot 根本不等、直接往下走，风险靠 SPC + containment 兜。判定者是规则（spec limit / SPC rule）或工程师，时延分钟到小时级。
- **时延示意**（示意场景，非实测数据）：CD-SEM 量测在工艺完成后 20–45 分钟才到是常见量级例子，期间同腔体已有 15–40 片 wafer 暴露——这是 SPC blind window，靠 containment 追回。
- **缺陷 inspection 流程**（行业术语站，含未经核实的比例数字，原文明确勿引用其百分比）：光学 inspection 找候选点 → review SEM 复核 → classifier 把缺陷分 bin（particle / scratch / pattern / residue）→ disposition（accept / rework / contain）关闭回路后 wafer 才前进；全部记录进 yield management system 做跨 lot 聚合。注意这里的 classifier 是**缺陷分 bin**，与 disposition、与 MES 路线下一站是三层（见 1.9）。
- KLA 侧历史产品 PMC-Net 的 decision flow analysis 宣称辅助 wafer lot disposition、实时 excursion 识别（2000 年厂商宣称）。

### 1.7 判定层三层速度：中断式异常可以在终局信号之前到达

fdc-latency 报告把「异常判定到底多快」拆成三层，路线管理必须同时容纳三种到达次序：

| 层 | 判定者 | 速度量级 | 动作 |
|---|---|---|---|
| 设备本地 interlock / endpoint | 设备控制器、endpoint 检测器 | 毫秒–亚秒 | 关 RF、停步、停机、报警 |
| FDC 近实时 | 设备旁 edge / fab 侧 FDC 服务器 | 秒级（run 中途或单片结束） | 拦下一片、hold lot、停后续 start、通知 MES |
| SPC / 量测 / yield | MES、SPC、yield 分析 | 分钟–小时（电测可达数周） | containment、disposition、根因 |

- **会当场毁货的异常，判定确实比「干完活」信号快，像中断。**等离子微电弧、endpoint 过刻、压力/流量失控这类，设备本地 interlock 和 endpoint 检测在毫秒到亚秒级动作，直接关 RF、停步、停机，不等 host、不等 MES。铜被腐蚀没了才判定，确实没用，所以这一层物理上必须在设备内闭环。
- **数字与出处**（证据等级见原文文末）：endpoint 终点消息须在约 50ms 内被控制器收到以便关 RF（专利 US6535779B1 的接口设计）；OES 信号响应时间实测可达 0.2s，质谱 0.9s（1996 年 JVST B 论文，III-V 刻蚀）；边缘侧延迟预算的行业整理：tool controller 侧 <200ms 用于 endpoint、微电弧 interlock、实时 FDC，APC 服务器 <2s 用于 run-to-run，MES/VM <30s（行业科普整理，非标准原文）。
- **FDC 是近实时判定，秒级，既在加工中途也在单片结束时。**传感器采样 1–100Hz，多变量模型在偏离发生后数秒内检出；time-to-detect 秒级，SPC 小时级，电测周级（行业科普）。另一份参考架构整理：intra-run FDC 告警秒级、per-wafer FDC/VM 单片结束事件后 <10s、run-to-run <1 分钟、yield commonality 分钟到小时（行业整理，数字为 illustrative target）。
- **数据通道决定下限**：SECS/GEM 约 10–20Hz、GEM300 关键传感器约 3Hz，等离子电弧检测需要约 30kHz，超出 EDA 标准范围、只能走 OEM 日志/仪器直采（行业报道转述）；SEMI EDA（Interface A，E120/E125/E134/E164 等）提供近实时数据流给 FDC/APC 消费（SEMI 官方介绍）。
- **FDC 判定两种时机**：run 中途的 trace 检查（持续比对传感器 trace 与合格模型，中途发现偏离即可告警，价值在于当前 run 还没结束、或至少本 lot 其余片还没暴露之前介入）；单片结束的 trace 汇总检查（整片 trace 收齐后算特征、比对限值，在下一片进腔前出判定；很多 FDC 检查属于这一类，因为特征需要完整 trace）。
- **能否中途停机：能，但分工明确。**FDC 不是设备安全 interlock 的替代品；已批准的响应包括告警、material hold、禁止后续 start、或合格的设备动作。硬停机（关 RF、abort 当前步）通常由设备本地 interlock / endpoint 执行，FDC 的典型动作是拦住下一片和后续 lot；只有预先合格化、预授权的 FDC 规则才直接触发设备动作。当前这片往往已经暴露，FDC 救的是同 lot 其余片和后续 lot——这正是 time-to-detect 决定受损片数的含义。
- **FDC/SPC 与 MES 的关系**（mes-classifier 报告 §3）：FDC 收集每 run 的传感器轨迹（压力、温度、流量、RF 功率、endpoint），与 golden baseline 比对检测异常，并分类故障类型；interlock logic 对关键故障自动停机；控制系统做毫秒到秒级决策（FDC 告警、设备 interlock），MES 集成负责收 recipe、报结果、触发 dispositioning（行业术语站）。CIM 分层叙述：EAP 把传感器数据流给 FDC 做实时异常检测，FDC 触发告警给 MES，MES 可 hold lot 或改派其他设备（架构博客，带 AI 辅助声明）。SPC 自动 hold 有产品实证：WIPtrac MES 宣称 SPC/工程数据失控时 lot / operation / equipment hold 可自动触发（小厂商宣称）；Siemens Opcenter EX Semiconductor 把 in-line SPC 模块集成进 MES 本身，TrackOut 时可看 SPC 图（厂商宣称）。
- **不是所有 FDC 判定都卡 lot**——是否 hold 取决于 reaction plan / OCAP 的预置规则。Interlock 分层：安全 interlock（硬、独立、不可软件覆盖）与 process permissive / 软 interlock（软件实现、可触发 process hold）是两回事；ML/FDC 只能做软 interlock（行业材料）。

**查不到留空**：具体 fab 的 FDC 端到端延迟实测分布、interlock 动作时间分布，公开来源没有（fdc-latency 报告原文留空）。

### 1.8 事后追回：containment 按 genealogy 划边界

- **Excursion containment**：发现异常后，从上次确认正常到发现点之间在同一设备跑过的 lot 全部先 hold 再逐个处置——判定发生在 lot 已经流走之后，靠追回（行业科普）。
- fdc-latency 报告的自动阻断路径：FDC/SPC 告警 → MES 给 lot 上 hold、停 dispatch、必要时停设备后续 start；同时按 genealogy 划 containment 边界（自上次确认正常以来同设备跑过的 lot 全部先 hold）。hold 落在 MES，系统不再派发该 lot，并记录原因与决策责任人。
- Critical Manufacturing 的 material 是层级对象，事务集含 Dispatch / Track-In / Track-Out / Abort / Rework / Split / Merge / Hold / Release 等，完整历史与 genealogy 在 MES 记录；Exception Management 定义并执行 workflow，SPC 违规自动触发，disposition 在 workflow 内逐 lot 决定（Scrap / Rework）（classifier-contract 报告，厂商官方文档）。

路线含义：**路线推进不是不可逆的单向流水**——已流走的 lot 可以被事后事件追回停住；路线位置之外，还需要 genealogy（这批货在哪些设备上跑过）才能划追回边界。

### 1.9 三个「classifier」不要混：原始反馈、处置判定、路线分类

四份原文反复强调的分层（mes-classifier 报告建议 4、fdc-latency 报告 §4.4、classifier-contract 报告结论）：

1. **设备报事实（RawFeedback）**：process complete、collection events、alarms、传感器 trace。设备只报物理上发生了什么。
2. **判定者给分类与处置（Disposition）**：FDC 分类故障类型、defect classifier 分 bin、SPC 规则判 OOC、工程师/MRB 给 release / rework / scrap / split。classifier / FDC 只负责检出与分类、触发阻断；去留处置是另一道判定。
3. **MES 路线决定下一站**：rework 回哪步、scrap 出列、release 继续，由预定路线 + dispatch 规则执行。

fab 里 defect classifier 分 bin、disposition 决定去留、MES 路线决定下一站，正是这三层。把三者压成一个「classifier 同步函数」，是原文明确否定的建模。

### 1.10 APC 不在路线判定链上

- Applied Materials E3（2008）：独立的设备与工艺控制套件，FDC 收集分析设备参数给快速反馈，R2R 用反馈算法实时调整加工参数；SmartFactory MES 的可选 APC 模块用 E3 技术直连设备做实时 R2R 调参与 FDC。APC 是与 MES 并列、可选集成的模块，不是 MES 本体（厂商宣称）。
- APC framework 专利（US6263255B1）：与 legacy MES 集成的独立框架，run-to-run 控制跨多台设备（专利文本，2001 年）。AMD Fab25 集成论文（1999）：APC framework 集成 MES、设备接口、recipe 管理、metrology 工具；run-to-run 是对每批/lot 调 recipe 参数，实例为 CMP 后氧化层厚度控制、litho overlay 最小化。
- 分工表（行业媒体）：MES 管 lot / recipe / hold / 设备状态记录（连续），APC 管 run-to-run 与 fault detection（per run），dispatching 管下一 lot 上哪台设备（秒到分钟）。「fault-detection 告警若到不了 hold 逻辑，就什么都停不住。」
- 判读：APC 在 MES 旁边、设备上面一层，per-run 调参数，判的是「下一 run 怎么调」，不是「这批货去哪」。它对当前 lot 的影响是间接的（参数已调、或触发 hold）。

### 1.11 配方校验三层三时机（路线准入相关部分）

recipe-verification 报告结论：**开门之前就得验，而且大部分校验可以在 lot 进设备区等待时就做完；但最后一道终验必须留在选中设备、临开工时。**

1. **引用核对（选对配方没有）——dispatch/准入期**：见 1.3，product × step × equipment 查表定 PPID。
2. **本体校验（配方内容对不对）——下载时验，与 lot 无关。**配方本体下载到设备时立即 verify（语法/格式/checksum），验不过不许用；可以在任何时候做，不必等 lot 到了才做；提前下载+校验正是 SMED 外部 setup 的做法，把 setup 时间挪到设备还在跑上一批的时候。GEM（SEMI E30）recipe management 允许 host 下载/上传/删除配方、查可用列表、查当前配方，并要求设备在操作员改配方时通知 host；配方传到设备后设备应校验内容，校验失败发 PPVerificationFailed 事件、该配方不许使用（PDF Solutions 行业科普）。Savantech RMS 提供 runtime download、runtime download-and-compare、周期性 verification 三种运行时控制模式（厂商文档）。
3. **适配校验（这台设备此刻能不能跑这个配方）——选中执行时才验。**SEMI E42 明说 validation「只在配方被选中执行时进行」，因为它依赖设备当前硬件配置；提前验了，配置变了就作废。Critical Manufacturing 的实现把这道放在 track-in，可配置开关，验不过 track-in 失败。E42 明确 verified 只表示技术上可执行、不表示对当前配置能正确执行；validation 是参数类型/范围 + 对当前硬件配置是否有效（E42 标准原文 11.2.2、11.2.7.2，经公开合集 PDF 查阅）。
4. **本地篡改检测**：Host 侧可用 getPDEdirectory 列设备上配方及 checksum，与 RMS 里 known-good checksum 比对，检测本地篡改（E139 Related Information R2-8）；操作员在设备上改配方，设备发 PPChange 事件通知 host（行业科普）。E139 的 PDE 分 header（公开：name、uid、checksum）与 body（可不透明），body 单独存时其 checksum 存在 PDE 里；设备收到 PDE 时必须 verify、失败拒绝，并被鼓励执行前再验一遍（E139 标准原文 8.5.4.6）。
5. **验不过的处置**：配方校验失败——配方不许使用、事件上报 host；E139 要求拒绝该 PDE，执行前验失败的应从设备 recipe store 移除（可留副本调试）。Track-in 校验失败——fail track-in，lot 不进设备；或按配置当场下载正确配方再继续。引用层对不上（step / tool / recipe / Q-time 任一不对）——lot 不放行、hold、停 dispatch。
6. **利用率**：setup 是零产出时间；把 recipe 预加载、校验等能提前做的 setup 挪到设备跑上一批时做（external setup），是 SMED 在 fab 的核心做法（行业科普）。反过来，若校验拖到 track-in 后才失败，设备已被这个 lot 占住、setup 时间全浪费，还要退 lot、重新 dispatch。提前验的收益主要在这里：失败发生在排队期，lot 还能改派别的设备，设备不空转。

**查不到留空**：具体 fab 的 recipe 预验/终验分工实测、校验耗时量级、Applied Materials E3 的 recipe 校验细节公开文档（recipe-verification 报告原文留空）。

### 1.12 判定函数的形态：无状态，状态在账本

classifier-contract 报告结论（Barry 判断成立：classifier 应无状态）：

- **无状态**：SPC 规则、FDC 模型、disposition 规则都是对输入数据的函数：测量值/传感器曲线进来，输出 OOC / 告警 / 分类。规则参数（控制限、阈值、模型）是配置，不是运行时状态。状态在 MES：Critical Manufacturing 的 material 事务与 exception workflow 状态、Siemens Opcenter 的 container/WIP 状态与 future hold 矩阵，都是账本侧状态。判定函数不记「这批判过没有」。
- Critical SPC：图表按 context 自动创建，Western Electric 规则与用户规则评估读数，问题时触发动作（邮件、lot hold、设备 down、exception protocol）。规则评估本身无 lot 状态。Siemens Opcenter：WIP/container 状态、future hold 矩阵（按 criteria 配置）、SPC 实时应用并在违规时 hold lot/tool。hold 条件是配置矩阵，状态在 container。
- **异步事件为主，同步只在设备本地**：FDC 在设备侧近实时评估传感器曲线，越限发告警 / interlock 停机——中断式异步，异常可先于完工到达。SPC 违规自动触发 MES exception workflow / lot hold，也是事件驱动。disposition 本身常是异步的人工/规则工作流，分钟到小时。正常完工路径则是路线预定、默认放行，判定只在异常时介入。同步调用只出现在设备本地 interlock（毫秒级）和 track-in 校验这类门禁，不出现在路线分类。SECS/GEM 的 S6F11 事件报告、S5F1 告警报告均为异步通知；GEM 远程命令含 START / STOP / ABORT / PAUSE / RESUME。设备→host 是事件流，不是同步 RPC 等判定。
- **超时/无结果：默认 hold，不默认放行。**证据不完整、判定未出时，lot 停在 hold/隔离，MES 拒绝 dispatch 下一步，直到有人签字 disposition。这是 fail-safe：宁可停工等判定，不可让可疑货流下去。正常路径无异常信号才默认放行；一旦有异常信号或证据缺失，默认翻转为 hold。
- **重复判定：账本侧幂等。**同一 lot 可有多重 hold，清除一个理由不等于全部放行；disposition 是带签字的事务，重复提交由状态机/事务挡（已终态不再变、审计留痕）。classifier 重复输出同一分类无害，账本只认状态转移合法的那一次。后到判定作新证据进 exception workflow，不自动改已执行路线。MES 事务层保证状态转移合法性（终态不复活、hold 中不 dispatch）；判定函数重复输出不产生副作用，副作用只在账本事务提交时发生。

**查不到留空**：fab 对「classifier 服务超时」这一软件层面的具体超时数值与重试策略公开文档；厂商公开文档中「重复 disposition 提交」的具体幂等键设计；IBM SiView disposition 文档（classifier-contract 报告原文留空；mes-classifier 报告亦留空 IBM SiView 公开 disposition 文档与具体 fab 的 hold 时长分布实测）。

---

## 二、去 Fab 化 Monarch 模型

> 本节是把第一节的 fab 形态翻译成 Monarch 工艺路线管理模块的模型。翻译口径全部取自四份原文的「对 Monarch 的含义/建议」部分；原文没给的 Monarch 决策，本文不替它做，留到第三节顾虑点。

### 2.1 总形态：双通道，不要二选一

mes-classifier 报告建议 1（其余三份报告同向）：classifier 契约应该是**双通道**——

- **同步处置契约（步边界）**：classifier 收到原始反馈 + 上下文，交回 outcome 分组（成功 / 失败 / 不确定 / 各组货）。必须有超时；超时或交不回 → 不确定 → Held / 查证，**绝不默认成功**。这对应 fab 里量测步等结果、SPC 规则当场判。
- **异步判定事件通道（任意时刻）**：hold、future-hold（到某步自动停）、containment（追回已流走的 lot）、重新处置（release / rework / scrap / split）。事件须幂等、带版本/序号、带判定者与理由落账。这对应 fab 里工程师处置、excursion 追回——同步契约装不下这一类。

只做同步契约会漏掉 fab 里最常见的「事后追回」；只做异步事件会让容量释放和守恒账没有确定落点。

fdc-latency 报告的同向表述：**classifier 不是单一同步函数，而是至少两个异步事件源**——run 中途的中断式异常事件（可先于终局 feedback 到达，甚至使终局变成 abort / 不确定），和步边界的处置/路线分类。终局 feedback 不是判定链的起点，只是物理动作结束的账目信号；异常判定可以在它之前、同时、之后到达，系统必须按事件序和版本处理，不能假设「先 feedback、后判定」。

classifier-contract 报告的同向表述：Classifier 契约 = 无状态纯函数（结果 → outcome 分组），可被中间结果与最终结果多次调用；异步事件源（异常中断先停后判）；超时/无判定进 Held 查证，不默认放行；恰好一次在 Lot 账本（settledFeedbackIds / 状态机）实现，不进 classifier。

### 2.2 路线推进：默认放行、例外拦截，判定点在路线声明里标明

- **默认放行、例外拦截**（mes-classifier 报告建议 3）：正常步不需要 classifier 判成功才走；classifier 的同步契约只在声明了判定点的步（量测步、检验步、银行的查证步）才卡关。路线声明里标明哪些步是判定点，其余步 outcome 默认按路线推进——这与 fab 抽样量测、其余 lot 直通一致，也避免每一步都等判定把吞吐拖死。
- 量测/检验在 Monarch 里对应把量测建成一个 ProcessBatch / EquipmentArea（mes-classifier 报告 §4 判读）：结果出来之前被抽中的 lot 停在该步等结果；没被抽中的 lot 不等、直接往下走，风险靠 SPC + containment 兜（翻译到 Monarch 即异步通道追回）。
- **三者分开命名**（mes-classifier 报告建议 4，与原文所称「命名清单 #1」一致）：设备报事实（RawFeedback），判定者给处置（Disposition：continue / rework / scrap / hold + 分组），RouteEdge 按处置类别查下一跳。fdc-latency 报告 §4.4：FDC/classifier 给分类与阻断，disposition（release / rework / scrap）是另一道判定，RouteFactory 按处置结果查边；Monarch 里 classifier 的契约应是「交回分类 + 阻断建议」，disposition 可由规则或人工事件补齐，超时保持 Held、不默认成功。

### 2.3 三层判定对应三个不同的 Monarch 位置，不要混

fdc-latency 报告 §4.2 原文分工：

1. **设备本地 interlock / endpoint**：behavior / equipment 内部的事，核心只收结果事件（停机、abort、原始反馈），不进核心判定链。
2. **FDC 近实时**：异步判定事件进 Monarch，触发 Held（阻断 dispatch）与后续 start 禁止；它可以在 run 中途或单片结束时到达。
3. **SPC / yield 事后**：containment / 重新处置事件，随时可达、带版本与判定者，追回已走远的 lot。

与终局 feedback 的先后关系不固定（fdc-latency 报告 §4.3）：正常路径 feedback（track-out）先到、判定默认放行；异常路径判定事件可能先于 feedback（中途停机）、与 feedback 同时、或晚于 feedback（事后追回）。同一 ProcessBatch 可以先收到异常事件、后收到终局报告，且两者带序、带版本、幂等；中途 abort 时终局 feedback 的内容本身就是「被中断 / 不确定」，而不是先成功后改判。

### 2.4 容量释放与处置判定解耦：两本账分开

mes-classifier 报告建议 2、fdc-latency 报告 §4.3 一致：

- fab 里设备在 track-out 后即释放，lot 被 hold 是停在等待区，不占设备。
- Monarch 若把 EquipmentAreaBatch 容量释放挂在 classifier 判定或 FeedbackAck 上，判定一慢设备就被堵死，与真实 fab 相反。
- 建议：**设备容量挂「加工完成事实」（track-out），lot 守恒账挂 disposition，两本账分开。**FeedbackAck 若保留，应只管 lot 侧账目确认，不回压设备容量。
- 容量释放挂 track-out、处置判定挂 hold，两者解耦后，判定先于 / 同时 / 晚于 feedback 三种次序都成立；若容量挂判定，判定慢一分设备堵一分。

### 2.5 Classifier 契约形状：无状态纯函数，幂等在账本侧

classifier-contract 报告对 Monarch 的含义，逐条：

1. **无状态纯函数（结果 → outcome 分组）**，可被中间结果与最终结果多次调用。规则参数是配置，不是运行时状态；判定函数不记「这批判过没有」。
2. **异步事件源（异常中断先停后判）**：异常可先于完工到达，先触发阻断，处置后补。
3. **超时 / 无判定进 Held 查证，不默认放行**：正常路径无异常信号才默认放行；一旦有异常信号或证据缺失，默认翻转为 hold。fab 的对应物是判定迟迟不出时 lot 一直 hold 并升级（OCAP 分级、通知时限），不是超时自动放行。
4. **恰好一次在 Lot 账本（settledFeedbackIds / 状态机）实现，不进 classifier**：classifier 重复输出同一分类无害，账本只认状态转移合法的那一次；多重 hold 逐个清除，清除一个理由不等于全部放行；后到判定作新证据进 exception workflow，不自动改已执行路线；终态不复活、hold 中不 dispatch。

### 2.6 判定者身份进契约

mes-classifier 报告建议 5：fab 的 disposition 要签名、记理由、记谁判的（规则版本或工程师）。Monarch 的判定事件应带 **judge identity + rule version + reason code**，否则查证环无从审计，containment 追回时也分不清哪次判定覆盖哪次。异步通道事件同时须幂等、带版本/序号、带判定者与理由落账（建议 1）。

### 2.7 路线准入与配方引用：prepare 拆「准入期预验 + 开工期终验」

recipe-verification 报告对 Monarch 的建议（只取路线/准入相关部分）：

1. **prepare 拆两段**：
   - **准入期预验**（ProcessBatch 注册进 EquipmentManager、排队等待时）：按 product × operation × 目标区/设备解析 recipe reference；经 repository 拉本体或确认设备已有；checksum 核对、版本钉住（reference + checksum + version 进 In，随 ProcessBatch 下发）。预验失败在排队期带码拒绝/改派，不占设备容量。这对应 fab 的 dispatch 检查 + 提前下载校验。
   - **开工期终验**（prepare / track-in，选中具体 equipment 后）：核对设备身份与 reference 匹配、当前配置适配（validation）、checksum 复核（便宜，防排队期间本地被改）、APC / override 参数范围。终验失败带码拒绝开工，lot 回等待区或 hold，不进 Running。这对应 E42 的 select-time validation 与 Critical 的 track-in verify。
2. **Repository 注入形状**：维持原文所称既定裁决——Recipe / RecipeSpec / RecipeRepository 不进核心，业务构建 equipment behavior 时注入自己的 repository；核心 In 只带不透明 reference + checksum + version，不带本体、不进 journal 本体。预验与终验都是 behavior 钩子（或 behavior 持有的 repository 调用），核心只定「预验失败不得准入、终验失败不得开工」的契约与错误码，不解释配方内容。银行侧同构：模板 reference 预验在准入期、终验在 prepare 查模板，形状一致、内容业务自理。
3. **缓存与失效**：已验本体按 checksum 缓存于 equipment 侧，同一 checksum 不重复拉取；本地改动事件（PPChange 对应物）使缓存失效并上报。终验只复核 checksum 与配置，不重拉本体。
4. **不要把终验省掉**：预验通过不等于能开工。排队期间设备配置、配方本体都可能变，E42 把 validation 锁在选中执行时正是为此。Monarch 若只做预验，等于把 fab 的双锁拆成单锁。

### 2.8 故事提炼（路线管理模块的用户故事骨架）

以下故事只重组原文已述机制，不引入原文外的新需求；每条标注其 fab 原型出处章节：

1. **正常推进故事**：作为路线执行方，lot 在一步加工完成后凭设备 process complete 事实与 MES track-out 记账，按预定路线 dispatch 下一步，不等待任何成功判定——放行是默认。（§1.1、§1.2）
2. **判定点卡关故事**：作为路线声明者，我在路线声明里标明哪些步是判定点（量测步、检验步、银行的查证步）；只有判定点的步等待同步处置契约交回 outcome 分组，其余步默认按路线推进。（§2.2）
3. **同步判定超时故事**：作为守恒账负责方，步边界同步判定超时或交不回时，货进不确定 / Held 查证，绝不默认成功。（§2.1）
4. **先停后判故事**：作为异常处置方，FDC/SPC/量测异常信号到达时先触发 Held 阻断 dispatch 与后续 start，disposition（release / rework / scrap / split）由规则或人工事件事后补齐，处置慢不阻塞阻断。（§1.4、§1.5、§2.3）
5. **中途中断故事**：作为事件模型负责方，同一 ProcessBatch 可以先收到中途异常/abort 事件、后收到终局报告；终局内容可以是「被中断 / 不确定」，系统按事件序和版本处理，不假设「先 feedback、后判定」。（§1.7、§2.3）
6. **Future hold 故事**：作为工程师，我可以预置「这批到某步自动停住等我看」，货到达该步时自动进 Held，不继续往下走。（§1.4）
7. **事后追回故事**：作为 excursion 处置方，发现异常后按 genealogy 划 containment 边界（自上次确认正常以来同设备跑过的 lot），把已流走的 lot 追回来 hold，再逐个处置。（§1.8）
8. **逐片不同处置故事**：作为 disposition 判定者，同一 lot 内不同 wafer 可以不同处置（split），outcome 分组须能表达「各组货」。（§1.5、§2.1）
9. **多重 hold 故事**：作为账本负责方，同一 lot 可有多重 hold，清除一个理由不等于全部放行；release 需授权且不抹除历史。（§1.4、§2.5）
10. **重复/后到判定故事**：作为账本负责方，classifier 重复输出同一分类无害，账本只认状态转移合法的那一次；后到判定作新证据进 exception workflow，不自动改已执行路线；终态不复活、hold 中不 dispatch。（§1.12、§2.5）
11. **容量解耦故事**：作为设备容量负责方，设备容量在加工完成事实（track-out）时释放，lot 被 hold 停在等待区不占设备；FeedbackAck 只管 lot 侧账目确认，不回压设备容量。（§2.4）
12. **判定审计故事**：作为查证方，每次判定事件带 judge identity + rule version + reason code、版本/序号与理由落账，能分清哪次判定覆盖哪次。（§2.6）
13. **准入预验故事**：作为 ProcessBatch 准入方，排队等待时按 product × operation × 目标区/设备解析 recipe reference 并做 checksum 核对、版本钉住；预验失败在排队期带码拒绝/改派，不占设备容量。（§1.3、§2.7）
14. **开工终验故事**：作为 equipment 负责方，选中具体设备后在 prepare/track-in 做终验（设备身份与 reference 匹配、当前配置适配、checksum 复核、override 参数范围）；终验失败带码拒绝开工，货回等待区或 hold，不进 Running。（§1.11、§2.7）
15. **抽样直通故事**：作为路线声明者，量测步可抽样——被抽中的 lot 停在该步等结果，未被抽中的 lot 直接往下走，风险靠异步通道 containment 兜。（§1.6、§2.2）

---

## 三、顾虑点

> 本节分两类：(A) 原文明确指出的建模风险与反模式；(B) 原文查不到、留空的未决问题。本文不替原文回答 B 类。

### 3.1 (A) 原文明确指出的风险

1. **只做同步契约会漏掉「事后追回」。**fab 里最常见的 excursion containment、工程师事后 disposition、future hold，同步契约装不下（mes-classifier 报告建议 1）。
2. **只做异步事件会让容量释放和守恒账没有确定落点。**步边界需要一个带超时的同步处置落点（同上）。
3. **容量释放挂判定会堵死设备。**把 EquipmentAreaBatch 容量释放挂在 classifier 判定或 FeedbackAck 上，判定一慢设备就被堵死，与真实 fab 相反；判定慢一分设备堵一分（mes-classifier 报告建议 2、fdc-latency 报告 §4.3）。
4. **每一步都等判定会拖死吞吐。**正常步不需要 classifier 判成功才走；判定点须在路线声明里标明，其余步默认推进（mes-classifier 报告建议 3）。
5. **超时默认成功是 fail-unsafe。**超时或交不回必须进不确定 / Held 查证，绝不默认成功；一旦有异常信号或证据缺失，默认翻转为 hold（mes-classifier 报告建议 1、classifier-contract 报告结论 3）。
6. **假设「先 feedback、后判定」的事件序是错的。**异常判定可以在终局 feedback 之前、同时、之后到达；中途 abort 时终局本身就是「被中断 / 不确定」。事件模型须带序、带版本、幂等（fdc-latency 报告结论与 §4.1）。
7. **把三层判定压成一个 classifier 是错的。**设备本地 interlock、FDC 近实时、SPC/yield 事后对应三个不同的 Monarch 位置；原始反馈、处置判定、路线分类三者须分开命名（fdc-latency 报告 §4.2、mes-classifier 报告建议 4）。
8. **FDC 不是安全 interlock 的替代品。**硬停机通常由设备本地 interlock/endpoint 执行；ML/FDC 只能做软 interlock。把 FDC 当硬停机通道会越界（fdc-latency 报告 §2、mes-classifier 报告 §3）。
9. **不是所有 FDC 判定都该卡 lot。**是否 hold 取决于 reaction plan / OCAP 的预置规则；无差别卡关与无差别放行都不对（mes-classifier 报告 §3 判读）。
10. **抽样量测的 blind window 是固有风险。**未被抽中的 lot 直接往下走，量测结果出来前同腔体已有 wafer 暴露（示意量级 15–40 片、20–45 分钟，非实测）；风险只能靠 SPC + containment 兜，不能靠假装每步都判（mes-classifier 报告 §4）。
11. **Rework 有不可逆边界。**etch、implant 等不可逆步不能 rework；量测点放哪决定还有没有补救机会。路线声明若不区分可逆/不可逆步，disposition 出口会给出物理上不存在的 rework 路径（fdc-latency 报告 §3、mes-classifier 报告 §4）。
12. **判定者身份缺失则查证环无从审计。**判定事件不带 judge identity + rule version + reason code，containment 追回时分不清哪次判定覆盖哪次（mes-classifier 报告建议 5）。
13. **重复判定若进 classifier 挡，会挡错层。**恰好一次/幂等在账本侧（事务、状态机、审计）挡，不在判定函数里；classifier 重复输出无害，副作用只在账本事务提交时发生（classifier-contract 报告结论与 §4）。
14. **多重 hold 清除一个不等于全部放行。**账本若用单一 hold 布尔值表达，会误放行仍有其他限制的 lot（classifier-contract 报告 §1、§4）。
15. **后到判定不自动改已执行路线。**后到判定作新证据进 exception workflow；若让它直接改写已执行状态，会破坏终态不复活、hold 中不 dispatch 的状态机合法性（classifier-contract 报告 §4）。
16. **只做预验、省掉终验等于拆掉双锁。**排队期间设备配置、配方本体都可能变（本地改动 PPChange）；预验通过不等于能开工（recipe-verification 报告建议 4）。
17. **校验拖到 track-in 后才失败浪费设备。**设备已被 lot 占住、setup 时间全浪费，还要退 lot、重新 dispatch；失败应尽量发生在排队期，lot 还能改派别的设备（recipe-verification 报告 §三）。
18. **APC 不是路线判定。**APC 判「下一 run 怎么调」，不判「这批货去哪」；把 APC 拉进当前 lot 的去留判定链是层位错误（mes-classifier 报告 §5 判读）。反之，fault-detection 告警若到不了 hold 逻辑，就什么都停不住（行业媒体分工表）。

### 3.2 (B) 原文未查到 / 留空的未决问题

以下各项四份原文均明确标注未查到或留空，本文不编造、不推测数值：

1. **IBM SiView 的公开 disposition 文档**——未查到，留空（mes-classifier、classifier-contract 两份报告）。
2. **具体 fab 的 hold 时长分布实测**——未查到，留空（mes-classifier 报告）。原文中的 disposition 时长（3–6 小时、OCAP 分诊/调查/根因分段）为行业文章口径，非厂商实测。
3. **具体 fab 的 FDC 端到端延迟实测分布、interlock 动作时间分布**——公开来源没有，留空（fdc-latency 报告）。原文中的延迟数字为专利接口设计、1996 年论文实测、行业科普整理或 illustrative target，不是具体 fab 的实测承诺。
4. **KLA / Siemens 官方 FDC 延迟数字**——未查到，留空（fdc-latency 报告证据等级）。
5. **fab 对「classifier 服务超时」的软件层面具体超时数值与重试策略**——未查到，留空（classifier-contract 报告）。即 Monarch 同步处置契约的超时数值，原文没有给出 fab 侧对应数值；fab 侧对应物是判定迟迟不出时 lot 一直 hold 并升级，不是超时自动放行。
6. **厂商公开文档中「重复 disposition 提交」的具体幂等键设计**——未查到，留空（classifier-contract 报告）。原文仅给出推论并标注：幂等在 MES 事务/状态机层，与 Monarch Lot 账本侧一致。
7. **具体 fab 的 recipe 预验/终验分工实测、校验耗时量级**——未查到，留空（recipe-verification 报告）。
8. **Applied Materials E3 的 recipe 校验细节公开文档**——未查到，留空（recipe-verification 报告）；E3 官方口径只确认 FDC 快速反馈、R2R 实时调参，未给具体毫秒数（fdc-latency 报告）。

### 3.3 证据强度方面的顾虑（原文自带标注，提炼时保留）

- **标准原文只覆盖消息分工，不覆盖 disposition 语义。**SEMI E30 只确认设备-host 消息分工，不涉及 disposition 语义（标准本身不管）。SEMI E42 / E139 / E40 的 verify/validate、checksum、process job 条款经公开合集 PDF 查阅，非 SEMI 官网付费原文（recipe-verification 报告证据分级）。
- **厂商宣称证明产品形态与功能存在，不证明某 fab 的实际配置与时延。**涉及 Siemens Opcenter/Camstar、Applied E3/SmartFactory、Critical Manufacturing、KLA PMC-Net、WIPtrac、Savantech RMS、Synopsys/BISTel eRMS 等（mes-classifier、recipe-verification 两份报告证据说明）。
- **行业科普/博客用于通俗机制描述，数字为示意。**如 disposition 比例、20–45 分钟量测时延、延迟分层表（edge <200ms、APC <2s、MES <30s）、FDC 秒级 TTD 等，未作实证引用；defect inspection 流程中的百分比原文明确勿引用。
- **学术文献证明结构与权衡存在。**MDPI 分层、WSC 2020 sampling、AMD Fab25 集成论文（1999）、JVST B 1996 endpoint 响应时间实测。

---

## 四、调研线索与结论

### 4.1 四份素材各自的问题与结论

**素材 1：monarch-fab-mes-classifier-research-2026-12-22.md**
- 问题：Monarch 的 classifier（终局/处置判定：干完没有、成功/失败/不确定、货分组去下一跳、hold/release/rework/scrap）在真实 fab 里对应 (a) MES 环内同步判定、卡住 lot 流转等结果，还是 (b) 外部近实时分析层（FDC/SPC/APC/yield 分析）异步判定、MES 事后接收？
- 结论：两种都不是原样，真实 fab 是三层混合，关键区分在「判定可以异步，但阻断是同步的」。正常路径路线预定、默认放行；异常路径异步判定 + 同步阻断，中间状态 Held；外部分析层不判当前 lot 去留，靠发 hold 事件与 containment 追回影响流转。对 Monarch 的含义：双通道契约、容量释放挂 track-out 与判定解耦、默认放行例外拦截且判定点在路线声明标明、原始反馈/处置判定/路线分类三者分开命名、判定者身份进契约。
- 线索结构：§1 track-in/out 与 process complete 谁报；§2 disposition 谁判、是否阻塞 dispatch；§3 FDC/SPC 与 MES 的关系；§4 metrology/inspection 如何决定 rework/继续及时延；§5 APC 在哪一层；混合形态总图；五条契约建议；证据强度说明。

**素材 2：monarch-fab-fdc-latency-research-2026-12-22.md**
- 问题：Fab 异常判定到底多快（Barry 论点：会当场毁货的异常，判定必须比「干完活」信号快）。
- 结论：论点成立，但要分三层说，不能把三层压成一个 classifier。设备本地 interlock/endpoint 毫秒–亚秒、像中断；FDC 近实时秒级、run 中途与单片结束都有、典型动作是拦下一片与后续 lot 而非替代安全 interlock；SPC/量测/yield 分钟–小时、管 containment 与 disposition、不救当前这片。对 Monarch 的含义：classifier 是中断式异步事件源而非单一同步函数；三层判定对应三个 Monarch 位置；与终局 feedback 先后不固定，容量挂 track-out、判定挂 hold 解耦后三种次序都成立；处置与路线分类分开，classifier 交回「分类 + 阻断建议」。
- 线索结构：三层速度表与数字出处；FDC 中途/单片结束两种检查与能否中途停机；先停后判与 OCAP 两级处置；对 Monarch 的四条含义；证据等级与来源清单。

**素材 3：monarch-fab-classifier-contract-research-2026-12-22.md**
- 问题：classifier 契约——无状态、同步异步、超时与重复判定（Barry 判断：classifier 应无状态）。
- 结论：判断成立。业界把三件事分开：判定函数（规则/模型）本身无状态，输入结果输出分类；状态（hold、路线位置、处置记录）存在 MES 的 lot/material 账本里；恰好一次/幂等在账本侧挡，不在判定函数里。异步事件为主，同步只在设备本地 interlock 与 track-in 门禁；超时/无结果默认 hold 不默认放行，正常路径无异常信号才默认放行；重复判定账本侧幂等，多重 hold 逐个清除，后到判定作新证据不自动改已执行路线。对 Monarch 的含义：Classifier 契约 = 无状态纯函数（结果 → outcome 分组）可多次调用 + 异步事件源 + 超时进 Held + 恰好一次在 Lot 账本（settledFeedbackIds/状态机）。
- 线索结构：判定无状态/状态在账本（Critical、Siemens 证据）；同步异步与中断时序（FDC、SECS/GEM、OCAP 时序、disposition 时长）；超时/无结果处置；重复判定与幂等层；来源分级。

**素材 4：monarch-fab-recipe-verification-research-2026-12-22.md**（本文只取路线/dispatch/准入相关）
- 问题：Fab 配方校验时机（Barry 直觉：开门之前就得验）。
- 结论：直觉对了一大半：大部分校验可以在 lot 进设备区等待时做完，但最后一道终验必须留在选中设备、临开工时。三层三时机：引用核对在 dispatch/准入期（product × step × equipment 查表定 PPID）；本体校验在下载时、与 lot 无关（SMED external setup 提前做）；适配校验在选中执行时（SEMI E42 明说 validation 只在配方被选中执行时进行，Critical 实现放在 track-in）。对 Monarch 的含义：prepare 拆「准入期预验 + 开工期终验」；Repository 不进核心，核心 In 只带不透明 reference + checksum + version；已验本体按 checksum 缓存、本地改动事件使缓存失效；不要把终验省掉。
- 线索结构：真实时序（dispatch 前 / 下载 / setup / track-in / start 前）；PPID 与 checksum 双锁分工；验不过的处置与利用率影响；对 Monarch 的四条建议；证据分级与来源清单。

### 4.2 四份素材的收敛结论（路线管理视角）

1. **路线是预定的，推进是默认的。**正常路径没有 classifier 卡关；设备报事实、MES 记账、按路线 dispatch。判定只在异常时介入，或在路线声明标明的判定点（量测/检验/查证步）卡关。
2. **阻断同步、判定异步、处置可慢。**hold 状态机是缝合三条不同时延回路的机制：先停后判，货停在等待区等 disposition，不占设备。
3. **Classifier 不是单一同步函数。**它是无状态纯函数（结果 → outcome 分组/分类 + 阻断建议）加上至少两个异步事件源（run 中途中断式异常、事后 containment/重新处置）；步边界同步契约带超时，超时进 Held，绝不默认成功。
4. **原始反馈、处置判定、路线分类三层分开。**RawFeedback（设备事实）→ Disposition（continue/rework/scrap/hold + 分组，带 judge identity + rule version + reason code）→ RouteEdge/RouteFactory 按处置类别查下一跳。
5. **两本账分开。**设备容量挂加工完成事实（track-out），lot 守恒账挂 disposition；FeedbackAck 只管 lot 侧账目确认，不回压设备容量。
6. **状态与幂等在账本侧。**hold、路线位置、处置记录、genealogy 在 Lot/material 账本；恰好一次在 settledFeedbackIds/状态机；多重 hold 逐个清除；后到判定作新证据，不自动改已执行路线；终态不复活、hold 中不 dispatch。
7. **路线准入带引用核对，prepare 拆预验/终验。**product × operation × 目标区/设备解析 recipe reference 在准入期预验（失败带码拒绝/改派、不占容量），选中设备后开工期终验（失败带码拒绝开工、回等待区或 hold）；核心只带不透明 reference + checksum + version，不解释配方内容。
8. **事后追回是一等路径，不是补丁。**containment 按 genealogy 划边界追回已流走的 lot；future hold 是预置的异步阻断；两者都走异步判定事件通道，事件幂等、带版本/序号、带判定者与理由落账。

### 4.3 证据来源分级汇总（原文口径）

- **标准/官方**：SEMI E30（GEM 设备-host 消息分工，不涉及 disposition 语义）；SEMI EDA / Interface A 官方介绍（E120/E125/E128/E132/E134/E138/E164 套件、近实时数据流）；SEMI E42-0704、E139-0705、E40-0705 条款经公开合集 PDF 查阅，非 SEMI 官网付费原文；SEMI Backend Standards Webinar 2024 材料。
- **厂商官方/宣称**：Siemens Opcenter/Camstar、Critical Manufacturing 平台/Exception/SPC/Recipe Management 文档与 semi 模板、Applied Materials E3/SmartFactory 发布、Synopsys/BISTel eRMS、Savantech RMS、KLA PMC-Net（2000 年）、WIPtrac、Cimetrix Gigafab 量级材料。证明产品形态与功能存在，不证明某 fab 的实际配置与时延。
- **学术/专利**：MDPI Throughput Management System 分层；WSC 2020 Dynamic Sampling；AMD Fab25 APC 集成论文（1999）；JVST B 1996 endpoint 信号响应时间实测（OES 0.2s、MS 0.9s）；专利 US6535779B1（endpoint 约 50ms 时限）、US6263255B1（APC framework）、US7477960（FDC）、US8527080（process job）。
- **行业科普/博客/术语站**：fab24hr、amemories glossary、Chip Foundry Services glossary、boardor、mosfe（带 AI 辅助声明）、dev.to SECS/GEM、PDF Solutions SECS/GEM 系列、YieldOps Academy、Semiconductor Digest、AWS Builder Center 示意场景等。用于通俗机制描述；其中数字（disposition 时长、20–45 分钟量测时延、延迟分层表、FDC/SPC 时延量级）为示意或行业整理，未作实证引用。

### 4.4 未查到留空清单（汇总，不编造）

- IBM SiView 的公开 disposition 文档——留空。
- 具体 fab 的 hold 时长分布实测——留空。
- 具体 fab 的 FDC 端到端延迟实测分布、interlock 动作时间分布——留空。
- KLA / Siemens 官方 FDC 延迟数字——留空。
- fab 对「classifier 服务超时」的软件层面具体超时数值与重试策略——留空。
- 厂商公开文档中「重复 disposition 提交」的具体幂等键设计——留空（原文推论已标注为推论）。
- 具体 fab 的 recipe 预验/终验分工实测、校验耗时量级——留空。
- Applied Materials E3 的 recipe 校验细节公开文档——留空。

---

*草稿完。素材四份原文路径见文首；本文所有 fab 机制与 Monarch 翻译均可回溯到原文对应章节，未引入原文外的新概念、新数值或新决策。*
# Monarch 控制面模块故事提炼区草稿

> 状态：草稿，提炼自原文，未经裁决确认的部分不作定案。
> 素材范围（仅以下三份，不以其他文件补写）：
> 1. `~/workspace/goals/goal/files/monarch-fab-command-path-research-2026-12-22.md`（下称「命令路径调研」）
> 2. `~/workspace/goals/goal/files/monarch-design-proposals-research-2026-12-23.md` 第 1 节「代际跳号只认单调」、第 6 节「TokenScope 去 equipmentId、workOrderId 可选」（下称「提案调研 §1 / §6」；该文自述为 Lora 提案的业界核查，不是裁决账）
> 3. `~/workspace/goals/goal/files/monarch-gemini-handoff-2026-12-22/monarch-six-focus-decision-ledger-2026-12-22.md` 钥匙 / token / 换锁相关段落（下称「六焦点裁决账」；该账自述标注口径：[已定] Barry 亲口定，[待拍] 还没拍，[Lora 判断] 建议不是定案）
>
> 标注口径（本草稿沿用并细化）：
> - [已定]：六焦点裁决账中标为 Barry 已拍定的内容。
> - [调研结论]：命令路径调研给出的结论 / 建议（含其对 Monarch 的建议；建议不等于已定，文中另行注明）。
> - [提案调研]：提案调研 §1 / §6 的结论与规范写法建议；方向有业界支撑与否见该文，未在素材中看到 Barry 对这两条的拍板记录。
> - [未查到 / 留空]：三份素材明确说未查到，或素材未覆盖；留空，不编造。

---

## 0. 这个模块在故事里解决什么问题（一句话提炼）

[已定 + 调研结论的共同问题]：一批货（lot）正在被调度器推进、设备正在加工时，人要能把「谁有权发令」这件事收回来、换一把钥匙，并让旧调度器的命令从此被带码拒绝；同时设备自己要保留说不的权利，不能因为上层放行就免验；换锁、暂停、挂起是三件不同的事，不能互相冒充。

展开成故事问题有四层：

1. **发令权归谁**：钥匙谁发、谁持有、谁只验不持（六焦点裁决账焦点 4）。
2. **命令走哪条路、在哪几道门被拦**：直达设备还是经中间层拦截，代际账（锁）存哪（命令路径调研的对应问题原句：「权威代际账（锁）存 EquipmentHost 还是 EquipmentManager；命令直达 equipment 还是经 manager 拦截」）。
3. **代际怎么比**：新钥匙的代际号跳号了还认不认，旧钥匙、新钥匙、超前钥匙分别怎么判（提案调研 §1 + 裁决账的逐层偏序与微调 A）。
4. **钥匙的范围怎么表达**：钥匙限定在哪个工单 / lot / 设备区 / 设备上，运维钥匙不带工单时怎么表达才不变成通配（提案调研 §6）。

---

## 1. Fab 业务模型

本节全部来自命令路径调研。它回答的是：真实晶圆厂里，命令实际怎么到达设备、谁在哪一层说不、状态的权威在哪。这一节是业务事实层，还没有 Monarch 的词；Monarch 的对应物放在第 2 节，并逐条标明类比成立与不成立之处。

### 1.1 命令路径：MES 几乎从不直连设备，中间有一层 equipment integration

[调研结论] 真实路径是两段：`MES -> EAP/EIS -> 设备`，不是 MES 直连设备，也不是中间层包办一切。

- 协议栈分三层：HSMS（SEMI E37）是 TCP/IP 传输，SECS-II（SEMI E5）是消息目录，GEM（SEMI E30）是行为与状态模型，定义 OFFLINE / ONLINE-LOCAL / ONLINE-REMOTE、告警、事件与远程命令。
- GEM 接口是跑在设备上的软件；外部实体叫 host，可以是工厂系统、设备供应商软件；host 连接进来控制、监视、采集。
- 多数 fab 里 MES 不直接开 HSMS socket，中间坐 equipment integration server（EIS），也叫 station controller / cell controller；**每台设备持一个 SECS/GEM 会话**，把 MES 意图（lot X 在 tool Z 跑 route step Y）翻成 GEM300 对象与 SECS-II 消息，反向把 S6F11 事件翻成 track-in / track-out 等 MES 事务。
- 另一套叫法是四层：`ERP -> MES -> EAP -> equipment controller`。EAP 是 MES 与设备之间的翻译层：MES 说派 lot A 到 CVD-03 跑 recipe XYZ，EAP 翻成 SECS/GEM；设备控制器是每台工具内置的专有软件。
- EAP 一词有两种用法，读材料时要分清：一种是 host 侧集成层（上一条）；另一种是设备厂商写在工具上、驱动硬件的软件层，后者决定工具当前状态能不能 start（腔压、机器人位置、recipe 是否加载），再调专有 recipe 引擎。
- 厂商实现同形举例（调研原文所列，效果数字未采）：
  - Critical Manufacturing 的 Connect IoT：Automation Driver 按协议 / 机型映射事件与命令，Automation Controller 放业务逻辑（事件通知、数据变换、命令），Automation Manager 编排 driver 与 controller 的生命周期；controller 与 MES 通信并管理工作流。
  - Applied E3 是 fab 级 Equipment Engineering System，集成 equipment automation、数据采集、APC、FDC、run-to-run、EPT，坐在 MES 旁边而不是设备里面。
  - Siemens Opcenter Execution Semiconductor 是 MES 本体，设备数据经 SECS/GEM 等接口采集，recipe 管理与设备状态在 MES 侧记账；集成层在 MES 与工具之间。

[调研结论，要点] **适配层是每台设备一个会话、每种机型一份映射**，不是一个区共用一个大脑。EAP/EIS 的职责是翻译与编排，**不是容量准入**——真实 fab 没有 Monarch EquipmentManager 那种区级容量扣额角色，最接近的是 dispatch/RTD 与 AMHS 调度。所以 Manager 不能直接类比 EAP（这一条对第 2 节的类比边界很重要：借 fab 的名义给 Manager 加职责或减职责都不成立）。

### 1.2 校验 / 拦截落在哪一层：四种校验，四个落点

[调研结论] 不是「一层全拦」或「一层全放」，而是按校验种类分落点：

#### （a）远程命令授权——设备终验，设备保留说不的权利

- host 用 S2F41 发远程命令，设备回 S2F42 带 HCACK：0 已执行、1 命令不存在、2 现在不能执行（状态不对）、3 参数非法（附 CPACK 逐参数）、4 已接受稍后事件通知完成、5 已在目标状态。
- 改变设备运行的远程命令只在 ONLINE/REMOTE 合法；ONLINE/LOCAL 回 HCACK=2；状态查询在 LOCAL 仍可答。
- 推荐校验顺序：控制状态 -> 命令存在 -> 参数 -> 工艺状态 -> 才动硬件。
- 设备保留说不的权利是 GEM 设计本意：本地控制或加工中收到 start，行为良好的工具直接拒；GEM 不把工具变成遥控执行器。

故事提炼：fab 里「谁有权发令」有一部分是设备本地的控制状态（LOCAL / REMOTE）说了算的——host 的命令到了设备门口，设备先看自己现在归谁管，再看命令存不存在、参数对不对、工艺状态允不允许，最后才动硬件。拒绝是带码的（HCACK），不是沉默，也不是含糊失败。

#### （b）lot / carrier 身份核对——设备读、host 验、设备等放行

- E87 载体管理：carrier 到 load port，设备读 CarrierID 与 slot map，状态进入 WAITING FOR HOST，host 验证通过（ProceedWithCarrier）或取消，验证失败是终态；材料只能在 carrier 成功加载、ID 与 slot map 扫描验证后才能被访问。
- 典型自动运行序：AMHS 以 E84 握手送 FOUP，E87 读 carrier ID、host 验证、工具扫 slot、host 验证 slot map，然后 host 建 E40 process job（recipe + substrates）与 E94 control job（分组 process job 与 carrier）。

故事提炼：身份核对是双向的——设备负责读出实物身份，host 负责验它对不对，设备在验证通过前停在等待态，不先斩后奏。

#### （c）recipe 核对——双锁

- MES 管 recipe 名字（ID）：EAP 向 MES 请示，MES 查表指定只能用哪个 recipe，选错 track-in 过不去。
- RMS 管 recipe 内容：机器加载时后台核参数与标准版是否一致，被改过就禁跑。
- 另有专利形态：host 核对设备内 recipe 全文与参考值容差，不符发 interlock 信号禁跑。
- Critical Manufacturing 宣称 recipe 中央管理、下载到每台工具或从工具上传、checksum 验证（厂商宣称，调研原文如此标注）。

故事提炼：「用哪个」与「内容对不对」是两把不同的锁，分别在 MES 侧与机器加载侧；一把过了不代表另一把免验。

#### （d）interlock——设备本地，不等 host

- 安全联锁在设备控制器 / PLC 本地执行，不等 host。GEM 层只反映其结果：interlock 或告警激活时远程命令回 HCACK=2。

故事提炼：真紧急停机不走命令路径。它在设备本地发生，事后（经 GEM）让上层看见结果；上层命令路径不承担、也不应冒充这条本地安全停。

#### （e）作业级控制——host 建对象、设备执行

- GEM300 分工：E40 process job 管加工条件（recipe）与执行，E87 carrier 管理，E90 substrate 追踪，E94 control job 管 carrier 级加工，E116 设备性能追踪。
- host 用标准消息建 control job / process job 队列，材料按 E87 引入后自动执行，可暂停、恢复、调参、停止。

### 1.3 设备状态权威与断线对账：设备是状态的源，host 是账的源

[调研结论]

- **物理状态权威在设备。**设备知道自己 idle / processing / alarm，维护 status variables、data variables、equipment constants，定义自己能发的 collection events 与 alarms；host 管监督：建连接、订数据、存数据、反应（alarm 后 hold lot、调 recipe）。
- **账目权威在 MES。**lot 在哪、走到哪步、历史如何，MES 记账；设备状态经事件上报进 MES（调研举例：Opcenter 教程里 Automation Controller 把设备状态变化映射成 SEMI E10 resource state 写回 MES 算 OEE）。
- **重连对账靠查询，不靠重放。**host 可随时 S1F3 选查 status variables，E39 object services 让 host 监视设备自动发布的对象数据或随时查询细节，再决定下一步。连接建立序是 HSMS Select -> S1F13 建通信 -> 请求 online -> 建 / 链 / 使能事件报告与告警，任一步失败连接不算 operational。
- 调研原文的含义句：设备是状态的源，host 是账的源，两边不一致时以设备自报为准修正账，而不是命令设备回到账上的状态。这与 Monarch 的 journal 恢复不同——Monarch Host 是软件实体，journal 就是它的设备状态。（此差异在第 2 节展开。）

### 1.4 Cluster tool：controller 与 chamber

[调研结论]

- SEMI E38 cluster tool 模型：process / transport / cassette 模块各有控制器，cluster controller 做 supervisory control——内部调度、HMI、与工厂的标准通信接口；它可以是单一平台、分布式、或并入某个模块，标准不规定形态。模块间服务接口标准化，service-user（cluster controller）用 primary control services 管加工与物料移动。
- 学术实现同形：cluster tool 分 transfer / process / front-end module，每模块自有 controller 与通信模块，CTC（cluster tool controller）统一对外。
- E90 / E157 追踪 substrate 与 module 级加工，说明 chamber 级状态由工具内部记账、经 GEM 接口以对象 / 事件形式对外，MES 不直连 chamber。

[调研结论，类比修正] **cluster controller 更像 Monarch 的 EquipmentHost**（一台设备一个宿主，内部管多个 chamber / 子资源，对外一个接口），**不像 EquipmentManager**（跨多台设备的区级准入与容量）。真实 fab 里没有与 Manager 完全对应的角色；Manager 是 Monarch 为容量协议自创的。

### 1.5 Fab 模型小结（供第 2 节对照）

| 问题 | Fab 的回答（调研结论） |
|---|---|
| 命令路径 | MES -> EAP/EIS（每台设备一个会话、每种机型一份映射）-> 设备；MES 几乎不直连 |
| 中间层职责 | 翻译与编排；不是容量准入（无 Manager 对应物） |
| 谁能说不 | 设备能：控制状态不对、本地控制、参数非法、interlock 激活，带 HCACK 码拒绝 |
| 身份核对 | 设备读 CarrierID / slot map，host 验，设备等放行（WAITING FOR HOST） |
| recipe 核对 | 双锁：MES 管名字、RMS / 机器加载管内容 |
| 紧急停 | 设备本地 interlock，不经 host；GEM 只反映结果 |
| 状态权威 | 物理状态在设备，账目在 MES；重连靠查询对账，以设备自报修正账 |
| 一台设备内部 | cluster controller 对外一个接口、内部管多 chamber；MES 不直连 chamber |

[未查到 / 留空] 调研原文明确留空两项：某具体 fab 的 EAP 部署拓扑（集中式 vs 每 bay 分布式）公开实证；IBM SiView 集成细节。两项均未查到，本草稿不补。

---

## 2. 去 Fab 化 Monarch 模型

本节把第 1 节的业务事实抽掉 fab 专名（MES / EAP / GEM / carrier / recipe……），落到 Monarch 的控制面概念上。来源分两路，须分清：

- 六焦点裁决账焦点 4 及「五点收口」「探针微调 A/B/C」：[已定] 的钥匙模型。
- 命令路径调研第 5 节「对 Monarch 的建议」：[调研结论] 给出的建议形状（代际账三份、命令路径两段等）；素材中未见 Barry 对这五条建议逐条拍板的记录，故在本草稿中标为建议、不标已定。它与裁决账已定内容相容与否，逐条注明。
- 提案调研 §1 / §6：[提案调研] 的规范写法建议，同样未见拍板记录，单列于 2.7 / 2.8。

### 2.1 正例主干道（先看正常路径，再看拒绝路径）

[已定，裁决账焦点 4 + 五点收口] 一次完整的「交接班换锁」正例，按裁决账原文的组合顺序：

1. 人在控制面（内核层）换锁：提升代际，旧调度器钥匙失效。换令牌等于换锁。
2. 控制面把权威代际下发到设备侧（EquipmentHost / 设备区），设备侧验证明与单调性、落账、回 Ack；落账起，旧代际命令带码拒。
3. 控制面收齐 Ack 之前，不发新钥匙（换锁窗口规则，见 2.5）。
4. 需要停设备时，凭新令牌 Pause 各设备（Pause 是物理 / 逻辑暂停，与换锁是两回事，见 2.4）。
5. 接班后，控制面给 lot 侧（ProcessBatch / 其调度器）签发含新代际的令牌；lot 侧验明后更新自己的钥匙、退出 AwaitingToken。
6. 调度器凭新钥匙 Resume 旧任务；旧钥匙 Resume 带码拒绝。最新代际钥匙可代替旧钥匙接管（含 Resume 旧任务）。

普通正例（不换锁）：同一人、同一把钥匙 Pause 后 Resume，代际不变、同一把钥匙 Resume 为普通正例；其他 Pause 场景（下游堵、短暂检查、异常挂起）同人同钥匙 Resume，不升级代际。[已定]

### 2.2 控制面、钥匙、锁：谁发、谁持、谁只验

[已定，裁决账焦点 4]

- **令牌谁发**：人来发，走控制面（内核层）；lot 只能被动使用，不能自己给自己发钥匙。新钥匙只能由控制面签发，Lot / ProcessBatch / 调度器不能自发；自造钥匙拒（见 2.5 的类型化动作）。
- **新钥匙发给谁**：发给 lot 这边（ProcessBatch / 其调度器持有），不发给 equipment。控制面向被授权调度器签发带范围（工单 / lot / 区 / 设备）、代际与有效期的令牌，调度器凭新令牌 Resume。（注：令牌范围字段的最终形状，提案调研 §6 另有修正建议，见 2.8；裁决账此处列的是范围维度，未给类型定义。）
- **EquipmentHost 只验不持**：EquipmentHost 只接收控制面下发的权威代际验锁、不持有钥匙。宿主权威代际来源是控制面下发、不是命令自报——即命令里自称的代际不能成为宿主眼中的权威值。
- **换哪层停哪层**：认四层 FencingToken（systemEpoch / workOrderEpoch / lotEpoch / areaEpoch），即系统 / 工单 / lot / 设备区四层。lot 层使单个 lot 可单独 hold、不误伤全工单或全区；设备区换锁只提升区层代际，区内所有 lot 令牌的区层分量自然过期、进 AwaitingToken，不必逐个 lot 换；lot 层换锁只影响单个 lot。

故事提炼：控制面像内核——下发令牌与单独操作机器相互独立；人更换 token 相当于换锁，旧 Lot 调度器钥匙失效，拿到特定新钥匙才能开对应设备的锁；Lot 是用户态，只能向控制面申请服务、不能直接控制。（此段为裁决账所载 Barry 理清的口径在素材中的对应表述；「内核 / 用户态」是比喻，类型化动作见 2.5。）

### 2.3 挂起分两类：非在途停等待区，在途归业务扩展

[已定，裁决账焦点 4 的 Barry 重构] 问题是挂起全部环节，分在途与非在途。换 token 只管非在途；真正在途靠调度 / 工艺路线与 equipment 生命周期契约。

- **全环节挂起**：需求确定，分两类也确定——非在途停在等待区、不许进；在途由业务自己扩展处理（等做完这一锅或安全中止），怎么扩展是业务自己的事，与 Monarch 无关。
- **AwaitingToken 与 Held 正交**：两者都是 lot 层状态、可同时存在（既等查证又被换钥匙），恢复时都解除才能走；合成一个状态会在解除时分不清该等谁、误放行。fab 与银行两场景都成立。

故事提炼：换锁能立刻封住的，是还没进设备的货（非在途）；已经在设备里加工的那一锅，换锁不直接处置它，它的去留由业务扩展与 equipment 生命周期契约决定。等待新钥匙（AwaitingToken）与等待查证（Held）是两道独立的门，两道都开才放行。

[留空] 在途业务扩展的具体形状（等做完 / 安全中止的判定与接口）：裁决账明确说「怎么扩展是业务自己的事，与 Monarch 无关」，素材未给扩展接口定义，本草稿留空。

### 2.4 Pause 与换锁是两回事

[已定，裁决账「令牌维度」「Pause 与换锁两回事」两条，Barry 理清]

- **Pause 管设备停不停**：物理 / 逻辑暂停、可逆；场景包括下游堵、短暂检查、异常挂起、交接班一环。Pause 本身不换锁，代际不变。
- **换锁管谁有权发令**：fencing，防旧调度器继续推进。换锁是控制面独立动作。
- 两者单独用都不够：只 Pause 不换锁，旧调度器能自己 Resume；只换锁不 Pause，设备物理上继续跑。
- 交接班是两者组合：先换锁提升代际封住旧命令，再凭新令牌 Pause 各设备；接班后控制面给 lot 侧发新钥匙 Resume。（顺序见 2.1 正例。）

### 2.5 换锁与更新钥匙：两个类型化动作，不是一件事的两面

[已定，裁决账「换锁 / 更新钥匙类型化动作」，Barry 追问补]

- **设备侧换锁** = 控制面 `UpdateAuthoritativeGeneration(layer, scope, newGeneration, proof)` -> EquipmentHost / 设备区。宿主验证明 + 单调性、落账、回 `GenerationUpdateAck`；落账起旧代际带码拒；无证明拒、不落账。
- **lot 侧更新钥匙** = 控制面 `IssueToken(token)` -> lot；lot `UpdateToken(token)` 验明 / scope / 有效期、落账 `TokenUpdated`、退出 AwaitingToken；自造钥匙拒。
- `FencingToken` 带 `IssuerProof`。
- **换锁窗口**：新代际未到宿主前，旧钥匙仍合法；控制面收齐 Ack 前不发新钥匙。
- 负例探针已补三条（裁决账原文如此记；三条的具体内容素材未展开，留空不编）。

故事提炼：换锁（设备侧更新权威代际）与更新钥匙（lot 侧签发 / 更新令牌）是两个类型化动作、两个方向、两份落账，中间隔着 Ack 屏障。屏障的意义在窗口期：锁还没换到某台设备上时，那台设备眼里旧钥匙仍合法——这是已知的窗口，不是 bug；控制面靠「收齐 Ack 前不发新钥匙」保证新旧钥匙不在同一时刻都被当作推进依据。

[相关已定项，裁决账计划修正段] ControlPlane 独持私钥 / HMAC 一类提案「均须先提案拍板」，未批准设计不写死；同段注记 P1–P6 已覆盖旧提案（P1：ECDSA P-256 / Ed25519 SPI、私钥不进 journal）。`IssuerProof` 的具体密码学形状以何为准，素材在钥匙段落内未定版，本草稿只记到此处，不展开。

### 2.6 代际怎么比：逐层偏序 + 微调 A 收紧

[已定，裁决账五点收口「令牌逐层偏序」+「探针微调 A/B/C」；探针真跑 62/62 PASS，正例 21 + 负例 41，Lora 亲手重跑核实]

- **推进类命令**（如 Prepare / Start 一类推进加工的命令）：四层代际全部等于当前权威代际，才放行。
- **管控类命令**（Pause / GracefulStop / Abort）：原公式为每层不低于启动代际且不高于权威代际；**探针微调 A 已收紧**：原公式 `startGen <= gen <= authGen` 会误放行 `T_old.gen == startGen` 的旧钥匙 Abort，改为 scope 覆盖层 `gen == authGen` 且 `gen >= startGen`；`gen < authGen` 判 `TOKEN_STALE_GENERATION`，`gen > authGen` 判 `TOKEN_FUTURE_GENERATION`。
- **区级运维令牌**：不带 lotId 可 Pause / Abort，人经控制面签发（微调 A 含区级运维令牌，Barry 批准全合入）。其范围表达方式与提案调研 §6 的关系见 2.8——裁决账定的是「可以有这种钥匙」，§6 谈的是「这种钥匙的类型该怎么长才不危险」。
- **代际同步（微调 C）**：EquipmentArea / Manager 持久化权威代际账本、Prepare 前同步基线，防下游钝化宿主误拒合法新钥匙；账本与控制面落账 / `GenerationUpdateAck` 屏障关系，拆任务时定死（即此关系在素材中尚未定死，见第 3 节顾虑点）。
- 双纪元（微调 B，taskRunEpoch / transitionEpoch 分离）与钥匙本身无直接关系，属 equipment 生命周期侧，本草稿不展开，仅记其与微调 A/C 同批批准。

故事提炼：推进要「恰好是当前这把钥匙」，管控（停、止）要「是当前这把钥匙、且不早于这锅货开工时的代际」——新钥匙能接管停旧任务，旧钥匙不能借「我当年开的工」之名回来 Abort。超前代际（比权威还大）同样带码拒绝，不是「越大越新越放行」。

### 2.7 代际跳号：签发可跳，校验只比大小（提案调研 §1）

[提案调研，结论：支持；附修正]

- 结论：签发端通常 +1，接收端只认单调、不认相邻。修正：「更大者胜」只适用于围栏校验；要求与权威状态精确对齐的操作，遇到未知的大号应报 unknown 待同步，不能自动放行（验签通过除外）。
- 反对把恰好 +1 写进设备校验的理由：等于要求设备知道控制面中间发过多少没送达的钥匙，崩溃恢复必然误拒。签发端多为 +1 是为唯一性与紧凑，不是校验条件。
- 等号语义单独定：同一持有者多次出示同一 token 是正常路径，谓词是 `token < max_seen ⇒ 拒` 不是 `≤`。提案调研原文注：Monarch 已定偏序（推进类等于权威、安全类允许区间）与此一致。（注：该文写于微调 A 收紧口径的表述之前还是之后，素材未说明；本草稿以裁决账微调 A 为已定口径，§1 的「安全类允许区间」表述与微调 A 的关系留待核对，见第 3 节。）
- 规范写法建议（原文）：签发单调（通常 +1，允许失败尝试 / 恢复跳号）；校验只比大小；未知大号报 unknown 待同步（验签通过除外）。
- [未查到] 任何主流系统接收端要求恰好 +1 的实例：提案调研明确留空。

与 2.5 / 2.6 的衔接（提炼，非原文新结论）：宿主验 `UpdateAuthoritativeGeneration` 时验「证明 + 单调性」[已定]，与 §1「只认单调」同向；命令校验时 `gen > authGen` 判 `TOKEN_FUTURE_GENERATION` [已定，微调 A]，与 §1「未知大号报 unknown 待同步、验签通过除外」是同一问题的两种表述角度——前者是已定错误码，后者是提案的规范写法；两者是否要合并成一条规则（例如验签通过的大号是否仍判 FUTURE），素材未定，留空待裁。

### 2.8 TokenScope：去 equipmentId、workOrderId 不用裸 Option（提案调研 §6）

[提案调研，结论：支持从 fencing 维度去 equipmentId、运维钥匙只带 area；反对裸 `Option[workOrderId]`，改类型化变体；代际校验维度与授权范围 / audience 分开。删 equipment 授权维度是扩大权限，须补偿。]

支持面：

- Fencing 有效性来自受保护资源按 scope 校验单调代际；无 equipment 代际层且校验方不查时，equipmentId 字段不产生保证，只制造假限定或无意义拒绝。四层代际是系统 / 工单 / lot / 设备区，没有设备层——所以 equipmentId 不该假装是 fencing 维度。
- Macaroon caveat 须是校验方能求值的谓词，无法求值必须拒绝，caveat 只能收窄——scope 字段须对应可校验维度。
- OAuth RFC 9700：token 权限最小集、audience 限制、资源方逐请求校验；运维钥匙只带 area 而非伪造 workOrderId。
- 类比：K8s RBAC Role 限定单 namespace（类比 area）；break-glass 紧急权限临时、显式启用、告警审计、短过期。

反对 / 修正面：

- 最小权限也反对无条件删 equipmentId：命令作用单台设备时，equipment 是可校验 audience，删之把钥匙从单设备放大到全 area。须分清删的是代际维度（正确）还是连授权维度一起删（扩大，须明示）。
- `Option` 的 None 同时可读作「不适用工单」与「通配所有工单」，危险。scoped token 应显式、校验分支明确；break-glass 还须短 TTL、用途 / 事件、审计补偿。
- 修正形状（原文）：拆 `FencingScope`（四层代际）与授权范围（area、动作集、用途、过期、可选 equipment audience）；密封变体 `LotToken(workOrderId, lotId, areaId…)` 与 `AreaOpsToken(areaId, purpose, expiresAt, actions…)`；运维钥匙补偿写进类型与校验，未知 / 无法求值 scope fail-closed；若 area 钥匙可作用区内所有设备，写成显式裁决配补偿，不以删字段默认发生。

与已定项的衔接：区级运维令牌不带 lotId 可 Pause / Abort [已定，微调 A]——§6 正是给这种钥匙提类型形状：它不是「workOrderId = None 的普通钥匙」，而应是独立变体 `AreaOpsToken`，自带 purpose / expiresAt / actions。裁决账 2.2 中令牌范围列了「工单 / lot / 区 / 设备」四维；§6 建议把「设备」从 fencing 维度移到授权 audience 维度（可选），两者不矛盾但需要一次对齐裁决，素材未见该裁决，留空待裁。

### 2.9 命令路径与代际账存哪：两段路径、三份账（命令路径调研建议）

[调研结论，建议形状；与已定项相容处注明]

调研的总判：真实 fab 是两层拦截，不是二选一。类比 Monarch：**代际账两层都存，Manager 做准入拦截，Host 做执行前终验。**只存 Manager，命令绕过 Manager 直达 Host 时无锁可验；只存 Host，换锁扇出、钝化同步、区级屏障无处落。Barry 的判断成立：存哪取决于命令路径——而真实路径是两段，所以两段各存一份、各拦一道。

五条建议原文提炼：

1. **代际账三份，角色分开**（与 P5 三级屏障一致——P5 的定义不在本草稿素材内，不展开）：控制面总账是递增源头；EquipmentManager 区账本做扇出、缓存原签名命令、钝化 Host 醒来时同步、区级 Ack 屏障；EquipmentHost 自己 journal 里的账是执行时终验依据。冲突以带合法 IssuerProof 的最大代际为准。
2. **命令路径两段**：Lot -> Manager（submit 注册、容量准入、scope 预检，代际明显过期在此拦截，不往下发）-> Host（终验四层代际 + 状态机 + capabilities，验不过带码拒，绝不因为 Manager 放行就免验）。这正是 fab 的 EAP 编排 + 设备说不的双层结构。
3. **管控命令同样经 Manager 路由、Host 终验**：Pause / Abort / Resume 同样走这条路，运维钥匙不带 lot 也走这条；不要开直达 Host 的旁路，否则 Manager 账本与屏障失去意义。真紧急停机在 fab 是设备本地 interlock，不经 host——Monarch 对应物是 behavior 本地安全停，事后上报，不占命令路径。
4. **换锁下发路径与命令路径同构**：控制面 -> Manager（验签、落区账、扇出）-> Host（验签、落 journal、Ack）。下发经 Manager，Manager 就必须存账；执行在 Host，Host 也必须存账。
5. **状态权威分工照 fab**：Host 自报状态为物理事实，投影 / MES 式账目为运营视图；Host 恢复后以 journal 为准，Manager 账本与 Host 不一致时同步 Host 到新代际，而不是把 Host 拉回旧账。

与已定项的对应：

- Host 终验四层代际 [已定：EquipmentHost 宿主做四层 token 校验，见裁决账配方接口形状段的宿主职责列举]；Manager 持久化权威代际账本、Prepare 前同步基线 [已定，微调 C]。建议 1 / 2 与这两条已定项同向；建议中多出的部分——控制面总账的定位、Manager 缓存原签名命令、区级 Ack 屏障、scope 预检在 Manager 拦截——素材中未见逐条拍板，标建议。
- 建议 4 的换锁下发路径（经 Manager 扇出）与已定类型化动作（控制面 -> EquipmentHost / 设备区，落账回 Ack）[已定] 相容但不完全同述：已定动作的接收方写的是「EquipmentHost / 设备区」，建议把 Manager 明确放在扇出位置上。最终下发拓扑以哪份为准，素材未定，见第 3 节。
- 建议 5 与 fab 的差异点：fab 设备是物理状态源、重连靠查询；Monarch Host 是软件实体，journal 就是它的设备状态，恢复靠 journal。类比成立的是「不一致时向新代际同步、不拉回旧账」，不成立的是对账机制本身。

### 2.10 去 Fab 化对照表

| Fab（第 1 节） | Monarch 控制面对应物 | 类比成立 / 不成立 |
|---|---|---|
| MES 意图（lot X 在 tool Z 跑 step Y） | Lot / ProcessBatch 的推进命令（带 FencingToken） | 成立：意图与执行分离 |
| EAP/EIS 翻译与编排（每设备一会话） | ——（无直接对应物） | 不成立：Manager 是容量准入 + 扇出 / 屏障，fab 无此角色，不能借名 |
| 设备 GEM 控制状态 LOCAL / REMOTE、HCACK 带码拒 | EquipmentHost 终验四层代际 + 状态机 + capabilities，带码拒 | 成立：执行方保留说不、拒绝带码 |
| carrier 身份：设备读、host 验、等放行 | ——（身份核对不在本模块素材内） | 不在本草稿范围，留空 |
| recipe 双锁（名字 / 内容） | ——（配方接口形状在裁决账焦点 4 配方半边，非钥匙段） | 不在本草稿范围，留空 |
| interlock 设备本地停 | behavior 本地安全停，事后上报，不占命令路径 [调研建议] | 成立（建议形状） |
| 物理状态权威在设备、账目在 MES | Host 自报为物理事实、投影为运营视图；Host 恢复以 journal 为准 [调研建议] | 部分成立：对账机制不同（查询 vs journal） |
| cluster controller（一设备一宿主、内部多 chamber） | EquipmentHost | 成立（调研类比修正） |
| ——（fab 无对应物） | EquipmentManager 区账本、区级 Ack 屏障、容量准入 | Monarch 自创，职责须自证，不借 fab 名义 |
| ——（fab 素材未述控制面 / 换锁机制） | 控制面签发令牌、四层代际、换锁 / 更新钥匙两动作 | fab 侧留空：素材未提供 fab 的发令权变更机制，不编造 |

---

## 3. 顾虑点

以下顾虑全部能在三份素材中找到出处句；素材只提出、未给解法的，标注「未定 / 留空」，不替它想解法。

### 3.1 路径与账本类

1. **只存一层账的两种死法** [调研结论]：只存 Manager，命令绕过 Manager 直达 Host 时无锁可验；只存 Host，换锁扇出、钝化同步、区级屏障无处落。解法形状已建议（三份账，2.9 建议 1），但三份账的冲突裁决只给了原则句「以带合法 IssuerProof 的最大代际为准」，细则（谁向谁同步、同步失败怎么办）素材未展开，留空。
2. **直达 Host 的旁路** [调研建议]：一旦开旁路，Manager 账本与屏障失去意义。管控命令与运维钥匙也必须走 Manager 路由——这是建议，未见拍板记录；若实现中出现旁路，顾虑即成事实。
3. **换锁下发拓扑未定版**：已定动作写接收方为「EquipmentHost / 设备区」[已定]，调研建议下发经 Manager 扇出 [建议]，微调 C 又明说「账本与控制面落账 / GenerationUpdateAck 屏障关系拆任务时定死」[已定，待拆任务定]。三处拼起来，下发路径与 Ack 屏障的归属（控制面收齐还是 Manager 做区级屏障）尚未在一处定死。
4. **钝化宿主误拒合法新钥匙** [已定，微调 C 的动因]：Host 钝化期间错过换锁，醒来时账本是旧代际，会把合法新钥匙当超前拒掉。已定对策是 Manager 账本 + Prepare 前同步基线；同步本身的失败模式（Manager 账本也旧、同步超时）素材未述，留空。
5. **换锁窗口期旧钥匙仍合法** [已定]：新代际未到宿主前旧钥匙仍合法，这是明示的窗口。窗口长度、Ack 收不齐时怎么办（超时、部分设备不可达时新钥匙发不发），素材未述，留空。

### 3.2 代际判定类

6. **管控类公式的误放行** [已定，已收紧]：原区间公式会误放行旧钥匙 Abort（`T_old.gen == startGen`），微调 A 已收紧为 scope 覆盖层 `gen == authGen` 且 `gen >= startGen`，并定 `TOKEN_STALE_GENERATION` / `TOKEN_FUTURE_GENERATION` 两码。此条已闭合，列在此处是为故事完整性：它说明「停的命令可以放宽」这个直觉需要逐层验算，放宽一格就放进旧钥匙。
7. **未知大号：拒、等同步、还是验签后认** [提案调研 §1 + 已定微调 A，两表述未合并]：§1 说围栏校验拒小不拒大、状态对齐校验遇未知大号报 unknown 待同步、验签通过则大号本身就是权威传播；微调 A 说 `gen > authGen` 判 `TOKEN_FUTURE_GENERATION`。命令带着验签通过的超前代际到达宿主时，判 FUTURE 还是采纳为新权威，素材未定。两种判法的安全含义不同（前者保屏障、后者保可用），须裁。
8. **恰好 +1 写进校验的误拒** [提案调研 §1]：要求设备知道控制面中间发过多少没送达的钥匙，崩溃恢复必然误拒。签发跳号的来源（失败尝试、恢复）素材只举例，未穷举；签发端单调性的保证机制（控制面总账如何持久化、崩溃后从哪续号）素材未述，留空。
9. **§1 表述与微调 A 口径的对齐**：§1 原文称「Monarch 已定偏序（推进类等于权威、安全类允许区间）与此一致」，而裁决账微调 A 已把管控类从区间收紧为等值 + 下限。两文日期为 2026-12-23 与 2026-12-22，素材未说明 §1 的「允许区间」指收紧前还是收紧后口径。引用时以裁决账为准，此处标注待核对，不自行调和。

### 3.3 范围与权限类

10. **裸 Option 的双读** [提案调研 §6]：`workOrderId = None` 同时可读作「不适用工单」与「通配所有工单」。区级运维钥匙已定存在 [微调 A]，其类型若用裸 Option 表达，通配误读即成权限放大。§6 的密封变体形状是提案，未见拍板。
11. **删 equipmentId 的两种删法** [提案调研 §6]：删 fencing 维度正确（无设备代际层，字段不产生保证）；连授权 audience 一起删则把单设备钥匙放大到全 area，须显式裁决配补偿（短 TTL、purpose、actions、审计），不能以删字段默认发生。裁决账令牌范围仍列「设备」一维 [已定表述]，与 §6 的维度拆分待对齐裁决。
12. **无法求值的 scope** [提案调研 §6]：caveat / scope 字段若校验方无法求值，必须拒绝（fail-closed），未知 scope 同样 fail-closed。哪些字段是 Host 能求值的、哪些只能 Manager 预检，素材未列清单，留空。
13. **break-glass 补偿未落地** [提案调研 §6]：运维钥匙的短 TTL、用途 / 事件、告警审计是提案要求；已定项只定了「人经控制面签发、不带 lotId 可 Pause / Abort」。补偿项是否进类型与校验，待裁。

### 3.4 挂起与在途类

14. **只 Pause 不换锁 / 只换锁不 Pause** [已定]：前者旧调度器能自己 Resume，后者设备物理上继续跑。交接班必须组合两动作且顺序为先换锁、再凭新令牌 Pause。故事与探针若只测单个动作，会漏掉组合顺序错误。
15. **AwaitingToken 与 Held 合成一个状态的误放行** [已定]：合成后解除时分不清该等谁。两状态正交、都解除才走，已定；但两者各自的进入 / 退出事件清单（除 UpdateToken 退出 AwaitingToken 外）素材未全列，留空。
16. **在途处置不在 Monarch 内** [已定]：在途等做完还是安全中止是业务扩展的事。顾虑在于边界表述：换锁对在途的可见效果（例如在途任务的 Resume / Abort 用哪把钥匙判）已由微调 A 的管控类公式覆盖一部分，但「在途业务扩展」与控制面的接口面素材未给，留空。

### 3.5 证据与类比类

17. **Manager 无 fab 对应物** [调研结论]：Manager 的职责（容量准入、区账本、扇出、屏障）不能借 fab 名义加减；凡引用 fab 为 Manager 背书的论证都越界。fab 能背书的是两段路径与设备说不这两件事。
18. **状态权威类比的边界** [调研结论]：fab 靠查询对账、以设备自报修正账；Monarch Host 靠 journal 恢复。把 fab 的对账方式照搬到 Monarch（或反之）都会错位。
19. **EAP 一词双义** [调研结论]：host 侧集成层与设备厂商工具内软件层同名。引用外部材料时若不分清，会把设备本地的 start 判定误记到中间层头上（或反之），直接影响拦截落点的论证。

### 3.6 素材未覆盖、明确留空的清单

以下问题三份素材均未回答，本草稿不编造，留空待补素材或裁决：

- 控制面本身的形态：谁是「人」（角色 / 权限分级）、控制面总账的持久化与崩溃恢复、签发单调性的保证机制。
- `IssuerProof` 的定版形状（算法、密钥托管、验签失败的错误码）；素材仅有「带 IssuerProof」「无证明拒不落账」与 P1 注记。
- 令牌有效期的具体取值与过期后的判定码；`UpdateToken` 验有效期失败的处置。
- 代际号的初值、上限 / 溢出、跨层代际是否同源递增。
- `GenerationUpdateAck` 收不齐 / 超时的处置；部分扇出失败时已落账设备与未落账设备的并存规则。
- 负例探针三条（换锁 / 更新钥匙）与 62 条探针中钥匙相关的具体条目内容。
- fab 侧的发令权变更机制（LOCAL / REMOTE 切换由谁发起、如何审计）：命令路径调研未述。
- 具体 fab 的 EAP 部署拓扑、IBM SiView 集成细节：调研原文明确未查到。
- 接收端要求代际恰好 +1 的主流系统实例：提案调研明确未查到。

---

## 4. 调研线索与结论

### 4.1 线索一：Fab 命令路径与拦截落点（2026-12-22）

- **对应问题**：权威代际账（锁）存 EquipmentHost 还是 EquipmentManager；命令直达 equipment 还是经 manager 拦截。
- **结论先行（原文）**：真实 fab 是两层拦截，不是二选一。MES 几乎从不直连设备，中间有一层 equipment integration（EAP/EIS/station controller/cell controller），每台设备一个 SECS/GEM 会话；但设备自己保留说不的权利——状态不对、本地控制、参数非法，设备直接拒命令。类比 Monarch：代际账两层都存，Manager 做准入拦截，Host 做执行前终验。
- **证据强度（原文自述）**：
  - 标准层：SEMI 官方 GEM / GEM300 教程与材料（E30 / E40 / E87 / E90 / E94 / E116 分工、host / equipment 角色）。
  - 厂商宣称：Critical Manufacturing Connect IoT 文档、Applied E3 发布、Siemens Opcenter 材料——架构形状可信，效果数字未采。
  - 行业科普：EAP/EIS 分层、HCACK 码表与校验顺序、双锁 recipe、设备说不——多源一致，细节以各工具 GEM 手册为准。
  - 未查到：某具体 fab 的 EAP 部署拓扑（集中式 vs 每 bay 分布式）公开实证；IBM SiView 集成细节。留空，不编造。
- **主要出处（原文链接，照录）**：
  - SEMI 官方材料（GEM host / equipment 角色）：https://www.semi.org/sites/semi.org/files/2024-02/SEMI%20Backend%20Standards%20Webinar%202024Feb22_final.pdf
  - SEMI 官方教程（GEM300）：https://www.semi.org/en/standards-watch-2021Dec/gem300-tutorial-overview
  - Critical Manufacturing Connect IoT 文档：https://help.criticalmanufacturing.com/11.3/tutorials/modules/connect-iot-equipment-integration/connectiot/connect-iot/connectiot_introduction.md
  - SECS/GEM 远程命令校验笔记（HCACK 码表与校验顺序，码值源于 SEMI E5）：https://www.scadathings.com/en/articles/secs-gem-remote-command-validation-notes
  - E87 载体管理转述：https://www.learn-semi.com/post-e87/
  - Peer Group GEM300 材料：https://www.peergroup.com/resources/semi-standards/gem300/
  - 其余行业科普与厂商材料链接见原文各条，未在此全录。

### 4.2 线索二：代际跳号只认单调（提案调研 §1，2026-12-23）

- **结论（原文）**：支持。签发端通常 +1，接收端只认单调、不认相邻。修正：「更大者胜」只适用于围栏校验；要求与权威状态精确对齐的操作，遇到未知的大号应报 unknown 待同步，不能自动放行（验签通过除外）。
- **支持证据（原文）**：
  - Kleppmann fencing token 定义只要求严格单调，token 每次 acquire 增加、存储端拒绝倒退写入；其举的 ZooKeeper zxid / znode version 对单个锁必然跳号，无「恰好 +1」要求。https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
  - etcd revision 是全 keyspace 共享的全局计数器，单资源视角必然跳号，这正是它能当 fencing token 的原因；lease 只管存活，顺序性来自 revision。https://github.com/etcd-io/website/blob/main/content/en/docs/v3.5/learning/data_model.md
  - ZooKeeper zxid=(epoch,counter)，新 leader 从 (e+1,0) 开始，官方明说 epoch 用途之一是跳过未提交 proposal 的整段 counter。https://zookeeper.apache.org/doc/r3.10.0/miscellaneous/internals/
  - Raft term 有无 leader 的 term（split vote）；节点见更高 term 直接采纳，不要求自己 +1 得到。https://raft.github.io/slides/raftuserstudy2013.pdf
  - Kafka leader epoch 容忍落后多代（KIP-101 显式处理多代差距）；全部副本硬关机后原 leader 回来，controller 仍 bump epoch 防沿用旧 epoch。https://cwiki.apache.org/confluence/spaces/KAFKA/pages/67634337/KIP-101%20-%20Alter%20Replication%20Protocol%20to%20use%20Leader%20Epoch%20rather%20than%20High%20Watermark%20for%20Truncation
- **反例 / 修正证据（原文）**：
  - Kafka KIP-320 fetch 校验要求 epoch 相等才放行：更旧 `FENCED_LEADER_EPOCH`，更新 `UNKNOWN_LEADER_EPOCH` 待同步，两者都拒。映射 Monarch：围栏校验拒小不拒大；状态对齐校验遇比已知权威大的代际报 unknown——除非 token 带控制面签名且验签通过，那时大号本身就是权威传播。https://cwiki.apache.org/confluence/spaces/KAFKA/pages/87295403/KIP-320+Allow+fetchers+to+detect+and+handle+log+truncation
  - 等号语义：同一持有者多次出示同一 token 是正常路径，谓词是 `token < max_seen ⇒ 拒` 不是 `≤`。
- **未查到（原文留空）**：任何主流系统接收端要求恰好 +1 的实例。
- **规范写法建议（原文）**：签发单调（通常 +1，允许失败尝试 / 恢复跳号）；校验只比大小；未知大号报 unknown 待同步（验签通过除外）。

### 4.3 线索三：TokenScope 去 equipmentId、workOrderId 可选（提案调研 §6，2026-12-23）

- **结论（原文）**：支持从 fencing 维度去 equipmentId、运维钥匙只带 area；反对裸 `Option[workOrderId]`，改类型化变体；代际校验维度与授权范围 / audience 分开。删 equipment 授权维度是扩大权限，须补偿。
- **支持证据（原文）**：
  - Fencing 有效性来自受保护资源按 scope 校验单调代际；无 equipment 代际层且校验方不查时字段不产生保证，只制造假限定或无意义拒绝。https://nalar.dev/fencing-tokens-block-stale-lock-holders/
  - Macaroon caveat 须是校验方能求值的谓词，无法求值必须拒绝，caveat 只能收窄。https://github.com/diegopacheco/tech-recipies/blob/HEAD/tech-notes/sec/macaroon.md
  - OAuth RFC 9700：token 权限最小集、audience 限制、资源方逐请求校验；运维钥匙只带 area 而非伪造 workOrderId。https://ftp.funet.fi/rfc/rfc9700.html
  - 类比：K8s RBAC Role 限定单 namespace（类比 area）；break-glass 紧急权限临时、显式启用、告警审计、短过期。https://tfy.app/blog/kubernetes-rbac ； https://blog.mostafade.com/break-glass-in-case-of-emergency-admin-access-without-giving-everyone-admin
- **反对 / 修正（原文）**：最小权限反对无条件删 equipmentId（单设备 audience 删之放大到全 area）；裸 Option 双读危险；修正为拆 `FencingScope` 与授权范围、密封变体 `LotToken` / `AreaOpsToken`、未知或无法求值 scope fail-closed、area 钥匙全区作用须显式裁决配补偿（详见 2.8）。
- **证据强度说明**：提案调研总判称七条方向全部有业界支撑、四条须修正边界，§6 属须修正之列（「TokenScope 不能用裸 Option」）。该文未对 §6 单独标注证据等级，本草稿不替它补标。

### 4.4 线索四：六焦点裁决账的钥匙裁决（2026-12-22，非调研、是裁决记录）

此线索不是外部调研，而是 Barry 逐条拍定的记录；列在此处是为让故事提炼能区分「查来的」与「拍定的」。

- 焦点 4「挂起、token 与在途处理」[已定，第四条闭合，2026-12-22 Barry 拍]：全环节挂起分在途 / 非在途；令牌人经控制面发、lot 被动使用；四层 FencingToken；AwaitingToken 与 Held 正交。
- 五点收口 [已定，2026-12-22 晚 Barry 批准] 中与钥匙相关者：令牌逐层偏序；Pause 与换锁两回事；设备区换锁只提升区层；换锁 / 更新钥匙两个类型化动作与 Ack 屏障；新钥匙发 lot 侧、Host 只验不持。
- 探针微调 A/B/C [已定，Barry 批准全合入，含区级运维令牌]：管控类公式收紧与两错误码；区级运维令牌不带 lotId 可 Pause / Abort；Manager / Area 持久化代际账本、Prepare 前同步基线。探针真跑 62/62 PASS（正例 21 + 负例 41，Lora 亲手重跑核实）——此为裁决账所载的核实记录，本草稿照录，未独立复跑。

### 4.5 结论汇总（分层，不合并口径）

| 事项 | 状态 | 出处 |
|---|---|---|
| 换锁 = 人经控制面发新令牌，旧调度器钥匙失效；lot 不能自发 | [已定] | 裁决账焦点 4 |
| 四层代际（系统 / 工单 / lot / 设备区），换哪层停哪层 | [已定] | 裁决账焦点 4 |
| 非在途停等待区；在途业务扩展处置 | [已定] | 裁决账焦点 4 |
| AwaitingToken 与 Held 正交、都解除才走 | [已定] | 裁决账焦点 4 |
| Pause 与换锁两回事；交接班先换锁再 Pause | [已定] | 裁决账五点收口 |
| 换锁 / 更新钥匙两类型化动作、Ack 前不发新钥匙 | [已定] | 裁决账五点收口 |
| 推进类四层等值；管控类 scope 层等值 + 不低于启动代际；STALE / FUTURE 两码 | [已定，微调 A] | 裁决账探针微调 |
| 区级运维令牌不带 lotId 可 Pause / Abort | [已定，微调 A] | 裁决账探针微调 |
| Manager / Area 持久化代际账本、Prepare 前同步 | [已定，微调 C]；与 Ack 屏障关系待拆任务定死 | 裁决账探针微调 |
| 代际账三份、命令两段、管控经 Manager、无旁路、换锁下发同构 | [调研建议] | 命令路径调研 §5 |
| 签发可跳号、校验只比大小、未知大号 unknown 待同步（验签除外） | [提案调研] | 提案调研 §1 |
| TokenScope 拆 fencing / 授权、密封变体、去裸 Option、fail-closed | [提案调研] | 提案调研 §6 |
| 具体 fab EAP 拓扑、IBM SiView、接收端恰好 +1 实例 | [未查到，留空] | 两调研原文 |

---

## 附：提炼时未纳入的素材内容（防误读）

- 六焦点裁决账中与钥匙无关的大段内容（四层实体命名、转换位置、恢复契约、配方接口形状、F-11 单聚合根内存 / 串行账、HistorySummary、库先行反转等）未纳入本草稿；仅在宿主职责、四层实体名等处按钥匙语境引用。配方半边（路线管用哪个配方、RMS 存金版、开工前三元组校验）与 fab recipe 双锁是同一故事的另一面，但不在本任务指定的钥匙相关范围内，留待对应模块草稿。
- 提案调研其余五条（taskRunEpoch 绑出站、activationKey 保留期、currentNode 多值、Capacity 值对象、Feeder 五计数）未纳入；其中 taskRunEpoch 与 FeedbackAck / 容量释放的衔接可能与控制面故事相邻，但任务指定范围为 §1 与 §6，不扩。
- 命令路径调研中 recipe 双锁、carrier 身份核对两节已在第 1 节照录为 fab 事实，但未向 Monarch 侧映射（素材的 Monarch 建议未映射这两节），对照表中标留空。
# Monarch 设备区管理模块 — 故事提炼区草稿

> 草稿性质：只从下列四份素材提炼，不引入素材外事实；素材未查到、未拍板、互相有张力之处，留空或并列标注，不擅自调和、不补数值。
>
> 素材：
> 1. `monarch-fab-abort-unload-research-2026-12-22.md`（下称「abort/unload 调研」）
> 2. `monarch-fab-prepare-failure-research-2026-12-22.md`（下称「prepare 失败调研」）
> 3. `monarch-fab-recipe-verification-research-2026-12-22.md`（下称「配方校验调研」）
> 4. `monarch-gemini-handoff-2026-12-22/monarch-capacity-protocol-addendum-2026-12-22.md`（下称「容量协议增补」，Barry 2026-12-22 当面核对后定；细化 REQ-4.3、REQ-4.4、REQ-12.1，纠正 REQ-12.2 与计划 v3 中 credit 窗口的位置）

---

## 一、Fab 业务模型

### 1.1 参与者与分工（谁管什么、不管什么）

Fab 里「设备区」不是一个单一系统，而是 MES、设备、配方管理、工艺处置四方在同一批货上接力。四份素材反复出现的分工边界如下：

| 参与者 | 管什么 | 不管什么 |
|---|---|---|
| MES / RTD（派发层） | 按工具可用性、优先级、Q-time 选 lot-工具配对（dispatch）；track-in 前查 step、tool、recipe、Q-time；物料事务记账与 genealogy/历史记录；hold 的原因与决策责任人记录 | 不替代机器的安全行为：MES commit 不等于设备物理已空（abort/unload 调研 §2）；配方本体不归 MES 管（见 RMS 行） |
| 设备 / tool（E30/GEM、E40 process job、E94 control job） | 停机到安全点、保物料完整性（stop）或尽快到安全状态（abort）；配方下载后校验本体、选中执行时做 validation；post-conditioning 在物料全部移除后执行；拒绝时带 error codes 与文本原因 | 不管物料处置：E40 scope 明说不提供加工后处置服务，处置归 MES/OCAP（prepare 失败调研 §1） |
| RMS（配方管理系统） | 配方本体文件；中央分发、只用批准配方（Siemens Opcenter RMS 为博客宣称，见证据分级） | MES 只管 Recipe ID（PPID）与 product、step、equipment 的关联，本体另由 RMS 管（Synopsys/BISTel eRMS 厂商文档） |
| OCAP / 工艺 / 工程师 | abort 或物料可疑后 lot 的处置判定：hold、划 containment 边界、release / rework / scrap / split；配置类拒绝修不好时升级工程师 | 不占设备：hold 的 lot 不占设备，前提是已 unload 出去等处置 |
| 设备工程 | abort 后设备清理与再准入：安全确认 → unload → purge/leak check/vacuum check 等 OEM 恢复序列 → 必要时 qual run → tool release | lot 处置不归设备工程，归 MES/工艺 |

一句话：**设备管物理，MES 管账与派发，OCAP 管货的命运，RMS 管配方本体。** 四者的事件不能互相顶替——这是后面所有故事的根。

### 1.2 核心对象与状态

- **Lot / sub-material**：被加工的货。abort 中断后逐 sub-material 分类是常态（processed / not processed / issue，Critical Manufacturing Handle Abort Mid Process）：已加工的 split 后 track out，中途的 split 后 abort + rework + hold，未加工的 abort；有 issue 的开 Protocol 调查，关闭后才自动执行处置动作。
- **Carrier 与 load port（E87）**：carrier 访问状态 IN ACCESS 时 carrier 不应移动；CARRIER COMPLETE 或 CARRIER STOPPED 后 carrier 应移出，undock 前必须先到这两态之一。Load port 加工中是 TRANSFER BLOCKED；Carrier Ready to Unload 后才 READY TO UNLOAD，Material Removed 后才 READY TO LOAD（Critical Manufacturing E30 load port 映射）。Load port association 在 carrier 移除后才回 NOT ASSOCIATED、端口才可再关联；carrier object 生命周期正常终点是 carrier 从设备 unload。
- **Process job / Control job（E40 / E94）**：E40 状态机 QUEUED → SETTING_UP（loading recipe, reserving resources）→ WAITING_FOR_START → PROCESSING；recipe 加载在 setup 阶段、processing 之前。POST ACTIVE（PROCESS COMPLETE / STOPPED / ABORTED）是 job 的最终状态，但 job 应保留到消亡触发；无 Control Job 时，process job 应保留到其全部物料离开设备、或被同物料新 job 替代。E94 EXECUTING 条文：已启动但 WAITINGFORSTART / PAUSED 的 process job 阻塞其所需资源，后续用同资源的 job 不得启动——资源占用以 job/物料实际状态为准，不以命令发出为准。
- **设备可用状态（E10，RAM/利用率记账口径）**：正常停机收尾 / unload 期间仍属 Productive（E10 Productive 明确含 loading/unloading）；故障 abort 后设备不能执行功能记 Unscheduled Downtime；计划清理/PM 记 Scheduled Downtime。不是 Standby（Standby 要求设备处于可执行状态、只是没在运行）。E10 不直接定义准入，但方向一致：货未出、设备未恢复可执行前，不算空闲可用。
- **配方（PPID + checksum 双锁）**：PPID 是名字锁——每个配方一个 ASCII 名，host 与设备用它做所有配方操作，MES 回答「该用哪个配方」；checksum 是本体锁——配方本体常是二进制、只有设备懂、且常在设备本地被改，用 CRC/checksum 保完整性。E139 的 PDE 分 header（公开：name、uid、checksum）与 body（可不透明）。

### 1.3 主干道时序：从 dispatch 到 track-out

按配方校验调研 §一的真实时序，一批货进设备区的完整链条是：

1. **Dispatch 前（MES 侧）**：MES 在 lot 进设备之前查 step、tool、recipe、Q-time，四样都对才放行进 tool；量测超限或 Q-time 过期则 hold、停止 dispatch（行业科普，fab24hr）。配方引用（PPID）在这一层就已确定。
2. **配方下载（与 lot 解耦，可提前）**：GEM（E30）recipe management 允许 host 下载/上传/删除配方、查可用列表、查当前配方，设备在操作员改配方时通知 host（PPChange 事件）。配方传到设备后设备应校验内容，校验失败发 PPVerificationFailed 事件、该配方不许使用。Savantech RMS 提供 runtime download、runtime download-and-compare、周期性 verification 三种运行时控制模式——下载校验不必绑定某个 lot 的到达。把 recipe 预加载、校验等能提前做的 setup 挪到设备跑上一批时做（external setup），是 SMED 在 fab 的核心做法；反过来校验拖到 track-in 后才失败，设备已被这个 lot 占住、setup 时间全浪费，还要退 lot、重新 dispatch。
3. **Setup（track-in 之前）**：Critical Manufacturing 允许在 track-in 之前对选定 material 做 Resource setup，把选定配方设为 Resource Current Recipe。
4. **Track-in 时**：创建 Recipe Instance（记录所用版本与参数，供追溯）；若启用 Verify Material Recipe at Track-In，校验 Resource Current Recipe 是否与 RecipeContext 定义一致。Semi 模板 runtime behavior：track-in 时校验配方在 tool 上存在且匹配，不存在/不匹配时按资源属性 AllowRecipeDownloadAtTrackIn 决定当场下载设置配方，还是 fail track-in；之后 200mm 走 PP-Select + Start，300mm 走建 Process Job + Control Job，成功才完成 track-in。
5. **Process start 前**：E40 process job 带 recipe identifier，RecipeID and Variables 方式在 job 创建时给 tuning 变量，变量值必须落在定义范围内；E139 建议设备在执行前对完整配方做 checksum 全量验证（verifyType=checksum, verifyDepth=all）。
6. **加工中**：load port TRANSFER BLOCKED，carrier IN ACCESS 不可移动。
7. **完工 / 停机后出站**：Track Out 与 Abort 是两个独立物料事务，各自经机器确认 performed signal 后 MES 才 commit（Critical Manufacturing OPC UA feature 配置）。PROCESS COMPLETE 条文：全部物料移除后，设备才做 recipe 要求的 post-conditioning。

### 1.4 配方校验三层、三个时机

配方校验调研的核心结论：**开门之前就得验，大部分校验可以在 lot 进设备区等待时做完；但最后一道终验必须留在选中设备、临开工时。**

| 层 | 验什么 | 何时验 | 依据 |
|---|---|---|---|
| 引用核对 | 选对配方没有：product × step × equipment 有没有批准的配方、目标设备能不能跑 | dispatch/准入期，lot 还没到设备就能核 | MES 查表定 PPID；eRMS 文档 |
| 本体校验 | 配方内容对不对：语法/格式/checksum | 下载到设备时立即 verify，与 lot 无关，可提前 | E42：未 verified 的下载配方立即 verify；E139：收到 PDE 必须 verify、失败拒绝，并被鼓励执行前再验一遍（8.5.4.6） |
| 适配校验（validation） | 这台设备此刻能不能跑这个配方：参数类型/范围 + 对当前硬件配置是否有效 | 只在配方被选中执行时 | E42 明说 validation「只在配方被选中执行时进行」（11.2.2、11.2.7.2），因为它依赖设备当前硬件配置，提前验了配置变了就作废；verified 只表示技术上可执行、不表示对当前配置能正确执行。Critical 把这道放在 track-in，可配置开关，验不过 track-in 失败 |

验不过的处置：配方不许使用、事件上报 host；E139 要求拒绝该 PDE，执行前验失败的应从设备 recipe store 移除（可留副本调试）；track-in 校验失败则 fail track-in、lot 不进设备，或按配置当场下载正确配方再继续；引用层对不上（step/tool/recipe/Q-time 任一不对）lot 不放行、hold、停 dispatch。Host 侧可用 getPDEdirectory 列设备上配方及 checksum，与 RMS 里 known-good checksum 比对，检测本地篡改（E139 Related Information R2-8）。

### 1.5 prepare / track-in 失败：没开工 = 没接受 = 物料未变

prepare 失败调研的结论：prepare 失败大体走工艺路线，但走的不是「下一跳」，而是「留在本步、重新派发」这条回边；只有状态不明或物料可疑时才 hold 进处置链；rework 路线一般不用于 prepare 失败。

- **事务回滚、状态不变**是厂商明文：Critical Manufacturing 文档明说配方解析/写入失败则整事务回滚、物料保持 ready to be started；机器确认超时 track-in 失败回滚，且重试前须先对账 MES 状态、机器状态与握手值。失败与缺确认路径不产生重复 track-in 操作。Siemens Camstar 明确 track-in 在配方未解析时失败、禁止操作员手选配方。
- **后续分四路，按失败性质分，不按失败这个动作分**：
  1. 可重试（设备忙/状态不对、连接抖动、确认超时但对账后确认没开工）：回队列，重新 dispatch，可改派同类其他设备。dispatch 本就是选 lot-工具配对，失败只是这一次配对作废。
  2. 配置类拒绝（配方未解析、PPID 不存在/参数非法、reticle/辅材不对）：先修配置再重试；修不好或同类设备全拒，升级工程师，lot 可 hold 防误派。
  3. 物料可疑（lot 身份/步骤不符、Q-time 超限、身份读错）：hold，MES 不再 dispatch，按 OCAP 查证后 disposition。hold 的触发是「物料状态可疑」，不是「prepare 失败」本身。
  4. 状态不明（超时且对账确认不了设备到底开没开工）：最危险一类，先 hold/查证，绝不盲目重试——盲重试可能重复加工。SECS/GEM 侧同理：无应答/断链 = 结果未知，禁止自动重发。
- **失败分类表**（prepare 失败调研 §1）：

  | 失败类 | 典型原因 | lot 去向 | 条件 |
  |---|---|---|---|
  | 设备侧拒绝 | HCACK=2 不能现在执行（状态不对/LOCAL 模式）、设备忙、维护中 | 回队列 re-dispatch，可改派 | 物料未变、设备未接受 |
  | 参数/配方拒绝 | HCACK=3 参数非法、PPID 不存在、配方未解析/校验不过 | 修配置后重试本步；全类设备皆拒则 hold 升级 | 拒绝码指明哪个参数 |
  | MES 校验拒绝 | lot 不在本步、hold 中、容量/辅材/reticle 不符、Q-time | 不 track-in；Q-time 超限或身份可疑转 hold/OCAP | 校验在开门前完成 |
  | 连接/确认失败 | 机器确认超时、断链、无应答 | 先对账（MES 状态 × 机器状态 × 握手值），确认没开工才重试；确认不了 hold 查证 | 结果未知禁止盲重试 |
  | 物料可疑 | 身份不符、疑似错 lot、污染嫌疑 | hold + containment，按 OCAP disposition | 与 prepare 动作本身无关 |

- **拒绝码分层（E30/GEM HCACK）**：1 命令不存在、2 现在不能执行、3 参数非法（附 CPACK 逐参数）、5 已在请求状态（幂等类）、6 对象不存在——拒绝码本身就是分类输入。E40 侧：process job 在 WAITING FOR START 被 stop/abort，物料未被改变；PR Job Start Acknowledge 拒绝时须带 error codes 与文本原因。
- **记账：记事实，不改状态**。MES 的本职是 genealogy/历史记录，hold 须写明原因与决策责任人；拒绝码与原因文本随拒绝返回，供 host 记录。失败尝试进历史/审计，不进 lot 的工艺位置——lot 还在本步，visit 计数不应因 prepare 失败而前进（此点厂商文档未逐字明说，属由回滚语义推导，素材标注为推论）。
- **rework/alternate route 是加工后处置，不是 prepare 失败的去处**：Critical 的 Flow Modeling 中 rework 必须预先定义在 flow 里、返回点任意步、只能对 Queued/Processed 物料执行；temporary off-flow 才是不预定义的临时离线。prepare 失败时物料还没被加工，没有需要「返」的工，走 rework 是范畴错误。alternate flow 在厂商话术里多指质检失败后自动改道返工/加测，同样是加工后。

### 1.6 stop / abort 后 unload 与容量释放：货在锅里，容量不能释放

abort/unload 调研的结论先行：**Barry 判断成立。** 业界把三件事分开：①停机命令完成（job 进入 STOPPED/ABORTED 终态）；②货物理离开（unload/track-out/carrier removed）；③设备清理与再准入（post-conditioning/purge/clean/qual）。容量/占用释放挂②，有时还要等③；绝不挂①。

- **Stop（graceful）与 Abort 是两种停法**：SEMI E94 CJStop「without material risk」有序终止，CJAbort「potentially putting material at risk」，严重告警可由设备内部触发。E40 STOPPING 是有序终止程序，设备负责在下一个安全点停、保物料完整性，对加工设备可能要求把相关基片送到输出目的地——每片要么按配方加工完、要么完全没加工；ABORTING 是快速终止，物料状态可能未知（unknown material condition），设备负责尽快到安全状态停物理活动。
- **job 终态不等于货离开**（见 1.2）；carrier 层同理（见 1.2）。MES 账面 abort 完成 ≠ 设备物理已空。
- **abort 后 lot 处置与设备清理分开走**：
  - lot 处置归 MES/工艺（OCAP）：先停后判，lot 先 hold、划 containment 边界，再按 OCAP/工程师判定 release/rework/scrap/split，分钟到小时量级（素材原文量级表述）；hold 的 lot 不占设备，前提是已 unload 出去等处置。逐片分类见 1.2。
  - 设备清理归设备/设备工程：安全确认（气体/化学/热/压力/purge 状态）→ unload（湿法步优先取出冲洗干燥、记录暴露时间、lot 进 MES hold）→ purge/leak check/vacuum check 等 OEM 恢复序列 → 必要时 qual run（test wafer 验证 in-spec）→ tool release 后才接产品。清理+鉴定时长公开实测未查到，留空；素材给的「分钟（简单 purge）到小时（维修+qual）」为行业常识性估计、非实测，引用须标注。

---

## 二、去 Fab 化 Monarch 模型

去 Fab 化的手法在四份素材里是一致的：**保留 fab 的事件分工与时序骨架，抽掉物理物料、carrier、腔体等 fab 专有物，换成 Monarch 四层与设备区协议；配方本体、quota 等业务内容不进核心。** 银行存工资与 fab 双场景同协议、参数不同，不硬拉平（容量协议增补 §3）。

### 2.1 四层与设备区角色

- **四层**：工单（WorkOrder）→ Lot → ProcessBatch → EquipmentAreaBatch。真正需要设备的是 ProcessBatch，不是工单；工单只剩账目，靠投影看。Lot 是路线位置权威（容量协议增补时序图）。
- **ProcessBatch 是 EquipmentManager 的客户**；**submit 给 Manager，不给 Area**。EquipmentArea 是地方（含等待队列与多种 equipment），不是对外接口；准入、扣额、入队、拒绝语义全在 EquipmentManager。客户不直接向 Area 递货、不直接问 Area 要容量。
- **delegate 是区内 equipment 的代理面**（读法 B 已定）：delegate 住在区内，是 equipment 对区内调度暴露的面；client 不直接持有 delegate、不绕过 Manager 直接指挥设备。Manager 准入之后，区内怎么把货派给哪台 equipment 是区内事务，经 delegate 走，不回头找客户协商。
- **EquipmentHost[In] / EquipmentBehavior[In]**：时序图中 Host 是宿主状态机，Behavior 是业务钩子；Area 经 delegate 派单 Prepare(in, token)，Host 调 Beh.prepare(in) 建连接/校验，Future Right 真正达成才落账，Host 回 Ready；Start(token) 后 Beh.start(in, report)，Right + 外部票据引用，Started 落 journal（含票据引用）→ Running；中间监控 report 不进 journal 原始数据，终局 report 恰好一次、重复幂等。
- **没确定发货不注册、不占坑**：注册关系只活在 ProcessBatch 生命周期内（register / unregister 随这一跳生灭）；没有工单级长期 session、没有提前注册占位；长期 session 是已否定的旧口径，不要以任何形式复活（包括「预注册」「保活登记」）。

### 2.2 容量协议：注册报量 → 原子准入扣额入队 → 反向回拉 → 释放

顺序不可换，一步都不能省（容量协议增补 §2–§3）：

1. **注册报量**：ProcessBatch 向 Manager 注册时先报清这一跳的货——货量（确定数量，fab 是片数、银行是笔数；不是估算、不是上限申报）、身份（哪个 Lot、哪一跳、货的清单引用 SliceRef + 摘要，名单本体走数据面，不塞进注册消息、不塞进根状态）、目标设备区（由路线决定，不是客户挑设备）。报货量在先的意义：Manager 拿到确定数量才能做准入与扣额的算术；没有「先占个坑、货量后补」这条路。
2. **准入 + 扣额 + 入队，原子完成**：容量够则同一步扣额并进区等待队列；不够则带码拒绝（拒绝语义在 Manager，客户拿到明确拒绝，不是静默排队、不是无界等待）。不许出现「准入了但没扣额」「扣了额但没入队」的中间态被别人看见或被崩溃留下来。
3. **注册成功后设备区反向回拉确定数量**：货不是客户推给设备的；回拉数量注册时已定死，不再协商、不需要第二套窗口限流。区内按 EquipmentAreaBatch 容量切锅是区内装载切分，不改变总量、不改变 lot 身份。
4. **完工释放（容量协议增补口径）**：终局上报后进等确认状态（AwaitingFeedbackAck），容量继续占用、不接下一单；收到 FeedbackAck 才回 Idle 并释放容量（五点收口已定）；随后 unregister，这一跳登记结束。容量账进出两端都以确定数量记账，可对账。
   - ⚠️ 与 abort/unload 调研口径的张力见 §三顾虑点 1，此处不调和。

参数与双场景：

- 区批容量先固定配置（银行申购 1000/文件、P2P 2000 为现口径；fab 按腔体容量），批在工单内按下一区容量重划、不沿用旧批次；多设备动态调度后做。容量默认上限 1194 口径仍待 Barry 拍（PR #3），未拍之前不许在代码里写死成既定事实，标注待拍。
- 存工资（银行）：一个 Lot 可有 5000 笔甚至更多，区内一锅是文件批 / P2B 批；只有数据流，无物理时空约束，容量维度多可给默认值，走 PipelineFlowFacade。但注册—扣额—回拉的顺序与原子性不打折，默认值只是参数，不是协议豁免。
- fab：lot 25 片，腔体容量、Q-time、等待队列是物理约束，显式声明，走 ConstrainedFlowFacade。回拉数量受腔体容量切锅，跨 Lot 攒批归 Manager 入口，跨工单改 lotId 合批永久禁止。

### 2.3 credit 只在 feeder 入口，派发层撤掉

- **纠正**：credit 窗口从 ProcessBatch 派发层（ProcessBatchDispatcher 一层）撤掉；计划 v3「credit 窗口归 WorkOrder→Lot 派发层还是 Lot→ProcessBatchDispatcher 层」的待拍项作废——两个选项都不对，问题本身不成立。理由：派发层已有注册—准入—回拉协议，在途数量从注册那一刻起有界且已知；再叠 credit 是同一数量管两遍，两套账迟早对不上。
- **credit 的位置：工单 feeder 入口**，在注册协议之外：feeder 从库里扫货、派 Lot，扫多少派多少在注册之前没有任何协议管它；无界扫货内存先爆（内存 = 并发批数 × 批大小 × 单条 × 副本数，老工程并发无封顶是反例）。形态：有界窗口（窗口满停扫，不是扫完再排队）；拒收可见（明确停/拒，不静默丢弃、不无界排队）；五计数对账（派发总数 = 完成 + 失败 + 不确定 + 在途 + 待信用，口径以计划与规格 REQ-12.2 为准，本件只改位置不改计数定义）；feeder 查询不绑任务状态、走游标保切片相邻可重复不重不漏，业务总量归业务算（WO-12 / WO-13 已定）。
- 一句话分工：**feeder 入口的 credit 管「还没注册的货别无界涌进来」；注册—扣额—回拉管「已注册的货按确定数量进区」。** 两者不重叠、不互相替代。老工程 SmsService 的有界队列 + 欠账计数是 feeder 入口这一头的雏形，不是派发层 credit 的先例。
- 规格 U-6「feeder 背压落地顺序未拍」仍未拍：容量协议增补定的是位置与形态，不是落地 Wave；落地顺序提建议、Barry 拍，不许默认排进某个 Wave 就当定了。

### 2.4 prepare 拆两段：准入期预验 + 开工期终验

配方校验调研对 Monarch 的建议（与业界同构）：

- **准入期预验**（ProcessBatch 注册进 EquipmentManager、排队等待时）：按 product × operation × 目标区/设备解析 recipe reference；经 repository 拉本体或确认设备已有；checksum 核对、版本钉住（reference + checksum + version 进 In，随 ProcessBatch 下发）。预验失败在排队期带码拒绝/改派，不占设备容量。对应 fab 的 dispatch 检查 + 提前下载校验。
- **开工期终验**（prepare/track-in，选中具体 equipment 后）：核对设备身份与 reference 匹配、当前配置适配（validation）、checksum 复核（便宜，防排队期间本地被改）、APC/override 参数范围。终验失败带码拒绝开工，lot 回等待区或 hold，不进 Running。对应 E42 的 select-time validation 与 Critical 的 track-in verify。
- **Repository 注入形状**：维持既定裁决——Recipe / RecipeSpec / RecipeRepository 不进核心，业务构建 equipment behavior 时注入自己的 repository；核心 In 只带不透明 reference + checksum + version，不带本体、不进 journal 本体。预验与终验都是 behavior 钩子（或 behavior 持有的 repository 调用），核心只定「预验失败不得准入、终验失败不得开工」的契约与错误码，不解释配方内容。银行侧同构：模板 reference 预验在准入期、终验在 prepare 查模板，形状一致、内容业务自理。
- **缓存与失效**：已验本体按 checksum 缓存于 equipment 侧，同一 checksum 不重复拉取；本地改动事件（PPChange 对应物）使缓存失效并上报；终验只复核 checksum 与配置，不重拉本体。
- **不要把终验省掉**：预验通过不等于能开工；排队期间设备配置、配方本体都可能变。只做预验等于把 fab 的双锁拆成单锁。

### 2.5 prepare 失败的去 Fab 化处置

prepare 失败调研对 Monarch 的建议：

1. **prepare 失败 = 未接受**：记拒绝事实（码 + 原因 + 设备 + 时刻）进 journal/审计，Lot 守恒账与路线位置不动，不占容量（或释放预占），ProcessBatch 回到可派发态。与 Barry 当晚裁决一致：记账但不改变状态。
2. **拒绝码三维映射写进路线/dispatch 策略**：Retryable 回队列可改派（带重试上限与退避，防活锁）；Harmless 配置类不自动重试、修配置或走失败边；Dangerous/结果未知进 Held 查证，对账确认未开工才许重试。业界对应：HCACK=2 类（时机问题）→换时机/换设备；HCACK=3 类（参数/配方）→修配置，换设备无用；结果未知→查证环。这正是 Monarch RejectCode 两维（Retryable/Harmless/Dangerous + 业务码）的业界对应物：Retryable→re-dispatch，Harmless→修配置/路线失败边，Dangerous→hold 查证。
3. **rework 边只挂加工后处置，不挂 prepare 失败**；prepare 失败的「路线」是本步回边 + hold 边。例外：prepare 失败暴露物料问题（身份、Q-time、污染），则转入与加工后异常相同的 hold→OCAP→disposition 链，此时与 classifier 链汇合。
4. **同源不同链**：完工反馈走 classifier 分组→RouteEdge 下一跳（推进路线位置）；prepare 拒绝码走 dispatch 回边或 hold 边（不推进）。两者都是「带码的分类输入」，落点不同。
5. **幂等**：重复 prepare/track-in 不产生重复占用（HCACK=5 已在请求状态类语义），与既定 AlreadyApplied 口径一致。
6. 探针建议：配方拒→lot 位置不变且不重试同设备；设备忙拒→改派成功；确认超时→先查证后重试、禁止盲重试；Q-time 类拒→hold。

### 2.6 stop/abort 后容量分段：占用中 → 已停待出站 → 清理中 → 可用

abort/unload 调研对 Monarch 的含义：

1. **GracefulStop/Abort 命令完成与容量释放是两个事件，必须分开建模**：命令完成 = 设备停到安全点（类 E40 STOPPED/ABORTED）；容量释放 = 货 track-out 且设备确认空（类 carrier removed / READY TO LOAD）。中间状态真实存在：已停、货还在锅里、容量仍占。
2. **释放条件还要含 post-conditioning 是否完成**：recipe 要求物料离开后清理的，清理完才准入下一批；abort 后需 purge/clean/qual 的，设备进不可用（类 UDT/SDT），清理鉴定完才回可用。容量模型需要「占用中 → 已停待出站 → 清理中 → 可用」的分段，而不是二值。
3. **Abort 后 outcome 不确定与容量占用正交**：货的处置（hold/rework/scrap）慢慢判不挡设备，但前提是货已物理出站；货没出站时，处置判定再快也不能释放。
4. 素材原文口径：「与既定裁决一致：容量释放挂 track-out、不挂 FeedbackAck、不挂处置判定；本调研补上后半句——也不挂 Stop/Abort 命令完成，挂实际出站（+必要清理）。」
   - ⚠️ 与容量协议增补 §3 第 4 步「FeedbackAck 才释放容量」的张力见 §三顾虑点 1。

### 2.7 负例探针（容量协议增补 §5，实现时必配，精确错误码）

- 没注册直接 submit / 直接找 Area 递货 → 带码拒绝。
- 注册不报货量、或报估算量后补 → 带码拒绝，不占坑。
- 容量不足仍准入、或准入未扣额 → 不变量破坏，探针须能抓住（并发注册下额度不超发）。
- 客户直接持有 delegate 指挥设备 → 结构上不成立，编译/装配期排除，不靠运行时自觉。
- 回拉数量与注册货量不一致 → 对账失败带码停，不静默按小量继续。
- FeedbackAck 未到就释放容量接下一单 → 带码拒绝（五点收口既有负例，容量账这一端同样成立）。
- feeder 窗口满仍继续扫货 / 静默丢弃 → 拒收可见探针。
- 派发层出现 credit 窗口类/配置 → 残留扫描应为零，与旧轨残留扫描同一道出口门。

### 2.8 故事候选提炼（由上述模型直接转写，未新增情节）

> 每条标注来源素材；「验收要点」只写素材已给出的判定，不补数值。

1. **注册报量准入**（容量协议增补 §1–§3）：ProcessBatch 确定发货后向 EquipmentManager 注册并报确定货量、身份（Lot、哪一跳、SliceRef+摘要）、目标区；Manager 原子完成准入+扣额+入队，或带码拒绝。验收：容量不足不准入、不扣额、不入队、不占坑；无「准入未扣额/扣额未入队」中间态；没确定发货不注册。
2. **设备区反向回拉**（容量协议增补 §3）：注册成功后设备区按注册时定死的数量回拉，区内按 EquipmentAreaBatch 容量切锅，只改装载切分，不改总量、不改 lotId；清单走数据面 SliceRef。验收：回拉数量与注册货量不一致对账失败带码停。
3. **feeder 入口背压**（容量协议增补 §4）：feeder 在有界窗口内扫货派 Lot，窗口满停扫、拒收可见、五计数对账。验收：窗口满仍扫货或静默丢弃被探针抓住；派发层无 credit 残留。落地顺序未拍（U-6），故事排期留空。
4. **准入期配方预验**（配方校验调研 §四）：ProcessBatch 排队等待时解析 recipe reference、拉本体或确认设备已有、checksum 核对、版本钉住进 In。验收：预验失败在排队期带码拒绝/改派，不占设备容量。
5. **开工期终验**（配方校验调研 §四）：选中具体 equipment 后 prepare 核对设备身份、当前配置适配、checksum 复核、参数范围。验收：终验失败带码拒绝开工，lot 回等待区或 hold，不进 Running；预验通过不豁免终验。
6. **prepare 失败回边**（prepare 失败调研 §4）：prepare 被拒时记拒绝事实进 journal/审计，Lot 守恒账与路线位置不动，不占容量或释放预占，ProcessBatch 回可派发态；按拒绝码分流——Retryable 回队列可改派、Harmless 修配置或走失败边、Dangerous/结果未知进 Held 查证。验收：配方拒不重试同设备；设备忙拒可改派成功；确认超时先查证后重试、禁止盲重试；Q-time 类拒进 hold；重复 prepare 不产生重复占用。
7. **停机后容量分段释放**（abort/unload 调研 §4）：GracefulStop/Abort 命令完成只表示停到安全点；货未 track-out 前容量仍占；需 post-conditioning/purge/clean/qual 的，清理鉴定完才回可用。验收：已停待出站、清理中两段不接下一批；货处置判定（hold/rework/scrap）不作为释放条件。与 FeedbackAck 释放口径的先后关系待裁决（顾虑点 1），验收条件留空待拍。
8. **完工等确认释放**（容量协议增补 §3、时序图）：终局 report 恰好一次、重复幂等；进 AwaitingFeedbackAck 后容量继续占用、不接下一单；FeedbackAck 到达才回 Idle、释放容量、unregister。验收：FeedbackAck 未到就释放接下一单带码拒绝。

---

## 三、顾虑点

### 顾虑点 1：容量释放到底挂 FeedbackAck 还是挂 track-out（+清理）——两份素材口径并列，未调和

- 容量协议增补 §3 第 4 步与时序图：终局上报后 AwaitingFeedbackAck 容量继续占用，**收到 FeedbackAck 才回 Idle 并释放容量**（五点收口已定），负例探针含「FeedbackAck 未到就释放容量接下一单 → 带码拒绝」。
- abort/unload 调研 §4 第 4 点：「与既定裁决一致：**容量释放挂 track-out、不挂 FeedbackAck**、不挂处置判定；本调研补上后半句——也不挂 Stop/Abort 命令完成，挂实际出站（+必要清理）。」
- 两者可能指不同层的释放（EquipmentHost 回 Idle 的容量 vs 设备区准入容量），也可能存在先后合成（track-out 且 FeedbackAck 且清理完才释放），但四份素材内没有把两条口径对齐的文字。**本草稿不猜测合成方式**，故事 7、8 的验收条件因此留空一处，待 Barry 裁决：释放事件是一个还是多个、顺序如何、stop/abort 路径与正常完工路径是否同口径。

### 顾虑点 2：容量二值模型不够，分段状态谁来承载未定

abort/unload 调研要求容量模型分段「占用中 → 已停待出站 → 清理中 → 可用」，且清理中设备进不可用（类 UDT/SDT）。但容量协议增补的账是确定数量的扣额/释放二值记账，分段状态（已停待出站、清理中）记在 Manager 账上、Area 上还是 EquipmentHost 状态机上，素材未给出。清理的触发与完成由谁上报（behavior 钩子？设备事件？）、post-conditioning 是否由 recipe/reference 声明，素材亦未给出。留空。

### 顾虑点 3：prepare 失败时已扣额的容量如何处理，素材只有原则没有时序

容量协议增补：注册成功即原子扣额入队。prepare 失败调研：prepare 失败「不占容量（或释放预占）」，ProcessBatch 回可派发态。两者衔接的时序未写明：prepare 发生在回拉之后、区内派单时，此时额度已扣；失败后是释放额度回队列重新注册，还是额度保留在区内等待改派同类设备？改派到另一设备区时原区额度何时释放？素材未给出，留空。另：准入期预验失败「不占设备容量」，但预验发生在注册排队期——预验失败时注册与扣额是否已发生、是否需要 unregister，素材未写明。

### 顾虑点 4：未拍数值与未拍顺序（素材明示待拍，不许写死）

- 容量默认上限 1194 口径仍待 Barry 拍（PR #3），未拍之前不许在代码里写死成既定事实。
- feeder 背压落地顺序未拍（U-6）：位置与形态已定，落地 Wave 未定，不许默认排进某个 Wave。
- 区批容量先固定配置（银行申购 1000/文件、P2P 2000；fab 按腔体容量），多设备动态调度后做——动态调度何时做、做到什么程度，素材未给出。
- prepare 失败 Retryable 的重试上限与退避数值：素材只说「带重试上限与退避，防活锁」，具体 fab 重试上限/退避数值未查到，留空。

### 顾虑点 5：双场景不对等处，协议同构但参数与约束不同，边界要守住

- 银行只有数据流、无物理时空约束，容量维度多可给默认值（PipelineFlowFacade）；fab 有腔体容量、Q-time、等待队列物理约束，显式声明（ConstrainedFlowFacade）。默认值只是参数，不是协议豁免——注册—扣额—回拉顺序与原子性不打折。
- fab 特有概念（Q-time、reticle/辅材、carrier、post-conditioning、qual）在银行侧的对应物，素材只给了配方/模板一例（模板 reference 预验/终验同构）；其余对应关系素材未给出，不类推补齐。Q-time 类拒绝进 hold 是 fab 口径，银行侧是否有同类「时效过期进查证」的拒绝类，留空。
- 跨 Lot 攒批归 Manager 入口、跨工单改 lotId 合批永久禁止（fab 口径）；银行文件批/P2B 批的攒批规则素材未展开，留空。

### 顾虑点 6：结果未知（Dangerous）与查证环的接口未展开

prepare 失败调研：状态不明先 hold/查证，对账 MES 状态 × 机器状态 × 握手值，确认没开工才许重试；Monarch 侧对应进 Held 查证。但查证由谁执行、查证结论如何回写、Held 与 AwaitingFeedbackAck 等既有状态的关系，四份素材未展开（素材只到「进 Held 查证」为止）。同理 abort 后 outcome 不确定与容量占用正交已定，但不确定 outcome 的查证与 classifier 分组的衔接不在四份素材内。留空。

### 顾虑点 7：记账口径的推论成分

prepare 失败「visit 计数不应因 prepare 失败而前进」是素材明示的推论（由回滚语义推导，厂商文档未逐字明说）。落到 Monarch 时 Lot 路线位置不动已有裁决支撑（记账但不改变状态），但 visit/尝试次数类计数是否记、记在哪，素材未给出。引用时须保留推论标注。

### 顾虑点 8：证据强度不齐，科普与博客宣称不能当实证

三份调研的来源分级须随结论一起带走（详见 §四）：SEMI 标准原文经公开合集查阅、非 SEMI 官网付费原文；Critical Manufacturing、Siemens Camstar、eRMS、Savantech 为厂商文档；fab24hr、learn-semi、techinterviewprep、amemories、SCADA Things、PDF Solutions 为行业科普/二手，流程叙述非实测；Siemens Opcenter RMS「中央分发、只用批准配方」为博客宣称。凡只由科普支撑的结论（如 dispatch 前四查、SMED external setup 收益方向），在本草稿中已标注，故事验收不应以科普数字为准。

---

## 四、调研线索与结论

### 4.1 三个调研问题与结论

| 调研问题（素材标题） | 结论一句话 | 对 Monarch 的直接含义 |
|---|---|---|
| Fab abort/graceful stop 后 unload 与容量释放 | Barry 判断成立：货还在锅里，容量不能释放。停机命令完成、货物理离开、设备清理再准入是三件事，容量释放挂物理离开（有时还要等清理），绝不挂停机命令完成 | GracefulStop/Abort 完成与容量释放分开建模；容量分段「占用中 → 已停待出站 → 清理中 → 可用」；outcome 不确定与容量占用正交 |
| Fab prepare / track-in 失败后 lot 如何处置 | 大体走工艺路线，但走「留在本步、重新派发」回边，不走下一跳；状态不明或物料可疑才 hold 进处置链；rework 不用于 prepare 失败 | prepare 失败 = 未接受，记账不改状态；拒绝码三维（Retryable/Harmless/Dangerous）驱动回边/hold 边；与 classifier 链同源不同链 |
| Fab 配方校验时机 | 开门前就得验，大部分校验可在排队等待时做完，最后一道终验必须留在选中设备、临开工时 | prepare 拆准入期预验 + 开工期终验；Repository 不进核心，In 只带 reference+checksum+version；终验不可省 |

容量协议增补不是调研而是裁决件：注册—准入扣额—入队—回拉协议完整细节 + credit 位置纠正（派发层撤掉、只留 feeder 入口），Barry 2026-12-22 当面核对后定。起因是实施计划 v3 把 feeder credit 窗口放在 ProcessBatch 派发层并列为待拍项，说明容量协议本身没有被完整读进去。历史开工门（通读后三栏回确认容量协议与 credit 位置）已过、Wave 1 已跑完；现行门为命名五条+钥匙持有者，Wave 2a1 未放行（增补 §0 括号注）。

### 4.2 证据分级与来源（按素材原文转录）

**标准原文（经公开合集，非 SEMI 官网付费原文）**

- SEMI E40-0705：scope、abort/stop/waiting-for-start/start-ack 条款、§8.3.2.9/8.3.2.11/8.3.2.13、process job 带 recipe id 与 tuning 变量范围。合集：https://pdf.51smt.cn/38d607366d2c953b0d6be686006b5388?page=1702（abort/unload 调研引）；https://pdf.51smt.cn/38d607366d2c953b0d6be686006b5388?page=1700（prepare 失败调研引）；https://pdf.51smt.cn/38d607366d2c953b0d6be686006b5388?page=1696（配方校验调研引）
- SEMI E94-0705 §9.2.4/9.2.6 与状态转换表（CJStop/CJAbort、EXECUTING 资源阻塞）。
- SEMI E87-0705：carrier object destruction、load port association、CarrierAccessingStatus。
- SEMI E10-0304 §5.5–5.9（Productive 含 loading/unloading、UDT/SDT/Standby）。
- SEMI E42-0704：verify/validate 区分、下载即验、选中时 validation（11.2.2、11.2.7.2）。合集：https://pdf.51smt.cn/38d607366d2c953b0d6be686006b5388?page=1808
- SEMI E139-0705：收到即验、执行前 checksum 全验、uid+checksum 双锁、known-good 比对（8.5.4.6、Related Information R2-8）。合集：https://pdf.51smt.cn/38d607366d2c953b0d6be686006b5388?page=3611
- SEMI 官方页/材料：store-us.semi.org E40 页、semi.org GEM300 教程页、SEMI Backend Standards Webinar 2024（GEM recipe management 概览）https://www.semi.org/sites/semi.org/files/2024-02/SEMI%20Backend%20Standards%20Webinar%202024Feb22_final.pdf

**厂商文档**

- Critical Manufacturing：Handle Abort Mid Process https://help.criticalmanufacturing.com/11.2/tutorials/industrytemplates/semi/handle-abort-mid-process/index.pdf ；OPC UA feature 配置（Track Out/Abort 独立事务、机器确认后 commit）https://help.criticalmanufacturing.com/userguide/industrytemplates/industrial/equipmentintegration/opcua-standard/configuration/feature-configuration/ ；E30 load port 映射 https://help.criticalmanufacturing.com/11.3/userguide/industrytemplates/semi/equipmentintegration/howto/loadPortE30/ ；Track In 失败行为 https://help.criticalmanufacturing.com/userguide/industrytemplates/industrial/equipmentintegration/opcua-standard/features/track-in/ ；Flow Modeling（rework/off-flow 定义）https://help.criticalmanufacturing.com/10.2/tutorials/modules/routing-and-dispatching/flowmodeling/ ；Send-Ahead Run；Recipe Management 教程 https://help.criticalmanufacturing.com/11.1/tutorials/modules/recipe-management/recipemanagement/recipemanagement.pdf ；semi 模板 runtime behavior（track-in verify、setup before track-in、AllowRecipeDownloadAtTrackIn）https://help.criticalmanufacturing.com/userguide/industrytemplates/semi/equipmentintegration/runtimeBehavior/
- Siemens Camstar V7 SU6 recipe enforcement（track-in 配方未解析失败、禁止手选配方）https://www.plm.automation.siemens.com/media/global/en/Siemens-PLM-Whats-new-in-Camstar-Semiconductor-Suite-V7-SU6-fs-73745-A4_tcm27-46649.pdf ；Siemens Opcenter 2510 与 RMS 博客 https://blogs.sw.siemens.com/opcenter/unlocking-the-future-of-semiconductor-manufacturing/ （RMS 部分为博客宣称）
- Synopsys/BISTel eRMS datasheet（MES 管 PPID 映射、本体另管）https://www.synopsys.com/content/dam/synopsys/silicon/datasheets/bistel-erms.pdf
- Savantech RMS（runtime download/compare、周期 verification）https://cdn.prod.website-files.com/644c0a59a723ebe5c6b6ed6c/672b4f4c49c4a280ffed3d8f_RMS_Resource%20Management%20System.pdf
- Applied E3/SmartFactory 新闻稿：仅证 E3 是设备控制/FDC 层，非 MES 处置（prepare 失败调研标注）。

**行业科普/二手（流程叙述，非实测）**

- learn-semi E40/E87/E94/E10 简报；fab24hr lot hold https://fab24hr.com/en/blog/lot-hold/ 与 MES https://fab24hr.com/en/blog/what-is-mes/ 、Semiconductors 101 https://fab24hr.com/press/media/learn-fab-operations-en.pdf ；techinterviewprep 停电处置问答；SCADA Things HCACK 码表（E5 码义转述）https://www.scadathings.com/en/articles/secs-gem-remote-command-validation-notes ；PDF Solutions SECS/GEM 系列 Recipe Management（PPID、PPVerificationFailed、PPChange）https://www.pdf.com/secs-gem-series-recipe-management/ ；amemories glossary setup time（SMED external setup 预加载 recipe）https://www.amemories.com/glossary.php?term=setup-time

### 4.3 未查到、留空清单（素材明示，不编造）

- 具体 fab abort 后清理/qual 时长实测：未查到，留空（「分钟到小时」仅为行业常识性估计，引用须标注）。
- Siemens/Applied 官方 abort-unload 时序文档：未查到。
- MES 容量释放的统一标准事件名：未查到（各 MES 自有事务模型）。
- 具体 fab 的 prepare 失败重试上限/退避数值：未查到。
- visit 计数是否含失败尝试的厂商明文：未查到（现有说法为推论）。
- Siemens/Applied 失败事务记账细节：未查到；Applied 对 prepare 失败处置的公开文档：未查到。
- 具体 fab 的 recipe 预验/终验分工实测、校验耗时量级：未查到。
- Applied Materials E3 的 recipe 校验细节公开文档：未查到。

### 4.4 与既有基线的关系（容量协议增补原文口径）

- 容量协议增补细化 REQ-4.3、REQ-4.4、REQ-12.1；纠正 REQ-12.2 与计划 v3 中 credit 窗口的位置（方向不变，位置改）；其余裁决（六焦点、五点、A/B/C、P1–P6 带条件版）不变；冲突时以日期晚且经 Barry 拍板者为准，本件容量协议细节为现行口径。
- 同源时序图 `monarch-capacity-protocol-sequence-2026-12-22.puml` 随增补一并交付，PlantUML 源为一等交付；图与正文冲突时以正文裁决为准并回指出入。本草稿 §2.1–2.3 的时序转写自增补正文与图，两者在本草稿涉及范围内未见冲突；顾虑点 1 的张力在增补与 abort/unload 调研之间，不在图与正文之间。
- 与计划 v3 的差分（增补 §6）：删派发层 credit 与其待拍项、feeder 入口 credit 保留且落地顺序提建议待拍；Wave 安排里 ProcessBatchDispatcher 层 credit 改到 feeder 入口或删除并标明；容量协议落到具体 Wave 与回归探针（注册报量、原子扣额、回拉确定数量、没确定发货不注册，各有正例主干道与 §5 负例）；1194 口径继续标待拍、不写死。确认回复三栏分开：设计结论、业务事实、代码错误。

## Barry 裁定（2026-12-23）
容量释放挂 track-out（实际出站加必要清理），不挂 FeedbackAck。
偏序：原区间公式有 bug（换锁后旧钥匙卡区间仍能 Abort），已收紧为等值（每层等于权威代际且不低于启动代际），微调 A 为准，五点收口区间表述作废。
