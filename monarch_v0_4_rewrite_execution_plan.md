# Monarch 0.4.0 重写实施计划与 `monarch-rewrite` 执行任务清单

> **效力声明**：本文件为 [monarch_v0_4_baseline_spec.md](monarch_v0_4_baseline_spec.md)（含 2026-12-23 后补合入「单步/断点（Breakpoint）需求」及配套防回退故事附件 [monarch_v0_4_story_and_research_appendix.md](monarch_v0_4_story_and_research_appendix.md)）的配套实施计划，面向 `monarch-rewrite` 会话执行，取代此前实施计划 v1–v4。
> **当前红线闸门（2026-12-23 升级更新）**：
> - **Wave 1.5 + Wave 1.6 已签收**：`monarch-core` 分支 `feat/monarch-v4-domain`（`950041a` → `0c5e500` → `d49cf49` → `7426f62`）经 Lora 亲核通过（100/100 测试、覆盖 99.58%/99.80%、CRAP 全过、增量变异 158/158、Tier 0 含 Z3 四证明全 PASS、`monarch-persistence` 冻结期 0 改动）。
> - **现行授权**：**正式解冻 `monarch-persistence`，按下方「§四、Wave 2 升级规划（合入独立控制面 `monarch-control-plane` 与监控投影上下文）」启动 Wave 2a1**。
> - **严禁越波红线**：严格遵循 UB-Mode 单写者、运行时六门禁、精确完整值断言；**本轮授权边界仅限 Wave 2a1**，每波经签收（三栏汇报：设计结论 / 业务事实 / 代码错误 + Commit Hash + 门禁原始输出）后方可进入下一波。

---

## 一、Wave 1.5 具体任务清单（`monarch-core` 硬伤清零与领域收口）

> **执行方式**：顺序推进（单 writer，不使用并行多 writer），每项完成后立即补全完整值正负例单测，最终统一顺序过 `Coder → Cleaner → Mutant → QA`。
> **在飞保护声明**：Wave 1.5 已完成初步实现，2026-12-23 后补的「单步/断点需求」**不插入 Wave 1.5 范围、不打断在飞任务、不要求 coder 停工重排**，已单列为下方 **Wave 1.6 增量切片** 接续实现。

### T1：全仓强类型 ID、`SliceDigest` 防碰撞与 `EncodedPayload` 去歧义
- **覆盖硬伤**：硬伤 #3、硬伤 #8
- **修改范围**：[Ids.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/Ids.scala)、[SliceStore.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/SliceStore.scala)、[PayloadCodec.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/PayloadCodec.scala) 及所有引用点
- **改造要求**：
  1. 补全并全面启用强类型 ID：`WorkOrderId`、`LotId`、`OriginalLotId`、`ProcessBatchId`、`EquipmentAreaBatchId`、`AreaId`、`EquipmentId`、`NodeId`、`FeedbackId`、`SliceId`、`ExecutionTokenId`、`ForkId`、`BranchId`、`HoldId`、`JudgeId`、`RuleVersion`、`ReasonCode`、`JudgmentEventId`、`GroupKey`、`ActivationKey`、`ExternalTicketRef`。领域与门面所有身份字段（含 `JudgeAttribution`）**零裸 `String`**。
  2. 重写 `SliceDigest.computeSha256`：改用**无歧义长度前缀二进制编码**（如 `DataOutputStream` 写入版本、`items.size`、`amountMinor` 及每项 `utf8Bytes.length` + `utf8Bytes`），彻底封堵 `,`/`]` 拼接碰撞漏洞。
  3. 将 `EncodedPayload.manifest: String` 改名为 `codecTypeId: String`（同步更新 `PayloadCodec.codecTypeId`），避免与 `BatchManifest` 概念混用。
- **必配验证**：
  - 构造 `Vector("a,b", "c")` 与 `Vector("a", "b,c")` 及含 `]` 变体，断言 `SliceDigest.computeSha256` 严格不等；
  - 编译期阻断 `WorkOrderId` / `LotId` / `AreaId` 误传。

### T2：控制面纯领域模块、密封 `TokenScope`/`RotationScope`、`GEN|v1` vs `TOK|v1` 通道隔离
- **覆盖裁决与硬伤**：基线 §5、硬伤 #12（`IssueToken` 孤岛）
- **修改范围**：[FencingToken.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/FencingToken.scala)、[FencingValidator.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/FencingValidator.scala)、[ProofSpi.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/ProofSpi.scala)，新增 `ControlPlaneLedger.scala`
- **改造要求**：
  1. 拆分 `TokenScope` 为密封变体（移除 `equipmentId` 与裸 `Option[workOrderId]`）：
     - `LotTokenScope(workOrderId: WorkOrderId, lotId: LotId, areaId: Option[AreaId])`
     - `AreaOpsTokenScope(areaId: AreaId, purpose: String, allowedActions: Set[LifecycleCommandKind])`（强制 `purpose.nonEmpty`、短 TTL 上限校验、仅允许管控动作如 `Pause`/`Abort`、审计字段完备）。
  2. 新增 `RotationScope` 密封变体：`SystemScope` / `WorkOrderScope(workOrderId)` / `LotScope(workOrderId, lotId)` / `AreaScope(areaId)`，用于 `UpdateAuthoritativeGeneration` / `AuthoritativeGenerationUpdated` / `GenerationUpdateAck`（保留为纯值对象）。
  3. 新增 `ControlPlaneLedger` 纯领域状态机（零 Akka）：唯一持有 `TokenProofSigner`，实现四层代际单调递增（默认 `+1`，允许恢复/重试跳号）、发起换锁屏障（`initiateRotation` → `recordAreaAck` → `completeRotation`）并在屏障闭合后签发 `IssueToken`（正式接线 `IssueToken`）。
  4. **严格落实 `GEN|v1` vs `TOK|v1` 通道隔离与两段职责**：
     - 换锁通道（`GEN|v1`）：验签通过且 `newGen > current`（含跳号）推进 `authGen`，`==` 幂等回 Ack，`<` 拒 `GENERATION_NOT_MONOTONIC`；`applyUpdated` 受控防绕过；
     - 命令通道（`TOK|v1`）：**只验锁绝不改锁**，哪怕令牌签名合法，只要覆盖层 `token.gen > authGen` 一律拒 `TOKEN_FUTURE_GENERATION`；
     - 在 `FencingValidator` 中清晰区分 Manager 预检方法与 Host 终验方法（基线 §5.5 矩阵）。
  5. `JcaAsymmetricProof.generate*` 显式标注仅限控制面/测试使用。
- **必配验证**：
  - `AreaOpsTokenScope` 缺 `purpose` / 超 TTL / 调推进命令精确拒；系统/区级换锁无需伪造 `workOrderId`；
  - 带合法 `TOK|v1` 签名的超前令牌在命令通道仍精确拒 `TOKEN_FUTURE_GENERATION`（绝不推进 `authGen`）；带合法 `GEN|v1` 签名的跳号（1→5）换锁成功推进；
  - `startGen` 纵深防御负例：构造在途非 `Prepare` 命令 `token.gen == authGen < startGen`（验证 `authGen >= startGen` 不变式破损时的纵深拦截）精确拒 `TOKEN_BELOW_START_GENERATION`；
  - 屏障未收齐 Ack 前 `ControlPlaneLedger` 拒发 `IssueToken`（`ROTATION_ACK_BARRIER_INCOMPLETE`）。

### T3：`LotConservationState` 全面收口（守恒、有界幂等、多重 Hold、Fork 令牌集、`HistorySummary`）
- **覆盖裁决与硬伤**：基线 §3.3、硬伤 #1、#2、#10、#11
- **修改范围**：重命名 [LotAPlusState.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/LotAPlusState.scala) → `LotConservationState.scala`，新增 `HistorySummary.scala` / `OutcomeCategory.scala` / `HoldModels.scala`
- **改造要求**：
  1. 类名与文件名全面改为 `LotConservationState`（全仓清除 `LotAPlusState`）。
  2. `settledFeedbackIds` 改为有界 FIFO 窗口 `BoundedIdempotencyWindow[FeedbackId]`（正数 `maxSize` 可配，空间恒定 `O(maxSize)`）。
  3. 在途账改为 `inFlightBatches: Map[ProcessBatchId, InFlightBatchLedger(itemCount, amountMinor, nodeId, executionTokenId)]`：
     - `recordBatchDispatched` 校验 `isRunnable`、`itemCount > 0`、`amountMinor >= 0`、无重复 `ProcessBatchId`、不超总量与总金额；
     - `settleFeedback` 严格校验 `outcomes` 合计 `itemCount == ledger.itemCount` 且 `amountMinor == ledger.amountMinor`，不等则 fail-closed 返 `OUTCOME_CONSERVATION_BROKEN`（杜绝扣成负数）；
     - 暴露 `accountedItems` 与 `accountedAmountMinor` 双维守恒校验。
  4. **多重 Hold 集合（取代单布尔 `held`）**：`activeHolds: Map[HoldId, HoldRecord(reasonCode, attribution: JudgeAttribution, createdAtMillis)]`，`isHeld = activeHolds.nonEmpty`；提供 `addHold` / `releaseHold(holdId)`（清除一个不误放行其余）；仅 `!awaitingToken && activeHolds.isEmpty` 时 `isRunnable == true`；在 `HoldModels.scala` **先定 `FutureHoldRule` 与 `AsyncJudgmentEvent`（含 `FutureHold` / `Containment` 变体）契约，Phase 1 不实现触发/追回引擎**。
  5. 引入 `sealed trait SettlementClass`（`Succeeded` / `Failed` / `Uncertain`）与 `OutcomeCategory(name: String, settlementClass: SettlementClass)`，清除 `"succeeded"/"failed"` 硬编码。
  6. 单值 `currentNode` 改为权威执行令牌集 `activeTokens: Map[ExecutionTokenId, RouteExecutionToken]`（含 `tokenId / nodeId / forkId / branchId / parentTokenId / status`）；派生 `activeNodes: Set[NodeId]`；`singleActiveNode: Either[RejectCode, NodeId]` 在 `size != 1` 时 fail-closed。
  7. 显式建模 `HistorySummary(entries: Map[NodeId, NodeSummary])`，补齐 `firstEnteredAtMillis` / `lastExitedAtMillis`；新增 `EnvelopeBudget(maxBytes: Long = 32L * 1024 * 1024)` 超限校验（`ENVELOPE_BUDGET_EXCEEDED`）。
- **必配验证**：
  - 连续结算 10,000 批后幂等窗口大小精确等于 `maxSize`；
  - 超报件数、超报金额、重复派发同一 `ProcessBatchId` 均精确拒且在途不为负；
  - 多重 Hold 挂载 2 个 `HoldId`，释放其中 1 个后 `isHeld == true` 且 `isRunnable == false`，释放第 2 个后才可运行；
  - 自定义 `OutcomeCategory("passed", SettlementClass.Succeeded)` 正确计入 `completedItems` 与 `completedAmountMinor`；
  - `Fork` 后 `activeTokens.size == 2` 不覆盖且 `singleActiveNode` 报码失败。

### T4：消除 `Any` / `asInstanceOf`、`RouteFactory` / `RouteContext`、默认放行/判定点与 `Classifier` 对齐
- **覆盖裁决与硬伤**：基线 §4、硬伤 #9、#10
- **修改范围**：[RouteGraph.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/RouteGraph.scala)（可拆 `RouteFactory.scala`）
- **改造要求**：
  1. 定义纯无状态 SPI `RouteFactory` 与 `RouteContext`（含批元数据、`HistorySummary` 与本次 `Vector[Outcome]`，**编译期不含 `RawFeedback`**）。
  2. 节点规格显式支持 **`isDecisionPoint: Boolean`**（默认 `false` 直通推进，正常物理完工生成标准守恒 `OutcomeCategory.DefaultPassThrough`，装配期校验直通节点已绑 `DefaultPassThrough` 与 `Uncertain` 边）与 **`reversible: Boolean`**（不可逆步装配期禁止配置 `rework` 回边，返 `ROUTE_REWORK_FORBIDDEN_ON_IRREVERSIBLE_NODE`）。
  3. 重构 `StaticRouteGraph` 与 `DerivedNextBatch`：使用 `TypedNodeHandle[In <: BatchInputShape[_], Out]`、`RouteEdge[Out, NextIn <: BatchInputShape[_]]` 与存在类型 witness 封装，**彻底消除全部 `Any` 与 `asInstanceOf`**；让 `StaticRouteGraph` 实现 `RouteFactory`。
  4. 对齐 `Classifier` 契约（无状态纯函数、携带 `JudgeAttribution`、移除注释中写死的「`Left` 必触发 `Abort`」、明确本地硬 Interlock 不占命令路径）。
- **必配验证**：
  - `grep -rn "asInstanceOf\|\bAny\b" monarch-core/src/main/scala/net/imadz/monarch/{domain,facade}/` 零命中；
  - 不可逆步挂 `rework` 边装配期精确拒；直通步（`isDecisionPoint = false`）无需同步分类器直推下一跳；异构 Fork 边全程编译期类型安全。

### T5：补齐工单激活、CONWIP 被动游标 Feeder、容量账本、Gate-1/Gate-2 与设备三时刻契约，全量接线孤岛
- **覆盖裁决与硬伤**：基线 §3.1–3.2、§6、硬伤 #12
- **修改范围**：[BatchTypes.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/BatchTypes.scala)、[EquipmentSpi.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/EquipmentSpi.scala)、[RejectCode.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/RejectCode.scala)，新增 `WorkOrderActivation.scala`、`FeederContract.scala`、`AreaCapacity.scala`
- **改造要求**：
  1. `WorkOrderActivation`：实现首次触发五态矩阵（`NotCreated -> Created`、`Running -> AlreadyActive`、`Held -> AlreadyHeld`、`Terminal/Tombstone -> AlreadyTerminal`、同 key 异参 -> `WORKORDER_ACTIVATION_PARAM_CONFLICT`）及热保留/墓碑转换纯函数。
  2. `FeederContract`：**彻底删除 `FeederCreditExhausted` 与独立 Credit 概念**；定义 `WorkOrderConwipLimit(maxInFlightItems, maxInFlightBytes)`（明确 `activeWipItems = inFlightItems + uncertainHeldItems` 占配额、`nextSliceUpperBound` 上界检查与超估自动回补，实量超上界拒 `FEEDER_SLICE_EXCEEDS_BOUND`）、`FeederCursor`、`FeederRepository`、`PullOutcome`（区分 `NotAccepted` 游标不前 vs `BusinessRejected` 落账前推）及由账本派生的统一守恒检验（`total == scanned + unscanned`，`scanned == dispatched + businessRejected`，`dispatched == completed + failed + uncertain + inFlight`）。
  3. `AreaCapacity`：定义不可变 `Capacity` 值对象、`AreaCapacityLedger`（**Gate-1 预检在原子扣额入队前** → 原子扣额入队 → 反向回拉 → **Gate-2 `Prepare` 失败三路**：`Retryable` 区内改派保额 / `Harmless` 或耗尽释额并 `unregister` / `Dangerous` 暂不放额待查证 → `PostConditioningCompleted` 或 `MaterialDeparted(needsPostConditioning = false)` 释额注销）、`GroupingPolicy` 两档（`WithinWorkOrder` 含尾批冲刷、**`AcrossWorkOrdersByGroupKey`** 禁改 `lotId` 且零业务词）。
  4. `BatchTypes`：`ProcessBatch[In <: BatchInputShape[_], Out]` 正式使用 `BatchInputShape`，并真实接线 `ProcessBatchService` 与 `EquipmentAreaBatch`。
  5. `EquipmentSpi`：将 `EquipmentState`（10 执行状态，终局/停机后回 `Idle`）与 `OccupancyPhase`（4 物理占用段：`Available / Occupied / StoppedAwaitingUnload / PostConditioning`）**严格正交命名隔离**（`Prepare` 与钝化仅在 `Idle && Available` 合法，否则拒 `HOST_OCCUPANCY_NOT_AVAILABLE`），移出阻塞设备的 `AwaitingFeedbackAck` 至独立 Outbox 模型；补全三时刻事件值对象（`ProcessingCompleted` / 设备侧上报的 `MaterialDeparted(eabId, taskRunEpoch, needsPostConditioning)` / `PostConditioningCompleted(eabId, taskRunEpoch)`，统一以 `(eabId, taskRunEpoch)` 作幂等键）、journal 履历锚点字段、可选 Gate-1 `PreAdmissionValidator[In]`、`PrepareRejected` 本步回边语义、以及三分 `HostCommandReply`。
- **必配验证**：
  - 全部原孤岛（`BatchInputShape`、`ProcessBatchService`、`IssueToken`、`EquipmentAreaBatch`、`WorkOrderId`、`LotId`）在 `src/main/scala` 均有真实生产调用链；
  - `FeederCreditExhausted` 及派发层 credit 残留扫描 = 0；
  - Gate-1 失败零扣额零入队；Gate-2 `Retryable` 改派不重扣不泄漏、`Harmless` 精准释放额度并 `unregister`、`Dangerous` 查证前不释放容量；
  - `MaterialDeparted(needsPostConditioning = true)` 保持占用至 `PostConditioningCompleted`，`false` 一步直达 `Available` 释放容量。

### T6：双门面重塑为真装配（注册/DI 入口、CONWIP 防死锁/防饿死校验、去假成功、参数化配置）
- **覆盖裁决与硬伤**：基线 §7、硬伤 #4、#5、#6、#7
- **修改范围**：[MonarchFacades.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/facade/MonarchFacades.scala)
- **改造要求**：
  1. 彻底移除 `PipelineStepBehavior` 中 `gracefulStop`、`abort`、`onRecoveryCompleted` 的 `Right(())` 默认实现；**`onRecoveryCompleted` 保持抽象**（不覆写编译失败），不支持的能力仅经 `capabilities` 拒绝。
  2. 彻底移除写死的 `DefaultMaxConcurrentBatches = 1000L` 与 `DefaultMaxBatchBytes = 65536L`；CONWIP 上限（Fab 按产线配、银行按在途笔数/字节配）与各区容量一律经显式配置 API 传入。
  3. 用 `ConstrainedFlowFacade.assembleWorkOrder(...)` 与 `PipelineFlowFacade.assembleWorkOrder(...)` 取代丢弃参数的 `compileRoute`：
     - 接收业务注册的 `Feeder`、`WorkOrderConwipLimit`、路线/`Classifier`、各区 `Capacity`/约束/`GroupingPolicy`、`EquipmentBehavior`、`PayloadCodec` 与 `TokenProofVerifier`（过 `ProductionWiringGuard`）；
     - 装配期 fail-closed 全量校验：缺 behavior/codec/边、约束冲突、测试替身误入生产、不可逆步配 `rework`、以及 **CONWIP 防死锁（`maxInFlightItems >= max(GroupingPolicy 最小攒批量)`）与防饿死（`maxInFlightItems >= max(单批容量)`）硬校验**；
     - 产出可直接激活运行的 `AssembledWorkOrder`（确保收进去的每项配置与组件均真实执行，零丢弃）；
     - 银行门面默认 `needsPostConditioning = false` 并支持可选 `PreSliceToAreaBatch` 呈现 `1:1 ProcessBatch ↔ EquipmentAreaBatch`。
- **必配验证（§7.2 三大铁律）**：
  - 防丢弃探针：调严约束或调小 CONWIP 必须真拦截；替换 `behavior` 输出必须真变化；
  - 假成功编译探针：`assertDoesNotCompile` 验证 `PipelineStepBehavior` 不覆写 `onRecoveryCompleted` 无法通过编译；
  - 装配期负例探针：缺 behavior / 缺 codec / `minDwellTime > maxDwellTime` / `maxInFlightItems < groupingMinBatch`（死锁）/ `maxInFlightItems < singleBatch`（饿死）/ 不可逆步配 rework / 注入 `TestOnlySliceStore` 均在装配期精确报码拒绝。

### T7：双场景端到端主干道回归 + 全套硬门禁签收
- **修改范围**：重构 [TwoFacadesExtensionSurfaceSpec.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/test/scala/net/imadz/monarch/domain/TwoFacadesExtensionSurfaceSpec.scala) 及全套 domain Spec，更新 `scripts/extension-surface-report.mjs`
- **必跑双场景（严格仅经门面装配，禁止绕门面拼内部件）**：
  1. **银行 6-Area 存工资 E2E**（经 `PipelineFlowFacade`）：覆盖 `UserQuotaReservation` → `SftpUpload`（直通步）→ `ResponsePollParse`（判定点）→ (`Reconfirm` 判定点 / `FailureQuotaRelease` / `P2bNotify`) 6 个独立设备区、配置化在途 CONWIP 与外部批量（零硬编码进库）、`needsPostConditioning = false` 直通释放、Multi-Hold、Fork 并行、SliceRef 守恒与外部票据恢复、零 Fab 概念泄漏；
  2. **Fab 刻蚀 E2E**（经 `ConstrainedFlowFacade`）：覆盖产线 CONWIP、Gate-1 扣额前配方预检、Gate-2 `prepare` 失败三路（`Retryable` 改派保额 / `Harmless` 释额回边不增 `visitCount` / `Dangerous` 查证）、普通 Pause/同钥匙 Resume、交接班换锁接管、Abort → `StoppedAwaitingUnload` → `MaterialDeparted(needsPostConditioning = true)` → `PostConditioningCompleted` 释放容量、`DangerousKeepAlive` 保活告警。

---

## 二、Wave 1.5 出口硬门禁（放行 Wave 2a1 的唯一凭据）

Wave 1.5 完成后提交代码至 `feat/monarch-v4-domain`，回报必须附 **commit hash + 全部 6 项原始命令输出**（不接受自报）：

1. **编译与全测**：`sbt -batch test` 全部通过、0 编译警告；
2. **弱断言归零**：`grep -rn "isRight\|isLeft\|include(\|startWith" src/test/scala/net/imadz/monarch/domain/` 输出为空；
3. **纯净度、零 `Any` 与零 Credit 残留**：`monarch-core/src/main/scala/net/imadz/monarch/{domain,facade}/` 中 Akka import = 0、业务词（`recipe|wafer|sftp|quota|prebatch|bank|fab`）= 0、`asInstanceOf` = 0、`FeederCredit` = 0；
4. **CRAP 门禁**：`sbt -batch clean coverage test coverageReport && node scripts/scala-crap-gate.mjs --max-ccn 8 --max-crap 10`，**同时汇报 Wave 1.5 范围覆盖率与全仓覆盖率**（Wave 1.5 范围 `Stmt >= 95%`、`Branch >= 90%`）；
5. **变异门禁（五数分报）**：`node scripts/scala-mutation-gate.mjs --max-compile-errors 0`，覆盖 `domain/` + `facade/` **全部生产文件**（0 可变算子显式列 `N/A`），五数分报 `candidates / valid / compileErrors / killed / survived`，`compileErrors = 0`，`valid = 0 && candidates > 0` 判 FAIL，击杀率 `>= 95%`，任意等价存活体附逐行证明；
6. **扩展面报告**：`node scripts/extension-surface-report.mjs`，Bank 与 Fab 分开报钩子数、约束数、专属 LOC 与共享 LOC。

---

## 三、Wave 1.6 增量需求切片（`monarch-core` 单步/断点契约与派发闸门，后补不打断 Wave 1.5）

> **切片定位与触发时机**：承接 2026-12-23 Barry 后补终定的单步/断点需求（基线 §3.4、`F-13`）。**在 Wave 1.5 按原范围完成收尾并签收后执行**（不打断 Wave 1.5 在飞任务），于 `monarch-core` 完成纯领域契约、派发闸门与双场景验证；设备区代码零修改；运行时 Actor 接线按计划并入 **Wave 2a2**（`ControlPlaneActor`）与 **Wave 2b1**（`LotEntity`）一并验收。
> **核心铁律**：单步不用新机制——不创建 `ProcessBatch` 货就不动，不注册设备区就不占容量；控制面下策略（仅限 Lot/节点范围，禁生产全局单步），Lot 执行派发闸门（复用 `activeHolds(reason=breakpoint)`），设备区完全无感知。

### W1.6-T1：控制面断点策略契约与作用域硬约束（禁生产全局单步）
- **覆盖裁决**：基线 §3.4（REQ-3.10）、§5.1、F-13
- **修改范围**：[Ids.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/Ids.scala)、[HoldModels.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/HoldModels.scala)、[ControlPlaneLedger.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/ControlPlaneLedger.scala)、[RejectCode.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/RejectCode.scala)，新增 `BreakpointPolicy.scala`
- **改造要求**：
  1. 补强强类型标识与标准原因码：新增 `BreakpointRuleId(value: String)`（零裸 `String`）及标准常量 `ReasonCode.Breakpoint = ReasonCode("breakpoint")`。
  2. 定义密封作用域 `BreakpointScope` 与策略模型 `BreakpointPolicy`（零 Akka、零业务词）：
     - 仅允许 **Lot / 节点范围**（如 `LotNodesScope(workOrderId: WorkOrderId, lotIds: Set[LotId], targetNodes: Set[NodeId])`），构造工厂强制校验 `lotIds.nonEmpty && targetNodes.nonEmpty`，空集合或非法范围 fail-closed 拒码（如 `BREAKPOINT_EMPTY_LOT_SCOPE` / `BREAKPOINT_EMPTY_NODE_SCOPE`）；**从类型系统层面永久杜绝无 `lotId` 的生产全局单步**；
     - 每条 `BreakpointRule` 携带 `ruleId: BreakpointRuleId`、`scope: BreakpointScope`、`attribution: JudgeAttribution`、`createdAtMillis: Long`；
     - `BreakpointPolicy` 提供纯查询接口 `matchingRules(workOrderId, lotId, targetNode): Vector[BreakpointRule]`（及 `BreakpointPolicy.Empty` 缺省空策略）。
  3. 扩展 `ControlPlaneLedger` 纯领域操作（零 Akka）：提供 `upsertBreakpointRule` / `removeBreakpointRule` / `breakpointPolicySnapshot`，产出的策略/变更指令均为纯值对象，供控制面与 Lot 消费。
- **必配验证**：
  - 构造空 `lotIds` 或空 `targetNodes` 精确拒码；
  - 同工单内命中 `lotId + targetNode` 返回对应规则，同工单其他 `lotId` 或其他 `nodeId` 精确不命中；
  - `ControlPlaneLedger` 增删规则幂等且不干扰既有换锁代际屏障逻辑。

### W1.6-T2：`LotConservationState` 派发闸门、待派发暂存、放行建批与人工改判 `ApplyDisposition`
- **覆盖裁决**：基线 §3.4（REQ-3.9 / REQ-3.10）、§3.3（Multi-Hold 正交）、§4（`AsyncJudgmentEvent`）
- **修改范围**：[LotConservationState.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/LotConservationState.scala)（**严禁修改 `AreaCapacity.scala` / `EquipmentSpi.scala`——设备区保持完全无感知**）
- **改造要求**：
  1. **待派发暂存与守恒闭环**：
     - 在 `LotConservationState` 中增加有界 `pendingBreakpointDispatches: Map[HoldId, PendingBreakpointDispatch]`（受 `EnvelopeBudget` 预算计入并校验），记录命中断点而被暂扣的 `DerivedNextBatch`、关联件数与金额（`itemCount` / `amountMinor`）及来源上下文；
     - 将 `pendingBreakpointItems` / `pendingBreakpointAmountMinor` 纳入 `accountedItems` / `accountedAmountMinor` 双维守恒闭环（`completed + failed + uncertain + inFlight + pendingBreakpoint == totalItems`，金额同维守恒），确保断点停住期间不漏账、不扣负，且未计入 `completed`/`failed` 从而在工单层维持 CONWIP 配额不提前释放。
  2. **派发闸门接入 `settleFeedback`（及首跳入口）**：
     - `settleFeedback` 支持传入 `breakpointPolicy: BreakpointPolicy = BreakpointPolicy.Empty`（默认空策略保持向后兼容）：在核验守恒、完成判定、经 `RouteFactory.decide` 算好下一跳之后、**创建 `ProcessBatch` 之前**逐跳查询 `breakpointPolicy.matchingRules(workOrderId, lotId, next.targetNode)`；
     - **命中断点**：向 `activeHolds` 挂载唯一 `HoldId`（`reasonCode = ReasonCode.Breakpoint` + 策略 `JudgeAttribution`），将该下一跳写入 `pendingBreakpointDispatches`，**绝不将其放入本次返回的 `derivedDispatches`（不建 `ProcessBatch`、不调用 `recordBatchDispatched`、不向 `EquipmentManager` 注册）**；
     - **未命中断点**（或决策为 `SettleTerminal` 终态结算）：行为与 Wave 1.5 完全一致；
     - 提供首跳入口断点检查纯方法（如 `evaluateEntryBreakpoint`），若首跳入口节点命中断点，同样挂 `Held(reason=breakpoint)` 并暂扣，不建首跳 `ProcessBatch`、不注册首跳区。
  3. **人工放行（复用 `ReleaseHold`）**：
     - 提供 `releaseBreakpointHold(holdId)`（或统一在放行路径处理）：清除 `activeHolds` 中对应的断点 `HoldId`；
     - **正交硬校验**：仅当清除后 **`isRunnable == true`（`!awaitingToken && activeHolds.isEmpty`）** 时，才释放对应的待派发 `DerivedNextBatch` 供上层创建 `ProcessBatch`、调用 `recordBatchDispatched` 并向设备区 `EquipmentManager.register` 正常派发；若此时仍存在其他业务 `HoldId` 或处于 `awaitingToken`，保留暂存待派发计划不释放（待最后一道正交阻断解除后由显式释放方法/下次可运行检查放出，严禁绕过其他 Hold 或换锁屏障）。
  4. **人工改判（复用 `AsyncJudgmentEvent.ApplyDisposition`）**：
     - 提供 `applyBreakpointDisposition(holdId, disposition, routeFactory, breakpointPolicy, verifySliceRef, now)`：校验 `holdId` 对应暂存记录存在、核验 `disposition.outcomes` 件数与金额与暂存值精确守恒（不等拒 `OUTCOME_CONSERVATION_BROKEN`）、作废原暂存的下一跳、清除原断点 `HoldId`、按改判 `outcomes` 重新调用 `RouteFactory.decide` 计算新决策（新下一跳若再次命中另一节点断点则再次停住；若改判为 `SettleTerminal` 则直接终态结算并释放对应守恒槽位）。
- **必配验证**：
  - 命中断点后：`isHeld == true`、`activeHolds(holdId).reasonCode == ReasonCode.Breakpoint`、`derivedDispatches.isEmpty`、`inFlightBatches` 无新增、`accountedItems == totalItems`、`accountedAmountMinor == totalAmountMinor`、`AreaCapacityLedger` 占用件数/字节/队列均为 `0`；
  - 放行路径：仅清断点且无其他阻断时释放待派发项，随后 `recordBatchDispatched` + `AreaCapacityLedger.register` 正常走完；
  - 正交叠加负例：同时挂业务 `HoldId` + 断点 `HoldId`（或叠加 `awaitingToken = true`），清除断点后 `isRunnable == false` 且绝不释放建批派发；清除业务 Hold 不误清断点；
  - 改判路径：注入 `ApplyDisposition` 改判至另一分支节点或直接改判终态（成功/失败），原暂存跳次彻底作废无双派发，件数与金额严格守恒；改判件数/金额不守恒精确拒 `OUTCOME_CONSERVATION_BROKEN`。

### W1.6-T3：双门面透传、双场景单步回归与 Wave 1.6 出口硬门禁
- **覆盖裁决**：基线 §3.4、§7.2、§8.2
- **修改范围**：[MonarchFacades.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/facade/MonarchFacades.scala)、新增 `BreakpointDispatchGateSpec.scala` 并补充 [TwoFacadesExtensionSurfaceSpec.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/test/scala/net/imadz/monarch/domain/TwoFacadesExtensionSurfaceSpec.scala)
- **改造要求**：
  1. 双门面（`ConstrainedFlowFacade` / `PipelineFlowFacade`）支持透传控制面下发的 `BreakpointPolicy`（零业务词、防丢弃：注入断点策略必须真拦截，不得静默忽略）。
  2. 双场景单步端到端回归：
     - **银行 6-Area 存工资**：仅对目标 `lotId` 在 `Reconfirm`（或 `P2bNotify`）节点设断点，验证该 Lot 停在派发前且 `Reconfirm` 设备区占用 = `0`，同工单另一 Lot 不受影响直通完结；人工放行后建批注册正常完结，以及人工 `ApplyDisposition` 改判走 `FailureQuotaRelease` / 终态的路径全守恒；
     - **Fab 刻蚀**：对指定 FOUP `lotId` 在下游工艺节点设断点，验证停住时目标腔体/设备区零占位零排队，放行后过 Gate-1/Gate-2 正常开工，人工改判走合法处置路径（不可逆步仍严禁 `rework`）。
  3. **设备区零改动核验**：`git diff` 确认 `AreaCapacity.scala`、`EquipmentSpi.scala` 未新增任何断点/单步概念。

### Wave 1.6 出口硬门禁（与 Wave 1.5 同等标准）
Wave 1.6 完成后提交至 `feat/monarch-v4-domain`（独立 commit 或独立 PR），汇报附 **commit hash + 原始命令输出**：
1. `sbt -batch test` 全部通过、0 编译警告；
2. 弱断言归零（`grep -rn "isRight\|isLeft\|include(\|startWith" src/test/scala/net/imadz/monarch/domain/` = 0）；
3. 纯净度与零 `Any`：Akka import = 0、业务词 = 0、`asInstanceOf` = 0、`FeederCredit` = 0，且 `AreaCapacity.scala` / `EquipmentSpi.scala` 零单步/断点耦合；
4. CRAP 门禁：`CCN <= 8, CRAP <= 10, Stmt >= 95%, Branch >= 90%`（同时报 Wave 1.6 增量范围与全仓覆盖率）；
5. 变异门禁：`--max-compile-errors 0`，覆盖新增/修改的 `BreakpointPolicy.scala`、`ControlPlaneLedger.scala`、`LotConservationState.scala`、`MonarchFacades.scala` 全部生产文件，五数分报，`compileErrors = 0`，击杀率 `>= 95%`；
6. 扩展面报告：`node scripts/extension-surface-report.mjs`（确认单步断点能力由库内提供，不膨胀两场景业务扩展面）。

---

## 四、Wave 2 升级规划（合入独立控制面 `monarch-control-plane` 与监控投影上下文，2026-12-23）

> **升级依据**：承接 2026-12-23 Wave 2 交接包（Barry 四项裁决 + Lora 签收与提案 + 监控需求核定版 6 必改/5 缺失 + 投影后端设计 + 监控网页 v2 + 拆合时间轴调研），**取代此前简化版 §四路线图**。本次升级不改动已封版的 `monarch_v0_4_baseline_spec.md` 与 `monarch-core` 既有领域契约（仅在 Wave 2a1 Step 0 顺手收口 `LotNodesScope.copy` 一条小尾巴）。

### 4.0 控制面与监控架构总纲（Barry 四裁决落地）

1. **裁决 1 — 监控等投影，分期对齐不抢跑**：
   - 监控前端**不在 Wave 2a1 提前交付**，避免把静态原型当活系统；
   - 将监控与控制面上下文完整合入 Wave 2 各波次：**Wave 2a1 仅附带交付 P0 契约评审**（版本化事件名注册表 + 5 项设备履历锚点清单 + 监控四读表/拆合边表 DTO 对齐）；**Wave 2b2 合并交付 `monarch-readside` 投影层与监控前端（段 A + 段 B 合一）**。
2. **裁决 2 — 监控只读与管控同页切换模式（通道与路由层硬隔离）**：
   - 前端单屏同页切换「**监控只读模式 ↔ 管控模式**」，进管控模式必须**单独鉴权 + 顶栏变色明示**；
   - **路由层与令牌分离**（非权限拦截）：只读监控 API 路由层零写方法、只认只读令牌；管控 API 归 `monarch-control-plane`，只认管控令牌；
   - **`REPLAY` / `LIVE` 严格互斥**：数据源模式为页面级单一状态，`REPLAY` 模式下管控通道整体禁用并明示原因，严禁 `LIVE` 与 `REPLAY` 文案同现；
   - **审计与脱敏铁律**：每个管控动作强制携带 **操作者（`operatorId`）+ 理由（`reason`）**，落时间线 `CONTROL` 泳道；全栈**永不暴露私钥与完整令牌**（运维钥匙 `OPS-KEY` 仅展示指纹与签发元数据 `scope / 代际 / 有效期 / issuer`）。
3. **裁决 3 — 单步待放行超时策略（业界标准定案）**：
   - **提醒阈值：`15 分钟`**（琥珀加深 + 待放行队列置顶）；
   - **升级阈值：`60 分钟`**（通知运维）；
   - **永不自动放行**（断点是人设的闸，自动放行等于没设）；
   - 阈值参数化可配，默认 `15 / 60` 分钟。
4. **裁决 4 — 独立进程部署形态：`monarch-control-plane`（生产默认，不嵌入业务应用）**：
   - **独立部署理由**：P1 私钥最小暴露（私钥仅驻留控制面内存，业务应用**零私钥**）；P5 换锁屏障需要跨区全局视图（单业务应用看不全）；监控投影需消费全量 journal 且独立扩缩、独立鉴权。
   - **目标拓扑（单源链 + 职责零重叠）**：
     - **`monarch-control-plane`（独立进程）**：唯一持有私钥；承载控制面四层代际总账 + 令牌签发（Lot 钥匙 / 短 TTL 运维钥匙）+ P5 三级换锁屏障 + 断点策略下发/撤销 + 单步管控 API（放行 / Step to next outcome / 改判 Disposition）+ 待放行 15/60 超时升级 + 管控审计；
     - **`monarch-readside`（投影模块/进程）**：单源链 `journal → ProjectionEnvelope → 纯函数 fold（四读表 + 两横切表 + 拆合边表）→ 不变量 I-1..I-10 校验 → REST 快照 + SSE 增量流`；可与 `monarch-control-plane` **同进程不同模块起步**（路由、鉴权、存储严格隔离），规模增长后零改造拆分为独立进程；
     - **监控前端静态页**：4K（3840×2160）高密度单屏，四模块同屏跨栏联动、同页切换监控只读/管控模式、UI 零自维护业务状态；
     - **业务应用**：只连 `monarch-control-plane` 拿钥匙/同步管控指令、连 `monarch-readside` 读监控（业务字段在业务扩展面按不透明引用拼装），**零私钥**；
     - **反例保留**：单机单应用开发/测试或极简小部署可保留嵌入式 library 模式，但**生产默认独立进程**。

#### Wave 2–3 升级路线总览表

| 波次 | 核心范围与控制面/监控增量 | 同 PR 退场旧轨（F-04 / P6） | 前置拍板 / 依赖 | 关键出口门禁 |
| :--- | :--- | :--- | :--- | :--- |
| **Wave 2a1**（当前授权） | **Step 0**：`monarch-core` 修 `LotNodesScope.copy` 绕过非空校验 + 负例。<br>**主体（`monarch-persistence`）**：`equipment_host.proto` + `EquipmentHost[In]`（10 状态 × 4 占用段、三时刻、`taskRunEpoch`、独立 `FeedbackAck` Outbox、P4 编解码、票据恢复、Gate-2 `PrepareRejected`、5 项履历锚点、心跳失联转不确定）+ **5 旧探针翻新**。<br>**附带 P0（只评审不实现）**：版本化事件名注册表（含拆合边）+ 5 项履历锚点清单 + 监控四读表/拆合边表 DTO 对齐评审。 | 无 | Wave 1.5 + 1.6 已签收（**已满足，可开工**） | 5 旧探针翻新通过；P0 契约评审签字；设备区零断点耦合；运行时六门禁（`CCN<=10, CRAP<=15, Stmt>=90%, Branch>=85%, Mutant>=85%, compileErrors=0`） |
| **Wave 2a2** | `EquipmentManager`（Gate-1 预检 → 原子扣额入队 → 反向回拉 → Gate-2 失败三路容量账 → `PostConditioningCompleted` 释放、`delegate` 读法 B、`GroupingPolicy` 两档、P5 区代际账本+预检、**对单步/断点完全无感知**）+ `ControlPlaneActor` 核心（P1/P5 三级屏障 + **已定案 `U-3` 超时重签/人工解锁/累计地板/三档权限** + 运维钥匙审计 + Wave 1.6 断点策略命令）+ `ControlPlaneLedger` 纯增量 4 方法 + `InMemorySliceStore`（P2）。 | 迁移 `Resource*Spec` → **同 PR 删 `resource/*`, `resource.proto`, `resource-reference.conf`** | Wave 2a1 签收（**`U-3` 已定案、银行生产容量已亲核闭环，0 未决**） | 容量协议 8 负例 + Gate-1/2 失败三路负例 + P5 屏障（含 `30s/5min`/重签/路 B 机检与累计地板/恢复追平）负例 + 控制面断点策略禁全局单步负例 + 运行时六门禁 |
| **Wave 2b1** | **持久化实体与流控**：Cluster Sharding `WorkOrderEntity`（P3 激活/墓碑 + CONWIP 新公式）+ `LotEntity`（S2 单根、Multi-Hold、`RouteFactory`、F-03/F-11、**断点闸门完整落账：pending 持久化、正交暂存、放行仅清断点 Hold、改判不虚增 `HistorySummary`、Fork 侧分支不双倍计账**）+ 被动游标 `Feeder`/CONWIP 联控。<br>**独立控制面进程骨架**：`monarch-control-plane` 独立进程（私钥隔离、四层代际总账/签发/换锁屏障/断点策略/单步放行与改判管控 API、审计必填、15/60 超时升级永不自动放行、三档权限）。 | 迁移 `Batch*Spec` / `ShardedMultiStageWorkflowSpec` / `WorkflowReconciliationSpec` → **同 PR 删 `batch/*`, `batch.proto`, `batch-reference.conf`, `workflow/*` (`BatchModel.scala`)** | Wave 2a2 签收（**0 未决**） | 累计全量探针 + 单步零区占用/正交暂存/改判/Fork 侧分支负例 + 游标背压/CONWIP 联控负例 + 控制面鉴权隔离/审计/15-60 永不自动放行测试 + 运行时六门禁 |
| **Wave 2b2** | **双场景真 E2E**：银行 6-Area（`PipelineFlowFacade`，按 `salary-saving` 亲核生产口径配置注入）+ Fab 刻蚀（`ConstrainedFlowFacade`）真 Akka Persistence 跑通。<br>**`monarch-readside` 投影后端**：`ProjectionEnvelope`、四读表 + 两横切表 + 拆合边表 fold（SQLite WAL + 存储 SPI 起步、`TimelineView` 默认 30 天可配）、不变量 **I-1..I-10**（含 I-2 新公式）、10+1 只读 REST 快照 + SSE 增量流（`lastSeenSeq` / `SNAPSHOT_REQUIRED`）。<br>**监控与管控同页前端（段 A+B 合并交付）**：4K/12 区自适应、修复 6 必改、补齐 5 缺失、同页切换只读↔管控、L0 行内火花线 / L1 默认事件序拆合抽屉、零业务词。 | 无 | Wave 2b1 签收（**三项默认值已定案，0 未决**） | 双场景真 E2E 守恒逐项相等 + 投影重放==增量 + 杀进程续折一致 + 守恒破坏/未知事件/跳号停机负例 + 6 必改/5 缺失全过 + 业务词扫描 = 0 + 运行时六门禁 |
| **Wave 2c** | `monarch-core` + `monarch-persistence` + `monarch-control-plane` / `monarch-readside` 统一升 `0.4.0`（附剔除构建产物/副本后的真实活跃消费者清单，明破 MiMa）。 | **同 PR 删 `PersistentMonarch`、`operation/*`、`delivery/*` 与 `monarch-core` 旧 8 文件** | Wave 2b2 签收 | 全仓旧轨残留 = 0、独立 Credit 残留 = 0、核心业务词 = 0、全量门禁绿灯 |
| **Wave 3** | 多 JVM 崩溃恢复（含实体 + `monarch-control-plane` + `monarch-readside` 续折与票据查证）+ 门面复审瘦身 + QA 独立签收。 | 回抽公共样板入库 | Wave 2c 签收 | 多 JVM 崩溃恢复全过 + 扩展面报告复审 + QA 独立签收（明确不替代 Phase 2 `appssv-v2` 生产入口验收） |

---

### 4.1 Wave 2a1 详细执行清单（当前授权启动波次）

> **边界铁律**：本波仅做下方 4 项交付，**严禁提前写 `EquipmentManager` 改造、`ControlPlaneActor`、投影 fold 代码或监控前端页面**；本波不删除旧轨文件。

#### W2a1-T0（Step 0）：`monarch-core` 小尾巴收口 — 封堵 `LotNodesScope.copy`
- **修改范围**：[BreakpointPolicy.scala](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-core/src/main/scala/net/imadz/monarch/domain/BreakpointPolicy.scala) 及对应单测
- **改造要求**：将 `LotNodesScope` 改为普通 `final class`（或提供受控 `withScope` 校验方法并禁用绕过校验的编译器生成 `copy`），从编译期/类型层杜绝 `scope.copy(lotIds = Set.empty)` 或 `scope.copy(targetNodes = Set.empty)` 绕过非空约束。
- **必配验证**：补齐精确负例（`assertDoesNotCompile` 验 `copy` 不可绕过 + `equals`/`hashCode`/`toString` 行为保持），跑通 `monarch-core/scripts/monarch-core-gate.sh --tier2 --changed-since HEAD~1`。

#### W2a1-T1：`equipment_host.proto` 与 `EquipmentHost[In]` 双正交状态机及三时刻实现
- **修改范围**：`monarch-persistence` 新增 `src/main/protobuf/equipment_host.proto`、`equipment/EquipmentHost*.scala`、`equipment/EquipmentHostSerializer.scala` 等
- **改造要求**：
  1. **双正交状态机**：严格隔离 10 执行态 `EquipmentState` 与 4 物理占用段 `OccupancyPhase`（`Available / Occupied / StoppedAwaitingUnload / PostConditioning`）；硬前置：`Prepare` 与 `onPassivate` 仅在 `Idle && Available` 合法，否则精确拒 `HOST_OCCUPANCY_NOT_AVAILABLE:<phase>`；
  2. **三时刻与双纪元**：`ProcessingCompleted`（`TerminalReport` / `GracefulStop` / `Abort` 停稳落账，执行态回 `Idle`、占用段转 `StoppedAwaitingUnload`）、设备/EAP 自主上报的 `MaterialDeparted(eabId, taskRunEpoch, needsPostConditioning)`（此时 `taskRunEpoch` 失效；`false` 直达 `Available` 释放容量，`true` 进 `PostConditioning`）、`PostConditioningCompleted(eabId, taskRunEpoch)`（转 `Available` 释放容量）；两者统一以 `(eabId, taskRunEpoch)` 作幂等键，重复上报回 `AlreadyApplied`，过期纪元拒 `STALE_TASK_RUN_EPOCH`；`transitionEpoch` 专供 `Abort` 抢占中间态；
  3. **独立 `FeedbackAck` Outbox**：`ProcessingCompleted` 落账后将结果写入独立 Outbox 存储转发给 Lot，超时按同 `feedbackId` 幂等重发，**绝不阻塞设备回 `Available` 或接收下一批**；等待 Ack 期间普通 `Abort` 无物理对象；
  4. **P4 编解码与恢复查证**：使用显式 `EncodedPayload(codecTypeId, schemaVersion, bytes)`（零 Java 序列化/Jackson 反射、单信封上限默认 65536 可配、版本窗口校验）；`Started` 持久化 `Option[ExternalTicketRef]`，唤醒/崩溃统一走 `onRecoveryCompleted(RecoveryContext)`；
  5. **Gate-2 与连接复用/钝化**：`prepare` 失败落 `PrepareRejected` 回 `Idle`；连接复用与钝化三处置（`Retryable` / `Harmless` / `DangerousKeepAlive`）；
  6. **强制设备履历锚点与心跳失联**：宿主 journal 关键事件强制记录 5 项履历锚点（`equipmentId / areaId / eabId / enteredAt / departedAt`）；心跳失联超可配阈值转不确定查证态。

#### W2a1-T2：强制翻新旧 62 探针中的 5 条 `AwaitingFeedbackAck` 探针
- **必改清单**：`P1.host.awaitingAckHoldsCapacity`、`P3.handover.awaitingAckBeforeRelease`、`N09a`、`N09d`、`N11f`。
- **翻新口径**：改为验证「容量释放挂 `MaterialDeparted(needsPostConditioning=false)` 或 `PostConditioningCompleted`、绝不挂 `FeedbackAck`」及「Outbox 未收 `FeedbackAck` 时设备仍可回 `Available` 接下一批且超时按同 `feedbackId` 幂等重推」。

#### W2a1-T3（附带 P0 契约交付，只评审不实现）：事件名注册表 + 履历锚点清单 + 监控 DTO 对齐
- **交付位置**：`knowledge_base/monarch/` 下新增/归档单一契约文档（待 2a1 产出，供 2a2/2b1/2b2 共同遵循，零重复副本）。
- **评审内容**：
  1. **版本化事件名注册表**：为 5 类聚合（`WorkOrder | Lot | EquipmentManager | EquipmentHost | ControlPlane`）所有持久化事件定名与版本号（如 `MaterialDeparted.v1`、`LotHeld.v1`、`BreakpointPolicyUpserted.v1`、`RotationInitiated.v1`），**同步纳入拆合边事件**（`Split / Join / JoinWait / ReworkLoop / GroupingLoad`）；约定未知 `eventType` 在读侧 fail-closed 停机报警；
  2. **5 项履历锚点字段表**：钉死 `equipmentId / areaId / eabId / enteredAt / departedAt` 在各 journal 事件中的强类型字段名与必填规则（支撑 Containment 契约位与时间线下钻）；
  3. **投影 DTO 与核定指标契约对齐**：锁定 `ProjectionEnvelope`、四读表（`WorkOrderView / LotView / ControlPlaneView / EquipmentAreaView`）、两横切表（`TimelineView / InvariantViolationView`）与拆合边表（`SplitMergeEdge / BranchView`）字段形状，明确写入核定 6 必改口径（统一守恒 `d` 公式、CONWIP 含 `pendingBreakpoint`、`WAIT RATE = round(QUEUED / 已扣额)`、`BATCH QTY` 仅列 >0 件 PB、DEV 三处同源计数、LIVE/REPLAY 单一互斥状态）。

---

### 4.2 Wave 2a2 详细执行清单（`EquipmentManager` + `ControlPlaneActor` + `resource/*` 退场）

- **已闭环前置定案（2026-12-23 确认，0 未决）**：
  1. **`U-3` 换锁屏障超时、人工解锁与同组口子正式定案**（修正调研稿 2 处硬伤，与 REQ-5.4 / I-5 / Z3 `03-fencing.smt2` 完全一致）：
     - **代际初值**：定死 **`1L`**（与 `ControlPlaneLedger` 既有实现一致）；
     - **三档权限**：`MonitorReadOnly`（只读监控令牌）、`ControlOperator`（断点策略、单步放行/改判、常规换锁、运维钥匙签发）、`ControlAdmin`（高危专属：路 B 排除失联区提交、紧急向上跳号覆盖、`SystemScope` 全局换锁、密钥轮换/吊销）；
     - **三段分级超时（参数化可配，Wave 2a2 实测校准）**：默认 `30s` 标 `STUCK`（监控点名卡点区）并**对同一 `targetGeneration` 用新 `(now, proofExpiresAt)` 重签 `GEN|v1` 幂等重试**（防长 `STUCK` 期间 `proofExpiresAt` 过期触发 `TOKEN_EXPIRED`）→ `5 min` 升级告警运维 → **永不自动排除、永不自动提交**；
     - **人工解锁两条合法路径（严禁回滚已 Ack 区代际）**：
       - **路 A（安全默认）**：不回滚、不发新钥匙，持续重签重试等失联区补齐 Ack；若遇紧急安全事件（如密钥泄露）需越过卡死屏障，仅允许 `ControlAdmin` 显式发起**向上跳号** `jumpTo > targetGeneration` 覆盖（严格单调，零回退）；
       - **路 B（危险 · `ControlAdmin` 专属）**：排除失联区并提交，强制满足四条硬门禁：① **累计排除地板**（集群/scope 当前处于 `EXCLUDED` 的累计区数上限可配，默认 `1` 个区，防连续换锁逐个绕穿地板）；② **围栏确认三选一**（条件 ① 物理停机/网络隔离留证；条件 ② 旧令牌 TTL 已过期——**由 `ControlPlaneLedger` 记录换锁前该 scope `maxIssuedExpiresAt` 程序硬机检 `now > maxIssuedExpiresAt`**；条件 ③ 确认无在途且准入已关/显式接受风险留证）；③ **强审计事件**（必填 `operatorId`、`reason`、围栏方式 ①/②/③、证据引用、屏障快照、时刻，API+前端双校验，落 `CONTROL` 泳道不可变事件）；④ **排除区恢复强制追平**（`EXCLUDED` 区重启/重连时必须先同步最新签名 `GEN|v1` 账本并回 Ack，之后才允许开放准入，并落 `ExcludedAreaRejoined` 审计事件解除 `EXCLUDED`）；
     - **`monarch-core` 纯增量支撑（不破坏 Wave 1.5/1.6 任何既有签名）**：`ControlPlaneLedger` 增补 `resignActiveBarrierCommand`、`commitBarrierWithExclusions`、`supersedeActiveBarrier`、`recordExcludedAreaRejoined` 及 `maxIssuedExpiresAt` / `excludedAreas` 状态追踪。
  2. **银行生产容量配置亲核结果（已核实真线上代码 `salary-saving`，核心库仍零硬编码、全部经配置 API 传入）**：
     - 依据真线上配置 [salary-saving/executor/src/main/resources/conf/prod/application.conf](file:///Users/zhongdj/Workspaces/mad-polaris/salary-saving/executor/src/main/resources/conf/prod/application.conf#L167-L212) 与 Java 运行时（`ExecutorSetting.java`、`BatchCutter.java`、`EamsSystemServices.java`、`P2BService.java`、`QuotaService.java`、`SmsService.java`、`HttpHostClientActor.java`、`SftpSystemService.java`）：
       - `batch.size = 5000`（`prod`，`sit`/`uat` `250`，`dev` `500`）：SFTP 单文件批 / Lot 切批大小 = **5,000 items/batch**；
       - `p2b.http.batch = 200` & `quota.http.batch = 200`（线上 `Quota` 与 `P2B` 均走 `P2B_HTTP_BATCH = 200` + `BatchCutter`）：**UserQuotaReservation / FailureQuotaRelease / P2bNotify** 单次 HTTP 切锅（EAB）上限 = **200 items**，独立 `HttpHostClientActor` 并发连接基数 `10`（内部放宽 `20`），超时 `30s`（Actor `Await 15s`），重试 `3` 次；
       - `eams.http.batch = 20`（**重要勘误**：配置写 `20`，但线上 `ExecutorSetting.java` 未读取该键，实际 `EamsSystemServices.java` 为**逐条同步 XML 查证**，`HttpHostClientActor` 并发 `10`、超时 `30s`、重试 `3` 次）：**Reconfirm** 区 EAB 单锅可配 `1..20`（线上实测 `1`、配置上限 `20`），并发 `10`；
       - `SftpUpload` / `ResponsePollParse`：文件级 `5,000` items/EAB（1:1 映射 `ProcessBatch`），线上 `SftpSystemService` 单 Actor 顺序执行（`appssv-v2` 配置 `parallelism = 2`）；
       - `SmsService`（辅助提醒）：单批 `20` 条、内存队列 `100`、连接 `10`、超时 `3s`。
- **W2a2-T1：`EquipmentManager` 全量升级**：
  - Gate-1 `PreAdmissionValidator[In]` 扣额前预检（失败零扣额零入队，无需 `unregister`）；
  - 原子一步（准入 + 扣额 + 入区等待队列）与设备区反向回拉确定数量；
  - Gate-2 `Prepare` 失败三路容量账：`Retryable`（区内改派保额，受可配改派上限防活锁）、`Harmless`/改派耗尽（释额 + `unregister` + 本步回边禁 rework）、`Dangerous`（冻结容量进查证，核实未开工后才释额）；
  - `PostConditioningCompleted` / `MaterialDeparted(needsPostConditioning=false)` 释额注销；
  - `delegate` 读法 B 隔离、`GroupingPolicy` 两档（`WithinWorkOrder` 含尾批冲刷、`AcrossWorkOrdersByGroupKey` 禁改 `lotId` 零业务词）；
  - P5 区代际账本（验签 `GEN|v1` 落账并缓存原始证明，按收令时刻活跃宿主快照扇出，钝化宿主唤醒时凭缓存证明复验同步；**被标 `EXCLUDED` 重连/重启时先完成控制面同步才开放准入**）+ Manager 命令预检（验签/有效期/`AreaOpsTokenScope` 补偿项/区账过期代际拦截）；
  - **设备区零断点耦合红线**：`EquipmentManager` 严禁引入任何单步/断点字段或逻辑。
- **W2a2-T2：`ControlPlaneActor` 核心实现**：
  - 封装 `monarch-core` `ControlPlaneLedger` 为持久化 Actor（私钥仅内存注入、零进 journal/snapshot/日志）；
  - P5 三级分层屏障（`RotationInitiated` → 扇出 Manager → 收齐 `AreaGenerationUpdateAck` → `RotationCommitted` 解锁 `IssueToken`）+ 已定案 `U-3`（`30s` STUCK 重签重试 / `5 min` 告警升级 / 路 B 累计地板 + 条件 ② 机检 + 强审计 + `ExcludedAreaRejoined` / 紧急向上跳号覆盖）；
  - `AreaOpsTokenScope` 运维钥匙签发（短 TTL + 非空 `purpose` + 管控动作白名单 + 指纹审计）；
  - 接入 Wave 1.6 Lot/节点级断点策略下发/撤销命令（校验 `LotNodesScope` 非空，严禁生产全局单步）。
- **W2a2-T3：`InMemorySliceStore`（P2）与旧轨 `resource/*` 同 PR 退场**：
  - 实现 `SliceStore` SPI 内存测试实现并标记 `TestOnlySliceStore`（由 `ProductionWiringGuard` 阻断生产装配）；
  - 迁移 `Resource*Spec` 后**同 PR 删除 `resource/*`、`resource.proto`、`resource-reference.conf`**。

---

### 4.3 Wave 2b1 详细执行清单（`WorkOrderEntity` + `LotEntity` + `Feeder`/CONWIP + `monarch-control-plane` 独立进程）

- **W2b1-T1：`WorkOrderEntity` + 被动游标 `Feeder` + CONWIP 联控**：
  - Cluster Sharding `WorkOrderEntity`：P3 首次触发五态激活矩阵 + `activationKey` 热保留/墓碑 + 统一账本派生守恒总账；
  - **CONWIP 新公式落地**：`activeWipItems = inFlightItems + uncertainHeldItems + pendingBreakpointItems <= maxInFlightItems`（字节维同理，Fork 侧分支 `countsTowardConservation=false` 不重复计账）；明确记录并暴露 `feederBlockedBy: Conwip | FirstAreaFull | Starved | None`；
  - 被动游标 `Feeder`（WO-11/12/13）：`(sortKey, uniqueId)` 稳定排序 + 冻结 `epoch`；严格区分 `NotAccepted`（CONWIP 或首跳满，游标不推）与 `BusinessRejected`（落账并推游标）；验证统一守恒恒等式：
    - `total == scanned + unscanned`
    - `scanned == dispatched + businessRejected`
    - `dispatched == completed + failed + uncertain + inFlight + pendingBreakpoint`
- **W2b1-T2：`LotEntity`（S2 单根 + 断点闸门完整落账）**：
  - Cluster Sharding `LotEntity`（以 `originalLotId` 为根）：持久化 `LotConservationState`、Multi-Hold、`RouteFactory`（默认直通 vs 同步判定点、不可逆禁 rework）、异步 `Hold`/`Disposition`（F-03 正式事件）、兄弟到齐拆合（F-11，按 2a1 注册表发出拆合边事件）；
  - **Wave 1.6 单步/断点派发闸门完整落账（按返工后语义）**：
    - `pendingBreakpointDispatches` 持久化并计入 `EnvelopeBudget`；
    - 命中断点挂 `Held(reason=breakpoint)`，**不建 `ProcessBatch`、不注册设备区（设备区 0 容量）**；
    - 放行（`releaseBreakpointHold`）：**仅清断点 Hold**，传业务 Hold 精确拒 `BREAKPOINT_HOLD_NOT_FOUND` 且 `activeHolds` 不动；
    - `Step to next outcome`：放行本跳并在下一判定点自动再停；
    - 改判（`applyBreakpointDisposition`）：**绝不重复累加 `HistorySummary`**；若此时仍存在正交阻断（`!isRunnable`，如叠加业务 Hold 或 `awaitingToken`），改判算出的新下一跳**暂存待派发而不丢账、守恒与 CONWIP 绝不瞬跌**；
    - Fork 侧分支断点标记 `countsTowardConservation = false`，绝不双倍计账。
- **W2b1-T3：独立进程 `monarch-control-plane` 骨架与管控 API（Barry 裁决 4 落地）**：
  - 新增独立模块/启动入口 `monarch-control-plane`（生产默认独立进程部署；保留嵌入式 library 组装接口供单机开发/测试）；
  - **私钥隔离边界**：仅 `monarch-control-plane` 启动加载签名私钥与 `KeyRing`，向业务应用只暴露公钥验证器与远端签发/同步客户端；
  - **管控 HTTP/API 路由（独立鉴权、与监控只读路由物理隔离）**：
    - 四层代际账查询、换锁发起、换锁屏障进度、`U-3` 人工解锁接口；
    - 令牌签发（Lot 钥匙 + 短 TTL 运维钥匙 `AreaOpsTokenScope`）与运维钥匙指纹审计列表（**永不返回私钥或完整令牌**）；
    - 断点策略下发/撤销接口（仅接受 `LotNodesScope`，空 `lotIds`/`targetNodes` 或全局请求 fail-closed 拒码）；
    - 单步管控动作接口：`Release` / `Step to next outcome` / `ApplyDisposition`，**强制校验非空 `operatorId` 与 `reason`**，并写入 `CONTROL` 泳道审计事件；
    - **待放行队列超时监控与升级**：按停住时长排序，默认 **15 分钟提醒 / 60 分钟升级通知运维 / 永不自动放行**（阈值可配）。
- **W2b1-T4：旧轨 `batch/*` 与 `workflow/*` 同 PR 退场**：
  - 迁移 `Batch*Spec`、`ShardedMultiStageWorkflowSpec`、`WorkflowReconciliationSpec` 后，**同 PR 删除 `batch/*`、`batch.proto`、`batch-reference.conf` 与 `workflow/*`（`BatchModel.scala`）**。

---

### 4.4 Wave 2b2 详细执行清单（双场景真 E2E + `monarch-readside` 投影 + 监控前端段 A+B 合并交付）

- **已定案三项业界默认值（2026-12-23 确认，均经配置/SPI 可替换、零写死）**：
  1. **`monarch-readside` 读表存储**：默认**嵌入式 SQLite（WAL 模式，单写者投影线程 + 多并发只读查询，支持蓝绿文件原子切换重建）**，通过读表存储 SPI 抽象，规模上来后可零改 fold 切至 PostgreSQL；
  2. **`TimelineView` 热保留期**：默认 **`30 天`**（可配范围建议 `1–90 天`，对齐 Temporal Cloud 30 天标准执行历史保留期与基线 §3.1 `activationKey` 热保留窗口；超期审计事实仍完整留存在不可变 journal 归档中）；
  3. **拆合时间轴 L0/L1 默认展现**：**L1 抽屉默认横轴 = 事件序（`EVENT-ORDER`）**（一键切真时间并明示大跨度断轴/对数压缩），默认带宽编码 = **件数（`ITEMS`）**（一键切金额，禁双编码）；**L0 概览 = Lot 行内嵌路数徽标（`BR n · LIVE m · TERM k`）+ 12px 迷你火花线**（无分流不占位，零新增主屏面板）。
- **W2b2-T1：双场景真实 Akka Persistence E2E（库内自种，仅经门面装配）**：
  1. **银行 6-Area 存工资 E2E**（经 `PipelineFlowFacade`）：核实后生产容量配置、配置化 CONWIP、直通步（`SftpUpload`）+ 判定点（`ResponsePollParse`/`Reconfirm`）、Multi-Hold、Fork 并行、单步断点放行与人工改判、`needsPostConditioning=false` 直通释放、零 Fab 业务词；
  2. **Fab 刻蚀 E2E**（经 `ConstrainedFlowFacade`）：产线 CONWIP、Gate-1/Gate-2 三路容量账、交接班换锁接管、Abort→Unload→PostConditioning 释放、`DangerousKeepAlive`、单步断点零区占用放行与改判；
  3. 验证两场景产生的全量 journal 事件均符合 2a1 事件名注册表与 5 项履历锚点。
- **W2b2-T2：`monarch-readside` 投影引擎与只读 observable API**：
  - 可与 `monarch-control-plane` 同进程不同模块起步（路由、鉴权、存储严格隔离），支持零改造拆分为独立进程；
  - 消费统一 `ProjectionEnvelope`（`globalSeq` 连续协调、`(aggregateId, aggregateVersion)` 幂等去重；**未知 `eventType` 或 `aggregateVersion` 跳号均 fail-closed 停机报警，绝不静默跳过**）；
  - 纯函数 fold 维护四读表（`WorkOrderView / LotView / ControlPlaneView / EquipmentAreaView`）+ 两横切表（`TimelineView / InvariantViolationView`）+ 拆合边表（`SplitMergeEdge / BranchView`，跨工单攒锅仅标 `GroupingLoad` 绝不画 merge 边）；
  - **独立不变量校验 I-1..I-10**（任一违例写入 `InvariantViolationView` 并**停在该序号标红，停止后续折叠**）：
    - **I-1 工单守恒**：`T = unscanned + S`、`S = dispatched + businessRejected`、`dispatched = completed + failed + uncertain + inFlight + pendingBreakpoint`，`d == 0`（件数/金额双维）；
    - **I-2 CONWIP（新公式）**：`activeWipItems = inFlight + uncertainHeld + pendingBreakpointItems <= maxInFlightItems`（字节维同理，Fork 侧分支不双计）；
    - **I-3..I-9**：区占用等式（`已扣额 == 设备内 + 队列` 及出站/清理释放时序）、PB 行和与跨工单不改 `lotId`、代际单调与 `GEN`/`TOK` 隔离见证、Multi-Hold 正交与 `ReleaseHold`、判定点无超时默认成功、三时刻顺序与 `taskRunEpoch` 失效、激活幂等与终态无复活；
    - **I-10 拆合守恒**：`Σ活路件数 + Σ终态路件数 == Lot 总件数`（金额同维）；
  - **10+1 只读 API（路由层零写方法，独立只读令牌）**：`GET /monitor/health`、`/monitor/snapshot`、`GET /monitor/stream?lastSeenSeq=`（SSE 推全量行 patch、缺口发 `snapshot-required`、慢客户端退快照不拖投影）、`/monitor/work-orders/{id}`、`/monitor/lots/{id}`、`/monitor/lots/{id}/branches`、`/monitor/areas/{id}`、`/monitor/control-plane`、`/monitor/timeline`（强制带 `correlationId` 或 `aggregateId` 禁全表扫）、`/monitor/violations`、`/monitor/equipment/{id}/progress`（FDC 采样通道占位与低频心跳聚合）。
- **W2b2-T3：监控与管控同页前端（段 A + 段 B 合并交付）**：
  - 4K（3840×2160）高密度单屏，四模块（工单/路线/控制面/设备区）同屏跨栏联动 + 底部三泳道（`PHYSICAL / JUDGMENT / CONTROL`）时间线抽屉；区数由注册配置动态驱动（支持银行 6/12 区与 Fab 装配，严禁写死 12），区卡字号可读且支持展开逐台设备；UI 零自维护业务状态；
  - **强制修复核定版 6 必改**：
    1. 顶栏守恒 `d` 严格由 I-1 公式实时算出，禁硬写 `d=0` / `INVARIANT: PASS`（`d != 0` 标红）；
    2. `LIVE` / `REPLAY` 页面级单一互斥状态，REPLAY 整体禁用管控并明示原因，严禁同现；
    3. 区卡 DEV 数、标题总数、设备列表三者同源计数；
    4. 队列仅展示件数 > 0 的 PB，严禁出现 `0 items waiting`；
    5. CONWIP 条与公式含 `pendingBreakpoint`（且可辨识 Fork 侧分支不占额）；
    6. `HistorySummary` 时刻与时间线同源生成，禁拼凑；
  - **钉死设备区指标公式与交互**：`LOADED + QUEUED = 已扣额`、`WAIT RATE = round(QUEUED / 已扣额)`（已扣额为 0 时 0%）、`Σ BATCH QTY = QUEUED`；`ONLY-ABNORMAL` 筛选真实现；设备行执行态（10 态）× 物理占用段（4 段）双徽标并列 + 三时刻进度；`FeedbackAck Outbox` 明示「不阻塞设备与下一批」；
  - **补齐核定版 5 缺失**：
    1. 搜索 / 过滤 / 分页（工单、Lot、时间线，支撑 5000 件级 Lot）；
    2. 投影诚实性 UI（lag 超阈值降级态、断线显「停在 seq=N」、`SNAPSHOT_REQUIRED` 退快照）；
    3. 不变量违例视图（违例序号 / 规则号 / 期望 vs 实际）；
    4. FDC 采样曲线预留位（心跳正常呈现，高频曲线留 P2）；
    5. 管控模式交互与审计表单：同页切换只读↔管控（单独鉴权 + 顶栏变色）、断点策略下发/撤销表单（仅到 Lot+节点，无全局开关）、换锁发起入口、Paused-Lot Inspector 三要素（outcome 分组 / 已算下一跳 / 停住时长与命中策略）+ `Release / Step to next outcome / Disposition`（严禁「清任意 Hold」入口、改判后历史分格不变、正交阻断显示「已改判、待阻断清除」）、待放行队列 15/60 超时提醒与升级、每次管控强制填操作者+理由；
  - **拆合时间轴 L0/L1 与契约诚实标注**：L0 路数徽标 + 火花线、L1 抽屉分支泳道时间轴（事件序/真时间切换、件数/金额二选一禁双编码、EAB 切锅折叠、跨工单同锅仅标 `SAME-LOAD` 禁画 merge 边、规模护栏 ≤12/13–50/>50 截断明示）+ 下半事件表；`FutureHold` / `Containment` 诚实标注契约预留与 5/5 锚点齐备性；
  - **业务词零泄漏扫描**：前端与核心后端全量扫描 `MES|wafer|etch|recipe|quota|salary|SFTP|fab|bank` 必须 = 0。
- **W2b2-T4：正负例验收探针（精确完整值断言）**：
  - **正例**：双场景真事件全跑，顶栏 `d=0`、Lot 三数、区等式、拆合总和、`WAIT RATE` / `BATCH QTY` 求和逐项精确相等；断点零区占用；断线 60s 靠 `lastSeenSeq` 补齐；投影杀进程重启续折相等；全量重放 == 增量折叠；
  - **负例**：注入守恒破坏 → 停在违例序号标红；未知 `eventType` / 版本跳号 → 停机报警；REPLAY 下点管控 → 禁用明示；`LIVE`/`REPLAY` 同现 → 失败；传业务 Hold 放行 → `BREAKPOINT_HOLD_NOT_FOUND` 且 Hold 不动；0 件 PB 出现 → 失败；慢客户端退快照不拖投影；业务词扫描非零 → 失败。

---

### 4.5 Wave 2c 详细执行清单（单轨退场 + 升 `0.4.0`）

- **同 PR 退场清理（F-04 / P6）**：彻底删除 `PersistentMonarch`、`operation/*`、`delivery/*` 及 `monarch-core` 旧 8 文件与对应旧测试/proto/conf；
- **活跃消费者清点**：输出剔除构建产物/副本后的真实活跃消费者清单；
- **版本升级**：`monarch-core`、`monarch-persistence`、`monarch-control-plane`、`monarch-readside` 统一升 `0.4.0`（明破 MiMa）；
- **出口门禁**：旧轨残留扫描 = 0、独立 Credit 残留 = 0、核心业务词 = 0、全仓六门禁全绿。

---

### 4.6 Wave 3 与 Phase 2 / P3 边界

- **Wave 3（运行韧性与门面定型）**：
  - 双场景多 JVM 崩溃恢复（含实体 + `monarch-control-plane` + `monarch-readside` 杀进程续折、外部票据 `onRecoveryCompleted` 核查与断线补拉）；
  - 门面复审瘦身与公共样板回抽（变动计入 `extension-surface-report.mjs`）；
  - QA 独立签收。
- **明确不入 Wave 2–3（排入 Phase 2 / P3 单独拍板）**：
  - `appssv-v2` 真实生产入口验收（库内自种双场景 E2E 绝不替代生产入口验收）；
  - FDC 高频独立时序采样曲线（P2）；
  - `FutureHold` 通用质量触发引擎与 `Containment` L2 全屏 Genealogy Explorer 追回引擎（P3）；
  - 分层嵌套编排（REQ-1.3）与 Embedding Contract、多设备动态调度。

---

### 4.7 Wave 2 统一工程纪律（UB-Mode 单写者 + 六门禁 + 三栏汇报）

1. **UB-Mode 单写者闭环**：每波次按 `Step 1（防回退与留空声明）→ Step 2（最小实现 + 精确测试 + Commit）→ Step 3（Cleaner + Mutant 增量加固）→ Step 4（QA 全量门禁交付）` 顺序执行，不使用并行多 writer。
2. **运行时六门禁（`monarch-persistence` / `monarch-control-plane` / `monarch-readside`）**：
   - ① 编译零警告 + 全量测试绿灯；
   - ② 弱断言归零（`isRight|isLeft|include(|startWith|\.asInstanceOf` = 0，负例精确断言完整值或 `RejectCode(disposition, businessCode)`）；
   - ③ 纯净度与零泄漏（核心业务词 = 0、设备区零断点耦合、私钥零进业务应用/journal/日志）；
   - ④ CRAP 与覆盖率：`CCN <= 10, CRAP <= 15, Stmt >= 90%, Branch >= 85%`（同时报本波增量范围与全仓）；
   - ⑤ 变异门禁：`--max-compile-errors 0`，五数分报（`candidates / valid / compileErrors / killed / survived`），`valid == 0 && candidates > 0` 判 FAIL，运行时击杀率 `>= 85%`（`monarch-core` 保持 `>= 95%`）；
   - ⑥ 扩展面与静态扫描报告（含旧轨残留扫描与 Z3 回归）。
3. **三栏签收汇报格式**：每波次完成交付必须按 **设计结论 / 业务事实 / 代码错误** 三栏汇报，并附 **Commit Hash + 全部门禁原始命令输出**（严禁自报或凭推断宣称通过），经签收后再启动下一波次。
