; Baseline REQ-5.4 (micro-adjustment A), single layer for clarity.
; Accept a command token iff gen == authGen AND gen >= startGen.
; gen < authGen -> TOKEN_STALE_GENERATION; gen > authGen -> TOKEN_FUTURE_GENERATION.

(declare-const gen Int)
(declare-const authGen Int)
(declare-const startGen Int)
(define-fun accepted () Bool (and (= gen authGen) (>= gen startGen)))

; Check 1: an old key (gen < authGen) can never be accepted. Expect unsat.
(push)
(assert (< gen authGen))
(assert accepted)
(check-sat)
(pop)

; Check 2: a future key (gen > authGen) can never be accepted on the
; command channel. Expect unsat.
(push)
(assert (> gen authGen))
(assert accepted)
(check-sat)
(pop)

; Check 3: if authGen < startGen ever occurs, NO generation value can be
; accepted -- the equipment is uncommandable, even by a fresh key.
; Expect unsat (no acceptable gen exists in that state).
; [Baseline REQ-5.4 now formally defines startGen and invariant authGen >= startGen.]
(push)
(assert (< authGen startGen))
(assert accepted)
(check-sat)
(pop)

; Check 4 (sanity, non-vacuity): with authGen >= startGen an acceptable
; key does exist. Expect sat.
(push)
(assert (>= authGen startGen))
(assert accepted)
(check-sat)
(get-model)
(pop)
