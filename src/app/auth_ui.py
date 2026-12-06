"""Login state and the free-limit check, shared by all pages."""

from __future__ import annotations

import streamlit as st

from src.accounts import auth

UPGRADE_MESSAGE = "You've used your free predictions for today. Upgrade to continue."


def link_to_account() -> None:
    """Link to the Account page (plain text if the page list isn't available, e.g. in tests)."""
    try:
        st.page_link("views/account.py", label="Log in or sign up", icon=":material/login:")
    except Exception:  # StreamlitPageNotFoundError outside the full app
        st.caption("Open the Account page to log in or sign up.")


def current_session() -> auth.Session | None:
    """The logged-in session, refreshed if it is about to expire."""
    session = st.session_state.get("session")
    if session is None:
        return None
    try:
        fresh = auth.refresh(session)
    except auth.AuthError:
        log_out(silent=True)
        return None
    st.session_state["session"] = fresh
    return fresh


def status() -> dict | None:
    """Plan and counter for the logged-in user (cached for this visit)."""
    session = current_session()
    if session is None:
        return None
    if "status" not in st.session_state:
        try:
            st.session_state["status"] = auth.my_status(session)
        except auth.AuthError as err:
            st.error(str(err))
            return None
    return st.session_state["status"]


def logged_in(session: auth.Session) -> None:
    st.session_state["session"] = session
    st.session_state.pop("status", None)
    st.session_state["viewed"] = set()


def log_out(silent: bool = False) -> None:
    session = st.session_state.get("session")
    if session is not None and not silent:
        auth.log_out(session)
    for key in ("session", "status", "viewed", "shown"):
        st.session_state.pop(key, None)


def remaining_text(s: dict) -> str:
    if s["premium"]:
        return "Paid plan: unlimited predictions"
    left = max(0, s["limit"] - s["used"])
    return f"Free plan: {left} of {s['limit']} predictions left today"


def sidebar() -> None:
    with st.sidebar:
        s = status()
        if s is None:
            st.caption("Not logged in")
            link_to_account()
            return
        st.markdown(f"**{s['username']}**")
        st.caption(remaining_text(s))
        if st.button("Log out", icon=":material/logout:"):
            log_out()
            st.rerun()


def account_bar() -> None:
    """Small account button at the top right of every page."""
    with st.container(horizontal=True, horizontal_alignment="right"):
        s = status()
        if s is None:
            try:
                st.page_link("views/account.py", label="Log in / Sign up", icon=":material/login:")
            except Exception:  # outside the full app (tests)
                pass
            return
        with st.popover(s["username"], icon=":material/account_circle:"):
            st.markdown(f"**{s['username']}**")
            st.caption(remaining_text(s))
            if not s["premium"]:
                try:
                    st.page_link("views/upgrade.py", label="Go Pro", icon=":material/workspace_premium:")
                except Exception:
                    pass
            if st.button("Log out", icon=":material/logout:", key="bar_logout"):
                log_out()
                st.rerun()


def allow_prediction(key: str) -> bool:
    """Use one prediction for `key` (a fixture or a pair of teams).

    Looking at the same match again during this visit is free. Returns False and
    shows the right message when not logged in or over the free limit."""
    session = current_session()
    if session is None:
        st.warning("Log in or create a free account to see this prediction. It only takes a username and password.", icon=":material/lock:")
        link_to_account()
        return False

    viewed = st.session_state.setdefault("viewed", set())
    if key in viewed:
        return True
    try:
        result = auth.use_prediction(session)
    except auth.AuthError as err:
        st.error(str(err))
        return False

    st.session_state["status"] = {**(status() or {}), "used": result["used"],
                                  "limit": result["limit"], "premium": result["premium"]}
    if not result["allowed"]:
        st.warning(UPGRADE_MESSAGE, icon=":material/workspace_premium:")
        try:
            st.page_link("views/upgrade.py", label="Go Pro for unlimited predictions",
                         icon=":material/workspace_premium:")
        except Exception:  # outside the full app (tests)
            st.caption("Open the Upgrade page for unlimited predictions.")
        return False
    viewed.add(key)
    return True
