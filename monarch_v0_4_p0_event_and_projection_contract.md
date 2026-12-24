# Monarch 0.4.0 P0 契约：版本化事件名注册表、5 项履历锚点与监控投影 DTO 对齐

> **文档状态**：Wave 2a1 (`W2a1-T3`) P0 契约评审单一真源文档（**只定义与评审契约，不包含投影 fold 或监控前端实现代码**）。
> **效力范围**：供 Wave 2a2（`EquipmentManager` + `ControlPlaneActor`）、Wave 2b1（`WorkOrderEntity` + `LotEntity` + `Feeder` + `monarch-control-plane`）与 Wave 2b2（`monarch-readside` 投影后端 + 监控/管控同页前端）共同遵循，严禁在其他目录复制副本。
> **上游依据**：[monarch_v0_4_baseline_spec.md](monarch_v0_4_baseline_spec.md)（封版基线）与 [monarch_v0_4_rewrite_execution_plan.md](monarch_v0_4_rewrite_execution_plan.md) §4.0–§4.4。

---

## 1. 契约总则与读侧 Fail-Closed 铁律

1. **命名规范**：所有持久化事件在投影信封（`ProjectionEnvelope`）中采用强版本化名称 **`<AggregatePrefix>.<EventName>.v<N>`**（例如 `host.MaterialDepartedRecorded.v1`、`lot.LotSplit.v1`）。
2. **字段只增不删、编号永不复用**：同一主版本（`.v1`）仅允许追加可选字段；语义或必填字段破坏性变更必须升版本（`.v2`）并同步登记本表。
3. **读侧 Fail-Closed 停机报警铁律**：
   - `monarch-readside` 遇到**未登记的 `eventType`（`UNKNOWN_EVENT_TYPE`）**、**同聚合 `sequenceNr` 跳号或全局 `globalSeq` 断号（`SEQUENCE_GAP`）**、或**任意业务不变量 `I-1..I-10` 破坏**时，**严禁静默跳过或猜值补齐**，必须立即将故障写入 `InvariantViolationView`、停在该序号标红、暂停该分片投影消费并拉响告警。
4. **单源链与通道硬隔离（Barry 裁决 2 & 4）**：
   - 写路径与读路径唯一真源链：`EventSourcedBehavior journal → ProjectionEnvelope → 纯函数 fold（四读表 + 两横切表 + 拆合边表）→ 不变量 I-1..I-10 校验 → 只读 REST 快照 + SSE 增量流`。
   - 监控只读 API 路由层**零写方法**、仅认只读令牌；管控 API 仅归 `monarch-control-plane`、仅认管控令牌；任何私钥与完整令牌字符串**永不进入 journal、信封、读表或日志**。
5. **时间线三泳道唯一口径（对齐实施计划 §4.4 W2b2-T3）**：
   - 全栈时间线 `TimelineView.lane` 统一采用**唯一三泳道枚举**：
     - **`PHYSICAL`**：物理/设备区容量扣额、排队装载、设备执行三时刻与履历出站事件；
     - **`JUDGMENT`**：工单激活/游标推进、Lot 建批/反馈结算、判定分类、拆合返工与业务 Hold 事件；
     - **`CONTROL`**：控制面四层代际换锁屏障（含 `U-3`）、令牌签发审计、断点策略下发/撤销、单步放行/改判、强制中止与人工查证解冻等管控审计事件。
6. **零业务词红线**：所有事件名、锚点字段与 DTO 字段保持 100% 领域无关；业务侧扩展属性仅以不透明引用/摘要挂接。

---

## 2. 五类聚合版本化事件名注册表（一行一事件，共 63 条，含拆合边与 U-3 事件）

| 序号 | 所属聚合 (`aggregateType`) | 版本化事件名 (`eventType`) | `schemaVersion` | 落盘波次 | 对应核心状态变化与读表影响 | 时间线泳道 (`lane`) |
| :-: | :--- | :--- | :-: | :-: | :--- | :-: |
| 1 | `WorkOrder` | `wo.WorkOrderActivated.v1` | 1 | 2b1 | 首次触发建单，冻结 `activationKey`/`paramFingerprint`/`conwipLimit`，写 `WorkOrderView` | `JUDGMENT` |
| 2 | `WorkOrder` | `wo.WorkOrderPhaseChanged.v1` | 1 | 2b1 | `Active / Held / Terminal(receiptRef)` 阶段切换，更新 `WorkOrderView` | `JUDGMENT` |
| 3 | `WorkOrder` | `wo.WorkOrderTombstoned.v1` | 1 | 2b1 | 终态宽限期满压墓碑，防止重复激活，更新 `WorkOrderView` | `JUDGMENT` |
| 4 | `WorkOrder` | `wo.FeederCursorAdvanced.v1` | 1 | 2b1 | 被动游标扫描推进（含 `Dispatched` / `BusinessRejected` 计账与 `feederBlockedBy` 状态），更新 `WorkOrderView` | `JUDGMENT` |
| 5 | `WorkOrder` | `wo.WorkOrderConwipUpdated.v1` | 1 | 2b1 | 在途/待查证/断点暂存计账变更，刷新 `activeWip = inFlight + uncertainHeld + pendingBreakpoint` 与 `feederBlockedBy` | `JUDGMENT` |
| 6 | `Lot` | `lot.LotInitialized.v1` | 1 | 2b1 | `originalLotId` 单聚合根初始化（总额/总件数/入口节点/根执行令牌），写 `LotView` + 根 `BranchView` | `JUDGMENT` |
| 7 | `Lot` | `lot.ProcessBatchDispatched.v1` | 1 | 2b1 | 建 `ProcessBatch`（仅 `itemCount > 0`），计入 `inFlightBatches`，更新 `LotView` 与 `WorkOrderView` | `JUDGMENT` |
| 8 | `Lot` | `lot.FeedbackSettled.v1` | 1 | 2b1 | 按 `feedbackId` 幂等结算 `completed / failed / uncertain` 增量，更新 `HistorySummary`（与时间线同源时刻），发 `FeedbackAck` | `JUDGMENT` |
| 9 | `Lot` | `lot.LotHeld.v1` | 1 | 2b1 | 向 `activeHolds` 增加一条带 `JudgeAttribution` 的 Hold（业务 Hold 落 `JUDGMENT`，断点/人工 Hold 落 `CONTROL`），更新 `LotView` | `JUDGMENT` |
| 10 | `Lot` | `lot.LotHoldReleased.v1` | 1 | 2b1 | 从 `activeHolds` 移除指定 `holdId`（断点放行仅清断点 Hold），若仍受其他 Hold 或 `awaitingToken` 阻断则保持不可运行 | `CONTROL` |
| 11 | `Lot` | `lot.BreakpointDispatchParked.v1` | 1 | 2b1 | 派发闸门命中策略，写 `pendingBreakpointDispatches`（零建批、零区占用、保 CONWIP），写待放行队列（15/60 计时起点） | `CONTROL` |
| 12 | `Lot` | `lot.BreakpointDispatchReleased.v1` | 1 | 2b1 | 正交条件全部解除后释放 `pendingBreakpointDispatches` 进入建批，更新 `LotView` | `CONTROL` |
| 13 | `Lot` | `lot.BreakpointDispositionApplied.v1` | 1 | 2b1 | 人工 `ApplyDisposition` 改判下一跳或终态（**不虚增 `HistorySummary`**；若 `!isRunnable` 则改判非断点下一跳暂留 pending） | `CONTROL` |
| 14 | `Lot` | `lot.LotTokenAwaitingMarked.v1` | 1 | 2b1 | 置 `awaitingToken = true`（与 `activeHolds` 正交） | `CONTROL` |
| 15 | `Lot` | `lot.LotTokenUpdated.v1` | 1 | 2b1 | 验签采纳新代际 `FencingToken` 并清 `awaitingToken` | `CONTROL` |
| 16 | `Lot` | **`lot.LotSplit.v1`**（拆合边） | 1 | 2b1 | **拆分/分叉边（`Split` / `Fork`）**：记录 `parentBranchId → childBranchIds`、`forkId`、各分支 `itemCount / amountMinor` 与 `countsTowardConservation` 标记，写 `SplitMergeEdge` + `BranchView` | `JUDGMENT` |
| 17 | `Lot` | **`lot.LotJoined.v1`**（拆合边） | 1 | 2b1 | **汇合边（`Join`）**：记录 `sourceBranchIds → targetBranchId`、合并后守恒件数/金额，更新 `SplitMergeEdge` + `BranchView` | `JUDGMENT` |
| 18 | `Lot` | **`lot.LotJoinWaitRecorded.v1`**（拆合边） | 1 | 2b1 | **汇合等待（`JoinWait`）**：部分分支已达汇合点、等待同组其余分支，标注 `waitingBranchIds` 与 `enteredWaitAtMillis`，更新 `SplitMergeEdge` + `BranchView` | `JUDGMENT` |
| 19 | `Lot` | **`lot.LotReworkLooped.v1`**（拆合边） | 1 | 2b1 | **返工环（`ReworkLoop`）**：可逆节点判定返工回到上游节点，记录 `fromNodeId → toNodeId`、`attemptNo` 与 `itemCount / amountMinor`，写 `SplitMergeEdge` | `JUDGMENT` |
| 20 | `EquipmentManager` | `area.AreaBatchRegistered.v1` | 1 | 2a2 | Gate-1 预检通过后原子扣额入队（`usedItems / usedBytes / queuedCount`），更新 `EquipmentAreaView` | `PHYSICAL` |
| 21 | `EquipmentManager` | `area.AreaBatchUnregistered.v1` | 1 | 2a2 | 未派发排队批次撤销退额，更新 `EquipmentAreaView` | `PHYSICAL` |
| 22 | `EquipmentManager` | **`area.AreaGroupingLoaded.v1`**（拆合边） | 1 | 2a2 | **装载凑锅边（`GroupingLoad`）**：按 `GroupingPolicy`（`WithinWorkOrder` / `AcrossWorkOrdersByGroupKey`）将多条 `ProcessBatchId` 装入同一 `equipmentAreaBatchId`（**不改任何 `lotId`**），写 `SplitMergeEdge` + `EquipmentAreaView` | `PHYSICAL` |
| 23 | `EquipmentManager` | `area.AreaBatchPulled.v1` | 1 | 2a2 | 空闲宿主反向回拉分配 `equipmentAreaBatchId`，入队转在途，更新 `EquipmentAreaView` | `PHYSICAL` |
| 24 | `EquipmentManager` | `area.AreaPrepareFailedAccounted.v1` | 1 | 2a2 | Gate-2 `PrepareRejected` 三路容量账（`RetrySameStep` / `ConfigFixRequired` 退额 / `HoldForVerification` 保持占用） | `PHYSICAL` |
| 25 | `EquipmentManager` | `area.AreaCapacityReleased.v1` | 1 | 2a2 | 收到宿主物理释容（`MaterialDeparted(false)`、`PostConditioningCompleted` 或查证 `ConfirmedNotStarted`）扣减在途占用并唤醒拉取，更新 `EquipmentAreaView` | `PHYSICAL` |
| 26 | `EquipmentManager` | `area.AreaGenerationSynced.v1` | 1 | 2a2 | 区账本验签落盘 `GEN\|v1` 代际更新（缓存原证明）并向活跃宿主快照扇出，更新 `ControlPlaneView` + `EquipmentAreaView` | `CONTROL` |
| 27 | `EquipmentHost` | `host.AuthoritativeGenerationUpdated.v1` | 1 | **2a1** | 宿主 `GEN\|v1` 通道单调更新 `AuthoritativeGenerations`，更新 `EquipmentAreaView` / `ControlPlaneView` | `CONTROL` |
| 28 | `EquipmentHost` | `host.PrepareRequested.v1` | 1 | **2a1** | `Idle && Available → Preparing + Occupied`，建 `taskRunEpoch`/`transitionEpoch`、捕获 `startGen`、**写入入站 4 项履历锚点** | `PHYSICAL` |
| 29 | `EquipmentHost` | `host.PrepareSucceeded.v1` | 1 | **2a1** | `Preparing → Ready` | `PHYSICAL` |
| 30 | `EquipmentHost` | `host.PrepareRejected.v1` | 1 | **2a1** | `Preparing → Idle`（`RetrySameStep`/`ConfigFixRequired` 释放 `Available`；`HoldForVerification` 维持 `Occupied` + `verificationRequired`） | `PHYSICAL` |
| 31 | `EquipmentHost` | `host.StartRequested.v1` | 1 | **2a1** | `Ready → Starting` | `PHYSICAL` |
| 32 | `EquipmentHost` | `host.Started.v1` | 1 | **2a1** | `Starting → Running`，持久化 `Option[ExternalTicketRef]` | `PHYSICAL` |
| 33 | `EquipmentHost` | `host.StartFailed.v1` | 1 | **2a1** | `Starting → Idle`，保持 `Occupied` + `verificationRequired` 并写独立 `UncertainFault` Outbox | `PHYSICAL` |
| 34 | `EquipmentHost` | `host.PauseRequested.v1` | 1 | **2a1** | `Running → Pausing`（同钥匙可逆，不升代际） | `CONTROL` |
| 35 | `EquipmentHost` | `host.Paused.v1` | 1 | **2a1** | `Pausing → Paused` | `PHYSICAL` |
| 36 | `EquipmentHost` | `host.PauseFailed.v1` | 1 | **2a1** | `Pausing → Running`（若 `DangerousKeepAlive` 则置 `verificationRequired` + `keepAliveAlert`，绝不污染 `heartbeatLost`） | `PHYSICAL` |
| 37 | `EquipmentHost` | `host.ResumeRequested.v1` | 1 | **2a1** | `Paused → Resuming` | `CONTROL` |
| 38 | `EquipmentHost` | `host.Resumed.v1` | 1 | **2a1** | `Resuming → Running` | `PHYSICAL` |
| 39 | `EquipmentHost` | `host.ResumeFailed.v1` | 1 | **2a1** | `Resuming → Paused`（若 `DangerousKeepAlive` 则置 `verificationRequired` + `keepAliveAlert`，绝不污染 `heartbeatLost`） | `PHYSICAL` |
| 40 | `EquipmentHost` | `host.GracefulStopRequested.v1` | 1 | **2a1** | `Running \| Paused → Stopping` | `CONTROL` |
| 41 | `EquipmentHost` | `host.GracefulStopFailed.v1` | 1 | **2a1** | `gracefulStop()` 未停稳失败：保持 `Stopping + Occupied`、推进 `transitionEpoch`、置 `verificationRequired`（`DangerousKeepAlive` 触发告警），绝不伪造 `StoppedAwaitingUnload` | `PHYSICAL` |
| 42 | `EquipmentHost` | `host.AbortRequested.v1` | 1 | **2a1** | 任意非 `Idle` 抢占进 `Aborting`（或崩溃恢复后重驱 `abort()`），递增 `transitionEpoch` | `CONTROL` |
| 43 | `EquipmentHost` | `host.AbortFailed.v1` | 1 | **2a1** | `abort()` 未停稳失败：保持 `Aborting + Occupied`、推进 `transitionEpoch`、置 `verificationRequired`（`DangerousKeepAlive` 触发告警），绝不伪造 `StoppedAwaitingUnload` | `PHYSICAL` |
| 44 | `EquipmentHost` | `host.TransitionTimedOutRecorded.v1` | 1 | **2a1** | 中间态切换超时：持久化推进 `transitionEpoch` 使原超时 Future 彻底失效，置 `verificationRequired + keepAliveAlert` | `PHYSICAL` |
| 45 | `EquipmentHost` | `host.ProcessingCompletedRecorded.v1` | 1 | **2a1** | **时刻 1**：执行态回 `Idle`，占用段转 `StoppedAwaitingUnload`，写独立 `FeedbackOutbox` | `PHYSICAL` |
| 46 | `EquipmentHost` | `host.HeartbeatLostRecorded.v1` | 1 | **2a1** | `Running` 超 `heartbeatTimeout` 进不确定查证，置 `heartbeatLost = true` 并保持 `Occupied` | `PHYSICAL` |
| 47 | `EquipmentHost` | `host.MaterialDepartedRecorded.v1` | 1 | **2a1** | **时刻 2**：**闭合第 5 项履历锚点 `departedAtMillis`（必满足 `>= enteredAtMillis`）**、`taskRunEpoch` 失效；`false→Available` 释容，`true→PostConditioning` | `PHYSICAL` |
| 48 | `EquipmentHost` | `host.PostConditioningCompletedRecorded.v1` | 1 | **2a1** | **时刻 3**：`PostConditioning → Available` 释放容量 | `PHYSICAL` |
| 49 | `EquipmentHost` | `host.FeedbackAcked.v1` | 1 | **2a1** | 核验 `processBatchId` 一致后清理独立 Outbox 对应 `feedbackId`，**严禁变更 `OccupancyPhase`** | `JUDGMENT` |
| 50 | `EquipmentHost` | `host.PassivationRecorded.v1` | 1 | **2a1** | `Idle && Available` 钝化三处置（`Harmless` / `Retryable` / `DangerousKeepAlive`） | `PHYSICAL` |
| 51 | `EquipmentHost` | `host.VerificationResolved.v1` | 1 | **2a1** | 人工持令牌审计解冻查证态（`ConfirmedNotStarted → Idle + Available` 释容；`ConfirmedStoppedAwaitingUnload → Idle + StoppedAwaitingUnload` 待物理出站），必填 `operatorId + reason` | `CONTROL` |
| 52 | `ControlPlane` | `cp.RotationInitiated.v1` | 1 | 2a2 | P5 三级屏障开启（记录 `scope`、`targetGeneration`、`expectedAreas`、`maxIssuedExpiresAt`、`operatorId`、`reason`），写 `ControlPlaneView` | `CONTROL` |
| 53 | `ControlPlane` | `cp.AreaRotationAckRecorded.v1` | 1 | 2a2 | 记录单区换锁 Ack，推进屏障进度 | `CONTROL` |
| 54 | `ControlPlane` | `cp.RotationStuckMarked.v1` | 1 | 2a2 | `U-3` 屏障超 `30s`（可配）标 `Stuck`、点名卡点区并对同一 `targetGeneration` 重签 `GEN\|v1` 幂等重试 | `CONTROL` |
| 55 | `ControlPlane` | `cp.RotationEscalated.v1` | 1 | 2a2 | `U-3` 屏障超 `5m`（可配）升 `Escalated` 通知运维（**永不自动排除、永不自动提交**） | `CONTROL` |
| 56 | `ControlPlane` | `cp.RotationCommitted.v1` | 1 | 2a2 | 全区 Ack 收齐提交新代际、解锁 `IssueToken` | `CONTROL` |
| 57 | `ControlPlane` | `cp.RotationSuperseded.v1` | 1 | 2a2 | `U-3` 路 A 紧急安全事件：`ControlAdmin` 显式向上跳号覆盖卡死屏障（`jumpTo > targetGeneration`，零回退，必填 `operatorId + reason`） | `CONTROL` |
| 58 | `ControlPlane` | `cp.RotationBarrierUnlockedManually.v1` | 1 | 2a2 | `U-3` 路 B 危险排除提交（`ControlAdmin` 专属，过累计排除地板 + 围栏三选一含 `now > maxIssuedExpiresAt` 机检 + 强审计，写入 `excludedAreas`） | `CONTROL` |
| 59 | `ControlPlane` | `cp.ExcludedAreaRejoined.v1` | 1 | 2a2 | `U-3` 排除区重启/重连强制同步最新 `GEN\|v1` 并回 Ack 后解除 `EXCLUDED` 标记并恢复准入的审计事件 | `CONTROL` |
| 60 | `ControlPlane` | `cp.TokenIssuedAudit.v1` | 1 | 2a2 | 签发元数据审计（**仅存指纹、`keyId`、`scope`、代际与 `expiresAt`，更新 `maxIssuedExpiresAt`，严禁存完整令牌或私钥**） | `CONTROL` |
| 61 | `ControlPlane` | `cp.BreakpointPolicyUpserted.v1` | 1 | 2a2 | 下发/更新 `LotNodesScope` 断点规则（必填 `operatorId + reason`，禁全局单步） | `CONTROL` |
| 62 | `ControlPlane` | `cp.BreakpointPolicyRemoved.v1` | 1 | 2a2 | 撤销断点规则（必填 `operatorId + reason`） | `CONTROL` |
| 63 | `ControlPlane` | `cp.BreakpointWaitEscalated.v1` | 1 | 2b1 | 单步待放行达可配 `15m`（提醒）或 `60m`（升级）阈值记录告警（**永不自动放行**） | `CONTROL` |

---

## 3. 五项设备履历锚点字段表（Containment 契约位与时间线下钻）

宿主与下游事件强制携带的 5 项设备履历锚点定义如下（强类型值类映射自 `monarch-core` `EquipmentProvenanceAnchor`）：

| 锚点字段（Domain / Proto / JSON） | 强类型 | 权威写入源 | 写入时机与必填约束 | 消费用途 |
| :--- | :--- | :--- | :--- | :--- |
| `equipmentId` / `equipment_id` | `EquipmentId` | `EquipmentHost` | `host.PrepareRequested.v1`、`host.ProcessingCompletedRecorded.v1`、`host.HeartbeatLostRecorded.v1`、`host.MaterialDepartedRecorded.v1`、`host.PostConditioningCompletedRecorded.v1` **全部必填** | 单设备状态索引、Containment 污染源定位 |
| `areaId` / `area_id` | `AreaId` | `EquipmentHost` / `EquipmentManager` | 同上 **全部必填** | `EquipmentAreaView` 聚合归属、跨栏联动过滤 |
| `equipmentAreaBatchId` / `equipment_area_batch_id` | `EquipmentAreaBatchId` | `EquipmentManager` 分配 → `EquipmentHost` 落账 | 从 `area.AreaGroupingLoaded.v1` / `host.PrepareRequested.v1` 起至 `host.PostConditioningCompletedRecorded.v1` **全部必填**；与 `taskRunEpoch` 共同构成物理时刻幂等键 | `GroupingLoad` 拆合边关联、同锅所有 `ProcessBatchId` 反查 |
| `enteredAtMillis` / `entered_at_millis` | `Long` (UTC epoch ms) | `EquipmentHost` | `host.PrepareRequested.v1` 落账时刻原子冻结，**必填且 > 0**；快照 `HostProvenanceAnchorPO` 持久化 | Containment 时间窗口起点 `[windowStart, windowEnd]`、设备停留时长 |
| `departedAtMillis` / `departed_at_millis` | `Option[Long]` (UTC epoch ms) | `EquipmentHost`（受物理设备/EAP 上报触发） | `PrepareRequested` 时为 `None`；`host.MaterialDepartedRecorded.v1` 落账时刻原子闭合为 `Some(departedAtMillis)`，且宿主入口强制校验 **`departedAtMillis >= enteredAtMillis`**（违者 fail-closed 拒 `HOST_INVALID_PROVENANCE_TIMESTAMP`） | Containment 时间窗口终点、物理出站时间轴落点（与 `FeedbackAck` 彻底解耦） |

---

## 4. 投影信封与 7 张读表 DTO 字段形状对齐

### 4.1 统一投影信封（`ProjectionEnvelope`）
```scala
final case class ProjectionEnvelope(
    globalSeq: Long,                  // 单调递增全局投影序号（SSE 断线续传 lastSeenSeq 基准；断号触发 SEQUENCE_GAP fail-closed）
    persistenceId: String,            // 源聚合 PersistenceId
    sequenceNr: Long,                 // 源聚合内严格连续事件序号（1, 2, 3...；跳号触发 SEQUENCE_GAP fail-closed）
    correlationId: String,            // 跨聚合关联键（如 workOrderId / originalLotId / rotationId，支撑 /monitor/timeline 强制带参查询禁全表扫）
    aggregateType: String,            // "WorkOrder" | "Lot" | "EquipmentManager" | "EquipmentHost" | "ControlPlane"
    aggregateId: String,              // 聚合强类型 ID 字符串值
    eventType: String,                // 第 2 节注册表中的版本化事件名（未知即触发 UNKNOWN_EVENT_TYPE fail-closed 停机）
    schemaVersion: Int,               // 事件 schema 版本号
    occurredAtMillis: Long,           // 业务/宿主落账 UTC 毫秒（同时作为 HistorySummary 与 TimelineView 唯一同源时间戳）
    operatorId: Option[String],       // 管控事件必填，普通执行事件为 None
    reason: Option[String],           // 管控事件必填，普通执行事件为 None
    payloadJson: String               // 结构化脱敏载荷（严禁包含私钥或完整令牌原文）
)
```

### 4.2 四张核心读表 DTO

1. **`WorkOrderView`**（工单总览与守恒/CONWIP 读表）：
   - 标识与阶段：`workOrderId`, `activationKey`, `parentActivationKey`, `phase` (`Active | Held | Terminal | Tombstoned`), `terminalReceiptRef`, `updatedAtMillis`
   - 统一守恒计数（双维度 `items` + `amountMinor`）：`totalRegistered`, `scanned`, `unscanned`, `dispatched`, `businessRejected`, `completed`, `failed`, `uncertainHeld`, `inFlight`, **`pendingBreakpoint`**
   - CONWIP 指标：`conwipMaxInFlightItems`, `conwipMaxInFlightBytes`, **`conwipActiveWipItems`** (`= inFlightItems + uncertainHeldItems + pendingBreakpointItems`), `conwipActiveWipBytes`, `conwipUtilizationPct`
   - 游标与背压状态：`feederCursorSortKey`, `feederCursorEpoch`, **`feederBlockedBy`** (`"Conwip" | "FirstAreaFull" | "Starved" | "None"`), `lastGlobalSeq`

2. **`LotView`**（Lot 守恒、多重 Hold、单步待放行与节点摘要读表）：
   - 标识：`workOrderId`, `originalLotId`, `lotId`, `totalItems`, `totalAmountMinor`
   - 守恒计数（双维度）：`completed`, `failed`, `uncertain`, `inFlight`, **`pendingBreakpoint`**
   - 运行与阻断态：`isRunnable`, `awaitingToken`, `activeHolds: Vector[HoldSummary]`（含 `holdId`, `reasonCode`, `judgeId`, `ruleVersion`, `createdAtMillis`）, `activeNodes: Set[NodeId]`
   - 在途批次表：**`activeProcessBatches: Vector[ProcessBatchRow]`**（**核定必改 4：仅列 `itemCount > 0` 的活跃 `ProcessBatch`，含 `processBatchId`, `nodeId`, `areaId`, `itemCount`, `amountMinor`, `executionTokenId`**）
   - 单步待放行队列：`pendingBreakpoints: Vector[PendingBreakpointRow]`（含 `primaryHoldId`, `associatedHoldIds`, `ruleIds`, `sourceNode`, `targetNode`, `itemCount`, `amountMinor`, `countsTowardConservation`, `parkedAtMillis`, **`escalationState: Normal | Remind15m | Escalated60m`** —— 永不自动放行）
   - 节点摘要：`historySummary: Map[NodeId, NodeSummaryDto]`（受节点数封顶；**核定必改 6：`firstEnteredAtMillis / lastExitedAtMillis` 与 `TimelineView` 同源由 `occurredAtMillis` 折叠生成，严禁前端拼凑**）

3. **`ControlPlaneView`**（控制面四层代际总账、换锁屏障、U-3 状态、钥匙元数据与断点策略读表）：
   - 四层代际：`systemGeneration`, `workOrderGenerations: Map[WorkOrderId, Long]`, `lotGenerations: Map[LotId, Long]`, `areaGenerations: Map[AreaId, Long]`
   - 换锁屏障：`activeBarrier: Option[RotationBarrierDto]`（`scope`, `targetGeneration`, `expectedAreas`, `ackedAreas`, `pendingAreas`, **`phase: "Active" | "Stuck" | "Escalated"`**, `initiatedAtMillis`, `stuckAtMillis: Option[Long]`, `escalatedAtMillis: Option[Long]`, `operatorId`, `reason`）
   - **`U-3` 排除与令牌到期上界追踪**：
     - `excludedAreas: Set[AreaId]`（受累计排除地板上限约束，直至恢复追平落 `cp.ExcludedAreaRejoined.v1` 解除）；
     - `maxIssuedExpiresAtMillis: Map[String, Long]`（按 scope key 记录已签发令牌最大到期时间戳，供路 B 围栏条件 ② `now > maxIssuedExpiresAt` 硬机检）
   - 活跃令牌审计列表（**严格脱敏，零私钥/零原文令牌**）：`issuedTokenAudits: Vector[TokenAuditDto]`（`tokenFingerprintSha256`, `issuerId`, `keyId`, `scopeSummary`, `generations`, `expiresAtMillis`, `issuedAtMillis`, `operatorId`, `reason`）
   - 断点策略表：`breakpointRules: Vector[BreakpointRuleDto]`（`ruleId`, `workOrderId`, `lotIds`, `targetNodes`, `judgeId`, `ruleVersion`, `createdAtMillis`）

4. **`EquipmentAreaView`**（设备区容量、等待率与单台设备正交状态读表）：
   - 区容量账本：`areaId`, `maxItems`, `maxBytes`, `maxBatchItems`, `maxConcurrentBatches`, `allocatedItems`（已扣额 = `queuedItems + inFlightItems`）, `queuedItems`, `inFlightItems`, `usedBytes`, **`waitRatePct`**（**设备区指标公式：`if (allocatedItems == 0) 0 else round(queuedItems * 100.0 / allocatedItems)`**）
   - **设备同源聚合计数（核定必改 3：`DEV` 三处同源计数，统一由 `units: Vector[EquipmentUnitRow]` 唯一派生）**：
     - `totalUnits = units.size`
     - `availableUnits = units.count(u => u.executionState == Idle && u.occupancyPhase == Available)`
     - `busyUnits = totalUnits - availableUnits`
     - `alertUnits = units.count(u => u.heartbeatLost || u.verificationRequired || u.keepAliveAlert)`
   - 单设备明细 `EquipmentUnitRow`：`equipmentId`, `areaId`, `executionState`（10 态）, `occupancyPhase`（4 段）, `activeAreaBatchId`, `taskRunEpoch`, `transitionEpoch`, `externalTicketRef`, `heartbeatLost`, `heartbeatLostReason`, `verificationRequired`, `verificationReason`, `keepAliveAlert`, `pendingOutboxCount`, `lastProvenanceAnchor`（5 项锚点）

### 4.3 两张横切表 DTO

5. **`TimelineView`**（跨四模块统一审计与执行时间线，`/monitor/timeline` 强制带 `correlationId` 或 `aggregateId` 禁全表扫，默认热保留 30 天可配）：
   - `globalSeq`, `occurredAtMillis`, `correlationId`, **`lane`**（**统一三泳道：`PHYSICAL | JUDGMENT | CONTROL`**）, `aggregateType`, `aggregateId`, `eventType`, `summary`, `workOrderId`, `originalLotId`, `lotId`, `equipmentId`, `areaId`, `equipmentAreaBatchId`, `operatorId`, `reason`

6. **`InvariantViolationView`**（读侧不变量监控与 fail-closed 停机告警表）：
   - `violationId`, `invariantCode`（`I-1 .. I-10` 或传输层 `UNKNOWN_EVENT_TYPE` / `SEQUENCE_GAP`）, `severity`（`FATAL_HALT`）, `globalSeq`, `aggregateType`, `aggregateId`, `expectedFormula`, `actualValuesJson`, `detectedAtMillis`, `projectionHalted: Boolean`

### 4.4 拆合边与分支拓扑读表 DTO（支撑 L0/L1 拆合抽屉）

7. **`SplitMergeEdge`** & **`BranchView`**：
   - `SplitMergeEdge`: `edgeId`, `workOrderId`, `originalLotId`, `edgeKind`（`Split | Join | JoinWait | ReworkLoop | GroupingLoad`）, `fromIds: Vector[String]`（上游 `branchId` / `processBatchId`）, `toIds: Vector[String]`（下游 `branchId` / `equipmentAreaBatchId`）, `forkId: Option[ForkId]`, `nodeId: Option[NodeId]`, `areaId: Option[AreaId]`, `itemCount: Long`, `amountMinor: Long`, `countsTowardConservation: Boolean`, `occurredAtMillis: Long`, `globalSeq: Long`
   - `BranchView`: `workOrderId`, `originalLotId`, `branchId`, `executionTokenId`, `parentBranchId: Option[BranchId]`, `forkId: Option[ForkId]`, `currentNodeId: NodeId`, `status`（`Active | WaitingJoin | Held | Completed | Failed | Uncertain`）, `itemCount: Long`, `amountMinor: Long`, `countsTowardConservation: Boolean`, `updatedAtMillis: Long`

---

## 5. 核定 6 必改公式、不变量 `I-1..I-10` 与传输层 Fail-Closed 锁定表

### 5.1 核定 6 必改口径 + 设备区 `WAIT RATE` 公式（对齐实施计划 §4.4 W2b2-T3）

| 必改项 | 核定唯一公式 / 契约约束 |
| :-: | :--- |
| **必改 1 · 顶栏统一守恒 `d` 公式** | 对每个已派发工单/Lot，必满足 `d = dispatched - (completed + failed + uncertainHeld + inFlight + pendingBreakpoint) == 0`（双维度 `items` 与 `amountMinor` 同时由 I-1 实时算出，禁硬写 `d=0` / `INVARIANT: PASS`；`ForkDispatch` 侧分支 `countsTowardConservation = false` 绝不重复计入 `d`）。 |
| **必改 2 · `LIVE / REPLAY` 单一互斥与管控隔离** | 数据源模式为页面级单一枚举 `DataSourceMode = Live \| Replay(atSeq)`，严禁界面同时出现 `LIVE` 与 `REPLAY` 文案；`Replay` 模式下管控通道整体禁用并明示原因；待放行队列按参数化 `15m / 60m` 分级高亮/升级且**永不自动放行**。 |
| **必改 3 · `DEV` 三处同源计数** | 顶栏总览、设备区卡片与设备明细抽屉三处 `DEV` 计数必须 100% 源自同一份 `EquipmentAreaView.units` 派生字段（`totalUnits / availableUnits / busyUnits / alertUnits`），禁止前端独立二次累加。 |
| **必改 4 · `BATCH QTY > 0` 过滤口径** | `LotView.activeProcessBatches` 与界面 `BATCH QTY` 列表**仅列 `itemCount > 0` 的 `ProcessBatch`**，严禁出现 `0 items waiting`，已结算归零或未建批的断点暂存行绝不混入 `BATCH QTY`。 |
| **必改 5 · CONWIP 含 `pendingBreakpoint`** | `activeWip = inFlight + uncertainHeld + pendingBreakpoint <= maxInFlight`（双维 `items` & `bytes`，Fork 侧分支不占额；单步断点暂存件占工单 CONWIP 防上游无限涌入，但占设备区容量为 `0`）。 |
| **必改 6 · `HistorySummary` 时刻与时间线同源** | `LotView.historySummary` 各节点的 `firstEnteredAtMillis` / `lastExitedAtMillis` 必须与 `TimelineView` 源自同一 `ProjectionEnvelope.occurredAtMillis` 折叠生成，严禁前端二次拼凑；人工 `ApplyDisposition` 改判绝不虚增历史分格。 |
| **配套指标 · 设备区 `WAIT RATE` 口径** | `allocated = queued + inFlight`；`WAIT RATE = if (allocated == 0) 0 else Math.round(queued * 100.0 / allocated)`（分母为已扣额 `allocated`，非静态容量上限 `maxItems`）；`Σ BATCH QTY = queued`。 |

### 5.2 投影层业务不变量 `I-1 .. I-10`（与实施计划 §4.4 W2b2-T2 编号完全一致）

| 编号 | 不变量定义 | 违背处置 |
| :-: | :--- | :--- |
| **I-1** | **工单守恒**：`T == unscanned + S`、`S == dispatched + businessRejected`、`dispatched == completed + failed + uncertainHeld + inFlight + pendingBreakpoint`，`d == 0`（件数与金额双维） | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-2** | **CONWIP（新公式）**：`activeWipItems = inFlight + uncertainHeld + pendingBreakpoint <= conwipMaxInFlightItems`（字节维同理，Fork 侧分支 `countsTowardConservation = false` 不双计） | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-3** | **设备区占用等式与物理释容时序**：`allocatedItems == inFlightItems + queuedItems <= maxItems`、`usedBytes <= maxBytes`，且容量释放仅挂接 `MaterialDeparted(false)` / `PostConditioningCompleted` / 查证 `ConfirmedNotStarted`，`FeedbackAck` 绝不触发释容 | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-4** | **PB 行和与跨工单不改 `lotId`**：`Σ(BATCH QTY where itemCount > 0) == queuedItems`，且 `area.AreaGroupingLoaded.v1` 跨工单拼锅绝不改变任何 `lotId` | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-5** | **代际单调与 `GEN\|v1` / `TOK\|v1` 隔离见证**：四层 `authGen` 仅经 `GEN\|v1` 单调不减，`TOK\|v1` 绝不改 `authGen`，在途任务恒满足 `authGen >= startGen` | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-6** | **Multi-Hold 正交与 `ReleaseHold`**：`isRunnable == (activeHolds.isEmpty && !awaitingToken)`；断点放行仅清断点 Hold，绝不误清业务 Hold | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-7** | **判定点无超时默认成功**：同步判定点（`isDecisionPoint = true`）未收到显式分类结算事件前永不默认推进成功 | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-8** | **三时刻顺序、`Idle && Available` 硬前置与 `taskRunEpoch` 失效**：非 `Idle` 时 `occupancyPhase != Available`；`Prepare` 与钝化仅在 `Idle && Available` 合法；三时刻严格顺序、`MaterialDeparted` 闭合 5 项锚点（`departedAtMillis >= enteredAtMillis`）并使 `taskRunEpoch` 失效 | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-9** | **激活幂等与终态无复活**：同 `activationKey` 首次触发五态矩阵幂等，异参拒 `WORKORDER_ACTIVATION_PARAM_CONFLICT`，`Terminal / Tombstoned` 永不复活 | 写 `InvariantViolationView` + 停在该序号标红 |
| **I-10** | **拆合守恒**：`Σ活路件数 + Σ终态路件数 == Lot 总件数`（金额同维，排除 `countsTowardConservation = false` 侧分支；跨工单同锅仅标 `GroupingLoad` 绝不画 merge 边） | 写 `InvariantViolationView` + 停在该序号标红 |

### 5.3 投影传输层 Fail-Closed 规则（独立于 `I-1 .. I-10`）

| 错误码 | 触发条件 | 违背处置 |
| :--- | :--- | :--- |
| **`UNKNOWN_EVENT_TYPE`** | 收到未登记在第 2 节注册表中的 `eventType` 或不支持的 `schemaVersion` | 写 `InvariantViolationView(FATAL_HALT)` + 暂停该分片投影消费并告警 |
| **`SEQUENCE_GAP`** | 同聚合 `sequenceNr` 非严格 `+1`（跳号）或全局 `globalSeq` 非严格单调递增 | 写 `InvariantViolationView(FATAL_HALT)` + 暂停该分片投影消费并告警 |
