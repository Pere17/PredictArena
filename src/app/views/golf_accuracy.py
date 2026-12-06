import altair as alt
import numpy as np
import pandas as pd
import streamlit as st

from src.app.common import disclaimer, footer, golf_backtests
from src.models import predict_golf as pg

st.title("Golf: past predictions vs results")
st.caption("Every prediction here was made by a model trained only on **earlier** seasons, "
           "so it never saw these results.")
disclaimer()
if not pg.is_available():
    st.error("No golf model yet. Run: python -m src.models.train_golf")
    st.stop()

pairs, top10 = golf_backtests()
PCT = st.column_config.NumberColumn(format="percent")

c1, c2, c3 = st.columns(3)
c1.metric("Player pairs predicted", f"{len(pairs):,}")
c2.metric("Higher finisher picked right", f"{pairs['correct'].mean():.1%}", help="Coin flip: 50%")
c3.metric("Tournaments", f"{top10['tournament'].nunique() if 'tournament' in top10 else 0}")

st.subheader("Who finishes higher: accuracy per season")
per = pairs.groupby("season").agg(pairs=("correct", "size"), accuracy=("correct", "mean")).reset_index()
per["season"] = per["season"].astype(str)
base = alt.Chart(pd.DataFrame({"y": [0.5]})).mark_rule(strokeDash=[4, 4], color="#898781").encode(y="y:Q")
bars = alt.Chart(per).mark_bar(cornerRadiusEnd=4, color="#2a78d6", size=40).encode(
    x=alt.X("season:N", title=None),
    y=alt.Y("accuracy:Q", title="Higher finisher picked right", axis=alt.Axis(format="%"),
            scale=alt.Scale(domain=[0, 0.8])),
    tooltip=[alt.Tooltip("season:N", title="Season"), alt.Tooltip("accuracy:Q", title="Accuracy", format=".1%"),
             alt.Tooltip("pairs:Q", title="Pairs")])
st.altair_chart((bars + base).properties(height=260), width="stretch")
st.caption(f"Dashed line: coin flip (50%). {per['season'].iloc[-1]} only runs to June 2022.")

st.subheader("Top-10 chances: are they honest?")
st.caption("We group players by the top-10 chance we gave them and check how often they really finished top 10. "
           "Points close to the dashed line mean honest probabilities.")
edges = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.45, 1]
top10["bucket"] = pd.cut(top10["p_top10"], edges, include_lowest=True)
cal = top10.groupby("bucket", observed=True).agg(predicted=("p_top10", "mean"), actual=("top10", "mean"),
                                                 players=("top10", "size")).reset_index(drop=True)
cal = cal[cal["players"] >= 20]
diag = alt.Chart(pd.DataFrame({"x": [0, 0.6], "y": [0, 0.6]})).mark_line(
    strokeDash=[4, 4], color="#898781", strokeWidth=1).encode(x="x:Q", y="y:Q")
line = alt.Chart(cal).mark_line(strokeWidth=2, color="#2a78d6", point=alt.OverlayMarkDef(size=70, filled=True)).encode(
    x=alt.X("predicted:Q", title="Top-10 chance we gave", axis=alt.Axis(format="%")),
    y=alt.Y("actual:Q", title="Really finished top 10", axis=alt.Axis(format="%")),
    tooltip=[alt.Tooltip("predicted:Q", title="Predicted", format=".0%"),
             alt.Tooltip("actual:Q", title="Happened", format=".0%"), alt.Tooltip("players:Q", title="Players")])
st.altair_chart((diag + line).properties(height=320), width="stretch")

st.subheader("Every head-to-head prediction")
names = sorted(set(pairs["a"]) | set(pairs["b"]))
who = st.selectbox("Filter by player", ["All players"] + names)
shown = pairs if who == "All players" else pairs[(pairs["a"] == who) | (pairs["b"] == who)]
shown = shown.tail(2000)
st.dataframe(pd.DataFrame({
    "Date": shown["date"].dt.strftime("%d %b %Y"), "Tournament": shown["tournament"],
    "Pair": shown["a"] + " vs " + shown["b"], "Player 1 chance": shown["p_a"],
    "Finishes": shown["a_finish"] + " / " + shown["b_finish"],
    "Right?": np.where(shown["correct"], "✓", "✗"),
}).iloc[::-1], hide_index=True, width="stretch", column_config={"Player 1 chance": PCT})
st.caption("Pairs are random players from the same tournament. Shows the latest 2,000 for the filter.")
footer()
