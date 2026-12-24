# Monarch 0.4.0 唯一技术需求与架构基线规约

> **状态**：**唯一现行基线（Single Source of Truth，2026-12-23 Barry 最终拍板定稿；含 2026-12-23 后补合入「单步/断点（Breakpoint）需求」）**。
> **取代范围**：本规约完整整合 2026-12-18 至 2026-12-23 全部裁决与调研（六焦点、五点收口、微调 A/B/C、P1–P6、容量协议、覆盖审计、22 条终裁、12 条 Wave 1 硬伤、4 份业界调研、4 模块故事提炼区模型核验，以及 **2026-12-23 后补单步/断点需求**），**正式取代此前全部历史交接件与草稿**。
> **后补合入排期说明（不打断在飞任务）**：单步/断点需求系 Wave 1.5 启动并完成初步实现后补入本基线；**严禁打断在飞的 Wave 1.5 收尾与签收，不要求 coder 停工重排**。该需求作为独立增量切片排入 **Wave 1.6**（`monarch-core` 领域契约与派发闸门）实现，运行时接线并入 **Wave 2a2**（`ControlPlaneActor` 策略下发）/ **Wave 2b1**（`LotEntity` 派发闸门）一并验收（详见配套执行计划）。
> **建模方法论（防幻觉铁律）**：每个模块均遵循 **「Fab 行业调研业务模型 → 剥离 Fab 专名抽象 Monarch 引擎 → 回代存工资 + Fab 双场景验证」**；调研中未查到的数值/细则一律明标留空并参数化，严禁在代码或文档中凭空编造默认值。
> **配套执行计划**：[monarch_v0_4_rewrite_execution_plan.md](monarch_v0_4_rewrite_execution_plan.md)
> **配套防回退附件（四模块完整故事与调研证据）**：[monarch_v0_4_story_and_research_appendix.md](monarch_v0_4_story_and_research_appendix.md)（206 KB，完整保留四模块 Fab 业务模型、去 Fab 化过程、顾虑清单、全部外部调研出处与未查到留空标注；任何后续评审或争议须对照该附件防回退）。
> **配套形式化核验附件（Z3 SMT-LIB2 试点）**：[z3_pilot/monarch_z3_pilot_2026_12_23.md](z3_pilot/monarch_z3_pilot_2026_12_23.md)（含 4 份可复跑 `.smt2`：守恒与 CONWIP、时序图漂移回归见证、代际验锁与 `startGen`、双正交状态机与多重 Hold）。

---

## 1. 定位、非目标与库先行原则

### 1.1 核心定位与非目标
- **REQ-1.1（管什么）**：Monarch 是通用批处理与制造流工作流引擎，只管**「任务是否干完」**——有哪些工单与批次、当前在哪一步、开始/进行/成功/失败/不确定、按结果路由下一跳、以及内存与并发安全约束。
- **REQ-1.2（不管什么）**：Monarch 核心绝不承载任何行业业务词汇。`recipe`（配方）、`wafer`（晶圆）、`sftp`、`quota`（金融额度）、`prebatch`、`bank`、`fab`、`salary` 等均属**业务扩展概念**，严禁进入 `monarch-core` 或 `monarch-persistence` 生产源码与核心契约。
- **REQ-1.3（分层嵌套，已知排后缺口）**：编排支持图节点整体嵌套为上层节点（一路输入多路输出）为长期方向，但**当前 0.4.0 Phase 1 聚焦单层双场景主干道**，避免在单层状态机与容量协议尚未闭环前叠加嵌套复杂度；嵌套协议待单层跑通后单列提案，不得默认已支持。

### 1.2 库先行与最小业务扩展
- **REQ-2.1（库为最高上游）**：先做稳 `monarch-core` + `monarch-persistence`（0.4.0），跑通银行存工资与 Fab 刻蚀两类业务扩展，再由 `metarch-truthsrc` 从跑通的库反向蒸馏真源（brownfield distill）并让生成器适配库形状（`appssv-v2` 与 `metarch-truthsrc` 下游接入归 Phase 2 独立 PR）。
  - **依据**：令牌偏序、双纪元、代际账本与物理出站解耦均是在真跑探针与深度调研后暴露的硬问题，真源先行会用未想清的描述约束技术密度最高的那一层。
- **REQ-2.2（最小业务扩展与可测判据）**：所有通用编排、建批、容量圈存、锁钥校验、状态机、账本守恒、取数调度一律收归 Monarch library；业务扩展仅像插件一样注入**领域数据类型、Feeder 数据源、切分/命名策略、设备行为钩子、Classifier、路线配置与容量配置**。
  - **可测判据**：两场景扩展面对比，形状相同且两边都写的回抽进库；只有一边有且带业务词的留在扩展。每波次出口使用可复现脚本分别报告银行与 Fab 的扩展点数与非注释 LOC，不硬拉平两场景（银行无时空物理约束天然更薄，默认值的有无本身是业务事实）。

---

## 2. 总体架构：四层实体 × 四大管理模块

### 2.1 四层实体模型（与双场景映射）

| 层级 | 核心实体 | 独占状态与核心职责 | 银行存工资映射 | Fab MES 映射 |
| :--- | :--- | :--- | :--- | :--- |
| **L1** | **`WorkOrder`（工单）** | **内置 Akka Persistent 实体**；外部 HTTP/Timer 激活入口、首次触发幂等与墓碑、Feeder 供给驱动、全局守恒总账与 CONWIP 上限 | 日批存工资工单（按日唯一） | 生产制造工单 |
| **L2** | **`Lot`（逻辑批次）** | **S2 单聚合根（`originalLotId` 为根）**；路线位置权威、逻辑拆合宿主、令牌持有者、`LotConservationState` 守恒账、多重 Hold、执行令牌集与**单步/断点派发闸门** | 切分后的用户批次（如 5000 笔/批） | 25 片晶圆 FOUP Lot |
| **L3** | **`ProcessBatch`（单跳加工委托）** | **单步单区**确定数量委托，是 `EquipmentManager` 的唯一 Client；持有不可变 `BatchInputShape` + `BatchManifest` 与 `SliceRef` | 单次外部系统步骤的一跳委托（6 个外部步骤各对应一个区） | 单道工艺步骤的一跳加工委托 |
| **L4** | **`EquipmentAreaBatch`（区内一锅）** | 按目标设备区外部批量/腔体容量切分（1:N）或跨 Lot 攒锅（N:1）生成的区内执行批（含缓冲排队语义）；**绝不修改 `lotId` / `originalLotId`** | 外部通道单次批量（文件批 / P2B / EAMS）；银行门面可配置预切呈现 1:1 | 腔体/炉管单锅装载批 |

### 2.2 四大概念管理模块
1. **工单管理（WorkOrder、Feeder 与 `LotConservationState`）**：工单持久化激活、被动游标 Feeder + 工单 CONWIP 在途上限、S2 单根守恒账与多重 Hold。
2. **工艺路线管理（RouteFactory、RouteEdge 与 Classifier）**：默认放行 + 判定点声明、双通道判定（步边界同步 + 任意时刻异步）、无状态纯函数 `Classifier`、无 `Any` 异构边转换。
3. **控制面（ControlPlane & Fencing）**：独立纯领域锁钥与唯一代际递增源头、密封 `TokenScope` / `RotationScope`、`GEN|v1` vs `TOK|v1` 通道隔离、签验 SPI、P5 三级屏障，以及 **Lot/节点级单步断点策略下发**（禁生产全局单步）。
4. **设备区管理（EquipmentArea & Host）**：`Capacity` 值对象、`EquipmentManager` 原子容量协议、Gate-1/Gate-2 两道门与失败三路容量账、`EquipmentHost[In]` 状态机与三时刻物理出站解耦。

### 2.3 永久移出与退役清单（严禁复活）
- **`prebatch` / `quota`**：属存工资业务步骤与金融概念，Monarch 核心零感知、零命名；存工资在路线上将其声明为普通步骤节点。
- **独立 `Feeder Credit` 协议（`FeederCreditExhausted` / `acceptedCredit` / `inFlightCredit` / 派发层 credit）**：**彻底废除！** 由「首跳容量协议（动态拉）」+「工单守恒账 CONWIP 上限」完整替代，零多余状态机、零双账漂移（详见 §3.2）。
- **`1194` 容量上限**：旧 `BatchCoordinator` 32MiB 信封的遗留硬顶，A+ 明细移出根后彻底退役；容量一律经配置 API 传入。
- **银行旧 7 阶段、打包充值区与旧数字 1000/2000**：作废；以 **6 个外部交互步骤各拆一个独立 `EquipmentArea`** 为准（`UserQuotaReservation`、充值文件上传 SFTP、轮询拉取解析充值结果、交易状态未明重新查证、交易失败释放用户额度、充值结果通知 P2B）。
  - **容量数字出处声明**：此前流传的 `批 5000 / P2B 200 / quota 200 / EAMS 20` 属 **Gemini relayed 口径（尚未亲核生产 `application.conf`）**；落地 Phase 2 前必须亲核生产配置，且库内一律经配置 API 传入、绝不写死默认值。
- **其他已废除结构**：`CompositeArea`、`ProcessBatchDispatcher`、工单级长期 session、工单级大 `Scheduler`（`SC-09`）、旧微步引擎（Wave 2c 退场）、简写名 `EquipmentBatch`（已锁定 `EquipmentAreaBatch`）。

### 2.4 架构反驳索引表（`F-01 .. F-13` 防回退总账）

| 编号 | 历史争议 / 被否方案 | 现行定案 | 防回退理由 |
| :--- | :--- | :--- | :--- |
| **F-01** | 下游转换全塞 `Classifier` 或用旧 `EdgeProjector` | `Classifier` 只产本区事实 `Outcome[Out]`，纯转换挂 `RouteEdge`；`ProcessBatch[In, Out]` 不变、`ProcessBatchService[-In, +Out]` 逆协变 | 同组 `Fork` 去两个异构下游（如申购 + 通知 P2B）时，`Classifier` 无法同时产两型且不能反向耦合下游 |
| **F-02** | 工单级大 `Scheduler` + 启动时静态 `totalWork` 预占坑 | 废 `Scheduler`，`Lot` 管推进，单跳 `ProcessBatch` 为 `EquipmentManager` 唯一 Client；没确定发货不注册 | 下游条件区与 Fab 流批在 t=0 不知件数；预占坑会饿死昂贵光刻机/炉管 |
| **F-03** | `Decision.Hold` 动作 + 独立包装层 `WorkOrderHost` | `Held`（多重 Hold 集合）是 Lot 状态非图转移指令；`WorkOrder` 直接作持久化入口；人工标记成败作为正式事件注入 `Lot` 走完剩余边 | 分清图拓扑与运行状态；人工旁路改终态会破坏外部额度与数字链守恒 |
| **F-04** | 新旧多轨并存，Wave 末尾集中大删 | 真单轨；旧轨作零件库，搬一件补等价断言后同 PR 删一件；PR #3/#7 不单独合 | 遵守单一真源铁律，阻断旧轨死岛与双模型并存 |
| **F-05** | `Visit` 全量历史进根状态（导致旧 1194 封顶） | 根只带按节点分格 `HistorySummary`（`EnvelopeBudget` 默认 `32 MiB`），完整 Visit 落投影/journal | 全量历史在 Fab 6,000 WIP 下达 9–36 GB；分格摘要大小被节点数封顶 |
| **F-06** | 区内嵌第二套微步引擎或开放 `saveCheckpoint(bytes)` | 不嵌第二套引擎、不开放任意字节检查点；`start` 带回 `Option[ExternalTicketRef]` 随 `Started` 落账，恢复调 `onRecoveryCompleted` | 避免双写状态机与任意检查点滥用；票据落账才算真实可核验的恢复收口 |
| **F-07** | Monarch 内置金融额度与全局串行锁 | `quota` / `prebatch` 移出核心归业务扩展；先到先得、截断是业务事实 | 老 `salary-saving` 亲查证实总额度协商与首超截断全在业务前置步骤完成 |
| **F-08** | 等 `run` 结束才分类，超时按失败或假装未进设备 | 异步中断式（先停后判）；心跳失联/超时/无判定强制进 `Held` 查证环 | 晶圆已入腔或 SFTP 已发半截时不可假装未进设备，也不能把未知当失败触发误释放 |
| **F-09** | `ROUTE_NO_EDGE` 当终点无出边静默吞掉 | 终态必须显式 `TerminalExit`，装配期全表校验，查不到边 fail-closed 报 `ROUTE_NO_EDGE` | 静默吞错会让拼写错误的 outcome 假装成功完结 |
| **F-10** | 调度层另建 `RegroupBuffer` 实体 | 调度层不设 `RegroupBuffer`，跨 Lot 攒批归 `EquipmentManager` 入口 `GroupingPolicy` | 废除工单级 `Scheduler` 后，唯一能跨 Lot 汇合凑锅的地方是目标设备区入口 |
| **F-11** | 每子批独立实体 + 跨实体 `StrictSaga`（S1） | `originalLotId` 单聚合根（S2）+ 守恒五样纪律；逻辑拆合归 Lot、装载切分归设备区不改 `lotId` | 同母批拆合在单根一次 `Effect.persist` 原子完成，内存余量两个数量级（§3.3） |
| **F-12** | 阻塞 `Await.result`、无界队列与重复 Credit 协议 | 纯异步 `Future` + 首跳容量动态拉 + 工单 CONWIP 在途上限 + 每 Wave 门禁 | 防止饿死 Dispatcher 与突发流量打穿内存界，同时避免局部与全局两套 credit 漂移 |
| **F-13** | 为单步/断点另建全局单步模式、新 Lot 运行态或设备区暂停钩子 | 单步不用新机制：控制面下发按 Lot/节点范围的断点策略（禁生产全局单步），Lot 算好下一跳后在建批注册前查策略，命中挂 `Held(reason=breakpoint)`，不建 `ProcessBatch`、不注册设备区、不占容量；放行才建批注册，改判走 `ApplyDisposition`；设备区无感知 | 复用既有正交多重 Hold 与「未建批不占容量」铁律，避免新增第二套停机状态机、避免空占设备容量及生产全厂一键误停事故 |

---

## 3. 模块一：工单管理（WorkOrder、Feeder 与 `LotConservationState`）

> **模块建模溯源（Fab → Monarch → 双场景验证）**（完整 Fab 现实、顾虑点与量级/业界证据见 [monarch_v0_4_story_and_research_appendix.md](monarch_v0_4_story_and_research_appendix.md)「工单管理模块」）：
> - **Fab 现实**：25 片/FOUP 恒定身份、350–1,000+ 步、周期 8–14 周、大型 Fab WIP 6,000–16,000 lot（绝大部分在等待区、在设备内受台数封顶）；单 lot 历史 1.5–6 MB、全厂事务速率仅 0.54–4 次/秒；拆合批频繁且同一 lot 可挂多重 hold；产线用 **CONWIP（恒定在制品上限）** 防瓶颈前 WIP 堆爆与 Q-time 超时。
> - **去 Fab 化抽象**：`WorkOrder` 承载持久化激活与全局 CONWIP 上限；`Lot` 为 S2 单聚合根严守有界五样 + 多重 Hold + 多值执行令牌集；Feeder 退化为被动游标源受首跳容量协议与 CONWIP 联合背压。
> - **双场景验证**：Fab 6,000 根全常驻仅 12–120 MB（活跃个位数 MB）；存工资 200 万户 400 批在 CONWIP + Manager 并发窗口双封顶下，既把活明细从老工程 1–4 GB 压至 3–44 MB，又阻止快区（`UserQuotaReservation`）把慢区（`ResponsePollParse`）门外堆满 400 批 `SliceStore` 文件与金融额度预占。

### 3.1 `WorkOrder` 持久化与首次触发激活契约
- **REQ-3.1（内置 Persistent Actor）**：`WorkOrder` 是 Monarch lib 内置的有状态 Akka Persistent Actor（Cluster Sharding 承载），暴露纯 Akka Typed 幂等命令 `ActivateWorkOrder`，外部 HTTP 与 Timer 共用同一激活入口（HTTP 协议不进 `monarch-persistence`）。
- **REQ-3.2（首次触发激活语义，以终裁 §17 为唯一准绳）**：

| 工单当前状态 | 同 `activationKey` + 同参数指纹 | 同 `activationKey` + 异参数指纹 |
| :--- | :--- | :--- |
| **未创建** | 创建工单并启动 Feeder，返回 `Created` | — |
| **运行中（`Running` / `Supplying`）** | 幂等返回当前 `Running` 状态句柄（零副作用） | 带码拒绝 `WORKORDER_ACTIVATION_PARAM_CONFLICT` |
| **挂起（`Held` / `AwaitingToken`）** | 幂等原样返回当前挂起状态（**不在此处自动放行或 Resume**；换锁/发新钥匙/人工裁决/Resume 走独立 API） | 带码拒绝 `WORKORDER_ACTIVATION_PARAM_CONFLICT` |
| **已终态（热保留期或墓碑期）** | 幂等返回终态回执，**永不复活** | 带码拒绝 `WORKORDER_ACTIVATION_PARAM_CONFLICT` |

- **REQ-3.3（`activationKey` 两段保留与墓碑）**：
  - **热保留期**：保留至工单终态 + 可配置宽限期（参考业界 Temporal 30 天 / Step Functions 90 天，覆盖最长迟到重试/对账窗口）；
  - **墓碑期**：热保留期满转轻量墓碑 `ActivationTombstone(activationKey, paramFingerprint, terminalReceiptRef, terminalAtMillis)`，随审计周期保留，只返回终态回执绝不重新执行（墓碑若超审计期过期，契约明示过期后等同新激活）；
  - 失败工单需重新跑批时，必须使用**新 `activationKey`** 并通过谱系字段关联原失败 key。

### 3.2 被动游标 Feeder + 工单 CONWIP 在途上限（正式替代独立 Credit 协议）
- **REQ-3.4（为什么废除独立 Credit 协议，改用「首跳动态拉 + 工单 CONWIP」）**：
  - **局部背压由首跳容量协议完成**：Feeder 是被动游标源，每次扫出一片建 `Lot` 并立即向首跳 `EquipmentManager` 发起 `register(exactQty)`；首跳满载返回 `AREA_CAPACITY_EXCEEDED` 时，**Feeder 游标不推进、停扫等待**。再叠一层 `acceptedCredit` 是同一件事管两遍。
  - **全局在途界由工单守恒账 CONWIP 完成**：多区串联中“快区 → 慢区”（如存工资秒级 `UserQuotaReservation` → 小时级 `ResponsePollParse`；Fab 快站 → 瓶颈光刻机）单靠各区动态拉会令快区放空后把所有货拉进系统堆死在慢区门外。`WorkOrder` 本来就维护全局守恒总账，只需在驱动 Feeder 扫下一片前检查一行派生条件：
    ```scala
    // activeWipItems = inFlightItems + uncertainHeldItems（Held 货仍在系统未终局，必须占 CONWIP 配额！）
    // 只有达终态（completed + failed）的货才释放 CONWIP 配额，防止长期 Held 释放配额导致内存/外部额度超界。
    val activeWipItems = inFlightItems + uncertainHeldItems
    activeWipItems + nextSliceUpperBound <= workOrderConwip.maxInFlightItems &&
    workOrderConwip.maxInFlightBytes.forall(limit => activeWipBytes + nextSliceBytesUpperBound <= limit)
    ```
    - **上界估算与实量回补纪律**：`nextSliceUpperBound` 必须为配置的单切片件数上界（绝不允许低估）；Feeder 返回实际切片 `exactQty` 后，若 `exactQty > nextSliceUpperBound` 立即 fail-closed 拒 `FEEDER_SLICE_EXCEEDS_BOUND`；若 `exactQty < nextSliceUpperBound`（如尾片），账本记入精确 `exactQty`，下次派生检查自动按真实 `activeWipItems` 回补超估差额，零对账漂移。
    - 任一 `Lot` 达终态退出（`completed` / `failed`），`activeWipItems` 自动减少并唤醒 Feeder 继续拉取。**零新协议、零 Credit 消息、零双账漂移。**
- **REQ-3.5（CONWIP 参数出处、装配期防死锁与防饿死校验）**：
  - **配置出处与零写死**：**绝不在库中写死 CONWIP 默认值**；Fab 走 `ConstrainedFlowFacade` 按**产线 CONWIP 配置**显式传入，银行走 `PipelineFlowFacade` 按**在途笔数/字节预算**显式传入。
  - **装配期防死锁硬校验（fail-closed）**：门面装配时必须真校验：
    1. `workOrderConwip.maxInFlightItems >= max(各区 GroupingPolicy 最小攒批量)`（否则上游被 CONWIP 卡死、下游永远凑不够一锅导致死锁 → 装配期当场拒 `CONWIP_DEADLOCK_WITH_GROUPING`）；
    2. `workOrderConwip.maxInFlightItems >= max(各区单批容量)`（防止 CONWIP 配太小连单批都喂不饱、饿死瓶颈慢区 → 装配期拒 `CONWIP_BELOW_MIN_BATCH`）。
- **REQ-3.6（游标切片纪律与统一守恒恒等式，WO-11/12/13）**：
  - Feeder 查询绝不绑定任务状态，使用复合稳定排序键 `(sortKey, uniqueId)` 与每轮冻结 `epoch` 切片定义，保证相邻、可重复、不重不漏（长流水线连一段断一段，不长占 DB 连接）；业务总量由业务计算，count 或切片重漏带码停（`WO_COUNT_MISMATCH` / `WO_SLICE_DUPLICATE` / `WO_SLICE_GAP`）；
  - 严格区分**背压未接受**（`NotAccepted`：受 CONWIP 或首跳满载拦截，**游标不推进**，拒收可见，严禁 drop）与**业务终局拒绝**（`BusinessRejected(itemId, code)`：带码落账，**游标推进**）；
  - **统一账本派生守恒式**（彻底取代此前两套打架的五计数，全部由账本派生、禁止手工独立 `+=`）：
    - `totalRegistered（有限批） == scanned + unscanned`（被 CONWIP / 首跳背压停扫的货安静留在 `unscanned`）
    - `scanned == dispatchedToLot + businessRejected`
    - `dispatchedToLot == completed + failed + uncertain(held) + inFlight`
    - 件数与金额双维同时核对。

### 3.3 `LotConservationState`（S2 单聚合根、内存账、守恒五样与多重 Hold）
- **REQ-3.7（重命名、字段归属判据与 S2 内存账）**：原 `LotAPlusState` 正式更名为 **`LotConservationState`**，以 `originalLotId` 为 S2 单聚合根。
  - **字段归属唯一判据**：**看读者不看大小**——根做一致性判断（路线环计数、合批守恒、验锁、多重 Hold 拦截）必须当场读的进根；别人读的进投影；审计读的进 journal；设备参数（`recipeRef`/SFTP 文件名）归 `ProcessBatch`。
  - **内存账实证与边界**：
    - **Fab**：`内存 = 常驻根数 × 单根状态`。6,000 WIP lot × 2–20 KB = `12–120 MB`（活跃集个位数 MB；装明细 B = `0.3–1.2 GB`；装历史 C = `9–36 GB`）；
    - **银行**：`设备区内存 = 并发批数 × 批大小 × 单条字节 × 同时持有明细的阶段副本数`。老 `salary-saving` 200 万户（400 批 × 5000 条）并发无封顶峰值 `1–4 GB` + `UserQuotaReservation` map `400–600 MB`；Monarch 经 CONWIP + Manager 并发窗口（约 30–110 并发批）封顶后为 `3–44 MB`，与 200 万用户总量解耦；
    - **S2 接管边界**：通用工单若要求明细进根参与一致性判断超过 5,000–20,000 item，或单根稳态消息速率逼近百条/秒时，才议明细移出/分片/S1。
- **REQ-3.8（根状态严守有界五样）**：明细、完整 Visit 流水、原始量测与 wafer 明细绝不进根。根状态严格只含：
  1. **双维守恒账**：总件数/总金额、已完成/已失败/不确定件数与金额，及逐批在途账 `inFlightBatches: Map[ProcessBatchId, InFlightBatchLedger(itemCount, amountMinor, nodeId, executionTokenId)]`；
     - `recordBatchDispatched` 必检：`isRunnable`、`itemCount > 0`、`amountMinor >= 0`、无重复 `ProcessBatchId`、不超 `totalItems / totalAmountMinor`；
     - `settleFeedback` 必检：`outcomes` 合计件数与金额**精确等于**该 `ProcessBatchId` 的在途件数与金额，否则返回 `OUTCOME_CONSERVATION_BROKEN`（杜绝在途扣负）；
     - 同时暴露 `accountedItems` 与 `accountedAmountMinor` 守恒校验。
  2. **有界幂等回执窗口**：`settledFeedbackIds` 为**有界 FIFO 窗口** `BoundedIdempotencyWindow[FeedbackId]`（正数容量可配），空间恒定 `O(maxSize)`；恰好一次与幂等在此账本侧保证。
  3. **多值执行令牌集（替代单值 `currentNode`）**：维护权威集合 `activeTokens: Map[ExecutionTokenId, RouteExecutionToken]`（含 `tokenId / nodeId / forkId / branchId / parentTokenId / status`），原生支持 Fork 多路并行与 Join 等齐；`activeNodes: Set[NodeId]` 仅作派生投影；`singleActiveNode: Either[RejectCode, NodeId]` 在 `size != 1` 时 fail-closed 报错。
  4. **令牌与正交多重 Hold（`AwaitingToken ⊥ ActiveHolds`）**：
     - 当前持有的 `FencingToken` 与 `awaitingToken: Boolean`；
     - **多重 Hold 集合**：**废除单布尔 `held: Boolean`**，改为 **`activeHolds: Map[HoldId, HoldRecord(reasonCode, attribution: JudgeAttribution, createdAtMillis)]`**，`isHeld = activeHolds.nonEmpty`；清除一个 `HoldId` 绝不误放行仍存在的其他 Hold，**仅当 `!awaitingToken && activeHolds.isEmpty` 时 `isRunnable == true`**；
     - **契约先行项**：在 `monarch-core` 预留 `FutureHoldRule(targetNode: NodeId, holdId: HoldId, reasonCode: String, attribution: JudgeAttribution)` 契约模型，**Phase 1 先定契约、不全量实现触发引擎**（见 §9.2）。
  5. **按节点分格的 `HistorySummary` 与 `EnvelopeBudget`**：
     - 显式类型 `HistorySummary(entries: Map[NodeId, NodeSummary])`，大小被路线节点数封顶；
     - `NodeSummary` 含：`visitCount`、`lastResultCategory`、`totalSucceeded`、`totalFailed`、`totalUncertain`、`firstEnteredAtMillis`、`lastExitedAtMillis`；
     - 显式配置 `EnvelopeBudget`（默认 `32 MiB` 可配），信封超限 fail-closed 报 `ENVELOPE_BUDGET_EXCEEDED`。

### 3.4 单步与路线节点断点（Breakpoint Dispatch Gate，2026-12-23 后补合入）

> **后补落地纪律（不打断在飞 Wave 1.5）**：本节契约自 2026-12-23 起为基线组成部分；由于 `monarch-core` Wave 1.5 已完成初步实现，本节不打断 Wave 1.5 在飞收尾与签收、不要求停工重排，纯领域契约与派发闸门实现单列为 **Wave 1.6 增量切片**，运行时接线并入 **Wave 2a2**（控制面下发）与 **Wave 2b1**（Lot 派发闸门）一并验收。

- **REQ-3.9（核心原则与精确执行时机：不用新机制，不建批不占容量）**：
  - **零新机制、零设备占用**：单步/断点不引入新状态机、不引入新 Lot 运行态、不改动任何设备区协议——**不创建 `ProcessBatch` 货就不动，不向 `EquipmentManager` 注册就不占任何设备区容量**。
  - **精确拦截时机（派发闸门）**：断点设在**路线节点**上。Lot 的完整执行顺序为：
    1. 拿到上一跳 `outcome`（直通步为 `DefaultPassThrough`，判定点经 `Classifier` 完成判定）并核验守恒；
    2. 经 `RouteFactory.decide` 算好下一跳（`DispatchNext` / `ForkDispatch` 目标节点 `targetNode`；若已达 `SettleTerminal` 终态无下一跳则直接终态结算，不触发派发断点）；
    3. **在创建 `ProcessBatch` 及向 `EquipmentManager` 发起 `register` 之前，查断点策略**：若 `(workOrderId, lotId, targetNode)` 命中，则立即挂载正交多重 Hold（`activeHolds` 中写入独立 `HoldId`，原因码固定为强类型 `ReasonCode("breakpoint")` 并携带策略的 `JudgeAttribution`），将算好的待派发下一跳暂存于 `LotConservationState`（受 `EnvelopeBudget` 预算约束），**不创建 `ProcessBatch`、不注册设备区、停住等待人工**；
    4. 若断点设在**首跳入口节点**（工单激活建 Lot 准备派发首跳前），走同一派发闸门，不建首跳 `ProcessBatch`、不注册首跳区；
    5. **放行与改判双出口**：
       - **人工放行**：经标准 `AsyncJudgmentEvent.ReleaseHold` 清除对应断点 `HoldId`；仅当 **`isRunnable == true`（即 `!awaitingToken && activeHolds.isEmpty`）** 时，才按暂存的下一跳真正创建 `ProcessBatch`、记入 `inFlightBatches` 并向目标 `EquipmentManager` 发起 `register` 正常派发（若同时存在其他业务 `HoldId` 或 `awaitingToken`，清断点绝不越权放行）；
       - **人工改判**：经标准 `AsyncJudgmentEvent.ApplyDisposition`（F-03 正式事件路径，零旁路）注入人工处置结果，作废原暂存的待派发下一跳，按改判 `outcomes` 重新核验守恒并走 `RouteFactory.decide` 算出新下一跳或终态结算，同时清除原断点 Hold（若新算出的下一跳命中另一节点断点，则再次经同一闸门停住）。
- **REQ-3.10（三方职责划界、作用域硬禁区与守恒/CONWIP 语义）**：
  - **三方职责绝对边界**：
    1. **控制面（ControlPlane）**：唯一负责下发、更新与撤销断点策略（决定**哪些路线节点停、停哪些 Lot**），每条策略携带强类型 `JudgeAttribution`；
    2. **Lot（`LotConservationState` / `LotEntity`）**：唯一执行派发闸门、维护断点 Hold 与待派发暂存、处理放行建批与人工改判；
    3. **设备区（`EquipmentManager` / `EquipmentArea` / `EquipmentHost`）**：**完全无感知**——不新增任何字段、状态、命令或容量分支。
  - **作用域硬禁区（严禁生产全局单步）**：断点策略作用域必须显式限定在 **Lot / 节点范围**（如密封类型 `BreakpointScope.LotNodes(workOrderId, lotIds, targetNodes)`，强制 `lotIds.nonEmpty && targetNodes.nonEmpty`），**从类型与校验层面永久禁止无 `lotId` 的生产全局单步**，杜绝一键卡死全产线；未命中策略的同工单其他 Lot 正常无阻塞推进。
  - **守恒账与 CONWIP 闭环**：命中断点停住期间，暂存待派发件数与金额计入 `LotConservationState` 闭环守恒（`completed + failed + uncertain + inFlight + pendingBreakpoint == totalItems`，金额同维守恒），严禁出现账本漏数或扣负；同时在 `WorkOrder` CONWIP 层面，未达终态（`completed + failed`）的断点停滞货仍计入 `activeWipItems` 占用 CONWIP 配额（防挂起大量 Lot 后提前释放配额打穿内存与外部额度上限），但在设备区层面占 `0` 容量。

---

## 4. 模块二：工艺路线管理（RouteFactory、RouteEdge 与 Classifier）

> **模块建模溯源（Fab → Monarch → 双场景验证）**（完整 Fab 现实、四份调研线索与 18 条风险顾虑见 [monarch_v0_4_story_and_research_appendix.md](monarch_v0_4_story_and_research_appendix.md)「工艺路线管理模块」）：
> - **Fab 现实**：正常路径路线预定、默认放行、无每步同步分类卡关；异常是「判定异步、阻断同步（Hold）」，判定快慢分三层（设备本地 interlock 毫秒级、FDC 秒级中断、SPC/量测/工程师分钟至小时级）；量测是路线内抽样步；disposition 出口（release/rework/scrap/split）带签名审计且刻蚀等不可逆步禁止 rework；excursion 靠 genealogy 事后追回 sister lots；原始反馈、处置判定、路线转移三层严格分开。
> - **去 Fab 化抽象**：路线节点显式声明 `isDecisionPoint`（默认直通 vs 同步判定点）与 `reversible`（不可逆禁 rework）；判定契约分双通道（步边界同步 + 任意时刻异步事件，`FutureHold` 与 `Containment` 先定契约不全实现）；`Classifier` 为无状态纯函数；本地硬 Interlock 划归设备本地自主执行不占命令路径。
> - **双场景验证**：Fab 70% 加工步直通、量测步抽样声明为判定点、FDC/OCAP 走异步通道；存工资 `SftpUpload` 直通推进、`ResponsePollParse`/`Reconfirm` 声明为判定点，已扣款成功步不可逆禁重试扣款，运营风控异常走异步 `Hold` 拦截。

- **REQ-4.1（三层分开命名与职责边界）**：
  1. **原始反馈层（设备/EAP 侧）**：`ProgressReport`（监控流）与 `TerminalReport`（物理完成/中止）是物理事实，不代表处置终局；
  2. **处置判定层（`Classifier` 业务扩展）**：无状态纯函数，把原始反馈与上下文解释为带分组的 `Outcome` 与阻断建议，可异步慢于出站；
  3. **路线分类转移层（`RouteFactory`）**：基于 `RouteContext` 决定下一跳、Fork、Hold 或 `TerminalExit`。
  - **为什么必须分三层**：物理出站是秒/分钟级，而 OCAP 人工处置或对账判定可能是分钟/小时级；三层分离才能让设备出站后立即释放容量接下一批，不被慢判定拖死。
- **REQ-4.2（默认放行 + 判定点显式声明 + 直通 outcome 契约 + 不可逆约束）**：
  - 路线节点规格显式声明 `isDecisionPoint: Boolean`（默认 `false` 直通推进，仅量测/检验/查证等声明为 `true` 的节点走步边界同步处置契约；同步判定超时值经配置传入，超时或交不回一律进 `Held` 查证，绝不默认成功）；
  - **直通步（`isDecisionPoint == false`）的 `Outcome` 来源与默认类别**：正常物理完工（`ProcessingCompleted` 且无异常/中止）时，由引擎/Lot 侧直接生成一个守恒的标准直通结果，类别固定为核心预定义 **`OutcomeCategory.DefaultPassThrough`**（`name = "pass-through"`, `settlementClass = SettlementClass.Succeeded`，携带完整 `BatchManifest` 件数与金额），供 `RouteFactory` 按直通边推进下一跳（`StaticRouteGraph.compile` 装配期强制校验每个直通节点已绑定 `DefaultPassThrough` 边与 `Uncertain` 异常边）；若中途发生 `Abort` / 故障 / 心跳超时，仍走 `onUncertain` 进查证环，绝不因直通吞错；
  - 路线节点显式声明 `reversible: Boolean`（不可逆节点装配期禁止配置 `rework` 回边，防给出物理/资金上非法的返工路径）。
- **REQ-4.3（双通道判定契约、强类型审计三元组与密封 `AsyncJudgmentEvent`）**：
  - **通道 A（步边界同步契约）**：仅对 `isDecisionPoint == true` 节点生效，带可配超时，超时进 `Held`；
  - **通道 B（任意时刻异步判定事件通道 `AsyncJudgmentEvent`）**：承载异步 `ApplyHold`、`ReleaseHold`、`ApplyDisposition`（亦同时作为 §3.4 单步/断点停住后的标准放行与人工改判通道，严禁另建旁路），以及**先定契约、Phase 1 不全实现**的 `RegisterFutureHold` 与 `TriggerContainment`；
  - **不假设「先 `TerminalReport`、后判定」**：异常判定可先于、同时或晚于终局反馈到达，事件带序/带版本幂等处理；后到判定作为新证据落账，不自动篡改已执行路线；
  - **强类型判定审计三元组（零裸 `String`）**：`final case class JudgeAttribution(judgeId: JudgeId, ruleVersion: RuleVersion, reasonCode: ReasonCode)`；
  - **密封 `AsyncJudgmentEvent` 契约签名**：
    ```scala
    sealed trait AsyncJudgmentEvent {
      def eventId: JudgmentEventId
      def version: Long
      def attribution: JudgeAttribution
      def occurredAtMillis: Long
    }
    object AsyncJudgmentEvent {
      final case class ApplyHold(
          eventId: JudgmentEventId, version: Long, lotId: LotId, holdId: HoldId,
          attribution: JudgeAttribution, occurredAtMillis: Long
      ) extends AsyncJudgmentEvent

      final case class ReleaseHold(
          eventId: JudgmentEventId, version: Long, lotId: LotId, holdId: HoldId,
          attribution: JudgeAttribution, occurredAtMillis: Long
      ) extends AsyncJudgmentEvent

      final case class ApplyDisposition[Out](
          eventId: JudgmentEventId, version: Long, lotId: LotId,
          processBatchId: Option[ProcessBatchId], outcomes: Vector[Outcome[Out]],
          attribution: JudgeAttribution, occurredAtMillis: Long
      ) extends AsyncJudgmentEvent

      /** Phase 1 仅定契约，触发引擎排后。 */
      final case class RegisterFutureHold(
          eventId: JudgmentEventId, version: Long, lotId: LotId, rule: FutureHoldRule,
          attribution: JudgeAttribution, occurredAtMillis: Long
      ) extends AsyncJudgmentEvent

      /** Phase 1 仅定契约，跨 Lot 履历追回引擎随投影层排后。 */
      final case class TriggerContainment(
          eventId: JudgmentEventId, version: Long, sourceEquipmentId: EquipmentId,
          windowStartMillis: Long, windowEndMillis: Long, holdTemplateId: HoldId,
          attribution: JudgeAttribution, occurredAtMillis: Long
      ) extends AsyncJudgmentEvent
    }
    ```
  - **设备履历锚点（为未来 `Containment` 留足证据）**：设备进出站 journal 事件强制记录 `(equipmentId, areaId, equipmentAreaBatchId, enteredAtMillis, departedAtMillis)`。
- **REQ-4.4（`RouteFactory`、`RouteContext`、类型化 `OutcomeCategory` 与无 `Any` 边转换）**：
  - `RouteFactory` 为无状态纯函数，输入 `RouteContext(batchMeta, historySummary, outcomes)`，**编译期不含 `RawFeedback`**，不在路线中做分类；静态路线（`StaticRouteGraph`）与动态路线共用同一 `RouteFactory` SPI；
  - 废除裸 `String` 与硬编码 `"succeeded"/"failed"`；引入 `sealed trait SettlementClass`（`Succeeded` / `Failed` / `Uncertain`）+ `OutcomeCategory(name: String, settlementClass: SettlementClass)`；
  - 异构下游转换函数 `convert: (Outcome[Out], ProcessBatchId) => NextIn` 挂在 `RouteEdge` 上；消除 `StaticRouteGraph` 与派生下发路径中全部 `Any` 与 `asInstanceOf`；
  - 终态显式声明 `TerminalExit`，装配期全表校验重复节点、重复边、悬空目标、缺失出边与不可逆步非法 `rework`；查不到边整体 fail-closed 报 `ROUTE_INCOMPLETE_EDGES` / `ROUTE_NO_EDGE`。
- **REQ-4.5（`Classifier` 无状态契约与本地硬 Interlock 划界）**：
  - `Classifier` 无状态纯函数，恰好一次与幂等归 `LotConservationState` 账本，不进 `Classifier`；
  - **硬安全停机划界**：设备本地硬安全联锁（Fab 50ms 关 RF / 银行网关硬断连）由 `EquipmentBehavior` 或底层设备自主执行，事后以物理中断事实事件上报宿主，**绝不走 Monarch 管控命令路径**；FDC/分析层仅作软联锁（发异步告警/Hold 建议）。

---

## 5. 模块三：控制面与锁钥模型（ControlPlane & Fencing）

> **模块建模溯源（Fab → Monarch → 双场景验证）**（完整 Fab 命令路径调研、19 条顾虑点与业界证据见 [monarch_v0_4_story_and_research_appendix.md](monarch_v0_4_story_and_research_appendix.md)「控制面模块」）：
> - **Fab 现实**：命令走两段 `MES -> EAP/EIS -> 设备`，设备在 GEM 层保留说不的权利（LOCAL/REMOTE、HCACK 带码拒）；Cluster tool controller 对外一个宿主接口、内部多 chamber（类比 `EquipmentHost` 而非 `EquipmentManager`）；`EquipmentManager` 在真实 Fab 中无对应物。
> - **去 Fab 化抽象**：独立纯领域控制面 `ControlPlaneLedger` 唯一签发与递增四层代际；命令固定两段 `Lot -> Manager（预检）-> Host（终验）` 无旁路；`GEN|v1` 换锁通道与 `TOK|v1` 命令通道严格隔离；密封 `TokenScope` / `RotationScope` 杜绝裸 `Option` 误读为通配符。
> - **双场景验证**：Fab 交接班（先换锁收齐 Ack → 新钥匙 Pause → 发新钥匙给 Lot → 新钥匙 Resume）与银行运维接管日批走同一锁钥内核；区级运维钥匙（短 TTL + purpose + 审计）两场景同构。

### 5.1 钥匙归属、密封范围与唯一递增
- **REQ-5.1（角色铁律）**：**控制面发，Lot 持，设备验，工单不持钥匙。**
  - 一把 `FencingToken` 携带四层代际向量 `TokenGenerations(system, workOrder, lot, area)`、`expiresAt` 与 `IssuerProof`；
  - **控制面是唯一代际递增源头与断点策略下发者**：`monarch-core` 提供独立的纯领域 `ControlPlaneLedger` 状态机（零 Akka），唯一持有 `TokenProofSigner`，执行单调递增（通常 `+1`，允许故障恢复/重试**跳号**）、维护换锁屏障、签发 `UpdateAuthoritativeGeneration` 与 `IssueToken`，并统一管理按 Lot/节点范围下发的单步断点策略（严禁生产全局单步，详见 §3.4）；
  - 平时不重发钥匙，换锁时才递增签发；钥匙跟 Lot 走，同区多批共用一把；工单不持钥匙，旋转 `workOrder` 层代际即令该工单下所有 Lot 钥匙失效。
- **REQ-5.2（密封 `TokenScope` 与 `RotationScope`，去 `equipmentId` 扩权补偿）**：
  - 从 fencing 维度**移除 `equipmentId`**，废除裸 `Option[workOrderId]`：
    - `LotTokenScope(workOrderId: WorkOrderId, lotId: LotId, areaId: Option[AreaId])`：常规推进与管控钥匙；
    - `AreaOpsTokenScope(areaId: AreaId, purpose: String, allowedActions: Set[LifecycleCommandKind])`：人经控制面签发的运维钥匙；
  - **扩权明示与强制补偿**：同步移出 `equipmentId` 授权 audience 会把区级运维钥匙作用面从单设备放大到全区，故强制补偿写进类型与校验——**短 TTL 上限 + 非空 `purpose` + 审计留痕 + 仅限管控动作（如 `Pause`/`Abort`，严禁推进类命令）+ 未知/无法求值 scope 一律 fail-closed 拒绝**；
  - 换锁命令使用独立密封类型 `RotationScope`：`SystemScope` / `WorkOrderScope(workOrderId)` / `LotScope(workOrderId, lotId)` / `AreaScope(areaId)`，杜绝系统/区级换锁伪造 `workOrderId`。

### 5.2 签名协议、`GEN|v1` vs `TOK|v1` 通道隔离与两段拦截矩阵
- **REQ-5.3（签验与密钥生命周期，P1 全条件）**：
  - **协议隔离前缀**：`CanonicalProofPayload` 强制区分 `GEN|v1|...`（换锁命令）与 `TOK|v1|...`（业务/管控令牌），防止跨协议签名重放；
  - **私钥隔离**：私钥仅在控制面启动时注入内存，实现类不得 `Serializable`，严禁写入 journal/snapshot/日志；验证侧仅注公钥验证器 `TokenProofVerifier`（`KeyRingProofVerifier` 验 `issuerId + keyId + algorithm + validUntil`）；支持 KMS/HSM，默认零依赖 JCA（JDK 11 用 `ECDSA P-256`，JDK 15+ 支持 `Ed25519`，JDK 11 调 Ed25519 返 `CRYPTO_ALGORITHM_UNAVAILABLE:Ed25519`）；
  - **双公钥轮换窗口**：旧公钥 `validUntil >= maxTokenTtl`；重启回放代际号不丢、公钥重注恢复验锁；钝化宿主错过广播后在 `Prepare` 前凭 Manager 缓存的**原始控制面签名证明**同步（宿主复验签名，零信任稀释）；
  - **私钥泄露处置**：生成新密钥对发布新公钥、吊销受损 `keyId`、触发 `SystemLayer` 全局换锁使受损私钥签发的所有旧令牌失效；
  - **防误装配**：测试签验器标 `TestOnlyProofComponent`，生产装配经 `ProductionWiringGuard` 阻断（`PRODUCTION_TEST_DOUBLES_FORBIDDEN`）。
- **REQ-5.4（`GEN|v1` vs `TOK|v1` 通道绝对隔离 + 跳号规则 + `startGen` 定义与不变式 + 微调 A）**：
  - **通道 1 — 换锁通道（`GEN|v1` `UpdateAuthoritativeGeneration` 与钝化唤醒同步）**：唯一能修改 `authGen` 的通道。接收端只认单调递增不要求相邻 `+1`；`newGen < current` 拒 `GENERATION_NOT_MONOTONIC`；`newGen == current` 幂等回 `GenerationUpdateAck` 不重落账不报错；`newGen > current`（含跳号）**验签通过**后落账推进；无签/伪签拒 `INVALID_ISSUER_PROOF`。三份账（控制面总账 / Manager 区账本 / Host journal）冲突时，**在换锁/同步通道中以带合法 `GEN|v1` 控制面签名的最大代际为准**。
  - **`startGen` 形式化定义与可达不变式（防无钥匙可开死锁）**：
    - **定义**：`startGen: TokenGenerations` 是与在途 `taskRunEpoch` 绑定的**四层代际向量**（非标量），在 `Prepare` 验锁通过并落账 `PrepareRequested`（建立 `taskRunEpoch`）时刻，按 `startGen := host.authGen.vectorFor(workOrderId, lotId)` 原子捕获并落入宿主 journal；跨同任务 `Pause / Resume` 不可变，至 `MaterialDeparted`（`taskRunEpoch` 失效）时清除。
    - **不变式（`∀ layer ∈ {system, workOrder, lot, area}: authGen(layer) >= startGen(layer)`）**：捕获时刻 `Prepare` 已验 `token.gen == authGen` 故初始 `startGen == authGen`，此后 `authGen` 仅可经 `GEN|v1` 通道单调递增（永不回退），因此任意合法可达状态下 `authGen < startGen`（导致任何钥匙均无法接受的死锁态）**数学不可达**。
  - **通道 2 — 命令通道（`TOK|v1` `FencingToken`）**：**只验锁、绝不改锁！** 哪怕令牌签名合法，只要任一覆盖层 `token.gen > authGen`，**一律判 `TOKEN_FUTURE_GENERATION` 拒绝**（保换锁 Ack 屏障不被提前击穿），绝不顺手推进宿主 `authGen`；
    - 推进类命令（`Prepare / Start / Resume`）：必持 `LotTokenScope`（匹配 `workOrderId + lotId`），四层代际全部 `== authGen` 且非 `Prepare` 在途命令满足 `>= startGen`；
    - 管控类命令（`Pause / GracefulStop / Abort`）：可持 `LotTokenScope` 或 `AreaOpsTokenScope`（不带 `lotId`），**凡 scope 覆盖的每一层必须 `== authGen` 且在途 `>= startGen`**（纵深防御：若因异常账本出现覆盖层 `< startGen` 仍 fail-closed 拒 `TOKEN_BELOW_START_GENERATION`）；
    - 任一覆盖层 `< authGen` 判 `TOKEN_STALE_GENERATION`（旧宽松区间公式 `startGen <= gen <= authGen` 已作废）。
- **REQ-5.5（两段拦截职责矩阵：Manager 预检 vs Host 终验）**：
  - 命令固定走 **`Lot → Manager（预检）→ Host（终验）`**，`Pause / Abort / Resume` 同路绝不开旁路：

| 拦截层 | 必须校验项 | 不可替代性 |
| :--- | :--- | :--- |
| **`EquipmentManager`（预检）** | 令牌验签 + 有效期 + `AreaOpsTokenScope` 补偿项（`purpose`/短 TTL/管控动作白名单）+ 区账已知 `system/workOrder/area` 过期代际拦截 + Gate-1 预检 + 容量准入 | 挡住明显过期与非法运维请求，保护下游与区账屏障 |
| **`EquipmentHost`（终验）** | 令牌验签 + 有效期 + **四层代际向量终验（含 `lot` 层与 `>= startGen`）** + 状态机合法性 + `capabilities` | 绝不因 Manager 放行而免验；宿主本地 journal 为执行权威终验 |

- **REQ-5.6（`Pause ≠ 换锁`、交接班组合与 core 纯值对象）**：
  - `Pause` 管设备停不停（可逆、不升代际、普通 Pause 同钥匙 `Resume` 正例）；换锁管发令权（不停设备）；交接班 = 先换锁收齐 Ack → 凭新钥匙 `Pause` → 控制面 `IssueToken` → Lot `UpdateToken` 退出 `AwaitingToken` → 新钥匙 `Resume`；
  - `monarch-core` 中的 `UpdateAuthoritativeGeneration` / `AuthoritativeGenerationUpdated` / `GenerationUpdateAck` / `IssueToken` / `UpdateToken` / `TokenUpdated` 均为**纯值对象**，不是 Akka ES 壳子，`monarch-persistence` 自行封装 Actor 消息与事件。

---

## 6. 模块四：设备区管理、容量协议与 `EquipmentHost` 状态机

> **模块建模溯源（Fab → Monarch → 双场景验证）**（完整 SEMI E40/E87/E94/E42/E139 调研、8 条顾虑点与证据分级见 [monarch_v0_4_story_and_research_appendix.md](monarch_v0_4_story_and_research_appendix.md)「设备区管理模块」）：
> - **Fab 现实**：SEMI E40/E87/E94 明确把「停机命令完成（STOPPED/ABORTED）」「货物理离开（unload/track-out）」和「设备清理鉴定（post-conditioning/purge/qual）」拆为三个事件，货在锅里容量绝不释放；配方校验分三时机（dispatch 查 PPID 引用 → 下载期本体校验缓存 → 临开工 E42 validation 终验）；track-in/prepare 失败意味着物料未变、事务回滚，走本步回边（改派/修配置/未知进 hold 查证），严禁走 rework。
> - **去 Fab 化抽象**：`Capacity` 为值对象、占用账归 `EquipmentManager`（Monarch 自创角色）；Gate-1 在扣额前拦截、Gate-2 `prepare` 失败分三路处置容量账；物理占用四分段归 `EquipmentHost`，`MaterialDeparted(needsPostConditioning)` 让无需物理清理的场景一步直通释放，`FeedbackAck` 独立为不阻塞设备的 Outbox。
> - **双场景验证**：Fab 刻蚀完整跑通两道门 + Abort→Unload→PostConditioning 清理释放；存工资 6 个独立区 `needsPostConditioning = false` 零清理仪式直通释放，SFTP/EAMS 超时不知是否已发则走 `Dangerous -> Held` 查证。

### 6.1 容量协议、`Capacity`、`GroupingPolicy` 与 Gate-1/Gate-2 完整时序
- **REQ-6.1（角色护栏与 `Capacity` 值对象）**：
  - **护栏铁律**：**`EquipmentManager` 是 Monarch 自创角色（承担区级容量准入扣额与排队），真实 Fab MES 并无对应实体；任何设计与实现严禁借“Fab 规范”名义随意为 `EquipmentManager` 增减职责。**
  - `Capacity` 是不可变值对象（件数、字节、单批上限、并发窗口 + 正数构造校验）；实时占用/预留/可用账归 `EquipmentManager` 持久化账本 `AreaCapacityLedger`（未来若需版本审批周期另设 `CapacityPolicy` 实体）。
- **REQ-6.2（注册—原子扣额入队—反向回拉—失败三路—物理释放完整协议）**：
  1. **没确定发货不注册、不占坑、无工单级长期 session**（§3.4 单步/断点命中时在建批前即由 Lot 挂 `Held(reason=breakpoint)` 截停，既不创建 `ProcessBatch` 也不调用 `register`，设备区完全无感知且占 `0` 容量）；
  2. **Gate-1 等候区预检（在原子扣额入队之前！）**：`ProcessBatch` 向 `EquipmentManager`（**submit 给 Manager，绝不给 Area**）发起注册，报确定件数、身份、`BatchManifest`/`SliceRef` 与目标区；Manager 先运行可选 `PreAdmissionValidator[In]`（如 Fab 校验 `product × step × equipment` 批准配方引用、银行校验模板引用），**预检失败当场拒绝注册，零扣额、零入队、无需 `unregister`**；
  3. **准入 + 扣额 + 入队，一步原子**：容量够则原子扣额并入区等待队列；不够带码 `AREA_CAPACITY_EXCEEDED` / `AREA_BYTE_CAPACITY_EXCEEDED` 拒绝（首跳拒绝同时直接背压 Feeder 停扫不推游标）；
  4. **设备区反向回拉确定数量**：注册成功后由设备区按定死数量回拉，区内按 `EquipmentAreaBatch` 容量切锅（1:N）或跨 Lot 攒锅（N:1），绝不改 `lotId`；**`delegate` 读法 B**（Client 永不直接持有 `delegate`，编译/装配期隔离）；
  5. **Gate-2 `Prepare` 失败三路容量账纪律**：
     - **`Retryable`（设备忙/本地状态不对）**：`ProcessBatch` 留在区队列，**保留已扣额度**（不重扣、不泄漏），由区 `delegate` 改派同区另一台设备（受可配最大区内改派次数上限防活锁）；改派耗尽则转下路；
     - **`Harmless`（配置/参数/checksum 错）或区内改派耗尽**：**释放 Manager 已扣容量额度并 `unregister`**，`ProcessBatch` 退回 Lot 走本步回边（修配置重试或失败边，**不增 `visitCount`、严禁走 `rework`**）；
     - **`Dangerous`（确认超时、结果未知）**：先停住进 `Held` 查证，**暂不释放容量与设备槽位**，待对账核实设备确未开工后才释放容量并允许重试；
  6. **按物理出站 + 清理释放容量**：`EquipmentManager` 保持纯粹的确定数量扣额/释放算术——直到收到 `EquipmentHost` 发来的 `PostConditioningCompleted`（或 `MaterialDeparted(needsPostConditioning = false)` 的直通完成信号）才记账释放容量并 `unregister`。

```mermaid
sequenceDiagram
  autonumber
  participant WO as WorkOrder (CONWIP 守恒总账)
  participant Feeder as 被动游标 Feeder
  participant Lot as Lot (S2 单根 / 持钥匙 / Multi-Hold)
  participant PB as ProcessBatch (Manager 客户)
  participant Mgr as EquipmentManager (Gate-1 / 原子扣额 / 预检)
  participant Area as EquipmentArea + delegate
  participant Host as EquipmentHost (10 状态 + 4 物理占用段)
  participant Beh as EquipmentBehavior (业务钩子)

  WO->>WO: 派生检查 CONWIP: activeWipItems(inFlight + uncertainHeld) + nextSliceUpperBound <= maxInFlightItems
  WO->>Feeder: 按游标拉下一片 (不绑任务状态)
  Feeder-->>Lot: 建 Lot (仅在首跳准入后推游标)
  Lot->>PB: 建确定数量 ProcessBatch (BatchInputShape + SliceRef)

  Note over PB,Mgr: Gate-1 预检在扣额前执行；没确定发货不注册不占坑
  PB->>Mgr: register(pbId, lotId, areaId, exactQty, manifest/SliceRef)
  alt Gate-1 预检失败 或 容量不足
    Mgr-->>PB: 带码拒绝 (零扣额、零入队、无需 unregister；首跳直接背压 Feeder 停扫)
  else 准入通过
    Mgr->>Mgr: 原子一步：准入 + 扣额(exactQty) + 入等待队列
    Mgr-->>PB: 注册成功 (首跳推进 Feeder 游标)
    Mgr->>Area: 入队 (exactQty 已定死)
    Area->>PB: 反向回拉 exactQty (按 EquipmentAreaBatch 切锅/攒锅，不改 lotId)
    PB-->>Area: 交货 (名单走数据面 SliceRef)

    Note over Lot,Host: 命令两段 Lot -> Manager (预检) -> Host (终验)
    Area->>Host: 经 delegate 下发 Prepare(in, token)
    Host->>Beh: prepare(in) (Gate-2 适配/checksum + 建连接)
    alt Gate-2 prepare 失败
      Beh-->>Host: Left(RejectCode) (半成品连接已释放)
      Host-->>Area: 落 PrepareRejected，回 Idle (Lot 位置/visitCount 不变)
      Note over Mgr,Lot: Retryable: 区内改派保额 | Harmless/耗尽: 释放额度+unregister+本步回边(禁rework) | Dangerous: Held查证核实未开工再释额
    else Gate-2 prepare 成功
      Beh-->>Host: Future Right -> 落 Prepared -> Ready
      Area->>Host: Start(token)
      Host->>Beh: start(in, report)
      Beh-->>Host: Right(Option[ExternalTicketRef]) -> 落 Started(含票据) -> Running
      Beh->>Host: ProgressReport (监控流，原始 FDC 不进 journal)
      Beh->>Host: TerminalReport (物理结束/中止 -> ProcessingCompleted，货仍在锅，容量仍占)

      par 物理出站与容量释放 (记在 Host 4 占用段，不等待 FeedbackAck)
        Beh->>Host: MaterialDeparted(eabId, taskRunEpoch, needsPostConditioning) (设备/EAP 自主上报，幂等键 eabId+taskRunEpoch)
        Host->>Host: taskRunEpoch 失效
        alt needsPostConditioning == true (如 Fab purge/qual)
          Host->>Host: OccupancyPhase = PostConditioning (设备侧独立持清理占用)
          Beh->>Host: PostConditioningCompleted(eabId, taskRunEpoch)
          Host->>Host: OccupancyPhase = Available
        else needsPostConditioning == false (如银行步骤/无清理设备)
          Host->>Host: OccupancyPhase 一步直达 Available
        end
        Host->>Mgr: 释放容量(exactQty) -> Host 仅在 Idle && Available 可接下一批
        PB->>Mgr: unregister
      and 通信 Outbox 可靠投递 (类 TCP Ack，不阻塞设备)
        Host->>Lot: Feedback (独立 Outbox 存储转发，超时按同 feedbackId 幂等重发)
        Lot->>Lot: 判定点调 Classifier(直通步默认推进) -> 核守恒落账 -> RouteFactory 下一跳
        Lot-->>Host: FeedbackAck (清除 Outbox 重试)
      end
    end
  end
```

- **REQ-6.3（`GroupingPolicy` 两档与出处，零业务词命名）**：位于 `EquipmentManager` 入口（调度层不设 `RegroupBuffer`）；业务提供分组键 `GroupKey(value: String)` 与规则，核心校验不变量。两档策略出自 12-21/12-22 设计对齐与覆盖审计 §二.1（F-10），并与终裁 §22 一致：
  - `WithinWorkOrder`（默认，含 `FlushWorkOrderTail` 尾批冲刷防饿死）；
  - **`AcrossWorkOrdersByGroupKey`**（原称 `AcrossWorkOrdersByRecipe` 含业务词已更名；业务扩展可把配方族 ID 或通道模板键作为不透明 `GroupKey` 传入实现跨工单同组拼锅，**绝不改 `lotId`**）；
  - **跨工单改 `lotId` 合批永久禁止**（`CROSS_WORKORDER_LOT_MERGE_FORBIDDEN`）。

### 6.2 `EquipmentHost` 核心接口签名、状态机全表与四闭环

#### 核心契约签名（零业务词、`monarch-core` 纯值/SPI）
```scala
final case class ProcessBatch[In <: BatchInputShape[_], Out](
    processBatchId: ProcessBatchId, workOrderId: WorkOrderId,
    originalLotId: OriginalLotId, lotId: LotId, targetAreaId: AreaId, input: In)

trait ProcessBatchService[-In, +Out] {
  def execute(input: In, token: FencingToken): Future[Either[RejectCode, Vector[Outcome[Out]]]]
}

trait EquipmentBehavior[In, RawFeedback] {
  type Report = EquipmentReport[RawFeedback] => Future[Either[RejectCode, Unit]]
  def capabilities: Set[LifecycleCommandKind]
  def prepare(in: In): Future[Either[RejectCode, Unit]]                           // Gate-2 校验 + 建连接（半途失败须释放）
  def start(in: In, report: Report): Future[Either[RejectCode, Option[ExternalTicketRef]]] // 真开工 + 外部票据落账
  def pause(): Future[Either[RejectCode, Unit]]                                   // 真停稳才完成
  def resume(): Future[Either[RejectCode, Unit]]                                  // 不改参数，真续跑才完成
  def gracefulStop(): Future[Either[RejectCode, Unit]]                            // 真做完本锅停稳才完成
  def abort(): Future[Either[RejectCode, Unit]]                                   // 真停下才完成，outcome 不确定
  def onPassivate(): Future[Either[RejectCode, Unit]]                             // 仅 Idle/Available 钝化释连接
  def onRecoveryCompleted(ctx: RecoveryContext[In]): Future[Either[RejectCode, Unit]] // 必须覆写，凭票据核查
}

sealed trait HostCommandReply
object HostCommandReply {
  final case class TransitionCompleted(state: EquipmentState)        extends HostCommandReply
  final case class AlreadyApplied(state: EquipmentState)             extends HostCommandReply
  final case class Rejected(code: RejectCode, state: EquipmentState) extends HostCommandReply
}
```

#### 双正交状态机全表（10 个执行状态 `EquipmentState` × 4 个物理占用分段 `OccupancyPhase` + 独立 Outbox）

> **严格命名隔离（防混写）**：`EquipmentState` 只表达**单锅任务的执行控制生命周期**，`OccupancyPhase` 只表达**物理槽位与容量占用生命周期**，两套状态绝不共用状态名。**硬前置条件**：`Prepare(in, token)` 与 `onPassivate()` 仅当 **`executionState == Idle && occupancyPhase == Available`** 同时成立时才合法；若 `executionState == Idle` 但 `occupancyPhase` 仍处于 `StoppedAwaitingUnload` 或 `PostConditioning`，新 `Prepare` 一律带码拒绝 **`HOST_OCCUPANCY_NOT_AVAILABLE:<phase>`**。

| 执行状态 (`EquipmentState`) | 类别 | 合法命令 / 事件 | 转移后 `EquipmentState` | 联动 `OccupancyPhase` 与约束说明 |
| :--- | :--- | :--- | :--- | :--- |
| **`Idle`** | 稳态 | `Prepare(in, token)`（仅当 `Available`） / 钝化（仅当 `Available`） | `Preparing` / 钝化 | `Available -> Occupied`；`Start/Pause/Resume/GracefulStop` 拒 `INVALID_STATE`；非 `Available` 收到 `Prepare` 拒 `HOST_OCCUPANCY_NOT_AVAILABLE` |
| **`Preparing`** | 中间态 | `Abort(token)`（抢占） / `prepare` 成功 / `prepare` 失败 | `Aborting` / `Ready` / `Idle` | 除 `Abort` 外新命令带码拒；失败落 `PrepareRejected`，`Occupied` 依三路释放回 `Available` 或保留查证 |
| **`Ready`** | 稳态 | `Start(token)` / `Abort(token)` | `Starting` / `Aborting` | 维持 `Occupied`；已冻结 `in` 与连接；不可钝化 |
| **`Starting`** | 中间态 | `Abort(token)`（抢占） / `start` 成功 / `start` 失败 | `Aborting` / `Running` / `Idle`（进查证） | 成功随 `Started` 落账 `Option[ExternalTicketRef]`；失败/超时维持 `Occupied` 进查证核实未开工再释 |
| **`Running`** | 稳态 | `Pause` / `GracefulStop` / `Abort` / `ProgressReport` / `TerminalReport` | `Pausing` / `Stopping` / `Aborting` / `Running` / **`Idle`** | `ProgressReport` 留 `Running`、原始 FDC 不进 journal；`TerminalReport` 落 `ProcessingCompleted`、执行态回 `Idle`、**`OccupancyPhase` 转 `StoppedAwaitingUnload`** 并入 Outbox |
| **`Pausing`** | 中间态 | `Abort(token)`（抢占） / `pause` 真停稳 / 失败超时 | `Aborting` / `Paused` / `Running`或查证 | 抢占时永不落 `Paused`，被抢占 Future 迟到只作查证材料；维持 `Occupied` |
| **`Paused`** | 稳态 | `Resume(token)` / `GracefulStop(token)` / `Abort(token)` | `Resuming` / `Stopping` / `Aborting` | `Resume` 不改参数；维持 `Occupied`；不可钝化 |
| **`Resuming`** | 中间态 | `Abort(token)`（抢占） / `resume` 真续跑 / 失败超时 | `Aborting` / `Running` / `Paused`或查证 | 抢占逻辑同 `Pausing`；维持 `Occupied` |
| **`Stopping`** | 中间态 | `Abort(token)`（抢占） / `gracefulStop` 做完停稳 | `Aborting` / **`Idle`** | 落 `ProcessingCompleted`、执行态回 `Idle`、**`OccupancyPhase` 转 `StoppedAwaitingUnload`**（命令完成 ≠ 释放容量，货仍在锅里） |
| **`Aborting`** | 中间态 | `Abort(token)`（幂等 `AlreadyApplied`） / `abort` 真停下 | `Aborting` / **`Idle`** | 重复 `Abort` 幂等不重调钩子不报错；停稳落 `ProcessingCompleted`（outcome 恒不确定）、执行态回 `Idle`、**`OccupancyPhase` 转 `StoppedAwaitingUnload`** |

- **物理占用四分段（`OccupancyPhase`，记在 `EquipmentHost` journal，与 `FeedbackAck` 彻底解耦）**：
  1. `Available`：槽位空闲，可接新 `Prepare` 与 `Idle` 钝化；
  2. `Occupied`：从 `PrepareRequested` 起至 `ProcessingCompleted` 止；
  3. `StoppedAwaitingUnload`：`ProcessingCompleted` 后（正常完工、`GracefulStop` 或 `Abort` 停稳），货仍在锅里、容量继续占用、拒绝新 `Prepare`；
  4. `PostConditioning`：收到设备/EAP 侧（经 `EquipmentBehavior`）自主上报的 **`MaterialDeparted(equipmentAreaBatchId, taskRunEpoch, needsPostConditioning = true)`** 后进入，**`taskRunEpoch` 在此时刻失效**，清理占用由设备侧独立持有，直至收到 **`PostConditioningCompleted(equipmentAreaBatchId, taskRunEpoch)`** 后转回 `Available` 并通知 `EquipmentManager` 释放容量；若 `needsPostConditioning = false`（银行步骤/无需物理清理设备），`MaterialDeparted` 一步直达 `Available` 并通知 Manager 释放容量。
  - **权威来源与幂等键**：`MaterialDeparted` 与 `PostConditioningCompleted` 均由**物理设备/EAP 适配层（经 `EquipmentBehavior` 上报给 `EquipmentHost`）**作为唯一权威来源（`EquipmentArea` 不得代为伪造物理出站）；两者均以 **`(equipmentAreaBatchId, taskRunEpoch)`** 作为幂等键——重复上报幂等回 `AlreadyApplied`，过期 `taskRunEpoch` 拒 `STALE_TASK_RUN_EPOCH`。
- **`FeedbackAck` 独立 Outbox 通道**：`ProcessingCompleted` 落账后将结果放入独立 Outbox 异步存储转发给 Lot，超时按同 `feedbackId` 幂等重发直到收齐 `FeedbackAck`，**绝不阻塞设备回 `Available` 或接下一单**；等待 Ack 期间普通 `Abort` 无物理对象，异常强放走控制面。
- **双纪元分离（微调 B + 终裁 §20.2）**：`taskRunEpoch`（从 `PrepareRequested` 建立、跨同任务 `Pause/Resume` 不变、至 **`MaterialDeparted`** 失效，绑定 `Report` 句柄）与 `transitionEpoch`（单次异步钩子抢占纪元，每次转移递增，专供 `Abort` 抢占未完成转移）严格分离。
- **连接复用、钝化三处置与恢复查证**：连接在 `prepare` 建（匹配复用、换通道先关旧建新、半途失败释放后返 `Left`），`start` 直用，仅 `Idle` & `Available` 钝化调 `onPassivate` 释连接（`Retryable`/超时退避重试耗尽落账仍钝化、`Harmless` 落账钝化、`DangerousKeepAlive` 保活告警不钝化）；唤醒/崩溃统一走 `onRecoveryCompleted(RecoveryContext(state, frozenInput, externalTicketRef))`，`Idle` 唤醒不预建连接，非 `Idle` 必查证票据，查证不了进不确定/查证环。
- **`SliceRef` 与防碰撞摘要**：大批分流 Lot 根仅核计数/金额守恒与不可变 `SliceRef`，名单走数据面按引用交接并钉住至下一跳终局确认，缺分片返 `Retryable` 严禁退回读投影；`SliceDigest` 采用**无歧义长度前缀二进制编码**，堵死分隔符拼接碰撞。

---

## 7. 双门面与注册/DI 工单装配（同一底层引擎）

### 7.1 两套门面定位、保留意见与业务扩展例外
- **`ConstrainedFlowFacade`（时空物理约束门面 — Fab 等）**：显式要求声明 `SpatioTemporalConstraints`（容量、Q-time、Dwell-time）、产线 CONWIP 配置、可选 Gate-1 预检、完整生命周期能力与 `needsPostConditioning` 物理清理语义，绝不用默认值冒充物理约束。
- **`PipelineFlowFacade`（纯数据流门面 — 银行跑批等）**：屏蔽物理位置、Q-time、Dwell-time、Pause/Resume 与配方概念；显式暴露**工单在途 CONWIP（笔数/字节）**与各区**内存并发窗口 + 外部系统单批上限**配置，默认 `needsPostConditioning = false` 直通释放，支持可选 `PreSliceToAreaBatch` 策略在门面层呈现 `1:1 ProcessBatch ↔ EquipmentAreaBatch`。
- **演进保留纪律**：门面形状在 Wave 1.5 完成真装配原型，Wave 3 双场景 E2E 后复审允许调整瘦身（防过早抽象固化，变动计入扩展面报告）。
- **注册/DI 装配与配方仓库例外（§8）**：业务将 `Feeder`、CONWIP 配置、切分/命名策略、路线与 `Classifier`、各区显式配置、`EquipmentBehavior`、`PayloadCodec` 与 `TokenProofVerifier` 注册进门面，框架装配出可直接激活的 `AssembledWorkOrder`。**显式例外**：Fab `RecipeRepository` / `RecipeSpec` 属业务特有依赖，由业务在构造 `EquipmentBehavior`（及 Gate-1 预检器）时直接注入，Monarch 核心不持有、不认识、不下发整表。

### 7.2 禁止假成功、参数化配置与三大验收铁律（§5 / §6 / §7）
- **禁止假成功**：移除 `PipelineStepBehavior` 中 `gracefulStop`、`abort`、`onRecoveryCompleted` 的 `Right(())` 默认实现；**`onRecoveryCompleted` 必须保持抽象**（不覆写编译失败），不支持的动作仅经 `capabilities` 由宿主带码 `CAPABILITY_NOT_SUPPORTED` 拒绝；
- **参数化配置**：移除写死的 `1000 / 65536` 区域容量默认值（`65536` 仅作 `PayloadCodec` 单信封默认上限），CONWIP 与各区容量一律经配置 API 传入并在装配期执行防死锁/防饿死硬校验；
- **双门面三大验收铁律**：
  1. **正例主干道真跑通**：银行（6 个独立 `EquipmentArea`）与 Fab（刻蚀含两道门、交接班、Abort→Unload→PostConditioning）均仅经门面装配产出可激活工单并跑通全程，严禁绕门面拼内部件；
  2. **收进去的不许丢**：调严约束/CONWIP 必须真拦截，替换 `behavior` 输出必须真变化；改了没反应即判丢弃失败；
  3. **负例装配期 fail-closed**：缺 `behavior`、缺 `codec`、约束冲突、CONWIP 死锁/饿死、不可逆步配 `rework`、测试替身误入生产，装配当场返回 `Left(RejectCode)`。

---

## 8. SPI 约束（P1–P6）与工程验收门禁

### 8.1 P1–P6 详细契约（带条件全量锁定）
- **P1 签验 SPI**：见 §5.3（JDK 11 ECDSA P-256 / JDK 15+ Ed25519、私钥不进 journal、`validUntil >= maxTokenTtl`、KMS/HSM 可插拔、`ProductionWiringGuard` 防测试件误装）。
- **P2 `SliceStore` SPI**：存储无关；`confirmNextHopTerminal(sliceId, consumerHopId)` 幂等不误清其他下游钉；`tryGarbageCollect` 与并发 `resolve` 原子互斥；已回收 `resolve` 返 `Retryable(SLICE_NOT_AVAILABLE)` 绝不退投影；测试用 `InMemorySliceStore` 标 `TestOnlySliceStore`。
- **P3 工单纯命令入口**：`WorkOrderEntity` 仅暴露纯 Akka Typed 幂等命令，HTTP/Timer 在库外调用。
- **P4 `PayloadCodec[A]` SPI**：显式 `EncodedPayload(codecTypeId, schemaVersion, bytes)` 信封进 journal/snapshot，零 Java 序列化、零 Jackson 反射；编码失败拒开工；解码失败或 `codecTypeId` 不匹配 fail-closed 停查证（`PAYLOAD_MANIFEST_MISMATCH`）；版本公式 **`minReadableSchemaVersion <= payload.schemaVersion <= currentSchemaVersion`**（越界拒 `PAYLOAD_SCHEMA_UNSUPPORTED`）；单信封字节上限进配置（默认 `65536`，超限拒 `PAYLOAD_TOO_LARGE`，堵死名单塞 `In` 绕 `SliceRef`）。
- **P5 微调 C 三级分层屏障**：`ControlPlane` 落 `RotationInitiated` → 发带 `GEN|v1` 证明的 `UpdateAuthoritativeGeneration` → `EquipmentManager` 验签先落区账本（缓存原证明）再扇出活跃宿主快照、收齐回 `AreaGenerationUpdateAck` → `ControlPlane` 收齐落 `RotationCommitted` 解锁 `IssueToken`。
  - **已定条件**：① 扇出取 **`EquipmentManager` 收到 `UpdateAuthoritativeGeneration` 命令并落区账本时刻**的活跃宿主快照（防控制面落 `RotationInitiated` 到 Manager 收令间隙内新活跃的宿主漏扇出）；扇出中钝化宿主由 Manager 账本兜底唤醒同步，快照之后新创建/唤醒的宿主从 Manager 账本+缓存证明初始化；② 实时换锁拒过期证明（`TOKEN_EXPIRED`），旧证明重放靠单调性挡；③ 账本与宿主分叉以带合法 `GEN|v1` 签名的最大代际为准；④ **仅余 `U-3`（某区 Ack 永不到时的超时时长与人工解锁细则）留待 Wave 2a2 前拍定**。
- **P6 真单轨退场**：Wave 2 逐 PR 搬一件删一件，Wave 2c 同 PR 删除旧 `PersistentMonarch`、`operation/*`、`delivery/*` 与 `monarch-core` 旧 8 文件，附剔除构建产物/副本后的活跃消费者清单，升 `0.4.0` 明破 MiMa，出口旧轨残留扫描 = 0。

### 8.2 硬验收门禁与回归探针基线（每 Wave 强制执行）
所有波次出口顺序执行 `Coder → Cleaner → Mutant → QA`（单 writer，不用并行多 writer），汇报必须附 **commit hash + 原始命令输出**（不接受自报）：
1. **编译与精确断言**：`sbt -batch test` 零警告全绿；**弱断言清零**（`grep -rn "isRight\|isLeft\|include(\|startWith"` = 0），全部断言使用完整值或精确 `RejectCode(disposition, businessCode)`；
2. **纯净度与零 `Any`**：`monarch-core/src/main/scala/net/imadz/monarch/{domain,facade}/` 中 Akka import = 0、业务词 = 0、`asInstanceOf` = 0；
3. **CRAP 门禁（`scripts/scala-crap-gate.mjs`）**：纯领域层 `CCN <= 8, CRAP <= 10, Stmt >= 95%, Branch >= 90%`；运行时层 `CCN <= 10, CRAP <= 15, Stmt >= 90%, Branch >= 85%`；同时汇报本波次范围与全仓两份覆盖率；
4. **变异门禁（`scripts/scala-mutation-gate.mjs`）**：`--max-compile-errors 0`，覆盖目标包**全部生产文件**（0 可变算子显式列 `N/A`），**五数分报**（`candidates / valid / compileErrors / killed / survived`），`valid == 0 && candidates > 0` 判 FAIL；击杀率纯领域 `>= 95%`、运行时 `>= 85%`；任意等价存活体附逐行证明；
5. **可复现扩展面脚本（`scripts/extension-surface-report.mjs`）**：Bank 与 Fab 分开报钩子数、约束数、专属 LOC 与共享 LOC；
6. **回归探针基线（62 条 + 增量）**：
   - 保留原 62 条探针逐条映射防丢条，新增容量协议 8 条负例、CONWIP 防死锁/防饿死负例、Multi-Hold 负例、`GEN|v1` vs `TOK|v1` 隔离负例、Gate-1/Gate-2 失败三路负例，以及**单步/断点派发闸门探针**（命中零建批零容量占用、Multi-Hold/`awaitingToken` 正交不越权放行、人工改判 `ApplyDisposition` 作废旧暂存且守恒、禁生产全局单步类型/校验负例）；
   - **Wave 2a1 强制翻新 5 条旧探针**：因容量释放与 `FeedbackAck` 解耦，旧用例 `P1.host.awaitingAckHoldsCapacity`、`P3.handover.awaitingAckBeforeRelease`、`N09a`、`N09d`、`N11f` 必须翻新为验证三时刻 + `MaterialDeparted(needsPostConditioning)` 与独立 Outbox `FeedbackAck` 不阻塞下一批；
   - **验收边界声明**：库内自种双场景 E2E 不替代 Phase 2 `appssv-v2` 真实生产入口验收。

---

## 9. 未决清账（`U-1 .. U-8` 全量去向）、契约先行项与真实留空边界

### 9.1 历史未决清单全量去向表

| 编号 / 项目 | 最终去向 | 现行结论 / 落地时点 |
| :--- | :--- | :--- |
| **`U-1`（1194 容量口径）** | **已关闭（退役）** | 永久退役（§2.3）；容量一律配置传入 |
| **`U-2`（`activationKey` 保留期）** | **已关闭（定案）** | 热保留至终态 + 宽限期，期满转轻量墓碑（§3.1） |
| **`U-3`（P5 屏障超时与人工解锁）** | **待拍（Wave 2a2 前）** | 不阻塞 Wave 1.5 / 1.6 / 2a1；Wave 2a2 启动前随部分扇出并存细则一并拍定 |
| **`U-4`（银行七步链 & 动态路线）** | **已关闭（定案）** | 银行 6 步拆 6 区（§2.3）；静/动态路线共用 `RouteFactory` SPI（REQ-4.4） |
| **`U-5`（`Capacity` & `EA-13/14/15`）** | **已关闭（定案）** | `Capacity` 为值对象（§6.1）；`EA-13` 归业务 `prepare`/Gate-1；`EA-14/15` 经配置 API 传入 |
| **`U-6`（Feeder 背压方案）** | **已关闭（简化定案）** | **废除独立 Credit 协议**，改为「首跳容量动态拉 + 工单 CONWIP 上限」（§3.2），运行时接线排 Wave 2b2 |
| **`U-7` / `U-8`** | **已关闭 / Phase 2** | Monarch 优先推进；旧 issue #8 三件套由本基线取代，下游接入归 Phase 2 |
| **`WorkOrder` 持久化 / `Merge vs Batching`** | **已关闭（定案）** | 内置 PersistentActor（§3.1）；`GroupingPolicy` 在 Manager、逻辑拆合在 `Lot` 不统一 |

### 9.2 契约先行与明确推迟项（防重议、防过度实现）
1. **`FutureHold` 与 `Containment`（先定契约，Phase 1 不全实现）vs 单步/断点（Wave 1.6 增量切片）**：
   - 在 `monarch-core` 定义 `FutureHoldRule`、`AsyncJudgmentEvent`（含 `FutureHold` / `Containment` 变体）及 journal 设备履历锚点；`FutureHold` 通用质量触发引擎与 `Containment` 跨 Lot 追回引擎待后续波次（与投影层配合）全量实现；
   - **单步/断点（§3.4，2026-12-23 后补）** 复用同一套 `activeHolds` + `JudgeAttribution` + `ReleaseHold` / `ApplyDisposition` 底座（严禁另起第二套 Hold 机制），定位为控制面按 Lot/节点范围下发的轻量化派发闸门；为不打断已初步实现的 Wave 1.5 在飞任务，其纯领域实现排入 **Wave 1.6** 独立切片，运行时接线并入 **Wave 2a2 / 2b1** 一并验收。
2. **ReadSide 投影层与监控四模块（Barry §15 / §19 明确推迟）**：监控暂用探针回放；重启时沿用既定形状：① 单源 `journal → 投影 fold → observable 流 → UI`（零界面自维护状态）；② 全局序号 + 聚合版本，断线从 `lastSeenSeq` 补拉或退回 `snapshot + 增量`；③ 投影层校验守恒、`区占用 == 设备内 + 队列`、`PB 行和 == 设备总数`、代际单调，违例标红停在该序号；④ 三栏共享单投影跨栏高亮；⑤ FDC 走独立采样通道；⑥ 核心监控只露 `itemId` + 计数 + 摘要，业务字段归扩展面。
3. **分层嵌套编排（REQ-1.3）与 Embedding Contract**：排至单层双场景跑通后单列提案。

### 9.3 调研诚实留空边界（严禁拍脑袋写死默认值）
1. **同步判定点超时时长**与 **`Prepare` 可重试退避/上限数值**：调研未查到公开 fab 标准数值，一律作为可配参数传入。
2. **控制面操作员权限分级、代际初值（建议 `1L`）、P5 超时与部分扇出失败并存规则（`U-3`）**：Wave 2a2 启动前专拍。
3. **银行生产容量配置（`5000 / 200 / 200 / 20`）**：属 Gemini relayed 口径，Phase 2 接入 `appssv-v2` 前亲核生产 `application.conf` 后经配置 API 传入。
4. **多设备动态调度**：明定后做，现阶段区批容量固定配置传入。
