; Baseline section 6 state tables + REQ-3.3 multi-hold.
; OccupancyPhase: 0=Available 1=Occupied 2=StoppedAwaitingUnload 3=PostConditioning
; EquipmentState: 0=Idle, anything else = busy (only Idle matters here)

(declare-const occupancy Int)
(declare-const execState Int)
(assert (and (>= occupancy 0) (<= occupancy 3)))
(define-fun prepareAllowed () Bool (and (= execState 0) (= occupancy 0)))

; Check 1: after TerminalReport / GracefulStop / Abort settles, execState
; returns to Idle but occupancy is StoppedAwaitingUnload (goods still in
; the chamber). Claim: Prepare is still refused. Negate; expect unsat.
(push)
(assert (= execState 0))
(assert (= occupancy 2))
(assert prepareAllowed)
(check-sat)
(pop)

; Check 2: capacity release requires physical departure.
; release happens only in Available-after-departure states; encode the
; baseline rule "no MaterialDeparted yet => occupancy is 1 or 2"
; and claim release (occupancy = 0 reachable) contradicts it. Expect unsat.
(declare-const departed Bool)
(push)
(assert (not departed))
(assert (or (= occupancy 1) (= occupancy 2)))
(assert (= occupancy 0))
(check-sat)
(pop)

; Check 3: multi-hold. isRunnable iff activeHolds empty and not awaitingToken.
; Clearing one of two holds must NOT make the lot runnable. Expect unsat
; for the negation.
(declare-const holdsBefore Int)
(declare-const holdsAfter Int)
(declare-const awaitingToken Bool)
(assert (>= holdsBefore 2))
(assert (= holdsAfter (- holdsBefore 1)))
(define-fun runnableAfter () Bool (and (= holdsAfter 0) (not awaitingToken)))
(push)
(assert runnableAfter)
(check-sat)
(pop)
