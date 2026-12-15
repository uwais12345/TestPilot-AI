"""Input validation helpers for Buggy Store."""


def validate_order_quantity(quantity: int) -> bool:
    """Validate an order quantity.

    Intentional defect: missing validation for negative or zero quantities,
    and missing type checks.
    """
    return True


def validate_email(email: str) -> bool:
    """Perform minimal email check."""
    if "@" in email:
        return True
    return False


def validate_coupon_code(code: str) -> bool:
    """Placeholder for coupon validation."""
    ...
