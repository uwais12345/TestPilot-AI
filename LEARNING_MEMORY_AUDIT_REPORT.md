# TestPilot AI — Learning Memory Investigation, Repair & Acceptance Report

**Date:** December 16, 2026  
**Code Fix Commit (`main`, unpushed):** `9dbc245` (`fix(learning): repair AST fingerprinting, category isolation, TF-IDF retrieval, and UI sync`)  
**Scope:** End-to-end investigation and repair of Learning Memory creation, category isolation, AST fingerprinting, TF-IDF cross-project retrieval, AI/debugging context injection, verification persistence, and live UI updates. Live `backend/data/testpilot.db` preserved untouched (`32` projects, `1` original pattern).

---

## 1. Actual Root Cause of Single-Pattern Behavior

Direct inspection of `backend/data/testpilot.db`, `fix_verification_service.py`, `learning_service.py`, `debugging_service.py`, and `useWorkspace.ts` established both why only one pattern existed in `testpilot.db` and the structural defects preventing distinct bugs from being learned reliably:

### A. Why `backend/data/testpilot.db` Held Only 1 Pattern (`183b5f92`)
1. `learning_patterns` row `183b5f92` (`category: "Logic Bug"`, `fingerprint: 6563122af574c92bf0e2660d341aecd8`, `created_at: 2026-12-15 13:56:47`) was dynamically created from `fix_verifications` row `e7bdef9f` (fixing `calculator.py: return round(price - discount_percent, 2)`), **not seeded**.
2. Of the 4 historical rows in `fix_verifications`:
   - `e7bdef9f` (`13:56:42`) -> `Partially Verified` on `calculator.py` `calculate_discount` -> created `183b5f92`.
   - `26a4fd01` (`15:40:03`) -> `Regression Detected` on `calculator.py` `calculate_average_price` -> **correctly excluded** from learning memory.
   - `79a9886d` (`15:41:07`) and `6a2c8f59` (`16:09:55`) -> Both fixed the exact same `calculate_discount` line (`return round(price - discount_percent, 2)`) across repeated `Buggy Store` sessions, yielding the identical fingerprint and matching `183b5f92`, so `store_verified_pattern` updated the existing row instead of duplicating it.

### B. Structural Implementation Bugs Uncovered in the Learning Pipeline
1. **Hardcoded `"Logic Bug"` Category (`useWorkspace.ts:611` & missing `category` on `DebugProposalResponse`):** Every UI fix verification hardcoded `bug_category: "Logic Bug"`, collapsing Arithmetic, Validation, Off-by-One, Conditional, Security, and Incomplete bugs into one bucket.
2. **Broken AST Fingerprinting on Indented & Trivial Snippets (`learning_service.py:30-38`):** `compute_normalized_fingerprint` called `ast.parse(code_snippet)` without `textwrap.dedent()`, causing every indented function-body snippet (`"    return round(...)"`) to throw `IndentationError` (`SyntaxError`) and fall back to raw lowercase string hashing. Trivial snippets (`pass`, `return 0`, `return qty`) also lacked `root_cause` / `category` disambiguation and could falsely overwrite distinct patterns.
3. **Cross-Project TF-IDF Dilution & Pure Lexical Blind Spot (`learning_service.py:135-208`, `ai_analysis_service.py:238`):** Multi-file query concatenation (~7,500 chars) diluted short defect vectors below `0.12`, and pure identifier matching failed when filenames and parameter names changed (`pricing.py: amount, pct` vs `calculator.py: price, discount_percent`), demonstrated earlier on `mini_shop` (`0` hits).
4. **Missing Knowledge Reuse in Failure Debugging (`debugging_service.py`):** Only `ai_analysis_service.py` queried `retrieve_relevant_patterns`; runtime failure debugging (`run_runtime_debugging`) never retrieved or injected learned patterns.
5. **Transaction Order & Eligibility Check (`fix_verification_service.py:268-305`, `learning_service.py:75`):** `store_verified_pattern` committed a `LearningPattern` referencing `verification_id` *before* `FixVerification` was flushed/committed to SQLite, and `store_verified_pattern` did not explicitly verify `corrected_failed_tests < baseline_failed_tests`.
6. **UI Reload Gaps (`api.py`, `useWorkspace.ts`):** `loadProjectWorkspace` wiped `setFixVerification(null)` with no `GET /api/projects/{id}/fix-verifications` endpoint, `get_learning_stats` ignored the active `project_id`, and `handleDebugTestRun` did not refresh `learningStats`.

---

## 2. Corrections Implemented

| File | Correction |
|---|---|
| `backend/app/schemas/schemas.py` | Added optional `category` field to `GroqDebugProposalItem` and `DebugProposalResponse`. |
| `backend/app/services/learning_service.py` | Added `textwrap.dedent()` + scope-preserving `_IdentifierNormalizer` AST normalization in `compute_normalized_fingerprint` (mixing normalized `category`/`root_cause` when `AST nodes <= 5` or syntax fallback); strictly enforced `corrected_failed_tests < baseline_failed_tests`; added `_extract_structural_cues` AST operator/control-flow feature tokens + multi-chunk `query_chunks` max-cosine matching in `retrieve_relevant_patterns`; scoped `patterns_retrieved_in_latest_analysis` cleanly when `project_id` is passed to `get_learning_stats`; accepted `initial_feedback="accepted"` for explicitly approved fix verifications. |
| `backend/app/services/fix_verification_service.py` | Flushed `FixVerification` row before calling `store_verified_pattern`; gated persistence strictly on `approval_granted=True`, `save_to_learning_memory=True`, `len(newly_passing) > 0`, and `len(regressed) == 0`; added `list_project_fix_verifications`. |
| `backend/app/services/debugging_service.py` | Added `_infer_bug_category` to preserve distinct defect categories (`Arithmetic Error`, `Input Validation`, `Off-by-One Error`, `Conditional Logic`, `Incomplete Implementation`, `Security Weakness`, etc.); integrated `retrieve_relevant_patterns` into `run_runtime_debugging` prompts. |
| `backend/app/services/ai_analysis_service.py` | Passed per-file `query_chunks` to `retrieve_relevant_patterns` to prevent multi-file cosine dilution; cleaned duplicate rate-limit wait text. |
| `backend/app/routes/api.py` | Added `GET /api/projects/{project_id}/fix-verifications` and optional `project_id` query param on `GET /api/learning/stats`. |
| `frontend/src/types/api.ts`, `api.ts`, `useWorkspace.ts` | Added `category` typing, `listFixVerifications`, project-scoped `getLearningStats(projectId)`, dynamic `proposal.category` submission (`handleVerifyFixInSandbox`), automatic `FixVerification` reload across project switches/refresh, and `refreshLearning` after debugging. |

---

## 3. Before-and-After Database Records

### Live Database (`backend/data/testpilot.db` — Preserved Untouched)
- `projects`: `32`
- `learning_patterns`: `1` (`183b5f92`, `Logic Bug`, `Partially Verified`, `retrieval_count: 8`, `user_feedback: accepted`)

### Isolated Live E2E Database (`e2e_learning.db` via Real Docker + Uvicorn + Groq)
| Stage | `total_verified_patterns` | `rejected_correction_count` | `total_pattern_reuses` | Verification / API Result |
|---|---:|---:|---:|---|
| 1. Empty isolated DB | `0` | `0` | `0` | `GET /api/learning/stats` + UI shows `Empty` |
| 2. Bug 1 verified (`arith.zip`: `Arithmetic Error`) | `1` | `0` | `0` | Real Docker `1/2 -> 2/2`, `Verified for Tested Behaviour` |
| 3. Bug 2 verified (`valid.zip`: `Input Validation`) | `2` | `0` | `0` | Real Docker `1/2 -> 2/2`, trivial `return qty` preserved without collision |
| 4. Bug 3 verified (`offbyone.zip`: `Off-by-One Error`) | `3` | `0` | `0` | Real Docker `1/2 -> 2/2`, `learning_patterns` rows = `3` |
| 5. Duplicate fix (`dup_arith.zip`: renamed vars `cost - rate`) | `3` | `0` | `0` | Updated `1d0b49a7` (`verification_id` linked), 0 duplicates created |
| 6. Failed/regressive fix (`price - pct - 1`) | `3` | `0` | `0` | `Regression Detected`, `learning_pattern_id: null` |
| 7. UI Reject click (`Switch to Reject`) | `2` | `1` | `0` | Instant UI update (`Excluded (Rejected)`) without browser reload |
| 8. UI Accept restore + Live Groq similar project (`billing.py`) | `3` | `0` | `1` | Live `openai/gpt-oss-120b` (`200`, `1611ms`), retrieved `1d0b49a7` (`similarity_score: 0.1861`) |
| 9. Real `uvicorn` `SIGTERM` kill & restart | `3` | `0` | `1` | Reloaded `3` patterns, `patterns_retrieved_in_latest_analysis: 1`, `Reused 1x` |

---

## 4. Mandatory Acceptance Test Evidence

### A. Deterministic Regression Suite (`pytest backend/tests -v`)
- **Command:** `.\backend\.venv\Scripts\python.exe -m pytest backend\tests -v`
- **Result:** **40 passed, 3 warnings in 29.89s** (exit code `0`).
- **New Acceptance Test File:** `backend/tests/test_learning_memory_acceptance.py::test_full_learning_lifecycle_distinct_bugs_dedup_retrieval_and_restart` *(mocked Groq calls + mocked sandbox runner in isolated SQLite DB)* verifying:
  - Empty DB -> `0` patterns.
  - 3 distinct defects (`Arithmetic Error`, `Input Validation`, `Off-by-One Error`) -> `1 -> 2 -> 3` patterns.
  - Renamed-variable duplicate (`cost - rate`) -> stays `3` patterns.
  - Failed patch (`Verification Failed`) -> stays `3` patterns (`learning_pattern_id is None`).
  - Similar project (`checkout.py: final_sale(amount, rate)`) -> retrieves `Arithmetic Error` pattern cleanly into **both** AI Analysis and Debugging `user_prompt` (`"Advisory Verified Patterns From Learning Memory"`), incrementing `total_pattern_reuses` & project `patterns_retrieved_in_latest_analysis`.
  - Unrelated project (`strings.py: slugify`) -> returns `retrieved_patterns: []`, reuse count unchanged.
  - Rejected pattern -> excluded from subsequent AI retrieval (`total_verified_patterns: 2`, `rejected_correction_count: 1`).
  - Quality Report -> reflects exact persisted `self_learning` counts.
  - Fresh SQLAlchemy `Engine` / `TestClient` restart -> retains all `3` persisted patterns and reuse counters.

### B. Live End-to-End Docker + Uvicorn Restart + Real Groq + Playwright UI Verification
- **Harness:** `scratch/pw/e2e_learning_real_docker.mjs` (real isolated `uvicorn` on port `8009`, real Docker container `testpilot-runner:py312`, real Groq `openai/gpt-oss-120b`, Chromium Playwright UI against built `frontend/dist`).
- **Live Knowledge Reuse Proof:** Analyzing `similar_checkout.zip` (`billing.py: sale_amount(cost, rate)`) retrieved `Arithmetic Error in calc.py: return round(price - pct, 2)` (`id: 1d0b49a7-9cf2-4732-b4ca-2ad124767bcf`, `similarity_score: 0.1861`), injected it into the live Groq prompt, and identified `Incorrect discount calculation` (`704` prompt tokens, `365` completion tokens, `1611ms`).
- **Live Screenshots Captured (`screenshots/learning_e2e/`):**
  - `learning_3_patterns.png` (`Global Patterns: 3`, all 3 distinct categories visible)
  - `fix_verification_reloaded.png` (`Sandbox Verification Evidence · billing.py`, `Original SHA-256 Unchanged` persisted across project switch)
  - `learning_after_restart.png` (`Global Patterns: 3`, `Latest Scan Hits: 1`, `Global Reuses: 1`, `Reused 1x` after backend restart)

### C. Frontend Production Build
- **Command:** `Set-Location frontend; npm run build` (`tsc -b && vite build`)
- **Result:** Exit code `0` (`dist/assets/index-ClgIpfrq.js` `422.93 kB`, built in `9.10s`).

---

## 5. Remaining Limitations

1. **Lexical + AST Cue Boundary:** Cross-project retrieval uses TF-IDF cosine similarity enriched with Python AST operator/control-flow tokens rather than neural embeddings; completely novel domain vocabulary with minimal structural overlap may still fall below `0.12`.
2. **Groq 8,000 TPM Quota:** Heavy consecutive live LLM calls against free-tier Groq credentials remain bounded by provider TPM/TPD cooldowns (mitigated by per-model backoff and SQLite preservation).
3. **No Model Retraining:** As designed, learning operates strictly via persistent feedback-filtered SQLite pattern retrieval; Groq model weights are never fine-tuned.

---

## 6. Modified Files (`9dbc245`)

- `backend/app/routes/api.py`
- `backend/app/schemas/schemas.py`
- `backend/app/services/ai_analysis_service.py`
- `backend/app/services/debugging_service.py`
- `backend/app/services/fix_verification_service.py`
- `backend/app/services/learning_service.py`
- `backend/tests/test_learning_memory_acceptance.py` *(created)*
- `frontend/src/hooks/useWorkspace.ts`
- `frontend/src/services/api.ts`
- `frontend/src/types/api.ts`
- `LEARNING_MEMORY_AUDIT_REPORT.md` *(this report)*
