"""Our track record: how past predictions turned out, in plain language for everyday visitors.
(The detailed technical analysis lives on the admin-only accuracy pages.)"""

import altair as alt
import numpy as np
import pandas as pd
import streamlit as st

from src.app.common import (football_backtest, footer, golf_backtests, nba_backtest, saved_fixtures,
                            tennis_backtest)
from src.app.ui import page_header, stat
from src.models import predict_golf, predict_nba, predict_tennis
from src.models.predict_football import available_leagues

page_header("Our track record", "How our predictions turned out, right and wrong. Every prediction here used only "
            "what was known before the game.", kicker="Honesty first")
st.info("Probabilities, not guarantees. Even the best predictions are wrong a lot of the time: sport is "
        "unpredictable, and that's what makes it fun.", icon=":material/info:")

TICK = {True: "✓ Right", False: "✗ Wrong"}
PCT = st.column_config.NumberColumn(format="percent")
OURS, THEIRS = "PredictArena", "Comparison"


def headline(right: float, total: int, compare_label: str, compare_value: float, unit: str) -> None:
    c1, c2, c3 = st.columns(3)
    with c1, st.container(border=True):
        stat(f"{right:.0%}", "of our picks were right")
    with c2, st.container(border=True):
        stat(f"{compare_value:.0%}", compare_label)
    with c3, st.container(border=True):
        stat(f"{total:,}", f"{unit} predicted")


def bars(df: pd.DataFrame, group: str, ours: str, theirs: str, theirs_label: str) -> None:
    long = pd.DataFrame({group: np.repeat(df[group].astype(str), 2),
                         "who": [OURS, theirs_label] * len(df),
                         "right": df[[ours, theirs]].to_numpy().ravel()})
    st.altair_chart(alt.Chart(long).mark_bar(cornerRadiusEnd=4).encode(
        y=alt.Y(f"{group}:N", title=None, sort=list(df[group].astype(str))), yOffset="who:N",
        x=alt.X("right:Q", title="Picks that were right", axis=alt.Axis(format="%"), scale=alt.Scale(domain=[0, 1])),
        color=alt.Color("who:N", scale=alt.Scale(domain=[OURS, theirs_label], range=["#0e8a9e", "#c3ccd6"]),
                        legend=alt.Legend(orient="bottom", title=None)),
        tooltip=[alt.Tooltip(f"{group}:N", title=""), alt.Tooltip("who:N", title=""),
                 alt.Tooltip("right:Q", title="Right", format=".0%")],
    ).properties(height=max(160, 46 * len(df))), width="stretch")


football, tennis, basketball, golf = st.tabs(["Football", "Tennis", "Basketball", "Golf"])

# ---------------------------------------------------------------- football
with football:
    leagues = available_leagues()
    rows = []
    for key, name in leagues.items():
        bt = football_backtest(key)
        book = bt[["book_home", "book_draw", "book_away"]].dropna()
        book_right = (book.to_numpy().argmax(axis=1) == bt.loc[book.index, "result"].map(
            {"H": 0, "D": 1, "A": 2}).to_numpy()).mean()
        rows.append({"League": name, "Matches": len(bt), OURS: bt["correct"].mean(), "Bookmakers": book_right})
    per = pd.DataFrame(rows)
    total = int(per["Matches"].sum())
    ours = float((per[OURS] * per["Matches"]).sum() / total)
    books = float((per["Bookmakers"] * per["Matches"]).sum() / total)
    headline(ours, total, "for the bookmakers' favourite", books, "matches")
    st.caption("Picking the winner of a football match is hard: draws happen in about a quarter of games. "
               "Bookmakers, who also know about injuries and team news, get it right a little more often.")
    st.markdown("**Right picks per league** (home win, draw or away win, since the 2021/22 season)")
    bars(per, "League", OURS, "Bookmakers", "Bookmakers")

    st.markdown("**Recent predictions**")
    key = st.selectbox("League", list(leagues), format_func=leagues.get, key="tr_league")
    fx = saved_fixtures(key)
    live = fx[fx["result"].notna() & fx["p_home"].notna()] if not fx.empty else fx
    NAMES = {"H": "Home win", "D": "Draw", "A": "Away win"}
    if not live.empty:
        probs = live[["p_home", "p_draw", "p_away"]].to_numpy()
        picked = np.array(["H", "D", "A"])[probs.argmax(axis=1)]
        st.caption("Published on this site before kick-off:")
        st.dataframe(pd.DataFrame({
            "Date": live["kickoff_utc"].dt.strftime("%d %b %Y"),
            "Match": live["home_team"] + " vs " + live["away_team"],
            "Score": live["home_goals"].astype(int).astype(str) + "-" + live["away_goals"].astype(int).astype(str),
            "Our pick": pd.Series(picked).map(NAMES).to_numpy(),
            "Result": pd.Series(picked == live["result"].to_numpy()).map(TICK).to_numpy(),
        }).iloc[::-1], hide_index=True, width="stretch")
    bt = football_backtest(key).tail(30).iloc[::-1]
    st.caption("Latest league matches:")
    st.dataframe(pd.DataFrame({
        "Date": bt["date"].dt.strftime("%d %b %Y"), "Match": bt["home_team"] + " vs " + bt["away_team"],
        "Score": bt["home_goals"].astype(str) + "-" + bt["away_goals"].astype(str),
        "Our pick": bt["predicted"].map(NAMES), "Result": bt["correct"].map(TICK),
    }), hide_index=True, width="stretch")

# ---------------------------------------------------------------- tennis
with tennis:
    tours = predict_tennis.available_tours()
    if tours:
        bts = {k: tennis_backtest(k) for k in tours}
        allbt = pd.concat(bts.values())
        headline(allbt["correct"].mean(), len(allbt), "when simply picking the higher-ranked player",
                 allbt["rank_correct"].mean(), "matches")
        st.markdown("**Right picks per tour** (since 2021)")
        bars(pd.DataFrame([{"Tour": tours[k], OURS: b["correct"].mean(), "Ranking": b["rank_correct"].mean()}
                           for k, b in bts.items()]), "Tour", OURS, "Ranking", "Higher-ranked player")
        st.caption("Rankings are a good guide, so they're hard to beat. Our predictions also give a percentage "
                   "for each player, which a ranking can't.")
        tour = st.segmented_control("Tour", list(tours), format_func=tours.get, default=list(tours)[0],
                                    key="tr_tour") or list(tours)[0]
        bt = bts[tour].tail(30).iloc[::-1]
        st.markdown("**Recent predictions**")
        st.dataframe(pd.DataFrame({
            "Date": bt["date"].dt.strftime("%d %b %Y"), "Tournament": bt["tourney"],
            "Match": bt["p1"] + " vs " + bt["p2"],
            "Our pick": np.where(bt["p_p1"] >= 0.5, bt["p1"], bt["p2"]),
            "Winner": np.where(bt["p1_won"] == 1, bt["p1"], bt["p2"]), "Result": bt["correct"].map(TICK),
        }), hide_index=True, width="stretch")

# ---------------------------------------------------------------- basketball
with basketball:
    if predict_nba.is_available():
        bt = nba_backtest()
        home_right = (bt["home_win"] == 1).mean()
        headline(bt["correct"].mean(), len(bt), "when simply picking the home team", home_right, "games")
        per = bt.groupby("season_label").agg(**{OURS: ("correct", "mean")}).reset_index()
        per["Home team"] = bt.groupby("season_label")["home_win"].mean().to_numpy()
        st.markdown("**Right picks per season**")
        bars(per.rename(columns={"season_label": "Season"}), "Season", OURS, "Home team", "Always the home team")
        recent = bt.tail(30).iloc[::-1]
        st.markdown("**Recent predictions**")
        st.dataframe(pd.DataFrame({
            "Date": recent["date"].dt.strftime("%d %b %Y"), "Game": recent["away_team"] + " at " + recent["home_team"],
            "Score": recent["away_pts"].astype(str) + "-" + recent["home_pts"].astype(str),
            "Our pick": np.where(recent["p_home"] >= 0.5, recent["home_team"], recent["away_team"]),
            "Result": recent["correct"].map(TICK),
        }), hide_index=True, width="stretch")

# ---------------------------------------------------------------- golf
with golf:
    if predict_golf.is_available():
        pairs, _ = golf_backtests()
        headline(pairs["correct"].mean(), len(pairs), "by tossing a coin", 0.5, "player match-ups")
        st.caption("For two players in the same tournament, we predicted who would finish higher. "
                   "Golf results only go up to June 2022.")
        recent = pairs.tail(30).iloc[::-1]
        st.markdown("**Recent predictions**")
        st.dataframe(pd.DataFrame({
            "Date": recent["date"].dt.strftime("%d %b %Y"), "Tournament": recent["tournament"],
            "Players": recent["a"] + " vs " + recent["b"],
            "Our pick": np.where(recent["p_a"] >= 0.5, recent["a"], recent["b"]),
            "Finishes": recent["a_finish"] + " / " + recent["b_finish"], "Result": recent["correct"].map(TICK),
        }), hide_index=True, width="stretch")

footer()
