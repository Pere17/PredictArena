"""Accounts: sign up, log in and the daily prediction counter (Supabase).

Users only ever type a username and password. Supabase Auth needs an email,
so each account gets a made-up address (<username>@users.predictarena.local).
No email is ever sent and nobody sees it.

Accounts are created on the server with the secret key, already confirmed.
Every call to Supabase comes from our server, not the visitor's browser,
so Supabase never sees visitors' IP addresses.

Passwords are hashed by Supabase Auth (bcrypt). We never store or log them.
"""

from __future__ import annotations

import os
import re
import time
from dataclasses import dataclass
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

EMAIL_DOMAIN = "users.predictarena.local"
USERNAME_RE = re.compile(r"^[a-z0-9_]{3,20}$")
MIN_PASSWORD = 8
TIMEOUT = 20


class AuthError(Exception):
    """A problem to show the user (wrong password, name taken, ...)."""


@dataclass
class Session:
    user_id: str
    username: str
    access_token: str
    refresh_token: str
    expires_at: float  # unix time


def _config() -> tuple[str, str, str]:
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    anon = os.getenv("SUPABASE_ANON_KEY", "").strip()
    secret = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
    if not (url and anon):
        raise AuthError("Accounts are not set up (SUPABASE_URL / SUPABASE_ANON_KEY missing in .env).")
    return url, anon, secret


def is_configured() -> bool:
    try:
        _config()
        return True
    except AuthError:
        return False


def clean_username(username: str) -> str:
    return username.strip().lower()


def validate(username: str, password: str) -> None:
    if not USERNAME_RE.match(username):
        raise AuthError("Username: 3 to 20 characters, only letters, numbers and _.")
    if len(password) < MIN_PASSWORD:
        raise AuthError(f"Password: at least {MIN_PASSWORD} characters.")


def _email(username: str) -> str:
    return f"{username}@{EMAIL_DOMAIN}"


def _session_from(data: dict) -> Session:
    user = data["user"]
    return Session(
        user_id=user["id"],
        username=(user.get("user_metadata") or {}).get("username") or user["email"].split("@")[0],
        access_token=data["access_token"],
        refresh_token=data["refresh_token"],
        expires_at=time.time() + int(data.get("expires_in", 3600)),
    )


def sign_up(username: str, password: str) -> Session:
    """Create an account and log it in."""
    username = clean_username(username)
    validate(username, password)
    url, _, secret = _config()
    if not secret:
        raise AuthError("Sign-up is not set up (SUPABASE_SERVICE_KEY missing in .env).")
    try:
        r = requests.post(
            f"{url}/auth/v1/admin/users", timeout=TIMEOUT,
            headers={"apikey": secret, "Authorization": f"Bearer {secret}"},
            json={"email": _email(username), "password": password, "email_confirm": True,
                  "user_metadata": {"username": username}},
        )
    except requests.RequestException:
        raise AuthError("Could not reach the account server. Try again in a moment.") from None
    if r.status_code == 422 or "already" in r.text.lower():
        raise AuthError("That username is taken. Try another one.")
    if not r.ok:
        raise AuthError("Sign-up failed. Try again in a moment.")
    return log_in(username, password)


def log_in(username: str, password: str) -> Session:
    username = clean_username(username)
    url, anon, _ = _config()
    try:
        r = requests.post(f"{url}/auth/v1/token", params={"grant_type": "password"}, timeout=TIMEOUT,
                          headers={"apikey": anon}, json={"email": _email(username), "password": password})
    except requests.RequestException:
        raise AuthError("Could not reach the account server. Try again in a moment.") from None
    if r.status_code in (400, 401):
        raise AuthError("Wrong username or password.")
    if not r.ok:
        raise AuthError("Log-in failed. Try again in a moment.")
    return _session_from(r.json())


def refresh(session: Session) -> Session:
    """Log-ins last an hour; swap the refresh token for a new one shortly before."""
    if time.time() < session.expires_at - 60:
        return session
    url, anon, _ = _config()
    r = requests.post(f"{url}/auth/v1/token", params={"grant_type": "refresh_token"}, timeout=TIMEOUT,
                      headers={"apikey": anon}, json={"refresh_token": session.refresh_token})
    if not r.ok:
        raise AuthError("Your log-in expired. Please log in again.")
    return _session_from(r.json())


def log_out(session: Session) -> None:
    url, anon, _ = _config()
    try:
        requests.post(f"{url}/auth/v1/logout", timeout=TIMEOUT,
                      headers={"apikey": anon, "Authorization": f"Bearer {session.access_token}"})
    except requests.RequestException:
        pass  # logging out locally is enough


def _rpc(session: Session, name: str, args: dict | None = None):
    """Call a database function as the logged-in user (their own token, so the
    database knows exactly who is asking)."""
    url, anon, _ = _config()
    try:
        r = requests.post(f"{url}/rest/v1/rpc/{name}", timeout=TIMEOUT, json=args or {},
                          headers={"apikey": anon, "Authorization": f"Bearer {session.access_token}"})
    except requests.RequestException:
        raise AuthError("Could not reach the account server. Try again in a moment.") from None
    if r.status_code == 404:
        raise AuthError("The database is not set up yet (run the scripts in supabase/).")
    if "admins only" in r.text:
        raise AuthError("Admins only.")
    if "no such user" in r.text:
        raise AuthError("There is no user with that name.")
    if not r.ok:
        raise AuthError("Could not check your account. Please log in again.")
    return r.json() if r.content else None


def use_prediction(session: Session) -> dict:
    """Count one prediction. Returns {allowed, used, limit, premium}. The check
    happens inside the database, so the limit cannot be skipped."""
    return _rpc(session, "use_prediction")


def my_status(session: Session) -> dict:
    """{username, premium, admin, used, limit} without using a prediction."""
    return _rpc(session, "my_status")
