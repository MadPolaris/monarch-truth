# Machine-Verified Statechart Proof Report (`P0`–`P5` Z3 `QF_AUFLIA`)

> **DO NOT HAND-EDIT.** Generated deterministically by `truthsrc verify-statechart` from `monarch_types.json` + `monarch_statecharts.json` + `.ears` + Z3 `QF_AUFLIA`.
> **Mode**: `full` | **Overall Verdict**: **PASS** (8 aggregates, 11967ms).

## 1. Per-Aggregate Statechart Formal Verification Summary (`P0`–`P5` Z3 `QF_AUFLIA`)

| Aggregate | Flat Raw States | Statechart Local States | Reduction | Regions | Derived Fields | Valid States (`Φ_SC == Axioms`) | P0 Nodes | P1 Derived | P2 Bi-Sim | P3 Ortho | P4 Closure | P5 Reach+Crash | Elapsed | Verdict |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :---: | :---: | :---: | :---: | ---: | :---: |
| `ControlPlane` | 384 | 15 | -96.1% | 3 | 2 | 66 | PASS | PASS | PASS | PASS | PASS | PASS | 747ms | **PASS** |
| `EquipmentHost` | 80 | 16 | -80.0% | 3 | 0 | 14 | PASS | PASS | PASS | PASS | PASS | PASS | 489ms | **PASS** |
| `EquipmentManager` | 32 | 9 | -71.9% | 3 | 0 | 24 | PASS | PASS | PASS | PASS | PASS | PASS | 552ms | **PASS** |
| `Lot` | 12288 | 22 | -99.8% | 7 | 1 | 578 | PASS | PASS | PASS | PASS | PASS | PASS | 7079ms | **PASS** |
| `MonitorUi` | 480 | 12 | -97.5% | 4 | 3 | 60 | PASS | PASS | PASS | PASS | PASS | PASS | 629ms | **PASS** |
| `ReadSideApi` | 24 | 9 | -62.5% | 3 | 0 | 15 | PASS | PASS | PASS | PASS | PASS | PASS | 492ms | **PASS** |
| `ReadSideProjection` | 96 | 13 | -86.5% | 5 | 0 | 48 | PASS | PASS | PASS | PASS | PASS | PASS | 1337ms | **PASS** |
| `WorkOrder` | 40 | 11 | -72.5% | 3 | 0 | 12 | PASS | PASS | PASS | PASS | PASS | PASS | 641ms | **PASS** |
| **Total** | **13424** | **107** | **-99.2%** | **31** | **6** | **817** | — | — | — | — | — | — | — | **8/8** |

## 2. Per-Aggregate Statechart Structure & Region Proofs

### Aggregate: `ControlPlane` (`PASS`)

- **Derived Fields (2)**: `barrierActive := cp.barrierPhase != "None"`; `bpWaitTimerActive := cp.bpWaitTracked and cp.bpWaitLevel != "Escalated60m"`
- **Cross-Region Constraints (1)**: `SYNC_CRASH_BARRIER_BP` (synchronized-crash)
- **Synchronizing Events**: `OnRecoveryCompleted`, `UnlockBarrierWithExclusions`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `RotationBarrier` | `barrierPhase`, `barrierDriverActive` | (orthogonal) | 7 | 7 | 7/7 | 7/7 |
| `Exclusion` | `exclusionState` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |
| `BreakpointWait` | `bpWaitTracked`, `bpWaitLevel` | (orthogonal) | 6 | 6 | 6/6 | 6/6 |

### Aggregate: `EquipmentHost` (`PASS`)

- **Derived Fields (0)**: (none)
- **Cross-Region Constraints (0)**: (none)
- **Synchronizing Events**: `Abort`, `CompleteAbort`, `Prepare`, `ReportMaterialDeparted`, `ReportPostConditioningCompleted`, `ResolveVerification`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `Occupancy` | `occupancy` | (orthogonal) | 4 | 4 | 4/4 | 4/4 |
| `Execution` | `execState` | `Occupancy` | 10 | 10 | 10/10 | 10/10 |
| `AbortHook` | `inFlightHookActive` | `Execution` | 2 | 2 | 2/2 | 2/2 |

### Aggregate: `EquipmentManager` (`PASS`)

- **Derived Fields (0)**: (none)
- **Cross-Region Constraints (0)**: (none)
- **Synchronizing Events**: `OnRecoveryCompleted`, `RecordHostGenerationAck`, `SyncAreaGeneration`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `Admission` | `admissionMode` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |
| `Occupancy` | `occupancyMode` | (orthogonal) | 4 | 4 | 4/4 | 4/4 |
| `GenSync` | `genSyncPhase`, `fanoutHookActive` | (orthogonal) | 3 | 3 | 3/3 | 3/3 |

### Aggregate: `Lot` (`PASS`)

- **Derived Fields (1)**: `decisionTimerActive := lot.decisionPending`
- **Cross-Region Constraints (2)**: `SETTLED_FORBIDS_DECISION` (invariant), `DECISION_TIMEOUT_REQUIRES_BUSINESS_HOLD` (invariant)
- **Synchronizing Events**: `ApplyBreakpointDisposition`, `ApplyDisposition`, `DecisionTimeoutTick`, `DispatchProcessBatch`, `InitializeLot`, `OnRecoveryCompleted`, `RecordTopologyEdge`, `ReleaseBreakpointHold`, `ReleaseHold`, `SettleFeedback`, `UpdateToken`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `Lifecycle` | `lotPhase` | (orthogonal) | 3 | 3 | 3/3 | 3/3 |
| `TokenGate` | `awaitingToken`, `tokenFresh` | `Lifecycle` | 4 | 4 | 4/4 | 4/4 |
| `Hold` | `holdKind` | `Lifecycle` | 4 | 4 | 4/4 | 4/4 |
| `StepControl` | `stepToNextOutcomeArmed` | `Lifecycle` | 2 | 2 | 2/2 | 2/2 |
| `Settlement` | `allItemsSettled`, `hasUncertainItems` | `Lifecycle` | 3 | 3 | 3/3 | 3/3 |
| `Decision` | `decisionPending`, `decisionTimedOut` | `Lifecycle`, `Hold`, `Settlement` | 3 | 3 | 3/3 | 3/3 |
| `Topology` | `activeBranchLe1`, `waitingJoinZero` | `Lifecycle` | 3 | 3 | 3/3 | 3/3 |

### Aggregate: `MonitorUi` (`PASS`)

- **Derived Fields (3)**: `liveBadgeVisible := ui.dataSourceMode == "Live"`; `replayBadgeVisible := ui.dataSourceMode == "Replay"`; `controlChannelEnabled := ui.dataSourceMode == "Live" and ui.authzMode == "Control" and ui.connectionState != "ProjectionHalted"`
- **Cross-Region Constraints (0)**: (none)
- **Synchronizing Events**: `ApplyProjectionPatch`, `SwitchMode`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `DataSource` | `dataSourceMode` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |
| `Authz` | `authzMode` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |
| `Connection` | `connectionState` | (orthogonal) | 5 | 5 | 5/5 | 5/5 |
| `EscalationAlert` | `escalationAlertLevel` | (orthogonal) | 3 | 3 | 3/3 | 3/3 |

### Aggregate: `ReadSideApi` (`PASS`)

- **Derived Fields (0)**: (none)
- **Cross-Region Constraints (0)**: (none)
- **Synchronizing Events**: `HandleReadQuery`, `HandleSseStream`, `ManageLifecycle`, `QueryEquipmentProgress`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `Server` | `serverState` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |
| `ProjectionHealth` | `projectionState` | (orthogonal) | 3 | 3 | 3/3 | 3/3 |
| `SseClient` | `sseClientState` | `Server` | 4 | 4 | 4/4 | 4/4 |

### Aggregate: `ReadSideProjection` (`PASS`)

- **Derived Fields (0)**: (none)
- **Cross-Region Constraints (1)**: `HALTED_REQUIRES_FAULT_REASON` (invariant)
- **Synchronizing Events**: `IngestEnvelope`, `OnRecoveryCompleted`, `RebuildBlueGreen`, `ValidateInvariants`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `Phase` | `projectionPhase` | (orthogonal) | 3 | 3 | 3/3 | 3/3 |
| `FaultReason` | `haltReason` | `Phase` | 4 | 4 | 4/4 | 4/4 |
| `RebuildShadow` | `rebuildShadowReady` | `Phase` | 2 | 2 | 2/2 | 2/2 |
| `BlueGreenSlot` | `activeBlueGreenSlot` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |
| `JournalCursor` | `journalCursorCaughtUp` | (orthogonal) | 2 | 2 | 2/2 | 2/2 |

### Aggregate: `WorkOrder` (`PASS`)

- **Derived Fields (0)**: (none)
- **Cross-Region Constraints (0)**: (none)
- **Synchronizing Events**: `CompactTombstone`, `OnRecoveryCompleted`, `TombstoneTimerTick`, `TransitionPhase`

| Region | Owned Fields | Depends On (DAG) | Declared Nodes | Active Valid Cells | Forward Reachable | Backward to Goal |
| :--- | :--- | :--- | ---: | ---: | :---: | :---: |
| `Lifecycle` | `phase` | (orthogonal) | 5 | 5 | 5/5 | 5/5 |
| `FeederBackpressure` | `feederBlockedBy` | `Lifecycle` | 4 | 4 | 4/4 | 4/4 |
| `TombstoneTimer` | `tombstoneTimerActive` | `Lifecycle` | 2 | 2 | 2/2 | 2/2 |

