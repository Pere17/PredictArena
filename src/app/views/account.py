import streamlit as st

from src.accounts import auth
from src.app.ui import page_header
from src.app.auth_ui import log_out, logged_in, remaining_text, status
from src.app.common import footer

page_header("My account", "A free account gives you 3 predictions every day.", kicker="Account")

if not auth.is_configured():
    st.info("Accounts are not available right now. Please try again later.", icon=":material/info:")
    st.stop()

s = status()
if s is not None:
    st.success(f"Logged in as **{s['username']}**", icon=":material/check_circle:")
    st.metric("Plan", "Paid" if s["premium"] else "Free")
    st.caption(remaining_text(s) + ". Your free predictions refresh every day at 1 am (Lagos time).")
    if st.button("Log out", type="primary"):
        log_out()
        st.rerun()
    footer()
    st.stop()

st.markdown(
    "All you need is a **username and a password**: no email, no phone number, no real name."
)

login_tab, signup_tab = st.tabs(["Log in", "Create account"])

with login_tab:
    with st.form("login"):
        username = st.text_input("Username", autocomplete="username")
        password = st.text_input("Password", type="password", autocomplete="current-password")
        if st.form_submit_button("Log in", type="primary"):
            try:
                logged_in(auth.log_in(username, password))
                st.rerun()
            except auth.AuthError as err:
                st.error(str(err))

with signup_tab:
    with st.form("signup"):
        new_user = st.text_input("Choose a username", help="3 to 20 characters: letters, numbers and _",
                                 autocomplete="username")
        new_pass = st.text_input("Choose a password", type="password",
                                 help=f"At least {auth.MIN_PASSWORD} characters", autocomplete="new-password")
        again = st.text_input("Repeat the password", type="password", autocomplete="new-password")
        st.caption("Write your password down. There is no email, so a forgotten password cannot be "
                   "reset by email (the site owner can help).")
        if st.form_submit_button("Create account", type="primary"):
            if new_pass != again:
                st.error("The two passwords are different.")
            else:
                try:
                    logged_in(auth.sign_up(new_user, new_pass))
                    st.rerun()
                except auth.AuthError as err:
                    st.error(str(err))

footer()
