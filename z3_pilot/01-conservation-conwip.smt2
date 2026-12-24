; Monarch v0.4 baseline REQ-3.4 + REQ-3.6, encoded by hand from the sealed spec.
; Each check asserts the NEGATION of the claimed property.
; unsat = no counterexample exists under the encoded rules.
; sat   = Z3 found a concrete counterexample (printed as a model).

(declare-const total Int)
(declare-const scanned Int)
(declare-const unscanned Int)
(declare-const dispatched Int)
(declare-const businessRejected Int)
(declare-const completed Int)
(declare-const failed Int)
(declare-const uncertainHeld Int)
(declare-const inFlight Int)

; all counts non-negative
(assert (and (>= total 0) (>= scanned 0) (>= unscanned 0) (>= dispatched 0)
             (>= businessRejected 0) (>= completed 0) (>= failed 0)
             (>= uncertainHeld 0) (>= inFlight 0)))

; REQ-3.6 unified conservation identities
(assert (= total (+ scanned unscanned)))
(assert (= scanned (+ dispatched businessRejected)))
(assert (= dispatched (+ completed failed uncertainHeld inFlight)))

; Check 1: the three identities compose into one end-to-end identity.
; Negate it; expect unsat.
(push)
(assert (not (= total (+ completed failed uncertainHeld inFlight
                         businessRejected unscanned))))
(check-sat)
(pop)

; Check 2: REQ-3.4 CONWIP admission preserves the bound.
; activeWip = inFlight + uncertainHeld (held still occupies quota).
; Admit only if activeWip + nextSliceUpperBound <= maxInFlight,
; and the feeder's exactQty must not exceed the upper bound.
(declare-const maxInFlight Int)
(declare-const nextUpperBound Int)
(declare-const exactQty Int)
(assert (>= maxInFlight 0))
(assert (>= nextUpperBound 0))
(assert (>= exactQty 0))
(assert (<= (+ inFlight uncertainHeld nextUpperBound) maxInFlight))
; after admission the new active WIP is old active WIP + exactQty.
; Claim it stays within maxInFlight. Negate; expect unsat.
(push)
(assert (<= exactQty nextUpperBound))
(assert (> (+ inFlight uncertainHeld exactQty) maxInFlight))
(check-sat)
(pop)

; Check 3 (mutant, proves Check 2 is not vacuous):
; drop the exactQty <= nextUpperBound discipline and the bound CAN break.
; Expect sat with a concrete model.
(push)
(assert (> exactQty nextUpperBound))
(assert (> (+ inFlight uncertainHeld exactQty) maxInFlight))
(check-sat)
(get-model)
(pop)
