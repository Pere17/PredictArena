import altair as alt
import numpy as np
import pandas as pd
import streamlit as st

from src.app.common import disclaimer, footer, nba_backtest
from src.models import predict_nba as pn

st.title("NBA: past predictions vs results")
st.caption("Every prediction here was made by a model trained only on **earlier** seasons, "
           "so it never saw these results.")
disclaimer()
if not pn.is_available():
    st.error("No NBA model yet. Run: python -m src.models.train_nba")
    st.stop()

preds = nba_backtest()
preds["home_pick"] = preds["home_win"] == 1
SERIES = {"PredictArena model": "#2a78d6", "Home team always wins": "#eb6834"}

c1, c2, c3 = st.columns(3)
c1.metric("Games predicted", f"{len(preds):,}")
c2.metric("Winner picked right", f"{preds['correct'].mean():.1%}")
c3.metric("Home team won", f"{preds['home_pick'].mean():.1%}")

st.subheader("Accuracy per season")
per = preds.groupby("season_label").agg(games=("correct", "size"), model=("correct", "mean"),
                                         home=("home_pick", "mean"))
long = pd.DataFrame({"season": np.repeat(per.index, 2), "who": list(SERIES) * len(per),
                     "accuracy": per[["model", "home"]].to_numpy().ravel()})
st.altair_chart(alt.Chart(long).mark_bar(cornerRadiusEnd=4, stroke="white", strokeWidth=2).encode(
    x=alt.X("season:N", title=None), xOffset="who:N",
    y=alt.Y("accuracy:Q", title="Winner picked right", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 0.8])),
    color=alt.Color("who:N", scale=alt.Scale(domain=list(SERIES), range=list(SERIES.values())),
                    legend=alt.Legend(orient="bottom", title=None)),
    tooltip=[alt.Tooltip("season:N", title="Season"), alt.Tooltip("who:N", title="Who"),
             alt.Tooltip("accuracy:Q", title="Accuracy", format=".1%")],
).properties(height=280), width="stretch")
st.caption(f"{per.index[-1]} is still being played. No bookmaker odds in our NBA data, so the comparison is "
           "with always picking the home team.")

st.subheader("Are the probabilities honest?")
p = np.concatenate([preds["p_home"], 1 - preds["p_home"]])
won = np.concatenate([preds["home_win"], 1 - preds["home_win"]])
calib = pd.DataFrame({"b": np.minimum((p * 10).astype(int), 9), "p": p, "w": won}).groupby("b").agg(
    predicted=("p", "mean"), actual=("w", "mean"), count=("w", "size")).reset_index()
calib = calib[calib["count"] >= 20]
diag = alt.Chart(pd.DataFrame({"x": [0, 1], "y": [0, 1]})).mark_line(
    strokeDash=[4, 4], color="#898781", strokeWidth=1).encode(x="x:Q", y="y:Q")
line = alt.Chart(calib).mark_line(strokeWidth=2, color="#2a78d6",
                                  point=alt.OverlayMarkDef(size=70, filled=True)).encode(
    x=alt.X("predicted:Q", title="We predicted", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
    y=alt.Y("actual:Q", title="It actually happened", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
    tooltip=[alt.Tooltip("predicted:Q", title="Predicted", format=".0%"),
             alt.Tooltip("actual:Q", title="Happened", format=".0%"), alt.Tooltip("count:Q", title="Predictions")])
st.caption("If we say 70%, that team should win about 70% of the time.")
st.altair_chart((diag + line).properties(height=340), width="stretch")

st.subheader("Every prediction")
team = st.selectbox("Filter by team", ["All teams"] + pn.teams(preds))
shown = preds if team == "All teams" else preds[(preds["home_team"] == team) | (preds["away_team"] == team)]
st.dataframe(pd.DataFrame({
    "Date": shown["date"].dt.strftime("%d %b %Y"),
    "Game": shown["away_team"] + " at " + shown["home_team"],
    "Score": shown["away_pts"].astype(str) + "-" + shown["home_pts"].astype(str),
    "Home win chance": shown["p_home"],
    "Right?": shown["correct"].map({True: "✓", False: "✗"}),
}).iloc[::-1].head(2000), hide_index=True, width="stretch",
    column_config={"Home win chance": st.column_config.NumberColumn(format="percent")})
st.caption("Shows the latest 2,000 games for the filter. Score is away-home.")
footer()
