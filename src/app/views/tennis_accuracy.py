import altair as alt
import numpy as np
import pandas as pd
import streamlit as st

from src.app.common import disclaimer, footer, tennis_backtest, tour_picker

st.title("Tennis: past predictions vs results")
st.caption("Every prediction here was made by a model trained only on **earlier** years, "
           "so it never saw these results.")
disclaimer()

tour = tour_picker("tennis_acc_tour")
if tour is None:
    st.stop()
preds = tennis_backtest(tour)
SERIES = {"PredictArena model": "#2a78d6", "Higher-ranked player wins": "#eb6834"}
PCT = st.column_config.NumberColumn(format="percent")

c1, c2, c3 = st.columns(3)
c1.metric("Matches predicted", f"{len(preds):,}")
c2.metric("Winner picked right", f"{preds['correct'].mean():.1%}")
c3.metric("Higher-ranked player won", f"{preds['rank_correct'].mean():.1%}")


def per(group: str) -> pd.DataFrame:
    t = preds.groupby(group).agg(matches=("correct", "size"), model=("correct", "mean"),
                                 ranking=("rank_correct", "mean"))
    return t


st.subheader("Accuracy per year")
years = per("year")
long = pd.DataFrame({"year": np.repeat(years.index.astype(str), 2),
                     "who": list(SERIES) * len(years),
                     "accuracy": years[["model", "ranking"]].to_numpy().ravel()})
st.altair_chart(alt.Chart(long).mark_bar(cornerRadiusEnd=4, stroke="white", strokeWidth=2).encode(
    x=alt.X("year:N", title=None), xOffset="who:N",
    y=alt.Y("accuracy:Q", title="Winner picked right", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 0.8])),
    color=alt.Color("who:N", scale=alt.Scale(domain=list(SERIES), range=list(SERIES.values())),
                    legend=alt.Legend(orient="bottom", title=None)),
    tooltip=[alt.Tooltip("year:N", title="Year"), alt.Tooltip("who:N", title="Who"),
             alt.Tooltip("accuracy:Q", title="Accuracy", format=".1%")],
).properties(height=280), width="stretch")
st.caption(f"{years.index.max()} is still being played, so it has fewer matches. Our data has no bookmaker "
           "odds for tennis, so the comparison is with always picking the higher-ranked player.")

st.subheader("Per surface")
st.dataframe(per("surface").rename(columns={"matches": "Matches", "model": "Model", "ranking": "Higher-ranked wins"}),
             width="stretch", column_config={"Model": PCT, "Higher-ranked wins": PCT})

st.subheader("Are the probabilities honest?")
st.caption("If we say 70%, the player should win about 70% of the time. Points close to the dashed line "
           "mean honest probabilities.")
p = np.concatenate([preds["p_p1"], 1 - preds["p_p1"]])
won = np.concatenate([preds["p1_won"], 1 - preds["p1_won"]])
calib = pd.DataFrame({"b": np.minimum((p * 10).astype(int), 9), "p": p, "w": won}).groupby("b").agg(
    predicted=("p", "mean"), actual=("w", "mean"), count=("w", "size")).reset_index()
diag = alt.Chart(pd.DataFrame({"x": [0, 1], "y": [0, 1]})).mark_line(
    strokeDash=[4, 4], color="#898781", strokeWidth=1).encode(x="x:Q", y="y:Q")
line = alt.Chart(calib).mark_line(strokeWidth=2, color="#2a78d6",
                                  point=alt.OverlayMarkDef(size=70, filled=True)).encode(
    x=alt.X("predicted:Q", title="We predicted", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
    y=alt.Y("actual:Q", title="It actually happened", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
    tooltip=[alt.Tooltip("predicted:Q", title="Predicted", format=".0%"),
             alt.Tooltip("actual:Q", title="Happened", format=".0%"), alt.Tooltip("count:Q", title="Predictions")])
st.altair_chart((diag + line).properties(height=340), width="stretch")

st.subheader("Every prediction")
names = sorted(set(preds["p1"]) | set(preds["p2"]))
who = st.selectbox("Filter by player", ["All players"] + names)
shown = preds if who == "All players" else preds[(preds["p1"] == who) | (preds["p2"] == who)]
shown = shown.tail(2000)
st.dataframe(pd.DataFrame({
    "Date": shown["date"].dt.strftime("%d %b %Y"),
    "Tournament": shown["tourney"] + " (" + shown["round"] + ")",
    "Match": shown["p1"] + " vs " + shown["p2"],
    "Player 1 chance": shown["p_p1"],
    "Winner": np.where(shown["p1_won"] == 1, shown["p1"], shown["p2"]),
    "Right?": shown["correct"].map({True: "✓", False: "✗"}),
}).iloc[::-1], hide_index=True, width="stretch", column_config={"Player 1 chance": PCT})
st.caption("Shows the latest 2,000 matches for the filter.")
footer()
