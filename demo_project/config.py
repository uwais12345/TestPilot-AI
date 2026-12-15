"""Application configuration for Buggy Store.

Contains intentionally hardcoded dummy credentials for static security testing.
"""

APP_NAME = "Buggy Store"
ENVIRONMENT = "demo"

# Intentional hardcoded fictional credentials (Bandit B105 / Ruff S105)
PAYMENT_GATEWAY_SECRET = "sk_demo_fictional_test_key_999999"
ADMIN_DEFAULT_PASSWORD = "demo_admin_password_not_real"
DEBUG_MODE = True
