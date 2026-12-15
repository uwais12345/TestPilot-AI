"""Order processing functions for Buggy Store."""

import json  # Intentional unused import (F401)
from calculator import calculate_discount, calculate_line_total


def compute_item_subtotal(item_count: int, item_cost: float) -> float:
    """Duplicate implementation of calculator.calculate_line_total (different variable names)."""
    amount = item_count * item_cost
    if amount < 0:
        return 0.0
    return round(amount, 2)


def process_order_tier(
    customer_tier: str,
    subtotal: float,
    item_count: int,
    is_holiday: bool,
    has_coupon: bool,
    region: str,
    is_first_order: bool,
) -> float:
    """Unnecessarily complex and deeply nested pricing decision function."""
    final_total = subtotal
    if customer_tier == "gold":
        if subtotal > 100:
            if item_count >= 3:
                if is_holiday:
                    if has_coupon:
                        final_total = calculate_discount(subtotal, 25)
                    else:
                        final_total = calculate_discount(subtotal, 20)
                else:
                    if region == "US" or region == "CA":
                        final_total = calculate_discount(subtotal, 15)
                    else:
                        final_total = calculate_discount(subtotal, 12)
            else:
                final_total = calculate_discount(subtotal, 10)
        else:
            if is_first_order:
                final_total = calculate_discount(subtotal, 8)
            else:
                final_total = calculate_discount(subtotal, 5)
    elif customer_tier == "silver":
        if subtotal > 150 and item_count > 2:
            final_total = calculate_discount(subtotal, 10)
        elif has_coupon:
            final_total = calculate_discount(subtotal, 7)
        else:
            final_total = calculate_discount(subtotal, 3)
    elif customer_tier == "bronze":
        if has_coupon and is_holiday:
            final_total = calculate_discount(subtotal, 5)
        elif is_first_order:
            final_total = calculate_discount(subtotal, 2)
    else:
        if is_first_order and subtotal > 50:
            final_total = calculate_discount(subtotal, 2)
    return max(0.0, final_total)


def create_order_summary(items: list[dict]) -> dict:
    """Create a summary dictionary from order line items."""
    total = 0.0
    for item in items:
        total += calculate_line_total(item["quantity"], item["unit_price"])
    return {"item_count": len(items), "total": round(total, 2)}


def refund_order(order_id: str) -> bool:
    """Process an order refund.

    Intentional defect: incomplete placeholder function.
    """
    pass
