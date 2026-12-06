"""Server-only database access with the Supabase secret key.

The secret key bypasses row-level security, so it is ONLY used here, on the
server, for trusted jobs: marking a user premium after a verified payment,
the payment log and (Phase 6B) the admin page. It never reaches the browser.
"""

from __future__ import annotations

import os

import requests

from src.accounts.auth import TIMEOUT, AuthError, _config


def _headers(extra: dict | None = None) -> dict:
    _, _, secret = _config()
    if not secret:
        raise AuthError("SUPABASE_SERVICE_KEY missing in .env")
    return {"apikey": secret, "Authorization": f"Bearer {secret}", **(extra or {})}


def _url(table: str) -> str:
    url, _, _ = _config()
    return f"{url}/rest/v1/{table}"


def select(table: str, **filters) -> list[dict]:
    """select("payments", reference="eq.pa_123") -> rows"""
    r = requests.get(_url(table), headers=_headers(), params={"select": "*", **filters}, timeout=TIMEOUT)
    r.raise_for_status()
    return r.json()


def insert(table: str, row: dict) -> None:
    r = requests.post(_url(table), headers=_headers({"Prefer": "return=minimal"}), json=row, timeout=TIMEOUT)
    r.raise_for_status()


def update(table: str, changes: dict, **filters) -> list[dict]:
    r = requests.patch(_url(table), headers=_headers({"Prefer": "return=representation"}),
                       params=filters, json=changes, timeout=TIMEOUT)
    r.raise_for_status()
    return r.json()


def app_url() -> str:
    """Public address of the website (for Paystack to send people back to)."""
    return os.getenv("APP_URL", "http://localhost:8599").strip().rstrip("/")
