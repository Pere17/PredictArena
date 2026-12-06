"""Create the demo accounts for showing the project (teachers, classmates).

    python -m src.accounts.seed_demo                      # demo_free, demo_premium, demo_admin
    python -m src.accounts.seed_demo --make-admin NAME    # also make an existing user an admin

Passwords are random and saved in .env (DEMO_FREE_PASSWORD, ...), never printed
or put in the code. Running it again is safe: existing demo accounts are kept.

This is a setup tool that uses the server's secret key, so its changes do not
go through the admin functions (and are not in the admin log).
"""

from __future__ import annotations

import argparse
import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

from src.accounts import auth, server_db

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
DEMO = {  # username: (is_premium, is_admin)
    "demo_free": (False, False),
    "demo_premium": (True, False),
    "demo_admin": (True, True),
}


def env_key(username: str) -> str:
    return f"{username.upper()}_PASSWORD"


def save_password(key: str, password: str) -> None:
    text = ENV_FILE.read_text(encoding="utf-8") if ENV_FILE.exists() else ""
    if text and not text.endswith("\n"):
        text += "\n"
    ENV_FILE.write_text(text + f"{key}={password}\n", encoding="utf-8")
    os.environ[key] = password


def ensure_account(username: str) -> None:
    key = env_key(username)
    if os.getenv(key):
        try:
            auth.log_in(username, os.environ[key])
            print(f"{username}: already exists")
            return
        except auth.AuthError:
            raise SystemExit(f"{username} exists but the password in .env does not work. "
                             f"Delete the user in Supabase (Authentication -> Users) and run again.")
    password = secrets.token_urlsafe(12)
    auth.sign_up(username, password)  # raises "username is taken" if it exists without a saved password
    save_password(key, password)
    print(f"{username}: created (password saved in .env as {key})")


def set_flags(username: str, premium: bool | None = None, is_admin: bool | None = None) -> None:
    changes = {k: v for k, v in {"is_premium": premium, "is_admin": is_admin}.items() if v is not None}
    if not server_db.update("profiles", changes, username=f"eq.{username}"):
        raise SystemExit(f"No user called {username}.")


def main() -> None:
    load_dotenv(ENV_FILE)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--make-admin", metavar="USERNAME", help="give an existing user admin rights")
    args = parser.parse_args()

    for username, (premium, is_admin) in DEMO.items():
        ensure_account(username)
        set_flags(username, premium, is_admin)
    if args.make_admin:
        name = auth.clean_username(args.make_admin)
        set_flags(name, is_admin=True)
        print(f"{name}: is now an admin")
    print("Done. Log in on the Account page with the passwords from .env.")


if __name__ == "__main__":
    main()
