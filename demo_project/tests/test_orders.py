"""Unit tests for orders module (to be executed in Phase 3, NOT Phase 1)."""

from orders import refund_order
from validation import validate_order_quantity


def test_refund_order_returns_true():
    # Fails because refund_order is an incomplete pass stub returning None
    assert refund_order("ORD-1001") is True


def test_validate_negative_quantity_rejected():
    # Fails because validate_order_quantity always returns True
    assert validate_order_quantity(-5) is False
