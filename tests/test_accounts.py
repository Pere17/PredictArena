"""Account tests.

Unit tests run offline. The "live" tests use the real Supabase project from .env:
they create throw-away users, check the free limit and the security rules,
then delete the users. They are skipped if Supabase is not configured.
"""

import os
import uuid

import pytest
import requests

from src.accounts import auth


def test_username_rules():
    auth.validate("david_43", "longenough")
    for bad in ["ab", "has space", "Ünïcode", "x" * 21, "dash-es"]:
        with pytest.raises(auth.AuthError):
            auth.validate(bad, "longenough")
    with pytest.raises(auth.AuthError):
        auth.validate("david", "short")
    assert auth.clean_username("  David_43 ") == "david_43"


# ---------------------------------------------------------------- live tests

def _live_ready() -> bool:
    if not (auth.is_configured() and os.getenv("SUPABASE_SERVICE_KEY")):
        return False
    url, anon, _ = auth._config()
    # Is schema.sql installed? (my_status exists -> 401 without a user, 404 if missing)
    r = requests.post(f"{url}/rest/v1/rpc/my_status", headers={"apikey": anon}, json={}, timeout=20)
    return r.status_code != 404


live = pytest.mark.skipif(not _live_ready(), reason="Supabase not configured or schema.sql not run")


def _admin_headers():
    _, _, secret = auth._config()
    return {"apikey": secret, "Authorization": f"Bearer {secret}"}


@pytest.fixture
def make_user():
    created = []

    def _make():
        name = f"test_{uuid.uuid4().hex[:10]}"
        session = auth.sign_up(name, "test-password-123")
        created.append(session.user_id)
        return session

    yield _make
    url, _, _ = auth._config()
    for uid in created:
        requests.delete(f"{url}/auth/v1/admin/users/{uid}", headers=_admin_headers(), timeout=20)


@live
def test_sign_up_log_in_and_status(make_user):
    session = make_user()
    status = auth.my_status(session)
    assert status["username"] == session.username
    assert status == {**status, "premium": False, "admin": False, "used": 0, "limit": 3}
    again = auth.log_in(session.username.upper(), "test-password-123")  # username not case-sensitive
    assert again.user_id == session.user_id
    with pytest.raises(auth.AuthError, match="Wrong username or password"):
        auth.log_in(session.username, "wrong-password")


@live
def test_username_taken(make_user):
    session = make_user()
    with pytest.raises(auth.AuthError, match="taken"):
        auth.sign_up(session.username, "another-password")


@live
def test_free_limit_is_three_per_day(make_user):
    session = make_user()
    results = [auth.use_prediction(session) for _ in range(4)]
    assert [r["allowed"] for r in results] == [True, True, True, False]
    assert results[2]["used"] == 3 and results[3]["used"] == 3


@live
def test_counter_resets_on_a_new_day(make_user):
    session = make_user()
    for _ in range(3):
        auth.use_prediction(session)
    url, _, _ = auth._config()
    # Pretend the last prediction was yesterday (admin key bypasses the security rules).
    requests.patch(f"{url}/rest/v1/profiles", params={"id": f"eq.{session.user_id}"},
                   headers=_admin_headers(), json={"counter_date": "2000-01-01"}, timeout=20)
    assert auth.my_status(session)["used"] == 0
    assert auth.use_prediction(session)["allowed"] is True


@live
def test_premium_is_unlimited(make_user):
    session = make_user()
    url, _, _ = auth._config()
    requests.patch(f"{url}/rest/v1/profiles", params={"id": f"eq.{session.user_id}"},
                   headers=_admin_headers(), json={"is_premium": True}, timeout=20)
    assert all(auth.use_prediction(session)["allowed"] for _ in range(5))


@live
def test_users_cannot_make_themselves_premium_or_reset_counter(make_user):
    session = make_user()
    url, anon, _ = auth._config()
    user_headers = {"apikey": anon, "Authorization": f"Bearer {session.access_token}",
                    "Prefer": "return=representation"}
    for change in ({"is_premium": True}, {"predictions_today": 0}, {"is_admin": True}):
        requests.patch(f"{url}/rest/v1/profiles", params={"id": f"eq.{session.user_id}"},
                       headers=user_headers, json=change, timeout=20)
    status = auth.my_status(session)
    assert status["premium"] is False and status["admin"] is False


@live
def test_users_cannot_read_other_users(make_user):
    alice, bob = make_user(), make_user()
    url, anon, _ = auth._config()
    r = requests.get(f"{url}/rest/v1/profiles", params={"select": "username"}, timeout=20,
                     headers={"apikey": anon, "Authorization": f"Bearer {alice.access_token}"})
    names = [row["username"] for row in r.json()]
    assert names == [alice.username]  # only her own row, never Bob's
    # Not logged in: nothing at all.
    r = requests.get(f"{url}/rest/v1/profiles", params={"select": "username"}, headers={"apikey": anon}, timeout=20)
    assert r.json() == [] or r.status_code in (401, 403)
