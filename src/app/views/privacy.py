import streamlit as st

from src.app.common import APP_NAME, footer
from src.app.ui import page_header

page_header("Privacy", "We keep as little about you as possible.", kicker="Account")
st.markdown(
    f"""
{APP_NAME} is designed to keep you anonymous.

**What we store about your account**
- Your username
- Your password, **scrambled** so that nobody, not even us, can read it
- How many predictions you used today, and in total
- Whether you have a premium account
- If you upgrade: a payment record (a random reference, the amount, the status and the time)
- If an admin changes your plan or counter: a log line with the admin's username, the action and the time
- When the account was created and last logged in

**What we never ask for or store**
- Real names, email addresses, phone numbers or home addresses
- Card or bank details. Payments are handled by Paystack (test mode only)
- Your IP address

**No tracking:** no analytics and no advertising trackers.

**Forgot your password?** Because we don't have your email, we can't send a reset link.
Ask the site owner: they can set a new password for you in the account database.
"""
)
footer()
