# Monarch 0.4.0 反馈环演进与护栏固化历史（Ring 5 Guardrail Ratchet Ledger）

> 本文档完整记录 Monarch 0.4.0 从 Wave 1 到 Wave 2a2 历次 **Spec Review / Code Review / 门禁审计** 发现的结构性缺陷、根因定位、解决方案，以及每一条反例最终沉淀到 **编译器工具（`metarch-truthsrc`）**、**工程工作流（`ub-mode-workflow` / `AGENTS.md`）** 与 **确定性硬门禁（`--tier0..--tier3`）** 的精确落点。
>
> 核心原则（Ring 5 · Harness 演进元环）：**发现一类缺陷，绝不只靠手工补丁或口头提醒，必须把防线升级进工具、工作流与退出码=0 的永久门禁。**

---

## 1. 反馈环七次跃迁总览

```mermaid
flowchart LR
    E1["Epoch 1: Wave 1 / 1.5<br/>静态红线 + CRAP + 变异初建"] --> E2["Epoch 2: Wave 1.6<br/>断点不变量 + 私有构造防 copy"]
    E2 --> E3["Epoch 3: UB-Mode 工程化<br/>四级门禁 + 热 JVM + Z3 代数"]
    E3 --> E4["Epoch 4: Wave 2a1 审阅<br/>黑洞/竞态/分脑 + P0 三方对账"]
    E4 --> E5["Epoch 5: Ring 5 升级 I<br/>1 档 EARS + A x B 合图活性 SMT"]
    E5 --> E6["Epoch 6: Wave 2a2 审阅<br/>ES 鬼魂扇出/时钟偏差/有损序列化"]
    E6 --> E7["Epoch 7: Ring 5 升级 II<br/>ES 持久/瞬态 + Crash 边 + 4 步 Contract TCK"]
```

---

## 2. 历次 Review 发现 → 解决方案 → 工具/工作流/硬门禁落点全纪录

### Epoch 1 · Wave 1 / 1.5（`monarch-core` 领域模型与双 Facade 奠基）
- **关键提交**：`monarch-core@c8c992e`, `950041a`
- **Review 发现的问题（`C-01..C-07`）**：
  1. 单测大量使用 `isRight` / `isLeft` / `include(` / `startWith` / `.asInstanceOf` 弱断言，掩盖错误业务拒码并让变异体存活；
  2. `SliceDigest` 字符串分隔符拼接存在哈希碰撞；`RouteGraph` 裸 `String` ID / `Any` / `asInstanceOf` 导致参数串位；
  3. `PipelineStepBehavior` 默认 `Right(())` 掩盖未实现的 `onRecoveryCompleted`；Facade 硬编码 `1000/65536` 默认容量并静默丢弃调用方约束；
  4. `FeederCredit` / `LotAPlusState` / `AwaitingFeedbackAck` 与设备物理状态耦合，导致双账本漂移及慢 `FeedbackAck` 阻塞设备容量；
  5. `Map - key` 语法在 Scala 2.13 变异测试下与算术减号冲突引发编译错误。
- **解决方案**：
  - 全量改强类型 ID（`Ids.scala`）+ 二进制长度前缀 SHA-256 + 抽象 `onRecoveryCompleted` + 正交 10 态 `EquipmentState × 4 态 OccupancyPhase` + 独立 `FeedbackOutbox` + 统一 `.removed(key)`；
  - 彻底删除 `FeederCredit` 与 `LotAPlusState`（真单轨）。
- **固化落点**：
  - **硬门禁**：`monarch-core/scripts/monarch-core-gate.sh`（静态弱断言、Akka 导入、12 业务禁词、类型逃逸/退役概念、设备区断点零感知扫描）、`monarch-core/scripts/scala-crap-gate.mjs`（`CCN <= 8, CRAP <= 10`）、`monarch-core/scripts/scala-mutation-gate.mjs`（`>= 95%, compileErrors = 0`）、`monarch-core/scripts/extension-surface-report.mjs`；
  - **反例库**：`.agents/skills/ub-mode-workflow/references/monarch_guardrails_catalog.md`（`C-01..C-07`）。

---

### Epoch 2 · Wave 1.6（单步断点 Spec & Code Review）
- **关键提交**：`monarch-core@0c5e500`, `d49cf49`, `e9ab694`
- **Review 发现的问题（`C-08..C-12` + `copy` 绕过）**：
  1. `releaseBreakpointHold` 未校验 `reasonCode == Breakpoint`，误释放业务 Hold（`RISK_REVIEW`）并提前放行断点；
  2. `applyBreakpointDisposition` 误复用 `updateNodeSummary`，伪造物理执行次数与 `VERIFICATION_BUDGET_EXHAUSTED`；
  3. 当 Lot 仍处于正交 `bizHold` 或 `awaitingToken`（`!isRunnable`）时，放行派生批次直接流出导致账本守恒归零与崩溃丢单；
  4. `ForkDispatch` 多分支断点重复计入 `pendingBreakpointItems` 与 CONWIP；
  5. `LotNodesScope` 虽有私有构造，但 Scala `case class` 自动生成的 `.copy(...)` 可绕过空集合校验构造非法空范围。
- **解决方案**：
  - `releaseBreakpointHold` 严格校验 `Breakpoint` 归属；`applyDispositionDecisions` 禁止污染 `historySummary`；`!isRunnable` 派生批次继续停泊等待；`countsTowardConservation` 区分主/侧分支；
  - `LotNodesScope` 改用 `sealed abstract case class` 彻底封死 `.copy(...)` 绕过。
- **固化落点**：
  - **代码与类型系统**：`monarch-core/src/main/scala/net/imadz/monarch/domain/`（`LotNodesScope`、`LotConservationState`）+ 编译期 `assertDoesNotCompile` 负例；
  - **工作流与反例库**：`.agents/skills/ub-mode-workflow/references/monarch_guardrails_catalog.md`（`C-08..C-12`）。

---

### Epoch 3 · UB-Mode 工程化与门禁基础设施 Review
- **关键提交**：`monarch-core@7426f62`, `bd55089`; `monarch-persistence@0dbcc77`, `b88a28e`
- **Review 发现的问题（`R-05` 及工作流失效模式）**：
  1. 多子代理角色扮演导致传话失真、协调冲突与“口头 QA”伪专业化；
  2. `WarmJvmWorker` 未持续排空 `proc.stderr` 导致管道写满死锁；
  3. `mimaReportBinaryIssues` 跑在 Scoverage 插桩产物上触发大量假阳性；
  4. `--changed-since` 命中 0 文件时静默返回成功（假绿）；
  5. 逻辑非 `!` 变异算子误伤 Akka Typed 中缀发送算子 `ref ! msg` 造成变异编译错。
- **解决方案**：
  - 确立单写者四步闭环（UB-Mode Lite：Specify → Implement → `/clear` 换棒 → Clean & Harden → Verify）与四级分层门禁（`--tier0..--tier3`）；
  - 持续排空 `stderr`；MiMa 严格置于后段无插桩 `clean; test; mimaReportBinaryIssues`；`--changed-since` 0 命中默认 fail-closed（需显式 `--allow-empty`）；`!` 变异算子限定为前缀一元非。
- **固化落点**：
  - **工作流**：`.agents/skills/ub-mode-workflow/SKILL.md`、`.agents/skills/ub-mode-workflow/resources/ub_mode_template.md`、`monarch-core/AGENTS.md`、`monarch-persistence/AGENTS.md`；
  - **硬门禁**：`monarch-core/scripts/monarch-core-gate.sh`、`monarch-persistence/scripts/monarch-persistence-gate.sh`、`monarch-persistence/scripts/scala-mutation-gate.mjs`、`knowledge_base/monarch/z3_pilot/01..04.smt2`（4 组纯代数不变式 Z3 证明）。

---

### Epoch 4 · Wave 2a1 `EquipmentHost` Code & Runtime Review
- **关键提交**：`monarch-persistence@44e1cf0`, `1194777`
- **Review 发现的问题（`R-06..R-10`）**：
  1. **状态黑洞 1**：`PrepareRejected(HoldForVerification)` / `StartFailed` 进入 `(Idle, Occupied)` 后无任何显式解冻退出命令，且崩溃恢复时因 `execState == Idle` 把 `frozenInput` 置 `None`；
  2. **状态黑洞 2**：`Aborting` 崩溃重启后瞬态 `inFlightHookActive = false`，但重试 `AbortCommand` 误返回 `AlreadyApplied` 不重驱 `abort()`，导致永久卡死；
  3. **异步竞态**：`RequestPassivate` / `PassivateRetryTick` / `PassivateHookSettled` 缺互斥锁与纪元校验，迟到回调在并发 `Prepare` 后 `.thenStop()` 杀掉在途宿主；
  4. **超时分脑与不诚实停机**：`transitionTimeout` 未持久化推进 `transitionEpoch`，迟到 Future 覆盖新态；`Abort`/`GracefulStop` 失败伪造 `StoppedAwaitingUnload`；
  5. **契约漂移**：P0 文档一行打包多事件、时间线泳道名漂移、`PauseFailed` 误污染 `heartbeatLost`、未校验 `departedAtMillis >= enteredAtMillis`。
- **解决方案**：
  - 新增带审计解冻 `ResolveVerificationCommand`；引入 `inFlightHookActive`、`passivating` + `passivateEpoch`、`TransitionTimedOutRecorded`；停机失败保持未停稳查证态 + `DangerousKeepAlive`；
  - 编写 P0 契约三方机器对账脚本。
- **固化落点**：
  - **硬门禁**：`monarch-persistence/scripts/verify-p0-contract.mjs`（接入 `--tier0`，强制 1:1 事件表、一行一事件、唯一三泳道 `{PHYSICAL, JUDGMENT, CONTROL}`、U-3 与 I-1..I-10 / DTO 字段对账）；
  - **反例库**：`monarch-persistence/AGENTS.md`（`R-06..R-10`）、`.agents/skills/ub-mode-workflow/references/monarch_guardrails_catalog.md`。

---

### Epoch 5 · Wave 2a1 后 Ring 5 元升级（告别手写 `.smt2` 与口头 Spec）
- **关键提交**：`metarch-truthsrc@fb264d24`; `monarch-core@73666b7`; `monarch-persistence@e615ce1`
- **发现的系统性痛点**：
  1. Spec 停留在聊天记录，基线 `REQ-*`、业务规则与 ScalaTest 单测之间无机器追溯；
  2. 手写状态机 `.smt2`（如 `05-host-liveness-and-crash.smt2`）与真实规格双份维护易漂移；单命令切片 SMT 只能查单跳缺口/冲突，看不到跨多切片的状态黑洞。
- **解决方案**：
  - 在 `metarch-truthsrc` 新增全聚合多切片 `A × B` 合图活性证明（`QF_AUFLIA` 反向可达不动点），直接从 `.ears` 自动编译证明零黑洞；
  - 建立 **1 档轻量切片 EARS + 共享符号表（`monarch_types.json`）+ `REQ-*` SHA-256 指纹锁 + `.feature` 锁 + ScalaTest `@spec:` 锚点** 全链路追溯，并删除手写状态机 `.smt2`。
- **固化落点**：
  - **编译器工具**：`metarch-truthsrc/lib/ears/smt-liveness.mjs`、`metarch-truthsrc/lib/ears/cli.mjs`；
  - **共享规约与硬门禁**：`knowledge_base/monarch/slice_specs/monarch_types.json`、`knowledge_base/monarch/slice_specs/req_anchor.lock.json`、`knowledge_base/monarch/slice_specs/verify-slice-traceability.mjs`，同步接入 `monarch-core-gate.sh --tier0` 与 `monarch-persistence-gate.sh --tier0`；
  - **工作流**：`.agents/skills/ub-mode-workflow/SKILL.md` Stage 1 实体生命周期闭环协议。

---

### Epoch 6 · Wave 2a2 Step 3 & 人工终审 Code Review
- **关键提交**：`monarch-core@f045917`; `monarch-persistence@e1b6495`, `3d66cef`
- **Review 发现的问题（Step 3 自查 + 终审 4 项实质缺陷）**：
  1. **`ControlPlaneLedger.supersedeActiveBarrier` 缺同作用域守卫**：Road A 紧急跳号可跨作用域覆盖已部分 Ack 的旧屏障；
  2. **`EquipmentManager` 鬼魂扇出死循环 + `GEN|v1` 过期卡死 + 恢复态 `admissionMode` 漂移**：`AreaGenerationSynced` 持久化 `pendingFanoutHosts` 但 `completeFanoutNow` 仅清内存，重启遇已过期 `GEN|v1` 触发无限 `TOKEN_EXPIRED` 重试；`stillLive.isEmpty` 漏置 `admissionMode = Open`；
  3. **`ControlPlaneActor` 一次性定时器时钟偏差丢单**：`StuckTimerKey` / `EscalateTimerKey` 用单调时钟 `startSingleTimer` 调度，若墙钟 `clock()` 滞后 1ms，`handleMarkStuck` / `handleEscalate` 拒 `*_THRESHOLD_NOT_ELAPSED` 给 `ignoreRef` 且不再重挂，屏障永久失活；
  4. **`EquipmentManager.handlePrepareFailed` 未拦截已 `heldForVerification` 批次**：可被 `Harmless` 绕过查证冻结直接释容，违背 EARS `EM_PREPFAIL_UNKNOWN`；
  5. **`EquipmentManagerSerializer` 有损往返序列化**：`AreaPrepareFailedAccountedPO` 丢弃 `remainingAttempts` 与 `processBatchIds`，单测恰好传入 `0` 与 `Vector.empty` 掩盖了数据丢失；
  6. **细节漏洞**：`verifyCrossWorkOrderLotIntegrity` 漏检 `customBuilder` 重复 `processBatchId`；`ControlPlaneSerializer.barrierMetaToProto` 对非法 `RotationCommitted` 静默降级为 `PhaseInitiated`。
- **解决方案**：
  - `requireSameBarrierScope` fail-closed 拒 `GENERATION_SCOPE_MISMATCH`；
  - `EquipmentManager`：`onRecoveryCompleted` 过滤过期 proof + `stillLive.isEmpty` 置 `Open` + 遇 `TOKEN_EXPIRED` 停周期重试 + 唤醒追平不发过期 proof；`handlePrepareFailed` 拦截 `heldForVerification`；`verifyCrossWorkOrderLotIntegrity` 校验 `distinct.size`；
  - `ControlPlaneActor`：新增 `onThresholdOrRearm`，内部一次性定时器未到阈值自动重挂；
  - `equipment_manager.proto` 补字段 `8/9` 并用非零非空哨兵值做无损往返测试；`ControlPlaneSerializer` 改 fail-closed 抛异常。

---

### Epoch 7 · Wave 2a2 后 Ring 5 元升级（堵死 4 类深层漏网根因）
- **关键提交**：`metarch-truthsrc@8580b6cb`, `4f5a590c`; `monarch-persistence@35dfd5b`
- **根因诊断（为什么 Epoch 5 的 EARS + `A × B` + 追溯全绿却漏了这 4 类问题？）**：
  1. **ES 持久态 vs 瞬态未建模**：`monarch_types.json` 未区分 `durable` / `transient`，EARS 允许无事件命令改写状态，活性证明缺少隐式 `Crash` 边；
  2. **TTL 过期与内部异步驱动器未进切片**：缓存凭证过期（`TimeElapsed`）与一次性定时器（`*TimerTick`）、`pipeToSelf` 回调（`*ReplyAdapted`）被抽象掉了；
  3. **析取合并拒码 + 仅检注释标签**：1 条 `[EM_PREPFAIL_UNKNOWN]` 用 `or` 打包 4 个拒因，测 1 个贴 `// @spec:` 即过门禁，代码漏分支与测试漏 `post:` 断言被完全遮蔽；
  4. **单切片 Z3 Witness 缺枚举域约束 + Codec 零值样例盲区**：未自动注入 `enumValues` 导致 witness 出现 `""`；序列化测试用 `0`/`Vector.empty` 掩盖丢字段。
- **升级落地位置（工具 + 工作流 + 硬门禁闭环）**：
  1. **编译器与验证器（`metarch-truthsrc`）**：
     - `metarch-truthsrc/lib/ears/es-contract-rules.mjs` & `binder.mjs`：
       - `--types` 自动注入 `enumValues` 闭合枚举域；
       - 新增 ES 诚实性硬报错 **`EARS_DURABLE_MUTATION_WITHOUT_EVENT`**（支持守卫/公理蕴含常量恒等推导）；
       - 新增 **`--strict-reject-branches`**（`EARS_DISJUNCTIVE_REJECT`，强制 1 拒因 = 1 `[RULE_ID]`）；
     - `metarch-truthsrc/lib/ears/smt-encoder.mjs` & `clarification-card.mjs`：支持字段 `min`/`max` 边界与小模型 Witness 收敛（`|v| <= 16` 优先，不损无界证明完备性）；
     - `metarch-truthsrc/lib/ears/smt-liveness.mjs`：自动对 `persistence: "transient"` 字段注入隐式 `Crash` 边，校验 `CRASH_AXIOM_VIOLATION` 与 `CRASH_BLACK_HOLE_SINK`（输出 `crash=checked`）；
     - `metarch-truthsrc/lib/ears/test-ir.mjs` + `emitters/scala-contract-tck.mjs` + `emitters/scala-scalatest.mjs` + `cli.mjs`：新增 **`emit-tests --scala-mode contract-trait`**，生成不可篡改的 4 步闭环可执行 `*EarsContractSpec.scala`（`before` 前置自检 + 精确 `Outcome` + 全量 `post:` 断言含 `arith` 算术求值）；
     - 永久回归探针：`metarch-truthsrc/test/ears-contract-tck-and-es-gates.test.mjs`。
  2. **工作流与反例库**：
     - `.agents/skills/ub-mode-workflow/SKILL.md`（Stage 1 升级）；
     - `.agents/skills/ub-mode-workflow/resources/ub_mode_template.md`；
     - `.agents/skills/ub-mode-workflow/references/monarch_guardrails_catalog.md`（追加 `R-11..R-13`）；
     - `monarch-persistence/AGENTS.md`（追加 `R-11..R-13` 与 Wave 2b1 Contract TCK 规程）。
  3. **硬门禁**：
     - `knowledge_base/monarch/slice_specs/monarch_types.json`：全 5 聚合标注 `persistence: "durable" | "transient"` + `resetValue` + `min`；
     - `knowledge_base/monarch/slice_specs/verify-slice-traceability.mjs`：校验锁定 `*EarsContractSpec.scala` 的 `sourceSha256` 新鲜度及具体 Driver 子类接线（缺 Driver 报 `UNWIRED_CONTRACT_TCK`）；
     - `monarch-persistence/scripts/monarch-persistence-gate.sh`：`--tier0` 对 `wave_2b*` / `wave_2c*` 自动追加 `--strict-reject-branches` 强门禁。

---

## 3. 当前护栏资产全景索引（按层查阅）

| 层次 | 文件路径 | 核心职责与防线 |
| :--- | :--- | :--- |
| **编译器 / 形式验证** | `metarch-truthsrc/lib/ears/es-contract-rules.mjs` | `enumValues` 自动闭合、`EARS_DURABLE_MUTATION_WITHOUT_EVENT`、`EARS_DISJUNCTIVE_REJECT` |
| **编译器 / 形式验证** | `metarch-truthsrc/lib/ears/smt-liveness.mjs` | 全聚合 `A × B` 合图活性 + 隐式 `Crash` 恢复边（`BLACK_HOLE_SINK` / `CRASH_BLACK_HOLE_SINK`） |
| **编译器 / 测试生成** | `metarch-truthsrc/lib/ears/test-ir.mjs` & `emitters/scala-contract-tck.mjs` | `emit-tests --scala-mode contract-trait` 锁定 4 步可执行 `*EarsContractSpec.scala` |
| **编译器回归护栏** | `metarch-truthsrc/test/ears-liveness.test.mjs` & `ears-contract-tck-and-es-gates.test.mjs` | Ring 5 永久回归测试套件 |
| **工作流规范** | `.agents/skills/ub-mode-workflow/SKILL.md` & `resources/ub_mode_template.md` | 单写者四步闭环、Step 1 强制停机审阅、实体生命周期闭环协议 |
| **项目契约 & 反例** | `monarch-core/AGENTS.md`, `monarch-persistence/AGENTS.md`, `references/monarch_guardrails_catalog.md` | `C-01..C-12` 与 `R-01..R-13` 反例索引与绝对红线 |
| **共享真源与追溯** | `knowledge_base/monarch/slice_specs/{monarch_types.json,req_anchor.lock.json,verify-slice-traceability.mjs}` | `REQ-*` 指纹锁、符号表持久性声明、`.feature` & Contract TCK 防篡改锁 |
| **P0 契约对账** | `monarch-persistence/scripts/verify-p0-contract.mjs` | 63 事件 1:1 三方对账、三泳道 `{PHYSICAL, JUDGMENT, CONTROL}`、U-3/I-1..I-10/DTO |
| **主门禁入口** | `monarch-core/scripts/monarch-core-gate.sh`, `monarch-persistence/scripts/monarch-persistence-gate.sh` | `--tier0`（秒级静态+Z3+EARS+P0）、`--tier1`、`--tier2`（增量 CRAP/MiMa/热 JVM 变异）、`--tier3`（全量准出） |

---

## 4. Wave 2b1 Spec Review 停机检查清单

**是的，Wave 2b1 会在写任何业务 Scala 代码之前强制停下来等你 Review Spec。**

依据 [monarch-persistence/AGENTS.md](file:///Users/zhongdj/Workspaces/mad-polaris/monarch-persistence/AGENTS.md#L33-L37) §3 Step 1 与 [ub-mode-workflow/SKILL.md](file:///Users/zhongdj/Workspaces/mad-polaris/.agents/skills/ub-mode-workflow/SKILL.md#L56-L73) Stage 1，执行 Agent 完成 Step 1 后**必须落盘并停机等待人类明确签字**。届时只需重点审阅以下 5 项落盘产物：

1. **Slice Packet 边界声明**：本波触及的 `REQ-*`、`F-xx` 禁区、全部参数化留空项（如 15m/60m 断点升级定时器阈值、CONWIP 上限、零写死默认值），以及旧轨 `resource/*` & `batch/*` 退场范围。
2. **`monarch_types.json` 的 ES 持久/瞬态表**：核对 `WorkOrder` / `Lot` 每个离散状态字段是否正确标注 `persistence: "durable" | "transient"`、`resetValue` 与 `enumValues`（以及 `liveness.goal`）。
3. **切片完整性（重点盯 3 类容易漏的边）**：
   - 正常命令 + `OnRecoveryCompleted.ears`；
   - 内部异步驱动器独立切片（特别是 `cp.BreakpointWaitEscalated.v1` 的 15m/60m 一次性/周期定时器提前触发重挂）；
   - 如涉及令牌/租约缓存，是否建模 `proofFresh` + `TimeElapsed` 边。
4. **`--tier0` 机器预审绿灯证据**：确认 `wave_2b1/*.ears` 已通过 `--strict-reject-branches`（1 拒因 = 1 `[RULE_ID]`）、零 `EARS_DURABLE_MUTATION_WITHOUT_EVENT`、且 `WorkOrder.__Liveness` / `Lot.__Liveness` 均达到 `reachable=N/N, crash=checked`。
5. **生成的锁定 `.feature` 与 `*EarsContractSpec.scala` 样本**：抽检 Z3 witness 数值是否合理（无空串、小整数可构造），确认 `before` / `outcome` / `post:` 断言与业务预期完全一致后再放行进入 Step 2 写代码。
