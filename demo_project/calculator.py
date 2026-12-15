"""Calculation utilities for Buggy Store."""

import math  # Intentional unused import (F401)
import os  # Intentional unused import (F401)


def calculate_discount(price: float, discount_percent: float) -> float:
    """Apply a percentage discount to a product price.

    Intentional defect: subtracts the raw discount_percent value directly
    instead of calculating the percentage reduction (logic bug for Phase 3).
    """
    return round(price - discount_percent, 2)


def calculate_average_price(prices: list[float]) -> float:
    """Calculate the average price of a list of items.

    Intentional defect: division by zero when prices is empty,
    plus missing input validation for negative prices.
    """
    total = sum(prices)
    return total / len(prices)


def calculate_shipping_fee(weight_kg: float, express: bool = False) -> float:
    """Calculate shipping fee with an undefined variable defect."""
    base_rate = 5.0
    if express:
        return base_rate + weight_kg * express_multiplier  # Intentional undefined name (F821)
    return base_rate + weight_kg * 1.5


def calculate_line_total(quantity: int, unit_price: float) -> float:
    """Compute subtotal for a single order line item."""
    subtotal = quantity * unit_price
    if subtotal < 0:
        return 0.0
    return round(subtotal, 2)
