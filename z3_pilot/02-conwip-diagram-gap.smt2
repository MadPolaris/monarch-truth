; The baseline states the CONWIP admission check in two places:
;   REQ-3.4 (line ~101): (inFlightItems + uncertainHeldItems)
;                        + nextSliceUpperBound <= maxInFlightItems
;   Sequence diagram (line ~297): inFlightItems + next <= maxInFlightItems
; The diagram form omits uncertainHeldItems.
; Question: can an implementer following the diagram admit a slice
; that breaks the REQ-3.4 bound? Expect sat = yes, counterexample below.
; [Historical regression witness: fixed in monarch_v0_4_baseline_spec.md §6.1]

(declare-const inFlightItems Int)
(declare-const uncertainHeldItems Int)
(declare-const nextSlice Int)
(declare-const maxInFlightItems Int)
(assert (and (>= inFlightItems 0) (>= uncertainHeldItems 0)
             (>= nextSlice 0) (>= maxInFlightItems 0)))

; pre-state is within the REQ-3.4 bound (nothing broken yet)
(assert (<= (+ inFlightItems uncertainHeldItems) maxInFlightItems))
(assert (> nextSlice 0))
; diagram rule passes
(assert (<= (+ inFlightItems nextSlice) maxInFlightItems))
; but the REQ-3.4 bound (held occupies quota) is broken after admission
(assert (> (+ inFlightItems uncertainHeldItems nextSlice) maxInFlightItems))
; held is actually present, otherwise this is vacuous
(assert (> uncertainHeldItems 0))

(check-sat)
(get-model)
