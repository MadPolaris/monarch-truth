# Machine-Generated Cartesian State x Action Coverage Matrix

> **DO NOT HAND-EDIT.** Generated deterministically by `truthsrc coverage-matrix` from `monarch_types.json` + `.ears` + Z3 `QF_AUFLIA`.
> **Overall Verdict**: **PASS** (8 aggregates).

## 1. Per-Aggregate Cartesian Matrix Summary (`Valid Discrete States x Actions`)

| Aggregate | Role | Raw States | Pruned (Z3 Axioms) | Valid States | Actions (`Cmd+Crash+Term`) | Total Raw Cells | Evaluated Cells | Gap Cells | Deadlocks | Crash Violations | Last-Blocker (`dist=1`) | Proven Proj | Assumptions | Verdict |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `ControlPlane` | `es-aggregate` | 384 | 300 | 84 | 17 (15+2) | 6528 | 1428 | 0 | 0 | 0 | 24 | 4 | 2 | PASS |
| `EquipmentHost` | `es-aggregate` | 80 | 66 | 14 | 10 (8+2) | 800 | 140 | 0 | 0 | 0 | 3 | 10 | 2 | PASS |
| `EquipmentManager` | `es-aggregate` | 32 | 8 | 24 | 11 (9+2) | 352 | 264 | 0 | 0 | 0 | 8 | 7 | 4 | PASS |
| `Lot` | `es-aggregate` | 12288 | 11710 | 578 | 17 (15+2) | 208896 | 9826 | 0 | 0 | 0 | 76 | 17 | 1 | PASS |
| `MonitorUi` | `ui` | 480 | 420 | 60 | 6 (4+2) | 2880 | 360 | 0 | 0 | 0 | 16 | 10 | 3 | PASS |
| `ReadSideApi` | `readside` | 24 | 9 | 15 | 6 (4+2) | 144 | 90 | 0 | 0 | 0 | 6 | 3 | 4 | PASS |
| `ReadSideProjection` | `readside` | 96 | 48 | 48 | 7 (5+2) | 672 | 336 | 0 | 0 | 0 | 18 | 37 | 4 | PASS |
| `WorkOrder` | `es-aggregate` | 40 | 28 | 12 | 9 (7+2) | 360 | 108 | 0 | 0 | 0 | 2 | 20 | 7 | PASS |

## 2. Projection Assumptions Requiring Human Adjudication (Non-Proof Abstractions)

| Aggregate | Field | Kind | Classification | Rationale / Assumption |
| :--- | :--- | :--- | :--- | :--- |
| `ControlPlane` | `maxExcludedAreas` | `int` | `ASSUMPTION` | configured positive exclusion budget (>=1); assumed static during liveness transitions |
| `ControlPlane` | `maxIssuedExpiresAtMillis` | `int` | `ASSUMPTION` | unbounded monotonic issued-token expiry watermark; assumed orthogonal to barrier/breakpoint liveness |
| `EquipmentHost` | `keepAliveAlert` | `bool` | `ASSUMPTION` | alert flag raised on timeout/abort failure; assumed orthogonal to Idle&&Available occupancy liveness goal |
| `EquipmentHost` | `outboxEnqueued` | `bool` | `ASSUMPTION` | decoupled FeedbackOutbox enqueue marker (R-01); assumed never to block host capacity release or liveness goal |
| `EquipmentManager` | `maxItems` | `int` | `ASSUMPTION` | configured positive area item cap (>=1); assumed static during liveness transitions |
| `EquipmentManager` | `maxBytes` | `int` | `ASSUMPTION` | configured positive area byte cap (>=1); assumed static during liveness transitions |
| `EquipmentManager` | `maxBatchItems` | `int` | `ASSUMPTION` | configured positive max single-batch item cap (>=1); assumed static during liveness transitions |
| `EquipmentManager` | `maxConcurrentBatches` | `int` | `ASSUMPTION` | configured positive concurrency cap (>=1); assumed static during liveness transitions |
| `Lot` | `historyVisitCount` | `int` | `ASSUMPTION` | monotonic node visit counter; assumed orthogonal to Terminal closure (verified per-slice in SettleFeedback) |
| `MonitorUi` | `timelineAxisMode` | `enum` | `ASSUMPTION` | UI drawer display axis toggle (EventOrder/WallTime); orthogonal to Live/ReadOnly/Connected goal |
| `MonitorUi` | `bandwidthEncoding` | `enum` | `ASSUMPTION` | UI drawer display bandwidth toggle (Items/AmountMinor); orthogonal to Live/ReadOnly/Connected goal |
| `MonitorUi` | `conservationRedAlert` | `bool` | `ASSUMPTION` | visual alert flag derived from live d != 0; orthogonal to Live/ReadOnly/Connected goal |
| `ReadSideApi` | `maxSseClients` | `int` | `ASSUMPTION` | configured positive SSE client limit; >= 1 verified by AX-API-BOUNDS |
| `ReadSideApi` | `maxBodyBytes` | `int` | `ASSUMPTION` | configured positive R-19 body limit; >= 1 verified by AX-API-BOUNDS |
| `ReadSideApi` | `maxWorkers` | `int` | `ASSUMPTION` | configured positive R-19 thread limit; >= 1 verified by AX-API-BOUNDS |
| `ReadSideApi` | `maxPageLimit` | `int` | `ASSUMPTION` | configured positive pagination upper bound (api.limits.maxPageLimit); >= 1 verified by AX-API-BOUNDS |
| `ReadSideProjection` | `conwipMaxInFlightItems` | `int` | `ASSUMPTION` | configured positive integer capacity cap; does not gate phase liveness |
| `ReadSideProjection` | `conwipMaxInFlightBytes` | `int` | `ASSUMPTION` | configured positive integer byte capacity cap; does not gate phase liveness |
| `ReadSideProjection` | `areaMaxItems` | `int` | `ASSUMPTION` | configured positive integer area item cap; does not gate phase liveness |
| `ReadSideProjection` | `areaMaxBytes` | `int` | `ASSUMPTION` | configured positive integer area byte cap; does not gate phase liveness |
| `WorkOrder` | `hasTotalRegisteredItems` | `bool` | `ASSUMPTION` | static WorkOrder registration flag; assumed unchanged during phase liveness (checked per-slice by Z3) |
| `WorkOrder` | `totalRegisteredItems` | `int` | `ASSUMPTION` | static registered total items; conservation checked per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `WorkOrder` | `hasTotalRegisteredAmountMinor` | `bool` | `ASSUMPTION` | static WorkOrder amount registration flag; assumed unchanged during phase liveness (checked per-slice by Z3) |
| `WorkOrder` | `totalRegisteredAmountMinor` | `int` | `ASSUMPTION` | static registered total amountMinor; conservation checked per-slice by Z3 |
| `WorkOrder` | `maxInFlightItems` | `int` | `ASSUMPTION` | configured CONWIP max items cap (>=1); assumed static during phase liveness |
| `WorkOrder` | `maxInFlightBytesEnabled` | `bool` | `ASSUMPTION` | configured CONWIP byte-cap toggle; assumed static during phase liveness |
| `WorkOrder` | `maxInFlightBytes` | `int` | `ASSUMPTION` | configured CONWIP max bytes cap (>=1); assumed static during phase liveness |

## 3. Per-Aggregate Derived Column Provenance & Action Distributions

### Aggregate: `ControlPlane` (`PASS`)

- **Goal**: `cp.barrierPhase == "None" and cp.exclusionState == "Healthy" and not cp.barrierActive and not cp.barrierDriverActive and not cp.bpWaitTracked and not cp.bpWaitTimerActive`
- **Z3 Pruning Proof Axioms**: `[AX-CP-1]`, `[AX-CP-BARRIER-SYNC]`, `[AX-CP-BP-TIMER]`, `[AX-CP-DRIVER]`, `[AX-CP-EXCL]`, `[AX-CP-PHASE-ENUM]`, `[AX-CP-TARGET]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `barrierActive` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `barrierPhase` | `enum` | `durable` | `None \| Initiated \| Stuck \| Escalated` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `exclusionState` | `enum` | `durable` | `Healthy \| HasExcluded` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `barrierDriverActive` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `currentGen` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic cluster generation >= 1 via AX-CP-1 and per-slice Z3 |
| `targetGen` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded target rotation generation coupled to barrierActive via AX-CP-TARGET |
| `pendingAreasCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded pending barrier area ack counter coupled to barrierActive via AX-CP-TARGET |
| `excludedAreasCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded excluded area counter coupled to matrix enum exclusionState via AX-CP-EXCL |
| `maxExcludedAreas` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive exclusion budget (>=1); assumed static during liveness transitions |
| `maxIssuedExpiresAtMillis` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | unbounded monotonic issued-token expiry watermark; assumed orthogonal to barrier/breakpoint liveness |
| `bpWaitTracked` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `bpWaitTimerActive` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `bpWaitLevel` | `enum` | `durable` | `None \| Remind15m \| Escalated60m` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `ControlPlane.BreakpointWaitTimerTick` | `bpWaitTracked`, `bpWaitTimerActive`, `bpWaitLevel` | ACCEPT:84 | 0 |
| `ControlPlane.ClearBreakpointWait` | `bpWaitTracked`, `bpWaitTimerActive`, `bpWaitLevel` | ACCEPT:84 | 0 |
| `ControlPlane.EscalateBreakpointWait` | `bpWaitTracked`, `bpWaitTimerActive`, `bpWaitLevel` | ACCEPT:14, ACCEPT_OR_REJECT:28, REJECT:42 | 0 |
| `ControlPlane.EscalateRotation` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT:24, ACCEPT_OR_REJECT:24, REJECT:36 | 0 |
| `ControlPlane.InitiateRotation` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:12, REJECT:72 | 0 |
| `ControlPlane.IssueToken` | `barrierActive` | ACCEPT_OR_REJECT:12, REJECT:72 | 0 |
| `ControlPlane.MarkRotationStuck` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT:48, ACCEPT_OR_REJECT:24, REJECT:12 | 0 |
| `ControlPlane.OnRecoveryCompleted` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive`, `bpWaitTracked`, `bpWaitTimerActive`, `bpWaitLevel` | ACCEPT:66, PRUNED_SLICE_AXIOM(AX-CP-1,AX-CP-BARRIER-SYNC,AX-CP-DRIVER,AX-CP-TARGET,AX-CP-EXCL,AX-CP-BP-TIMER):18 | 0 |
| `ControlPlane.RecordAreaAck` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:72, REJECT:12 | 0 |
| `ControlPlane.RecordExcludedAreaRejoined` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:6, REJECT:78 | 0 |
| `ControlPlane.RemoveBreakpointPolicy` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:84 | 0 |
| `ControlPlane.SupersedeRotation` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:72, REJECT:12 | 0 |
| `ControlPlane.TrackBreakpointWait` | `barrierPhase`, `barrierDriverActive`, `barrierActive`, `bpWaitTracked`, `bpWaitTimerActive`, `bpWaitLevel` | ACCEPT_OR_REJECT:48, PRUNED_SLICE_AXIOM(AX-CP-BARRIER-SYNC,AX-CP-DRIVER,AX-CP-BP-TIMER):18, REJECT:18 | 0 |
| `ControlPlane.UnlockBarrierWithExclusions` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:48, REJECT:36 | 0 |
| `ControlPlane.UpsertBreakpointPolicy` | `barrierPhase`, `exclusionState`, `barrierDriverActive`, `barrierActive` | ACCEPT_OR_REJECT:84 | 0 |

### Aggregate: `EquipmentHost` (`PASS`)

- **Goal**: `host.execState == "Idle" and host.occupancy == "Available"`
- **Z3 Pruning Proof Axioms**: `[AX-EH-ABORT-1]`, `[AX-EH-ABORT-2]`, `[AX-EH-CABORT-1]`, `[AX-EH-CABORT-2]`, `[AX-EH-DEP-1]`, `[AX-EH-GEN-1]`, `[AX-EH-PASS-1]`, `[AX-EH-PC-1]`, `[AX-EH-PREP-1]`, `[AX-EH-VR-1]`, `[AX-EH-VR-2]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `execState` | `enum` | `durable` | `Idle \| Preparing \| Ready \| Starting \| Running \| Pausing \| Paused \| Resuming \| Stopping \| Aborting` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `occupancy` | `enum` | `durable` | `Available \| Occupied \| StoppedAwaitingUnload \| PostConditioning` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `authGen` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic fencing generation counter; GEN/TOK channel isolation & startGen immutability proven in z3_pilot/03-fencing.smt2 and per-slice Z3 |
| `taskRunEpoch` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic per-task epoch counter; epoch invalidation verified per-slice by Z3 |
| `epochValid` | `bool` | `durable` | `false \| true` | PROJECTED | `PROVEN` | boolean epoch freshness predicate; verified per-slice in EquipmentHost slices and z3_pilot/03-fencing.smt2 |
| `transitionEpoch` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic async preemption counter; stale hook preemption proven in z3_pilot/05-host-liveness-and-crash.smt2 |
| `inFlightHookActive` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `passivating` | `bool` | `transient` | `false \| true` | PROJECTED + CRASH | `PROVEN` | transient passivation lock; async passivation race & recovery proven in z3_pilot/05-host-liveness-and-crash.smt2 |
| `passivateEpoch` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | transient passivation epoch counter; proven in z3_pilot/05-host-liveness-and-crash.smt2 |
| `enteredAtMillis` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic epoch timestamp; non-decreasing departure ordering verified per-slice by Z3 |
| `heartbeatLost` | `bool` | `durable` | `false \| true` | PROJECTED | `PROVEN` | fault indicator decoupled from capacity release; ResolveVerification exit proven in z3_pilot/05-host-liveness-and-crash.smt2 |
| `verificationRequired` | `bool` | `durable` | `false \| true` | PROJECTED | `PROVEN` | verification flag paired with Occupied; exit via ResolveVerification proven in z3_pilot/05-host-liveness-and-crash.smt2 |
| `crashedTransitional` | `bool` | `transient` | `false \| true` | PROJECTED + CRASH | `PROVEN` | transient crash recovery marker; proven in z3_pilot/05-host-liveness-and-crash.smt2 |
| `keepAliveAlert` | `bool` | `durable` | `false \| true` | PROJECTED | `ASSUMPTION` | alert flag raised on timeout/abort failure; assumed orthogonal to Idle&&Available occupancy liveness goal |
| `outboxEnqueued` | `bool` | `durable` | `false \| true` | PROJECTED | `ASSUMPTION` | decoupled FeedbackOutbox enqueue marker (R-01); assumed never to block host capacity release or liveness goal |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `EquipmentHost.Abort` | `execState`, `occupancy`, `inFlightHookActive` | ACCEPT_OR_REJECT:10, REJECT:4 | 0 |
| `EquipmentHost.ApplyGenerationUpdate` | (state-independent) | ACCEPT_OR_REJECT:14 | 0 |
| `EquipmentHost.CompleteAbort` | `execState`, `occupancy`, `inFlightHookActive` | ACCEPT:14 | 0 |
| `EquipmentHost.Prepare` | `execState`, `occupancy` | ACCEPT_OR_REJECT:1, REJECT:13 | 0 |
| `EquipmentHost.ReportMaterialDeparted` | `execState`, `occupancy` | ACCEPT_OR_REJECT:14 | 0 |
| `EquipmentHost.ReportPostConditioningCompleted` | `execState`, `occupancy` | ACCEPT_OR_REJECT:14 | 0 |
| `EquipmentHost.RequestPassivate` | `execState`, `occupancy` | ACCEPT_OR_REJECT:1, REJECT:13 | 0 |
| `EquipmentHost.ResolveVerification` | `execState`, `occupancy`, `inFlightHookActive` | ACCEPT_OR_REJECT:11, REJECT:3 | 0 |

### Aggregate: `EquipmentManager` (`PASS`)

- **Goal**: `area.admissionMode == "Open" and area.occupancyMode == "Empty" and area.genSyncPhase == "Idle" and not area.fanoutHookActive`
- **Z3 Pruning Proof Axioms**: `[AX-AREA-1]`, `[AX-AREA-2]`, `[AX-EM-ADMISSION-ENUM]`, `[AX-EM-CAP]`, `[AX-EM-COUNTS]`, `[AX-EM-FANOUT]`, `[AX-EM-GEN]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `maxItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive area item cap (>=1); assumed static during liveness transitions |
| `maxBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive area byte cap (>=1); assumed static during liveness transitions |
| `maxBatchItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive max single-batch item cap (>=1); assumed static during liveness transitions |
| `maxConcurrentBatches` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive concurrency cap (>=1); assumed static during liveness transitions |
| `usedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area item counter coupled to matrix enum occupancyMode via AX-EM-OCC and verified per-slice by Z3 |
| `usedBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area byte counter coupled to matrix enum occupancyMode via AX-EM-OCC and verified per-slice by Z3 |
| `queuedCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area queued batch counter coupled to occupancyMode via AX-EM-OCC and verified per-slice by Z3 |
| `inFlightCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area in-flight batch counter coupled to occupancyMode via AX-EM-OCC and verified per-slice by Z3 |
| `heldVerificationCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded verification hold counter coupled to occupancyMode via AX-EM-OCC and verified per-slice by Z3 |
| `authGen` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic area authGen counter; verified by z3_pilot/03-fencing.smt2 and per-slice Z3 |
| `pendingHostAcks` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | transient host ack countdown coupled to matrix enum genSyncPhase (Idle iff 0) via AX-EM-SYNC |
| `admissionMode` | `enum` | `transient` | `Open \| ExcludedAwaitingSync` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `occupancyMode` | `enum` | `durable` | `Empty \| QueuedOnly \| InFlightActive \| HeldForVerification` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `genSyncPhase` | `enum` | `transient` | `Idle \| FanoutInProgress` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `fanoutHookActive` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `EquipmentManager.AccountPrepareFailed` | `occupancyMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:24 | 0 |
| `EquipmentManager.OnRecoveryCompleted` | `admissionMode`, `occupancyMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT:24 | 0 |
| `EquipmentManager.PreCheckHostCommand` | `admissionMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:24 | 0 |
| `EquipmentManager.PullBatch` | `admissionMode`, `occupancyMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:12, REJECT:12 | 0 |
| `EquipmentManager.RecordHostGenerationAck` | `admissionMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT:24 | 0 |
| `EquipmentManager.RegisterBatch` | `admissionMode`, `occupancyMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:12, REJECT:12 | 0 |
| `EquipmentManager.ReleaseCapacity` | `occupancyMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:24 | 0 |
| `EquipmentManager.SyncAreaGeneration` | `admissionMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:24 | 0 |
| `EquipmentManager.UnregisterBatch` | `occupancyMode`, `genSyncPhase`, `fanoutHookActive` | ACCEPT_OR_REJECT:24 | 0 |

### Aggregate: `Lot` (`PASS`)

- **Goal**: `lot.lotPhase == "Terminal" and not lot.awaitingToken and not lot.tokenFresh and lot.holdKind == "None" and not lot.decisionPending and not lot.decisionTimerActive and not lot.decisionTimedOut and not lot.stepToNextOutcomeArmed and lot.allItemsSettled and not lot.hasUncertainItems and lot.waitingJoinZero and lot.activeBranchLe1`
- **Z3 Pruning Proof Axioms**: `[AX-LOT-CONS]`, `[AX-LOT-GEN]`, `[AX-LOT-HIST]`, `[AX-LOT-HOLD]`, `[AX-LOT-JOIN]`, `[AX-LOT-PHASE]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `lotPhase` | `enum` | `durable` | `Uninitialized \| Active \| Terminal` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `holdKind` | `enum` | `durable` | `None \| Business \| Breakpoint \| Both` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `decisionPending` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `decisionTimerActive` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `decisionTimedOut` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `stepToNextOutcomeArmed` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `allItemsSettled` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `hasUncertainItems` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `totalItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `totalAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `completedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `completedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `failedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `failedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `uncertainItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `uncertainAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `inFlightItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `inFlightAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `pendingBreakpointItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `pendingBreakpointAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 2D conservation counter; terminal-closure gating abstracted into matrix booleans allItemsSettled & hasUncertainItems via AX-LOT-PHASE and verified per-slice by Z3 |
| `activeHoldsCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded hold counter coupled 1:1 to matrix enum holdKind via AX-LOT-HOLD |
| `breakpointHoldsCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded breakpoint hold counter coupled 1:1 to matrix enum holdKind via AX-LOT-HOLD |
| `awaitingToken` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `tokenFresh` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `historyVisitCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | monotonic node visit counter; assumed orthogonal to Terminal closure (verified per-slice in SettleFeedback) |
| `tokenGen` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic token generation >= 1 when Active via AX-LOT-GEN |
| `activeBranchCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded fork/join branch counter coupled 1:1 to matrix boolean activeBranchLe1 (activeBranchCount <= 1 vs > 1) via AX-LOT-PHASE & AX-LOT-JOIN; fork/join convergence (waitingJoinCount <= activeBranchCount) verified per-slice by Z3 in RecordTopologyEdge |
| `waitingJoinCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded join barrier counter coupled 1:1 to matrix boolean waitingJoinZero (waitingJoinCount == 0 vs > 0) via AX-LOT-PHASE & AX-LOT-JOIN; relative waitingJoinCount < vs == activeBranchCount guard verified per-slice by Z3 in RecordTopologyEdge |
| `waitingJoinZero` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `activeBranchLe1` | `bool` | `durable` | `false \| true` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `Lot.ApplyBreakpointDisposition` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:288, REJECT:290 | 0 |
| `Lot.ApplyDisposition` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:240, REJECT:338 | 0 |
| `Lot.ApplyHold` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:576, REJECT:2 | 0 |
| `Lot.AwaitDecisionPoint` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:480, REJECT:98 | 0 |
| `Lot.DecisionTimeoutTick` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT:578 | 0 |
| `Lot.DispatchProcessBatch` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:24, REJECT:554 | 0 |
| `Lot.InitializeLot` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:1, REJECT:577 | 0 |
| `Lot.MarkAwaitingToken` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT:576, REJECT:2 | 0 |
| `Lot.OnRecoveryCompleted` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT:578 | 0 |
| `Lot.RecordTopologyEdge` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:576, REJECT:2 | 0 |
| `Lot.ReleaseBreakpointHold` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:288, REJECT:290 | 0 |
| `Lot.ReleaseHold` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:336, REJECT:242 | 0 |
| `Lot.SettleFeedback` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:577, REJECT:1 | 0 |
| `Lot.TimeElapsed` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT:578 | 0 |
| `Lot.UpdateToken` | `lotPhase`, `awaitingToken`, `tokenFresh`, `holdKind`, `decisionPending`, `decisionTimerActive`, `decisionTimedOut`, `stepToNextOutcomeArmed`, `allItemsSettled`, `hasUncertainItems`, `waitingJoinZero`, `activeBranchLe1` | ACCEPT_OR_REJECT:576, REJECT:2 | 0 |

### Aggregate: `MonitorUi` (`PASS`)

- **Goal**: `ui.dataSourceMode == "Live" and ui.authzMode == "ReadOnly" and ui.connectionState == "Connected" and ui.liveBadgeVisible and not ui.replayBadgeVisible and not ui.controlChannelEnabled and ui.escalationAlertLevel == "None"`
- **Z3 Pruning Proof Axioms**: `[AX-UI-BOUNDS]`, `[AX-UI-CTRL-GATE]`, `[AX-UI-MODE-MUTEX]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `dataSourceMode` | `enum` | `transient` | `Live \| Replay` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `authzMode` | `enum` | `transient` | `ReadOnly \| Control` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `connectionState` | `enum` | `transient` | `Connected \| DegradedLag \| Disconnected \| SnapshotRequired \| ProjectionHalted` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `timelineAxisMode` | `enum` | `transient` | `EventOrder \| WallTime` | PROJECTED + CRASH | `ASSUMPTION` | UI drawer display axis toggle (EventOrder/WallTime); orthogonal to Live/ReadOnly/Connected goal |
| `bandwidthEncoding` | `enum` | `transient` | `Items \| AmountMinor` | PROJECTED + CRASH | `ASSUMPTION` | UI drawer display bandwidth toggle (Items/AmountMinor); orthogonal to Live/ReadOnly/Connected goal |
| `escalationAlertLevel` | `enum` | `transient` | `None \| Remind15m \| Escalated60m` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `liveBadgeVisible` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `replayBadgeVisible` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `controlChannelEnabled` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `conservationDeltaItems` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded signed live conservation delta; verified per-slice in ApplyProjectionPatch |
| `conservationDeltaAmountMinor` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded signed live conservation amount delta; verified per-slice in ApplyProjectionPatch |
| `conservationRedAlert` | `bool` | `transient` | `false \| true` | PROJECTED + CRASH | `ASSUMPTION` | visual alert flag derived from live d != 0; orthogonal to Live/ReadOnly/Connected goal |
| `conwipActiveWipItems` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative CONWIP sum; exact equality verified by AX-UI-BOUNDS |
| `pendingBreakpointItems` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative metric; verified by AX-UI-BOUNDS |
| `inFlightItems` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative metric; verified by AX-UI-BOUNDS |
| `uncertainHeldItems` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative metric; verified by AX-UI-BOUNDS |
| `totalUnits` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative DEV total; exact equality verified by AX-UI-BOUNDS |
| `availableUnits` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative DEV count; verified by AX-UI-BOUNDS |
| `busyUnits` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative DEV count; verified by AX-UI-BOUNDS |
| `replaySeq` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative replay cursor; verified by AX-UI-BOUNDS |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `MonitorUi.ApplyProjectionPatch` | `dataSourceMode`, `authzMode`, `connectionState`, `liveBadgeVisible`, `replayBadgeVisible`, `controlChannelEnabled`, `escalationAlertLevel` | ACCEPT_OR_REJECT:60 | 0 |
| `MonitorUi.ConfigureSplitMergeDrawer` | `dataSourceMode`, `authzMode`, `connectionState`, `liveBadgeVisible`, `replayBadgeVisible`, `controlChannelEnabled` | ACCEPT_OR_REJECT:60 | 0 |
| `MonitorUi.SubmitControlAction` | `dataSourceMode`, `authzMode`, `connectionState`, `liveBadgeVisible`, `replayBadgeVisible`, `controlChannelEnabled` | ACCEPT_OR_REJECT:12, REJECT:48 | 0 |
| `MonitorUi.SwitchMode` | `dataSourceMode`, `authzMode`, `connectionState`, `liveBadgeVisible`, `replayBadgeVisible`, `controlChannelEnabled` | ACCEPT_OR_REJECT:60 | 0 |

### Aggregate: `ReadSideApi` (`PASS`)

- **Goal**: `api.serverState == "Running" and api.projectionState == "Healthy" and api.sseClientState == "Disconnected"`
- **Z3 Pruning Proof Axioms**: `[AX-API-BOUNDS]`, `[AX-API-STATE]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `serverState` | `enum` | `transient` | `Stopped \| Running` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `projectionState` | `enum` | `transient` | `Healthy \| Lagging \| Halted` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `sseClientState` | `enum` | `transient` | `Disconnected \| Streaming \| SnapshotRequired \| SlowFallback` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `lastServedSeq` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded monotonic SSE sequence watermark; bounds verified per-slice |
| `retentionFloorSeq` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded monotonic retention floor; <= lastServedSeq verified by AX-API-BOUNDS |
| `activeSseClients` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `PROVEN` | unbounded non-negative client count; coupled to sseClientState via AX-API-STATE |
| `maxSseClients` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `ASSUMPTION` | configured positive SSE client limit; >= 1 verified by AX-API-BOUNDS |
| `maxBodyBytes` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `ASSUMPTION` | configured positive R-19 body limit; >= 1 verified by AX-API-BOUNDS |
| `maxWorkers` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `ASSUMPTION` | configured positive R-19 thread limit; >= 1 verified by AX-API-BOUNDS |
| `maxPageLimit` | `int` | `transient` | `int (Z3 symbolic unbounded)` | PROJECTED + CRASH | `ASSUMPTION` | configured positive pagination upper bound (api.limits.maxPageLimit); >= 1 verified by AX-API-BOUNDS |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `ReadSideApi.HandleReadQuery` | `serverState`, `projectionState`, `sseClientState` | ACCEPT_OR_REJECT:12, REJECT:3 | 0 |
| `ReadSideApi.HandleSseStream` | `serverState`, `projectionState`, `sseClientState` | ACCEPT_OR_REJECT:12, REJECT:3 | 0 |
| `ReadSideApi.ManageLifecycle` | `serverState`, `projectionState`, `sseClientState` | ACCEPT:12, ACCEPT_OR_REJECT:3 | 0 |
| `ReadSideApi.QueryEquipmentProgress` | `serverState`, `projectionState`, `sseClientState` | ACCEPT_OR_REJECT:12, REJECT:3 | 0 |

### Aggregate: `ReadSideProjection` (`PASS`)

- **Goal**: `proj.projectionPhase == "Running" and proj.haltReason == "None" and not proj.rebuildShadowReady and proj.journalCursorCaughtUp`
- **Z3 Pruning Proof Axioms**: `[AX-PROJ-BOUNDS]`, `[AX-PROJ-CONSERVATION]`, `[AX-PROJ-PHASE]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `projectionPhase` | `enum` | `durable` | `Running \| Halted \| Rebuilding` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `haltReason` | `enum` | `durable` | `None \| UnknownEventType \| SequenceGap \| InvariantViolation` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `activeBlueGreenSlot` | `enum` | `durable` | `Blue \| Green` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `rebuildShadowReady` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `journalCursorCaughtUp` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `lastGlobalSeq` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic journal sequence counter; continuity verified per-slice by Z3 |
| `lastAggregateSeq` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic per-aggregate sequence counter; continuity verified per-slice by Z3 |
| `violationCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic violation counter; non-negative axiom verified per-slice |
| `woTotalRegisteredItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woUnscannedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woScannedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woBusinessRejectedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woDispatchedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woCompletedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woFailedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woUncertainItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woInFlightItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woPendingBreakpointItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation ledger counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woTotalRegisteredAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woUnscannedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woScannedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woBusinessRejectedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woDispatchedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woCompletedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woFailedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woUncertainAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woInFlightAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woPendingBreakpointAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded conservation amount counter; exact I-1 equality verified by AX-PROJ-CONSERVATION |
| `woActiveWipBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded WIP byte counter; I-2 cap checked per-slice in ValidateInvariants |
| `conwipMaxInFlightItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive integer capacity cap; does not gate phase liveness |
| `conwipMaxInFlightBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive integer byte capacity cap; does not gate phase liveness |
| `areaAllocatedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area item counter; exact I-3 equality verified by AX-PROJ-CONSERVATION |
| `areaQueuedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area item counter; exact I-3 equality verified by AX-PROJ-CONSERVATION |
| `areaInFlightItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area item counter; exact I-3 equality verified by AX-PROJ-CONSERVATION |
| `areaMaxItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive integer area item cap; does not gate phase liveness |
| `areaUsedBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded area byte counter; I-3 cap checked per-slice in ValidateInvariants |
| `areaMaxBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured positive integer area byte cap; does not gate phase liveness |
| `lotTotalItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded lot item counter; exact I-10 equality verified by AX-PROJ-CONSERVATION |
| `lotLiveBranchItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded lot branch item counter; exact I-10 equality verified by AX-PROJ-CONSERVATION |
| `lotTerminalBranchItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded lot branch item counter; exact I-10 equality verified by AX-PROJ-CONSERVATION |
| `lotTotalAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded lot amount counter; exact I-10 equality verified by AX-PROJ-CONSERVATION |
| `lotLiveBranchAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded lot branch amount counter; exact I-10 equality verified by AX-PROJ-CONSERVATION |
| `lotTerminalBranchAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded lot branch amount counter; exact I-10 equality verified by AX-PROJ-CONSERVATION |
| `sideBranchCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic side-branch counter; non-negative axiom verified per-slice |
| `groupingLoadCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic cross-WO grouping counter; non-negative axiom verified per-slice |
| `timelineEntryCount` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded monotonic timeline entry counter; non-negative axiom verified per-slice |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `ReadSideProjection.FoldReadTables` | `projectionPhase`, `haltReason`, `rebuildShadowReady` | ACCEPT_OR_REJECT:4, REJECT:44 | 0 |
| `ReadSideProjection.IngestEnvelope` | `projectionPhase`, `haltReason`, `rebuildShadowReady`, `journalCursorCaughtUp` | ACCEPT_OR_REJECT:4, REJECT:44 | 0 |
| `ReadSideProjection.OnRecoveryCompleted` | `projectionPhase`, `haltReason`, `rebuildShadowReady`, `journalCursorCaughtUp` | ACCEPT:48 | 0 |
| `ReadSideProjection.RebuildBlueGreen` | `projectionPhase`, `haltReason`, `activeBlueGreenSlot`, `rebuildShadowReady`, `journalCursorCaughtUp` | ACCEPT_OR_REJECT:48 | 0 |
| `ReadSideProjection.ValidateInvariants` | `projectionPhase`, `haltReason`, `rebuildShadowReady`, `journalCursorCaughtUp` | ACCEPT:4, REJECT:44 | 0 |

### Aggregate: `WorkOrder` (`PASS`)

- **Goal**: `wo.phase == "Tombstoned" and wo.feederBlockedBy == "None" and not wo.tombstoneTimerActive`
- **Z3 Pruning Proof Axioms**: `[AX-WO-CONWIP]`, `[AX-WO-PHASE-SYNC]`, `[AX-WO-SCAN-EQ]`

| Field | Type | Persistence | Partition / Domain | Matrix / Crash | Classification | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `recordExists` | `bool` | `durable` | `false \| true` | PROJECTED | `PROVEN` | boolean derived 1:1 from matrix enum phase != "Uninitialized" via AX-WO-PHASE |
| `tombstoned` | `bool` | `durable` | `false \| true` | PROJECTED | `PROVEN` | boolean derived 1:1 from matrix enum phase == "Tombstoned" via AX-WO-PHASE |
| `phase` | `enum` | `durable` | `Uninitialized \| Active \| Held \| Terminal \| Tombstoned` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `feederBlockedBy` | `enum` | `durable` | `None \| Conwip \| FirstAreaFull \| Starved` | IN_MATRIX | `MATRIX` | included directly in discrete Cartesian matrix |
| `tombstoneTimerActive` | `bool` | `transient` | `false \| true` | IN_MATRIX + CRASH | `MATRIX` | included directly in discrete Cartesian matrix |
| `activeWipItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `activeWipBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `inFlightItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `uncertainHeldItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `pendingBreakpointItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `scannedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `dispatchedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `businessRejectedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `completedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `failedItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `inFlightAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `uncertainHeldAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `pendingBreakpointAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `scannedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `dispatchedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `businessRejectedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `completedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `failedAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `PROVEN` | unbounded 3D conservation/CONWIP counter; exact equalities & non-negative bounds verified per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `hasTotalRegisteredItems` | `bool` | `durable` | `false \| true` | PROJECTED | `ASSUMPTION` | static WorkOrder registration flag; assumed unchanged during phase liveness (checked per-slice by Z3) |
| `totalRegisteredItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | static registered total items; conservation checked per-slice by Z3 and z3_pilot/01-conservation-conwip.smt2 |
| `hasTotalRegisteredAmountMinor` | `bool` | `durable` | `false \| true` | PROJECTED | `ASSUMPTION` | static WorkOrder amount registration flag; assumed unchanged during phase liveness (checked per-slice by Z3) |
| `totalRegisteredAmountMinor` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | static registered total amountMinor; conservation checked per-slice by Z3 |
| `maxInFlightItems` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured CONWIP max items cap (>=1); assumed static during phase liveness |
| `maxInFlightBytesEnabled` | `bool` | `durable` | `false \| true` | PROJECTED | `ASSUMPTION` | configured CONWIP byte-cap toggle; assumed static during phase liveness |
| `maxInFlightBytes` | `int` | `durable` | `int (Z3 symbolic unbounded)` | PROJECTED | `ASSUMPTION` | configured CONWIP max bytes cap (>=1); assumed static during phase liveness |

| Action Slice | Referenced Discrete Fields | Outcome Distribution Across Valid States | Gaps |
| :--- | :--- | :--- | ---: |
| `WorkOrder.ActivateWorkOrder` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT_OR_REJECT:12 | 0 |
| `WorkOrder.AdvanceFeederCursor` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT_OR_REJECT:4, REJECT:8 | 0 |
| `WorkOrder.CompactTombstone` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT:1, ACCEPT_OR_REJECT:2, REJECT:9 | 0 |
| `WorkOrder.OnRecoveryCompleted` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT:12 | 0 |
| `WorkOrder.TombstoneTimerTick` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT:12 | 0 |
| `WorkOrder.TransitionPhase` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT_OR_REJECT:8, REJECT:4 | 0 |
| `WorkOrder.UpdateConwip` | `phase`, `feederBlockedBy`, `tombstoneTimerActive` | ACCEPT_OR_REJECT:8, REJECT:4 | 0 |

