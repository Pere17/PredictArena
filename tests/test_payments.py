"""Payment tests. Paystack TEST MODE only: no real money.

Unit tests use fakes (offline). Live tests talk to Paystack test mode and the
real Supabase project, then delete the throw-away users (their payments go too).
"""

import os
import uuid

import pytest
import requests

from src.accounts import auth, payments, server_db


# ---------------------------------------------------------------- unit tests

def test_live_key_is_refused(monkeypatch):
    monkeypatch.setenv("PAYSTACK_TEST_SECRET_KEY", "sk_live_pretend")
    with pytest.raises(payments.PaymentError, match="TEST"):
        payments._secret_key()


@pytest.fixture
def fake_backend(monkeypatch):
    """Fake payments table, profiles table and Paystack verify response."""
    db = {"payments": {"pa_1": {"reference": "pa_1", "user_id": "u1", "amount_kobo": 200000,
                                "currency": "NGN", "status": "pending"}},
          "premium": set()}
    paystack = {"status": "success", "reference": "pa_1", "amount": 200000, "currency": "NGN"}

    monkeypatch.setattr(server_db, "select", lambda table, reference: [
        dict(db["payments"][reference[3:]])] if reference[3:] in db["payments"] else [])

    def update(table, changes, **filters):
        if table == "payments":
            db["payments"][filters["reference"][3:]].update(changes)
        elif table == "profiles" and changes.get("is_premium"):
            db["premium"].add(filters["id"][3:])
        return []
    monkeypatch.setattr(server_db, "update", update)
    monkeypatch.setattr(payments, "_paystack", lambda method, path, **kw: dict(paystack))
    return db, paystack


def test_successful_payment_makes_user_premium(fake_backend):
    db, _ = fake_backend
    assert payments.verify("pa_1") == "success"
    assert db["premium"] == {"u1"}
    assert db["payments"]["pa_1"]["status"] == "success"


def test_verifying_twice_is_safe(fake_backend, monkeypatch):
    payments.verify("pa_1")
    monkeypatch.setattr(payments, "_paystack", lambda *a, **k: pytest.fail("should not ask Paystack again"))
    assert payments.verify("pa_1") == "success"


def test_wrong_amount_does_not_upgrade(fake_backend):
    db, paystack = fake_backend
    paystack["amount"] = 100  # someone paid NGN 1 instead of NGN 2,000
    with pytest.raises(payments.PaymentError):
        payments.verify("pa_1")
    assert db["premium"] == set()
    assert db["payments"]["pa_1"]["status"] == "failed"


def test_failed_and_unfinished_payments(fake_backend):
    db, paystack = fake_backend
    paystack["status"] = "abandoned"  # opened checkout but never paid
    assert payments.verify("pa_1") == "pending" and db["premium"] == set()
    paystack["status"] = "failed"
    assert payments.verify("pa_1") == "failed" and db["premium"] == set()


def test_unknown_reference(fake_backend):
    with pytest.raises(payments.PaymentError, match="don't know"):
        payments.verify("pa_made_up")


# ---------------------------------------------------------------- live tests

def _live_ready() -> bool:
    if not (os.getenv("PAYSTACK_TEST_SECRET_KEY", "").startswith("sk_test_") and auth.is_configured()):
        return False
    try:
        server_db.select("payments", limit="1")
        return True
    except Exception:
        return False  # payments.sql not run yet


live = pytest.mark.skipif(not _live_ready(), reason="Paystack/Supabase not configured or payments.sql not run")


@pytest.fixture
def user():
    session = auth.sign_up(f"test_{uuid.uuid4().hex[:10]}", "test-password-123")
    yield session
    url, _, secret = auth._config()
    requests.delete(f"{url}/auth/v1/admin/users/{session.user_id}",
                    headers={"apikey": secret, "Authorization": f"Bearer {secret}"}, timeout=20)


def _pay_with_test_card(reference: str) -> None:
    """Complete a payment in Paystack TEST mode with Paystack's public test card."""
    headers = {"Authorization": f"Bearer {payments._secret_key()}"}
    r = requests.post(f"{payments.PAYSTACK}/charge", headers=headers, timeout=60, json={
        "email": f"{reference}@example.com", "amount": payments.PRICE_KOBO, "reference": reference,
        "card": {"number": "4084084084084081", "cvv": "408", "expiry_month": "12", "expiry_year": "2030"},
        "pin": "0000"})
    data = r.json().get("data") or {}
    if data.get("status") == "send_otp":
        requests.post(f"{payments.PAYSTACK}/charge/submit_otp", headers=headers, timeout=60,
                      json={"otp": "123456", "reference": reference})


@live
def test_checkout_page_is_created_and_unpaid_means_not_premium(user):
    reference, url = payments.start_checkout(user)
    assert url.startswith("https://checkout.paystack.com/")
    assert payments.verify(reference) == "pending"
    assert auth.my_status(user)["premium"] is False


@live
def test_full_test_payment_upgrades_user(user):
    reference = f"pa_{uuid.uuid4().hex}"
    server_db.insert("payments", {"reference": reference, "user_id": user.user_id,
                                  "amount_kobo": payments.PRICE_KOBO, "currency": "NGN"})
    _pay_with_test_card(reference)
    assert payments.verify(reference) == "success"
    assert auth.my_status(user)["premium"] is True
    assert all(auth.use_prediction(user)["allowed"] for _ in range(5))  # unlimited now
    row = server_db.select("payments", reference=f"eq.{reference}")[0]
    assert row["status"] == "success" and row["verified_at"]
    assert set(row) == {"reference", "user_id", "amount_kobo", "currency", "status", "created_at",
                        "verified_at"}  # no card details stored, ever
