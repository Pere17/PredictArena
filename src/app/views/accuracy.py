import altair as alt
import numpy as np
import pandas as pd
import streamlit as st
from sklearn.metrics import log_loss

from src.app.common import SERIES, disclaimer, football_backtest, footer, league_picker, saved_fixtures
from src.models.predict_football import available_leagues

st.title("Past predictions vs results")
st.caption("Every prediction here was made by a model trained only on **earlier** seasons, "
           "so it never saw these results. This is how we would have done for real.")
disclaimer()

P_COLS, B_COLS = ["p_home", "p_draw", "p_away"], ["book_home", "book_draw", "book_away"]
LABEL = {"H": 0, "D": 1, "A": 2}


def summarise(df: pd.DataFrame) -> dict:
    y = df["result"].map(LABEL).to_numpy()
    has_book = df[B_COLS].notna().all(axis=1).to_numpy()
    book = df.loc[has_book, B_COLS].to_numpy()
    return {
        "Matches": len(df),
        "Model accuracy": df["correct"].mean(),
        "Bookmaker accuracy": (book.argmax(axis=1) == y[has_book]).mean(),
        "Model log loss": log_loss(y, df[P_COLS].to_numpy(), labels=[0, 1, 2]),
        "Bookmaker log loss": log_loss(y[has_book], book, labels=[0, 1, 2]),
        "O/U model accuracy": df["ou_correct"].mean(),
        "O/U bookmaker accuracy": ((df["book_over"] >= 0.5) == (df["over25"] == 1))[df["book_over"].notna()].mean(),
    }


PCT = st.column_config.NumberColumn(format="percent")
LL = st.column_config.NumberColumn(format="%.3f")


# ---------------- All leagues ----------------
st.subheader("Accuracy per league")
st.caption("All seasons from 2021/22 to today, each predicted by a model that had not seen it.")
leagues = available_leagues()
per_league = pd.DataFrame({name: summarise(football_backtest(key)) for key, name in leagues.items()}).T
per_league["Matches"] = per_league["Matches"].astype(int)
league_long = pd.DataFrame({
    "league": np.repeat(per_league.index, 2),
    "who": ["PredictArena model", "Bookmakers"] * len(per_league),
    "accuracy": per_league[["Model accuracy", "Bookmaker accuracy"]].to_numpy().ravel(),
})
st.altair_chart(alt.Chart(league_long).mark_bar(cornerRadiusEnd=4, stroke="white", strokeWidth=2).encode(
    y=alt.Y("league:N", title=None, sort=list(per_league.index)),
    yOffset="who:N",
    x=alt.X("accuracy:Q", title="Right result picked (home / draw / away)", axis=alt.Axis(format="%"),
            scale=alt.Scale(domain=[0, 0.7])),
    color=alt.Color("who:N", scale=alt.Scale(domain=list(SERIES), range=list(SERIES.values())),
                    legend=alt.Legend(orient="bottom", title=None)),
    tooltip=[alt.Tooltip("league:N", title="League"), alt.Tooltip("who:N", title="Who"),
             alt.Tooltip("accuracy:Q", title="Accuracy", format=".1%")],
).properties(height=40 * len(per_league)), width="stretch")
st.dataframe(per_league, width="stretch", column_config={
    "Model accuracy": PCT, "Bookmaker accuracy": PCT, "Model log loss": LL, "Bookmaker log loss": LL,
    "O/U model accuracy": PCT, "O/U bookmaker accuracy": PCT,
})
st.caption("O/U = over/under 2.5 goals. The bookmakers are slightly better almost everywhere: "
           "they also know about injuries, team news and transfers, which our model does not.")

st.divider()
league = league_picker("accuracy_league")
if league is None:
    st.stop()
preds = football_backtest(league)

# ---------------- Live predictions ----------------
st.subheader("Live predictions")
st.caption("Predictions published on PredictArena before kick-off, compared with the final score.")
fixtures = saved_fixtures(league)
live = (fixtures[fixtures["result"].notna() & fixtures["p_home"].notna()]
        if not fixtures.empty else fixtures)
if live.empty:
    st.info("No finished matches with a published prediction yet. Check back after this weekend's games.",
            icon=":material/schedule:")
else:
    probs = live[["p_home", "p_draw", "p_away"]].to_numpy()
    picked = np.array(["H", "D", "A"])[probs.argmax(axis=1)]
    right = picked == live["result"].to_numpy()
    total_goals = live["home_goals"] + live["away_goals"]
    ou_right = ((live["p_over"] >= 0.5) == (total_goals > 2.5)).where(live["p_over"].notna())
    m1, m2 = st.columns(2)
    m1.metric("Right result picked", f"{right.mean():.0%}", help=f"{right.sum()} of {len(live)} matches")
    if ou_right.notna().any():
        m2.metric("Over/under called right", f"{ou_right.mean():.0%}")
    st.dataframe(pd.DataFrame({
        "Kick-off (UTC)": live["kickoff_utc"].dt.strftime("%d %b %Y %H:%M"),
        "Match": live["home_team"] + " vs " + live["away_team"],
        "Score": live["home_goals"].astype(int).astype(str) + "-" + live["away_goals"].astype(int).astype(str),
        "Home": live["p_home"], "Draw": live["p_draw"], "Away": live["p_away"],
        "Right?": np.where(right, "✓", "✗"),
        "Over 2.5": live["p_over"],
        "O/U right?": ou_right.map({True: "✓", False: "✗"}).fillna(""),
    }).iloc[::-1], hide_index=True, width="stretch",
        column_config={c: PCT for c in ["Home", "Draw", "Away", "Over 2.5"]})

st.subheader("Backtest: earlier seasons")

seasons = sorted(preds["season"].unique())
choice = st.selectbox("Season", ["All seasons"] + seasons[::-1])
view = preds if choice == "All seasons" else preds[preds["season"] == choice]
s = summarise(view)

c1, c2, c3, c4 = st.columns(4)
c1.metric("Matches predicted", f"{s['Matches']:,}")
c2.metric("Right result picked", f"{s['Model accuracy']:.1%}",
          f"{(s['Model accuracy'] - s['Bookmaker accuracy']) * 100:+.1f} pts vs bookmakers")
c3.metric("Log loss (lower = better)", f"{s['Model log loss']:.3f}",
          f"{s['Model log loss'] - s['Bookmaker log loss']:+.3f} vs bookmakers", delta_color="inverse")
c4.metric("Over/under right", f"{s['O/U model accuracy']:.1%}",
          f"{(s['O/U model accuracy'] - s['O/U bookmaker accuracy']) * 100:+.1f} pts vs bookmakers")

# ---------------- Per season ----------------
st.markdown("**Accuracy per season**")
per_season = pd.DataFrame({season: summarise(g) for season, g in preds.groupby("season")}).T
long = pd.DataFrame({
    "season": np.repeat(per_season.index, 2),
    "who": ["PredictArena model", "Bookmakers"] * len(per_season),
    "accuracy": per_season[["Model accuracy", "Bookmaker accuracy"]].to_numpy().ravel(),
    "matches": np.repeat(per_season["Matches"].to_numpy(), 2),
})
chart = alt.Chart(long).mark_bar(cornerRadiusEnd=4, stroke="white", strokeWidth=2).encode(
    x=alt.X("season:N", title=None),
    xOffset="who:N",
    y=alt.Y("accuracy:Q", title="Right result picked", axis=alt.Axis(format="%"),
            scale=alt.Scale(domain=[0, 0.7])),
    color=alt.Color("who:N", scale=alt.Scale(domain=list(SERIES), range=list(SERIES.values())),
                    legend=alt.Legend(orient="bottom", title=None)),
    tooltip=[alt.Tooltip("season:N", title="Season"), alt.Tooltip("who:N", title="Who"),
             alt.Tooltip("accuracy:Q", title="Accuracy", format=".1%"),
             alt.Tooltip("matches:Q", title="Matches")],
).properties(height=280)
st.altair_chart(chart, width="stretch")
st.caption(f"{seasons[-1]} is still being played, so it has fewer matches.")

table = per_season.copy()
table["Matches"] = table["Matches"].astype(int)
st.dataframe(table, width="stretch", column_config={
    "Model accuracy": PCT, "Bookmaker accuracy": PCT, "Model log loss": LL, "Bookmaker log loss": LL,
    "O/U model accuracy": PCT, "O/U bookmaker accuracy": PCT,
})

# ---------------- Calibration ----------------
st.subheader("Are the probabilities honest?")
st.caption("If we say 30%, it should happen about 30% of the time. Points close to the dashed "
           "line mean honest probabilities. Hover a point for details.")


def calibration(df: pd.DataFrame, cols: list[str], who: str) -> pd.DataFrame:
    df = df.dropna(subset=cols)
    p = df[cols].to_numpy().ravel()
    happened = np.eye(3)[df["result"].map(LABEL).to_numpy()].ravel()
    bucket = np.minimum((p * 10).astype(int), 9)
    t = pd.DataFrame({"b": bucket, "p": p, "h": happened}).groupby("b").agg(
        predicted=("p", "mean"), actual=("h", "mean"), count=("h", "size")).reset_index()
    t["who"] = who
    return t[t["count"] >= 20]


calib = pd.concat([calibration(view, P_COLS, "PredictArena model"),
                   calibration(view, B_COLS, "Bookmakers")])
diag = alt.Chart(pd.DataFrame({"x": [0, 1], "y": [0, 1]})).mark_line(
    strokeDash=[4, 4], color="#898781", strokeWidth=1).encode(x="x:Q", y="y:Q")
lines = alt.Chart(calib).mark_line(strokeWidth=2, point=alt.OverlayMarkDef(size=70, filled=True)).encode(
    x=alt.X("predicted:Q", title="We predicted", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
    y=alt.Y("actual:Q", title="It actually happened", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
    color=alt.Color("who:N", scale=alt.Scale(domain=list(SERIES), range=list(SERIES.values())),
                    legend=alt.Legend(orient="bottom", title=None)),
    tooltip=[alt.Tooltip("who:N", title="Who"), alt.Tooltip("predicted:Q", title="Predicted", format=".0%"),
             alt.Tooltip("actual:Q", title="Happened", format=".0%"), alt.Tooltip("count:Q", title="Predictions")],
)
st.altair_chart((diag + lines).properties(height=360), width="stretch")

# ---------------- Match list ----------------
st.subheader("Every prediction")
teams = sorted(set(view["home_team"]) | set(view["away_team"]))
team = st.selectbox("Filter by team", ["All teams"] + teams)
shown = view if team == "All teams" else view[(view["home_team"] == team) | (view["away_team"] == team)]
NAMES = {"H": "Home win", "D": "Draw", "A": "Away win"}
st.dataframe(
    pd.DataFrame({
        "Date": shown["date"].dt.strftime("%d %b %Y"),
        "Match": shown["home_team"] + " vs " + shown["away_team"],
        "Score": shown["home_goals"].astype(str) + "-" + shown["away_goals"].astype(str),
        "Home": shown["p_home"], "Draw": shown["p_draw"], "Away": shown["p_away"],
        "We picked": shown["predicted"].map(NAMES),
        "Right?": shown["correct"].map({True: "✓", False: "✗"}),
        "Over 2.5": shown["p_over"],
        "O/U right?": shown["ou_correct"].map({True: "✓", False: "✗"}),
    }).iloc[::-1],
    hide_index=True, width="stretch",
    column_config={c: PCT for c in ["Home", "Draw", "Away", "Over 2.5"]},
)
footer()
