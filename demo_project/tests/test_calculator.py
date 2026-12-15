"""Unit tests for calculator module (to be executed in Phase 3, NOT Phase 1)."""

import pytest
from calculator import calculate_average_price, calculate_discount, calculate_shipping_fee


def test_calculate_discount_percentage():
    # Expects 20% off 100.0 == 80.0, but buggy implementation returns 80.0 only by coincidence;
    # 20% off 50.0 should be 40.0, buggy returns 30.0 (fails in Phase 3).
    assert calculate_discount(50.0, 20.0) == 40.0


def test_calculate_average_price_empty():
    # Fails with ZeroDivisionError in Phase 3
    assert calculate_average_price([]) == 0.0


def test_calculate_shipping_fee_express():
    # Fails with NameError (express_multiplier) in Phase 3
    assert calculate_shipping_fee(2.0, express=True) > 5.0
