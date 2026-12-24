# Ring 5 Pipeline & Gate Hardening Backlog (Wave 2b1 Continuity Ledger)

> **Created**: 2026-12-23
> **Purpose**: Persist all verified Ring 5 hardening tasks, mutation/Tier-2 efficiency optimizations, and Wave 2b1 continuity advisories on disk so nothing is lost across context compactions or session restarts.
> **Execution Timing**: Execute immediately after `W2b1-01` (`WorkOrderEntity`) finishes `harden` + Ring 5 human gate approval and is cleanly committed, **before** starting `W2b1-02` (`LotEntity`).

---

## 1. Pipeline Correctness & Security Hardening (`monarch_pipeline.py`)

Source: Verified against `/Users/zhongdj/Downloads/monarch-pipeline-review-2026-12-24.md` (commit `d799e56`, 2485 lines).

### P0 — Must Fix Before `W2b1-02`
- [x] **#1 Quota exhaustion must NOT consume stage retries or mark slice `blocked`**:
  - When `run_agent()` returns `all_slots_exhausted=True` (`rc=3`), `run_stage()` currently falls into `elif rc != 0: continue`, burning all 3 attempts and marking the slice `blocked`.
  - **Fix**: Pause cleanly into `status = "awaiting_quota"` with `earliest_reset` timestamp recorded, without consuming `attempt` and without setting `blocked`.
- [x] **#2 Exclusive run lock + safe `slices.json` updates (prevent lost updates)**:
  - Add `.pipeline/runtime/pipeline.lock` (`fcntl.flock` exclusive non-blocking lock) on `run`, `approve`, `unblock`, `slice`, `retro`.
  - Reload `slices.json` before persisting and merge only the active slice's fields instead of blindly overwriting the whole table from a stale startup snapshot.
- [x] **#4 Tighten `git_commit_checkpoint` staging scope**:
  - Replace blanket `git add -A -- .` with explicit safe staging that excludes `.pipeline/`, `monarch_pipeline.py`, and unrelated out-of-scope edits (and fixes the mismatch where `.pipeline/` was excluded from dirty detection but still staged by `git add`).
- [x] **#5 Enforce Worker filesystem boundary (tamper-evident protected file hashes)**:
  - Snapshot SHA-256 hashes of protected harness/contract files before each Worker invocation (`monarch_pipeline.py`, `.pipeline/pipeline_config.json`, `.pipeline/prompts/*`, `scripts/monarch-persistence-gate.sh`, `scripts/scala-mutation-gate.mjs`, `scripts/scala-crap-gate.mjs`, `scripts/verify-p0-contract.mjs`, and locked `*EarsContractSpec.scala` during `code`/`harden`).
  - Fail-closed immediately if any protected file was mutated by a Worker.
- [x] **#6 Reviewer diff completeness & visibility**:
  - Always prepend full `git diff --stat` before any section truncation so Reviewers see every touched file even if diff body hits the char budget.
  - Stop hiding `monarch_pipeline.py` from `_collect_untracked_manifest`.
- [x] **#8 Anchor all paths to repo root**:
  - Resolve `REPO_ROOT = pathlib.Path(__file__).resolve().parent` (or `git rev-parse --show-toplevel`) instead of relative `cwd`, so invoking from any working directory works deterministically.
- [x] **#14 Harden `cmd_slice` JSON extraction & backup**:
  - Use greedy/balanced JSON array extraction instead of non-greedy `\[.*?\]`.
  - Validate schema (`id`, `title`, `stages`, unique IDs) and write a timestamped backup of `slices.json` before replacing it.
- [x] **#13 Add automated test suite `scripts/test-monarch-pipeline.py`**:
  - Cover quota failover, `awaiting_quota`, secret redaction (exact + regex), lock contention, protected-file tamper detection, verdict parsing, `slices.json` schema validation, `git_is_clean -z`, and `auth-mode` rollback.

### P1 — Medium / Low Hardening (Batch in Same PR)
- [x] **#3 Config/guardrail snapshot hashing**: Record SHA-256 of `pipeline_config.json` and guardrail files in `audit.jsonl` per attempt so drift is auditable.
- [x] **#7 Explicit timeout signal to Reviewer**: When Worker exited with `rc=124` and gates still pass, inject an explicit `[WORKER_TIMED_OUT_RC124]` notice into the Reviewer prompt so the Reviewer checks for half-finished work.
- [x] **#9 Verdict parser window**: Scan the last 20 non-empty lines (taking the last matching `VERDICT:` line) while remaining strictly fail-closed.
- [x] **#10 Defense-in-depth regex redaction**: Add regex patterns (e.g., `sk-[A-Za-z0-9_-]{20,}`, `AIza[0-9A-Za-z_-]{20,}`) alongside exact secret string replacement.
- [x] **#11 Fix `git_is_clean` path parsing**: Use `git status --porcelain -z` instead of `line[3:]`.
- [x] **#12 Validate `slices.json` schema in `load_slices()`**: Fail fast with clear field-level errors pointing to `.pipeline/slices.json`.
- [x] **#15 Bound Ring 5 retrospective input & version reports**: Cap feedback/audit excerpts within token budget and archive timestamped copies alongside the latest report.
- [x] **#16 Rollback on partial `auth-mode` swap**: If swapping `settings.json` fails after `config.json` succeeded, automatically roll back `config.json`.
- [x] **#17 Guard `cmd_unblock` against `done` slices**: Refuse to unblock `done` slices unless `--force` is passed; clear `last_commit`/`retro_report` when `--reset-stages` is set.

---

## 2. Deterministic Gate Hardening (`scripts/monarch-persistence-gate.sh`)

- [x] **#18 Fix `fail_if_grep_matches` fail-open bug**:
  - `grep` returns `rc=0` (match), `rc=1` (no match), `rc=2` (error: missing path / unreadable). Currently `rc=2` prints `PASS: 0 hits`.
  - **Fix**: Fail-closed when `rc -gt 1` (and check target path existence explicitly).
- [x] **#19 Fail-closed on missing knowledge-base artifacts**:
  - `z3_pilot`, `slice_specs`, and `monarch_v0_4_p0_event_and_projection_contract.md` currently print `SKIP` and pass Tier 0.
  - **Fix**: Fail-closed by default unless an explicit `--allow-missing-kb` flag is supplied.
- [x] **#21 Word-boundary tuning on `v4-forbidden-business-words`**:
  - Use word boundaries (`\b`) to reduce false positives on benign identifiers/comments without weakening domain isolation.

---

## 3. Mutation Testing & Tier-2 Pipeline Efficiency Optimizations

Observed on `W2b1-01:harden`: 187 mutants across 4 `workorder` files took ~422–463s per `--tier2` run, and Worker + outer gate ran `--tier2` twice per attempt (~25 min/round).

- [x] **M-1 Eliminate redundant secondary suite execution for surviving mutants** (`scripts/scala-mutation-gate.mjs`):
  - Currently, surviving mutants in `WorkOrderEntity.scala` run all 9 `WORKORDER_SUITES` and then run all unrelated `secondary` suites (`EquipmentHostSpec`, `EquipmentManagerSpec`, `ControlPlaneActorSpec`, each spinning up Akka ActorSystems).
  - **Fix**:
    1. Two-stage short-circuit inside `primary`: run fast unit suite (`WorkOrderEntitySpec`) first → if killed, exit immediately; only if survived, run the 7 `*ContractDriverSpec` suites.
    2. Package-aware `secondary` routing: only run suites in packages that actually depend on the mutated package (e.g., `workorder` has no reverse dependency from `equipment`; `--tier3` still runs full cross-package suites).
- [x] **M-2 Eliminate double `sbt clean` + full 5-package re-runs in `--tier2`** (`scripts/monarch-persistence-gate.sh` & `scripts/scala-mutation-gate.mjs`):
  - Currently `--tier2` runs: (a) `sbt clean; coverage; testOnly <all 5 v4 pkgs>; coverageReport`, (b) `sbt clean; testOnly <all 5 v4 pkgs>; mimaReportBinaryIssues`, (c) `sbt export Test / fullClasspath` inside `scala-mutation-gate.mjs`.
  - **Fix**:
    1. Pass/cache `Test / fullClasspath` from the build step into `scala-mutation-gate.mjs` via `--classpath` (saves ~20s sbt startup).
    2. Scope `--tier2` `testOnly` to affected packages when `--changed-since` is scoped (keeping full 5-package + legacy full repo on `--tier3`).
- [x] **M-3 Increase default warm-JVM pool size on 16-core host** (`scripts/scala-mutation-gate.mjs`):
  - Raise default `--jobs` cap from `4` to `Math.min(6, Math.max(2, Math.floor(os.cpus().length / 2)))` (6 warm JVMs on 16-core Mac, ~40–50% faster mutation throughput).
- [x] **M-4 Eliminate double `--tier2` between `harden` Worker and outer pipeline** (`monarch_pipeline.py` & `.pipeline/prompts/harden_qa.md`):
  - Add optional stage `pre_gate_baseline: true` for `harden`: outer pipeline runs `--tier2` ONCE before Attempt 1 Worker.
    - If `code` output already passes `--tier2`, skip Attempt 1 Worker and go straight to Final Reviewer!
    - Otherwise, feed the exact CCN/CRAP/uncovered/surviving-mutant report into Attempt 1 Worker.
  - Instruct `harden_qa.md` Worker to run ONLY fast targeted checks (`sbt testOnly` / single-file `--targets` mutation) and **never** run full `--tier2` inside the Worker (leaving authoritative `--tier2` to the outer gate).

---

## 4. Wave 2b1 Delivery Continuity Notes

- **`W2b1-01` (`WorkOrderEntity`)**:
  - `code` stage APPROVED & committed (`ca40b7c`).
  - `harden` Attempt 2 passed `--tier2 --changed-since bb06beb --tck-scope WorkOrder` (`422.3s`) at `23:34:52`; Fresh Final Reviewer currently running (`task-951`).
  - Next: wait for Final Reviewer + Ring 5 report → human sign-off (`approve W2b1-01`) → commit `W2b1-01:harden` → execute Sections 1–3 above → commit harness upgrades → launch `W2b1-02`.
- **`W2b1-02` (`LotEntity`) — Stage 1 Reviewer Advisory (Non-blocking)**:
  - In `lot_apply_hold.ears`, when `holdKind == "Both"`, ensure `LotEntity` still rejects with `BREAKPOINT_HOLD_RESERVED` if a business `ApplyHold` collides with an existing breakpoint `holdId`, and cover it with a dedicated unit test.
- **Auth Failover Mode**:
  - Zero-restart 5-key failover committed at `d799e56`.
  - When ready to switch main session to Personal OAuth primary + Tenant 5-key fallback: run `python3 -B monarch_pipeline.py auth-mode personal` and restart the main `agy` session once.
