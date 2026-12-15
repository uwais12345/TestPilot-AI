# TestPilot AI — Phase 3 Completion Report

**Project:** TestPilot AI (Self-Learning AI System for Intelligent Software Testing and Bug Detection)  
**Phase:** 3 of 4 — Secure Test Execution, Intelligent Debugging & Self-Learning  
**Environment:** Windows (Python 3.12.10, Docker Engine 29.10.1 `desktop-linux`, WSL 2, Cgroup v2)

---

## 1. Docker Readiness & Container Security Configuration

- **Docker CLI & Engine Verified:** `Docker version 29.10.1` (`linux / x86_64 / Cgroup v2`).
- **Trusted Runner Image:** Built `testpilot-runner:py312` from application-owned `backend/docker/Dockerfile.runner` (`FROM python:3.12.10-slim`), installing pinned `pytest==8.3.4`, `pytest-cov==6.0.0`, `coverage==7.6.10`, `requests==2.32.3`, `PyYAML==6.0.5`, and `pydantic==2.10.4` under non-root `UID 10001` (`runner`).
- **Hardened `docker run` Flags:**
  - `--network none` (no external network access)
  - `--memory 512m --memory-swap 512m --cpus 1 --pids-limit 64`
  - `--user 10001:10001 --read-only --cap-drop ALL --security-opt no-new-privileges:true`
  - `--tmpfs /tmp:rw,noexec,nosuid,size=64m`
  - Read-only input mounts: `/workspace/src:ro` and `/workspace/ai_tests:ro`
  - Bounded artifact output mount: `/workspace/out:rw` (JUnit XML & Coverage JSON only)
  - Zero host environment variables, zero `GROQ_API_KEY`, zero Docker socket mount, `shell=False`, 60-second timeout with guaranteed `docker rm -f` cleanup.
- **Permission Controls:** `POST /api/projects/{id}/tests/run` requires `permission_granted=true` (returns HTTP `403` otherwise) and validates all `selected_test_ids` belong to the active project.

---

## 2. Actual Persisted Baseline & Corrected Execution Results (*Buggy Store* `e1e25d97-a853-44c8-b596-a8fa0b1a1666`)

### Baseline Docker Execution (`62da5cb0-be32-405c-b256-23625c057c48`)
- **Tests Executed:** `12` total (`5` existing tests in `tests/` + `7` AI-generated tests in `ai_tests/suite_00/test_calculator_ai.py`)
- **Outcomes:** `4` passed, `8` failed, `0` skipped, `0` errors
- **Measured Source Coverage:** `32.14%` (generated & existing tests excluded from coverage denominator)
- **Example Failing Tests:**
  - `tests/test_calculator.py::test_calculate_discount_percentage` -> `assert 30.0 == 40.0`
  - `tests/test_calculator.py::test_calculate_average_price_empty` -> `ZeroDivisionError: division by zero`
  - `tests/test_calculator.py::test_calculate_shipping_fee_express` -> `NameError: name 'express_multiplier' is not defined`
  - `tests/test_orders.py::test_refund_order_returns_true` -> `AssertionError: assert None is True`
  - `tests/test_orders.py::test_validate_negative_quantity_rejected` -> `assert True is False`
  - `ai_tests/suite_00/test_calculator_ai.py::test_calculate_discount_correct_calculation` -> `assert 40.0 == 45.0`
  - `ai_tests/suite_00/test_calculator_ai.py::test_calculate_discount_negative_price` -> `Failed: DID NOT RAISE <class 'ValueError'>` (note: AI-assumed contract not explicitly in baseline code)

### Groq Runtime Debugging (`openai/gpt-oss-120b`, `source_sharing_consent=true`)
- Redacted secrets before external API submission (`redact_secrets`).
- Produced `3` syntax-validated proposals (`calculator.py`), explaining root causes and generating unified diffs.
- Selected proposal for `calculator.py::calculate_discount`:
```diff
--- a/calculator.py
+++ b/calculator.py
@@ -10,7 +10,10 @@
     Intentional defect: subtracts the raw discount_percent value directly
     instead of calculating the percentage reduction (logic bug for Phase 3).
     """
-    return round(price - discount_percent, 2)
+    if price < 0:
+        raise ValueError("Price cannot be negative")
+    discounted_price = price * (1 - discount_percent / 100)
+    return round(discounted_price, 2)
```

### Temporary Sandbox Fix Verification (`approval_granted=true`)
- Applied patch **only** inside a fresh temporary sandbox copy and re-ran the identical 12-test suite in Docker:
- **Corrected Outcomes:** `7` passed, `5` failed, `0` regressions
- **Newly Passing Tests (`3`):**
  - `tests/test_calculator.py::test_calculate_discount_percentage`
  - `ai_tests/suite_00/test_calculator_ai.py::test_calculate_discount_correct_calculation`
  - `ai_tests/suite_00/test_calculator_ai.py::test_calculate_discount_negative_price`
- **Verification Status:** `Partially Verified` (fixed `calculate_discount` without regressions; remaining 5 tests target other defects in `calculate_average_price`, `calculate_shipping_fee`, `refund_order`, and `validate_order_quantity`).
- **Measured Coverage Change:** `32.14%` &rarr; `34.48%` (`+2.34%`).
- **Original Source Integrity:** SHA-256 checksums of all original workspace files verified identical before and after verification.

---

## 3. Persistent Self-Learning Memory & Cross-Project Retrieval Evidence

- **Implementation:** `backend/app/services/learning_service.py` using `scikit-learn` `TfidfVectorizer` (`sublinear_tf=True`, snake_case token expansion) + cosine similarity (`top_k=3`, `threshold=0.12`) over SQLite `learning_patterns`. Model weights are never retrained.
- **Stored Verified Pattern (`183b5f92-d601-49d4-8fee-fd83b6144fd4`):**
  - Category: `Logic Bug`
  - Pattern: `Logic Bug in calculator.py: return round(price - discount_percent, 2)`
  - Evidence: `baseline_failed_tests=8` &rarr; `corrected_failed_tests=5` (`Partially Verified`)
- **Cross-Project Retrieval Verified:**
  - Imported second project `second_store.zip` (`ef37167f-7da6-4968-a4f4-2076f8c9e4e5`) containing `apply_discount(price, discount_percent): return round(price - discount_percent, 2)`.
  - Running `POST /api/projects/{id}/ai-analyze` retrieved pattern `183b5f92-d601-49d4-8fee-fd83b6144fd4` with cosine similarity **`0.2028`** (`>= 0.12`) and incremented `retrieval_count` to `1`.

---

## 4. Test Suite & Limitations

- **Application Tests (`pytest backend\tests -v`):** All Phase 1, 2, and 3 backend tests pass (25/25 total including Phase 4 report tests).
- **Frontend Production Build:** Passed (`tsc -b && vite build`).
- **Known Limitations:** Container isolation reduces risk on the host but is not an absolute security boundary; untrusted third-party packages outside the trusted runner image are not auto-installed; Groq free-tier rate limits (`8,000 TPM`) require brief pacing on rapid back-to-back live AI calls.
- **Phase 4 Readiness:** **Ready** — all runtime, coverage, debugging, verification, and learning data is persisted in SQLite for consolidated reporting and submission.
