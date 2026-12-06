"""Admin tests.

Unit test for the stats; live tests against the real Supabase project with
throw-away users (deleted afterwards, with their admin-log rows).
"""

import uuid

import pytest
import requests

from src.accounts import admin, auth, server_db


def test_stats():
    users = [{"is_premium": True, "is_admin": True, "predictions_today": 2, "predictions_total": 10},
             {"is_premium": False, "is_admin": False, "predictions_today": 3, "predictions_total": 5}]
    pays = [{"status": "success"}, {"status": "pending"}, {"status": "pending"}]
    n = admin.stats(users, pays)
    assert n == {"users": 2, "premium": 1, "admins": 1, "predictions_today": 5, "predictions_total": 15,
                 "payments_ok": 1, "payments_pending": 2, "payments_failed": 0}


# ---------------------------------------------------------------- live tests

def _live_ready() -> bool:
    if not auth.is_configured():
        return False
    try:
        server_db.select("admin_log", limit="1")
        return True
    except Exception:
        return False  # admin.sql not run yet


live = pytest.mark.skipif(not _live_ready(), reason="Supabase not configured or supabase/admin.sql not run")


def _delete(session):
    url, _, secret = auth._config()
    requests.delete(f"{url}/auth/v1/admin/users/{session.user_id}",
                    headers={"apikey": secret, "Authorization": f"Bearer {secret}"}, timeout=20)


@pytest.fixture
def people():
    """One admin and one normal user, both throw-away."""
    boss = auth.sign_up(f"test_{uuid.uuid4().hex[:10]}", "test-password-123")
    user = auth.sign_up(f"test_{uuid.uuid4().hex[:10]}", "test-password-123")
    server_db.update("profiles", {"is_admin": True}, id=f"eq.{boss.user_id}")
    yield boss, user
    requests.delete(server_db._url("admin_log"), headers=server_db._headers(), timeout=20,
                    params={"admin_username": f"eq.{boss.username}"})
    _delete(boss)
    _delete(user)


@live
def test_normal_user_is_refused_everything(people):
    _, user = people
    calls = [lambda: admin.list_users(user), lambda: admin.payments(user), lambda: admin.actions(user),
             lambda: admin.set_premium(user, user.username, True),
             lambda: admin.reset_counter(user, user.username)]
    for call in calls:
        with pytest.raises(auth.AuthError, match="Admins only"):
            call()
    assert auth.my_status(user)["premium"] is False  # could not make themselves premium


@live
def test_admin_actions_work_and_are_logged(people):
    boss, user = people
    names = [u["username"] for u in admin.list_users(boss)]
    assert user.username in names

    admin.set_premium(boss, user.username, True)
    assert auth.my_status(user)["premium"] is True
    admin.set_premium(boss, user.username, False)
    assert auth.my_status(user)["premium"] is False

    for _ in range(3):
        auth.use_prediction(user)
    assert auth.use_prediction(user)["allowed"] is False  # free limit reached
    admin.reset_counter(boss, user.username)
    assert auth.use_prediction(user)["allowed"] is True

    row = next(u for u in admin.list_users(boss) if u["username"] == user.username)
    assert row["predictions_total"] == 4  # 3 + 1 after the reset (the refused one does not count)

    mine = [a for a in admin.actions(boss) if a["admin_username"] == boss.username]
    assert [a["action"] for a in mine] == ["reset_counter", "demote", "promote"]  # newest first
    assert all(a["target_username"] == user.username for a in mine)


@live
def test_unknown_user(people):
    boss, _ = people
    with pytest.raises(auth.AuthError, match="no user"):
        admin.set_premium(boss, "nobody_by_this_name", True)
