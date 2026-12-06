"""Admin actions. Each one calls a database function with the admin's OWN log-in.

The database checks that the caller is an admin and writes the action to
admin_log in the same step (see supabase/admin.sql). So a non-admin who
somehow reaches these calls just gets "Admins only.", and nothing is changed.
"""

from __future__ import annotations

from src.accounts.auth import Session, _rpc


def list_users(session: Session) -> list[dict]:
    """username, is_premium, is_admin, predictions_today, predictions_total, created_at."""
    return _rpc(session, "admin_list_users") or []


def set_premium(session: Session, username: str, premium: bool) -> None:
    _rpc(session, "admin_set_premium", {"target": username, "premium": premium})


def reset_counter(session: Session, username: str) -> None:
    _rpc(session, "admin_reset_counter", {"target": username})


def payments(session: Session) -> list[dict]:
    return _rpc(session, "admin_payments") or []


def actions(session: Session) -> list[dict]:
    return _rpc(session, "admin_actions") or []


def stats(users: list[dict], pays: list[dict]) -> dict:
    """Headline numbers for the dashboard."""
    return {
        "users": len(users),
        "premium": sum(u["is_premium"] for u in users),
        "admins": sum(u["is_admin"] for u in users),
        "predictions_today": sum(u["predictions_today"] for u in users),
        "predictions_total": sum(u["predictions_total"] for u in users),
        "payments_ok": sum(p["status"] == "success" for p in pays),
        "payments_pending": sum(p["status"] == "pending" for p in pays),
        "payments_failed": sum(p["status"] == "failed" for p in pays),
    }
