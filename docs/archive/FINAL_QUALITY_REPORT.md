# TestPilot AI — Consolidated Software Quality Report

**Project:** Buggy Store (Demo) (`e1e25d97-a853-44c8-b596-a8fa0b1a1666`)  
**Source Type:** demo | **Language:** Python | **Generated:** 2026-12-15T14:01:32.118530+00:00  

> **Deduplication Note:** Static analysis reported 29 finding(s) and AI analysis reported 5 finding(s) (3 overlapping or linked by file/line). Counts are reported separately and never summed blindly.

---

## 1. Project Overview
- **Analyzed Python Files:** 7
- **Lines of Code:** 148 code lines (205 total lines)
- **Symbols:** 19 functions, 0 classes
- **Dependencies Discovered:** 13 entries ({'declared': 3, 'external': 3, 'internal': 3, 'stdlib': 4})

## 2. Static & Security Analysis (Phase 1)
- **Run ID:** `487818cd-483b-44d7-8364-3bab3376bb33` | **Total Findings:** 29
- **By Tool:** {'AST': 2, 'Ruff': 11, 'Bandit': 11, 'Quality Engine': 5}
- **By Severity:** {'Critical': 2, 'High': 2, 'Medium': 8, 'Low': 17, 'Info': 0}

| Severity | Tool | Rule | Location | Title |
| --- | --- | --- | --- | --- |
| Critical | Bandit | `B301` | `utils.py:10` | [B301] Blacklist |
| Critical | Bandit | `B506` | `utils.py:15` | [B506] Yaml Load |
| High | Ruff | `F821` | `calculator.py:30` | [F821] Undefined name `express_multiplier` |
| High | Quality Engine | `QUAL-HIGH-COMPLEXITY` | `orders.py:15` | High cyclomatic complexity in 'process_order_tier' (19) |
| Medium | Ruff | `F401` | `calculator.py:3` | [F401] `math` imported but unused |
| Medium | Ruff | `F401` | `calculator.py:4` | [F401] `os` imported but unused |
| Medium | Quality Engine | `QUAL-DUPLICATE-AST` | `calculator.py:34` | Duplicate function implementation 'calculate_line_total' |
| Medium | Ruff | `F401` | `orders.py:3` | [F401] `json` imported but unused |
| Medium | Quality Engine | `QUAL-DUPLICATE-AST` | `orders.py:7` | Duplicate function implementation 'compute_item_subtotal' |
| Medium | Quality Engine | `QUAL-DEEP-NESTING` | `orders.py:15` | Deeply nested control flow in 'process_order_tier' (depth 5) |
| Medium | Ruff | `F401` | `tests/test_calculator.py:3` | [F401] `pytest` imported but unused |
| Medium | Bandit | `B113` | `utils.py:20` | [B113] Request Without Timeout |
| Low | Ruff | `E501` | `calculator.py:30` | [E501] Line too long (94 > 88) |
| Low | Bandit | `B105` | `config.py:10` | [B105] Hardcoded Password String |
| Low | Bandit | `B105` | `config.py:11` | [B105] Hardcoded Password String |
| Low | Ruff | `E501` | `orders.py:8` | [E501] Line too long (97 > 88) |
| Low | Quality Engine | `QUAL-LONG-FUNC` | `orders.py:15` | Long function 'process_order_tier' (47 lines) |
| Low | AST | `AST-PLACEHOLDER-FUNC` | `orders.py:72` | Incomplete placeholder function 'refund_order' |
| Low | Ruff | `E501` | `tests/test_calculator.py:4` | [E501] Line too long (90 > 88) |
| Low | Ruff | `E501` | `tests/test_calculator.py:8` | [E501] Line too long (95 > 88) |
| Low | Bandit | `B101` | `tests/test_calculator.py:10` | [B101] Assert Used |
| Low | Bandit | `B101` | `tests/test_calculator.py:15` | [B101] Assert Used |
| Low | Bandit | `B101` | `tests/test_calculator.py:20` | [B101] Assert Used |
| Low | Bandit | `B101` | `tests/test_orders.py:9` | [B101] Assert Used |
| Low | Bandit | `B101` | `tests/test_orders.py:14` | [B101] Assert Used |
| Low | Bandit | `B403` | `utils.py:3` | [B403] Blacklist |
| Low | Ruff | `E501` | `utils.py:9` | [E501] Line too long (89 > 88) |
| Low | Ruff | `SIM103` | `validation.py:15` | [SIM103] Return the condition `"@" in email` directly |
| Low | AST | `AST-PLACEHOLDER-FUNC` | `validation.py:20` | Incomplete placeholder function 'validate_coupon_code' |

## 3. AI Defect Reasoning (Phase 2)
- **Model:** `openai/gpt-oss-120b` (fallback_used=False) | **Tokens:** 2777+3000 | **Latency:** 7816ms
- **Total AI Findings:** 5 (Logical/Edge/Validation: 3, Security: 0, Other: 2)
- **Summary:** The Buggy Store codebase contains multiple critical logic errors, missing validations, and insecure practices that can cause incorrect pricing, crashes, and security breaches. High cyclomatic complexity and duplicated implementations further hinder maintainability. Remediation requires fixing discount calculations, adding input checks, securing deserialization/YAML handling, and removing hard‑coded secrets.

- **[High] (Logic Bug) `calculator.py:13` — Incorrect discount calculation**: The function subtracts the raw discount_percent from price instead of applying a percentage reduction, and lacks validation of inputs. *Fix:* Validate price and discount_percent, compute price * (1 - discount_percent/100), and round the result.
- **[High] (Edge Case) `calculator.py:22` — Division by zero and missing negative‑price validation**: The function divides by len(prices) without checking for an empty list and does not verify that individual prices are non‑negative. *Fix:* Add a guard for empty list, validate each price, and round the final average.
- **[High] (Logic Bug) `calculator.py:30` — Undefined variable 'express_multiplier'**: The branch for express shipping references a name that is never defined, causing a NameError at runtime. *Fix:* Replace the undefined variable with a concrete multiplier or compute it inline.
- **[Medium] (Maintainability) `orders.py:7` — Duplicate implementation of line total calculation**: `compute_item_subtotal` repeats the logic of `calculator.calculate_line_total` with different variable names. *Fix:* Delegate to the existing `calculate_line_total` function or remove the duplicate.
- **[Medium] (Maintainability) `orders.py:15` — Excessive cyclomatic complexity and deep nesting in 'process_order_tier'**: Multiple nested if‑else blocks create a complexity score of 19, making the function hard to read, test, and modify. *Fix:* Refactor using a data‑driven rule table or strategy pattern; extract each tier's discount logic into separate helper functions.

## 4. Maintainability & Code Quality
- **Measured:** 7 files, 148 code LOC, 19 functions, 0 classes, 0 syntax-error files.
- **Heuristic:** 1 duplicate group(s), 1 high-complexity function(s), 1 deeply nested function(s), 1 long function(s), 2 placeholder stub(s).

## 5. Automated Testing & Coverage (Phase 3)
- **Test Run ID:** `4ec46515-8d21-4f1a-ab7b-6fef1babd062` | **Status:** `failed` | **Duration:** 3467ms
- **Results:** Total=12, Passed=7, Failed=5, Skipped=0, Errors=0
- **AI-Generated Test Suites Stored:** 1 (7 cases)
- **Measured Source Coverage:** 34.48% (30/87 statements)

- **FAIL** `tests/test_calculator.py::test_calculate_average_price_empty`: ZeroDivisionError: division by zero
- **FAIL** `tests/test_calculator.py::test_calculate_shipping_fee_express`: NameError: name 'express_multiplier' is not defined
- **FAIL** `tests/test_orders.py::test_refund_order_returns_true`: AssertionError: assert None is True
 +  where None = refund_order('ORD-1001')
- **FAIL** `tests/test_orders.py::test_validate_negative_quantity_rejected`: assert True is False
 +  where True = validate_order_quantity(-5)
- **FAIL** `ai_tests/suite_00/test_calculator_ai.py::test_calculate_average_price_empty`: ZeroDivisionError: division by zero

## 6. Temporary Sandbox Fix Verification
- **Target File:** `calculator.py` | **Status:** `Partially Verified`
- **Baseline:** 4 passed / 8 failed (coverage: 32.14%)
- **Corrected:** 7 passed / 5 failed (coverage: 34.48%)
- **Newly Passing:** tests/test_calculator.py::test_calculate_discount_percentage, ai_tests/suite_00/test_calculator_ai.py::test_calculate_discount_correct_calculation, ai_tests/suite_00/test_calculator_ai.py::test_calculate_discount_negative_price
- **Regressions:** None
- **Original Source Integrity Verified:** True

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
 
 
 def calculate_average_price(prices: list[float]) -> float:
```

## 7. Self-Learning Pattern Memory
- **Method:** Persistent feedback-based TF-IDF cosine similarity retrieval over verified bug patterns. Groq LLM model weights are never retrained.
- **Verified Patterns Stored:** 1 | **Pattern Reuses:** 1 | **Retrieved in Latest AI Run:** 0

## 8. Security & Integrity Controls
- **Docker Controls:** {'network': 'none', 'memory_limit': '512m', 'cpu_limit': '1', 'pids_limit': 64, 'run_as_non_root_uid': 10001, 'read_only_root_filesystem': True, 'drop_all_capabilities': True, 'no_new_privileges': True, 'groq_api_key_in_container': False}
- **Execution Permission Enforced:** True
- **External AI Consent Required:** True
- **Source Integrity:** Verified unchanged (SHA-256 matched before and after sandbox verification)

## 9. Conclusion
Project 'Buggy Store (Demo)' was inspected without modifying original imported source files. Static analysis recorded 29 finding(s). AI reasoning (openai/gpt-oss-120b) recorded 5 finding(s). Docker test execution ran 12 test(s): 7 passed, 5 failed, 0 error(s).
