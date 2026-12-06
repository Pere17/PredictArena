"""Pro upgrades with Paystack, TEST MODE ONLY (fake money).

Flow
  1. start_checkout(): save a 'pending' payment, ask Paystack for a checkout page.
  2. The user pays on Paystack's page with a test card. We never see card details.
  3. verify(reference): ask Paystack directly whether that payment succeeded and
     was for the right amount. Only then mark the user premium. Running it twice
     is safe (it won't double-process).

Paystack needs an email for each payment. We send a made-up one built from the
random payment reference (pa_xxx@example.com: example.com cannot receive mail),
so Paystack never learns who the user is.
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone

import requests

from src.accounts import server_db
from src.accounts.auth import Session

PAYSTACK = "https://api.paystack.co"
PRICE_KOBO = 500_000          # NGN 5,000: the website's Pro monthly price (test money)
CURRENCY = "NGN"
TIMEOUT = 30


class PaymentError(Exception):
    """A problem to show the user."""


def _secret_key() -> str:
    key = os.getenv("PAYSTACK_TEST_SECRET_KEY", "").strip()
    if not key:
        raise PaymentError("Payments are not set up (PAYSTACK_TEST_SECRET_KEY missing in .env).")
    if not key.startswith("sk_test_"):
        # Safety rule for this school project: never run with a live key.
        raise PaymentError("Only Paystack TEST keys are allowed. Refusing to use a live key.")
    return key


def _paystack(method: str, path: str, **kwargs) -> dict:
    try:
        r = requests.request(method, f"{PAYSTACK}{path}", timeout=TIMEOUT,
                             headers={"Authorization": f"Bearer {_secret_key()}"}, **kwargs)
    except requests.RequestException:
        raise PaymentError("Could not reach Paystack. Try again in a moment.") from None
    body = r.json() if r.content else {}
    if not r.ok or not body.get("status"):
        raise PaymentError(f"Paystack said: {body.get('message', 'unknown error')}")
    return body["data"]


def price_text() -> str:
    return f"₦{PRICE_KOBO / 100:,.0f}"


def start_checkout(session: Session) -> tuple[str, str]:
    """Create a pending payment. Returns (reference, Paystack checkout URL)."""
    reference = f"pa_{uuid.uuid4().hex}"
    server_db.insert("payments", {"reference": reference, "user_id": session.user_id,
                                  "amount_kobo": PRICE_KOBO, "currency": CURRENCY})
    data = _paystack("POST", "/transaction/initialize", json={
        "email": f"{reference}@example.com", "amount": PRICE_KOBO, "currency": CURRENCY,
        "reference": reference, "callback_url": f"{server_db.app_url()}/upgrade",
        "metadata": {"purpose": "PredictArena premium (TEST MODE)"},
    })
    return reference, data["authorization_url"]


def verify(reference: str) -> str:
    """Check a payment with Paystack and upgrade the user if it succeeded.
    Returns 'success', 'failed' or 'pending'."""
    rows = server_db.select("payments", reference=f"eq.{reference}")
    if not rows:
        raise PaymentError("We don't know this payment reference.")
    payment = rows[0]
    if payment["status"] == "success":
        return "success"  # already processed: don't do it twice

    data = _paystack("GET", f"/transaction/verify/{reference}")
    status = data.get("status")
    now = datetime.now(timezone.utc).isoformat()

    if status == "success":
        right_payment = (data.get("reference") == reference
                         and int(data.get("amount", 0)) == payment["amount_kobo"]
                         and data.get("currency") == payment["currency"])
        if not right_payment:
            server_db.update("payments", {"status": "failed", "verified_at": now}, reference=f"eq.{reference}")
            raise PaymentError("The payment did not match the price. You have not been charged twice; "
                               "please contact an admin.")
        server_db.update("payments", {"status": "success", "verified_at": now}, reference=f"eq.{reference}")
        server_db.update("profiles", {"is_premium": True}, id=f"eq.{payment['user_id']}")
        return "success"

    if status in ("failed", "reversed"):
        server_db.update("payments", {"status": "failed", "verified_at": now}, reference=f"eq.{reference}")
        return "failed"
    return "pending"  # abandoned / ongoing: not paid (yet)
