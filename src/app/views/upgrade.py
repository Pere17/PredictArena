import streamlit as st

from src.accounts import payments
from src.app.auth_ui import current_session, link_to_account, status
from src.app.common import footer
from src.app.ui import page_header

page_header("Go Pro", "Unlimited predictions in every sport.", kicker="Account")
st.warning("**Test mode: no real money.** This is a demonstration payment. "
           "Use the test card shown below, never a real card.", icon=":material/science:")


def show_result(result: str) -> None:
    if result == "success":
        st.session_state.pop("status", None)  # reload plan from the database
        st.success("Payment confirmed. Your account is now **Pro**: unlimited predictions.",
                   icon=":material/workspace_premium:")
        st.balloons()
    elif result == "failed":
        st.error("The payment failed, so nothing changed. You can try again.")
    else:
        st.info("The payment hasn't been confirmed yet. If you finished paying, wait a few "
                "seconds and press **I've paid: check now**.")


# ---------------- Coming back from Paystack ----------------
# Paystack sends the visitor back to /upgrade?reference=... (often in a new tab,
# where they may not be logged in). Verifying is safe without a login: we ask
# Paystack directly, and the reference is a long random code.
reference = st.query_params.get("reference")
if reference and st.session_state.get("verified_ref") != reference:
    try:
        result = payments.verify(reference)
        st.session_state["verified_ref"] = reference
        show_result(result)
    except payments.PaymentError as err:
        st.error(str(err))
    if current_session() is None:
        st.caption("Log in again in this tab to keep using PredictArena.")
        link_to_account()

# ---------------- Upgrade ----------------
session = current_session()
s = status()
if session is None or s is None:
    if not reference:
        st.info("Log in first, then come back here to upgrade.")
        link_to_account()
    footer()
    st.stop()

if s["premium"]:
    st.success("You're on a paid plan: unlimited predictions. Enjoy!",
               icon=":material/workspace_premium:")
    footer()
    st.stop()

c1, c2 = st.columns(2)
with c1, st.container(border=True):
    st.markdown("**Free**")
    st.markdown(f"{s['limit']} predictions per day  \nAll sports")
with c2, st.container(border=True):
    st.markdown(f"**Pro: {payments.price_text()} a month** (test money)")
    st.markdown("Unlimited predictions  \nAll sports")

if st.button(f"Upgrade for {payments.price_text()} (test)", type="primary"):
    try:
        ref, url = payments.start_checkout(session)
        st.session_state["pending_ref"] = ref
        st.session_state["checkout_url"] = url
    except (payments.PaymentError, Exception) as err:
        st.error(f"Could not start the payment: {err}")

if st.session_state.get("checkout_url"):
    st.link_button("Continue to secure payment (test mode)", st.session_state["checkout_url"],
                   type="primary", icon=":material/open_in_new:")
    with st.expander("Test card to use", expanded=True):
        st.markdown(
            "- Card number: **4084 0840 8408 4081**\n"
            "- Expiry: any future date, e.g. **12/30**\n"
            "- CVV: **408**\n"
            "- If asked: PIN **0000**, OTP **123456**"
        )
        st.caption("These are public test details. They only work in test mode.")
    if st.button("I've paid: check now"):
        try:
            show_result(payments.verify(st.session_state["pending_ref"]))
        except payments.PaymentError as err:
            st.error(str(err))

st.caption("Payments are handled by Paystack. We never see or store your card details.")
footer()
