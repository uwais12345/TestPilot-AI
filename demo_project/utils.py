"""Miscellaneous helpers for Buggy Store."""

import pickle
import requests
import yaml


def parse_legacy_payload(raw_bytes: bytes):
    """Intentional insecure deserialization for static security testing (Bandit B301)."""
    return pickle.loads(raw_bytes)


def parse_yaml_settings(raw_text: str):
    """Intentional unsafe YAML load (Bandit B506)."""
    return yaml.load(raw_text)


def fetch_exchange_rate(currency: str) -> float:
    """Fetch exchange rate without timeout (Bandit B113)."""
    response = requests.get(f"https://example.invalid/rates/{currency}")
    return float(response.json().get("rate", 1.0))
