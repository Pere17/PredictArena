"""Admin dashboard. Only shown in the menu to admins, checked again here, and
every action is checked a third time inside the database (supabase/admin.sql)."""

import pandas as pd
import streamlit as st

from src.accounts import admin
from src.accounts.auth import AuthError
from src.app.auth_ui import current_session, status
from src.app.common import football_backtest, footer, golf_backtests, nba_backtest, tennis_backtest
from src.models import predict_golf, predict_nba, predict_tennis
from src.models.predict_football import available_leagues

st.title("Admin dashboard")

session, s = current_session(), status()
if session is None or not (s or {}).get("admin"):
    st.error("Admins only.", icon=":material/block:")
    st.stop()

try:
    users = admin.list_users(session)
    pays = admin.payments(session)
    log = admin.actions(session)
except AuthError as err:
    st.error(str(err))
    st.stop()

# ---------------- Stats ----------------
n = admin.stats(users, pays)
c1, c2, c3, c4 = st.columns(4)
c1.metric("Users", n["users"])
c2.metric("Premium", n["premium"])
c3.metric("Predictions today", n["predictions_today"])
c4.metric("Predictions in total", n["predictions_total"])
c1, c2, c3, c4 = st.columns(4)
c1.metric("Admins", n["admins"])
c2.metric("Payments OK", n["payments_ok"])
c3.metric("Payments pending", n["payments_pending"])
c4.metric("Payments failed", n["payments_failed"])
st.caption("All payments are Paystack TEST MODE: no real money.")

st.subheader("Model accuracy")
rows = []
for key, name in available_leagues().items():
    bt = football_backtest(key)
    latest = bt[bt["season"] == bt["season"].max()]
    rows.append({"Sport": "Football", "League": name, "Matches (since 2021/22)": len(bt),
                 "Accuracy (since 2021/22)": bt["correct"].mean(),
                 "Accuracy (this season)": latest["correct"].mean()})
for key, name in predict_tennis.available_tours().items():
    bt = tennis_backtest(key)
    latest = bt[bt["year"] == bt["year"].max()]
    rows.append({"Sport": "Tennis", "League": name, "Matches (since 2021/22)": len(bt),
                 "Accuracy (since 2021/22)": bt["correct"].mean(), "Accuracy (this season)": latest["correct"].mean()})
if predict_nba.is_available():
    bt = nba_backtest()
    latest = bt[bt["season"] == bt["season"].max()]
    rows.append({"Sport": "Basketball", "League": "NBA", "Matches (since 2021/22)": len(bt),
                 "Accuracy (since 2021/22)": bt["correct"].mean(), "Accuracy (this season)": latest["correct"].mean()})
if predict_golf.is_available():
    bt = golf_backtests()[0]
    latest = bt[bt["season"] == bt["season"].max()]
    rows.append({"Sport": "Golf", "League": "PGA Tour (who finishes higher, data to June 2022)",
                 "Matches (since 2021/22)": len(bt), "Accuracy (since 2021/22)": bt["correct"].mean(),
                 "Accuracy (this season)": latest["correct"].mean()})
PCT = st.column_config.NumberColumn(format="percent")
st.dataframe(pd.DataFrame(rows), hide_index=True, width="stretch",
             column_config={"Accuracy (since 2021/22)": PCT, "Accuracy (this season)": PCT})
st.caption("Right result picked (home / draw / away), each season predicted by a model that had not seen it. "
           "Tennis: since 2021. Golf: since 2019, random pairs of players.")

# ---------------- Users ----------------
st.subheader("Users")
st.caption("Only what PredictArena stores: username, plan and counters. Passwords are not in this table at all.")
st.dataframe(pd.DataFrame(users).rename(columns={
    "username": "Username", "is_premium": "Premium", "is_admin": "Admin",
    "predictions_today": "Today", "predictions_total": "Total", "created_at": "Joined"}),
    hide_index=True, width="stretch")

st.markdown("**Change a user**")
names = [u["username"] for u in users]
target = st.selectbox("User", names, key="admin_target")
info = next((u for u in users if u["username"] == target), None)
if info:
    st.caption(f"{'Premium' if info['is_premium'] else 'Free plan'} · "
               f"{info['predictions_today']} predictions today · {info['predictions_total']} in total")
    b1, b2, b3 = st.columns(3)
    action = None
    if b1.button("Make premium", disabled=info["is_premium"], icon=":material/workspace_premium:"):
        action = lambda: admin.set_premium(session, target, True)  # noqa: E731
    if b2.button("Remove premium", disabled=not info["is_premium"], icon=":material/remove_circle:"):
        action = lambda: admin.set_premium(session, target, False)  # noqa: E731
    if b3.button("Reset today's counter", disabled=info["predictions_today"] == 0, icon=":material/restart_alt:"):
        action = lambda: admin.reset_counter(session, target)  # noqa: E731
    if action:
        try:
            action()
            st.session_state.pop("status", None)  # in case admins changed themselves
            st.toast(f"Done: {target} updated (saved in the admin log).")
            st.rerun()
        except AuthError as err:
            st.error(str(err))

# ---------------- Logs ----------------
st.subheader("Payments")
if pays:
    p = pd.DataFrame(pays)
    p["amount"] = p["amount_kobo"] / 100
    st.dataframe(p[["created_at", "username", "amount", "currency", "status", "verified_at", "reference"]].rename(
        columns={"created_at": "Started", "username": "User", "amount": "Amount", "currency": "Currency",
                 "status": "Status", "verified_at": "Verified", "reference": "Reference"}),
        hide_index=True, width="stretch",
        column_config={"Amount": st.column_config.NumberColumn(format="%.2f")})
else:
    st.caption("No payments yet.")

st.subheader("Admin log")
st.caption("Every manual change, written by the database itself.")
if log:
    st.dataframe(pd.DataFrame(log).rename(columns={
        "created_at": "When", "admin_username": "Admin", "action": "Action", "target_username": "User"}),
        hide_index=True, width="stretch")
else:
    st.caption("No admin actions yet.")
footer()
