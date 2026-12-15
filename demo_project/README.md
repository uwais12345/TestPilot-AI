# Buggy Store (TestPilot AI Demo Project)

A small Python e-commerce calculation sample application containing intentionally introduced defects for demonstrating **TestPilot AI**.

> **Security Note:** All credentials and URLs in this demo project are completely fictional and harmless. Do not execute untrusted code or tests during Phase 1.

## Intentional Defects & Detection Mapping

| Defect | Location | Detectable in Phase 1 (Static / AST / Quality)? | Requires Phase 2/3 (AI / Runtime Pytest)? |
| --- | --- | --- | --- |
| Unused imports (`math`, `os`, `json`) | `calculator.py`, `orders.py` | Yes (Ruff `F401`) | No |
| Undefined variable (`express_multiplier`) | `calculator.py` | Yes (Ruff `F821`) | Also fails at runtime |
| Hardcoded dummy credentials | `config.py` | Yes (Bandit `B105`) | No |
| Unsafe `pickle.loads`, `yaml.load`, missing `requests` timeout | `utils.py` | Yes (Bandit `B301`, `B506`, `B113`) | No |
| Incomplete `pass` / `...` functions (`refund_order`, `validate_coupon_code`) | `orders.py`, `validation.py` | Yes (AST Parser) | Also fails tests |
| Duplicated function implementation (`calculate_line_total` vs `compute_item_subtotal`) | `calculator.py`, `orders.py` | Yes (Quality Engine AST Hash) | No |
| High cyclomatic complexity & deep nesting (`process_order_tier`) | `orders.py` | Yes (Quality Engine) | No |
| Incorrect percentage discount math (`price - discount_percent`) | `calculator.py` | No (valid syntax/types) | Yes (Phase 3 unit tests / Phase 2 AI) |
| Division by zero on empty list (`calculate_average_price([])`) | `calculator.py` | No (value-dependent edge case) | Yes (Phase 2/3 edge-case tests) |
| Missing input validation (`validate_order_quantity(-5)`) | `validation.py` | No (semantic domain rule) | Yes (Phase 2/3 tests) |
| Failing unit tests (`tests/test_calculator.py`, `tests/test_orders.py`) | `tests/` | Not executed in Phase 1 | Yes (Phase 3 Pytest execution) |
