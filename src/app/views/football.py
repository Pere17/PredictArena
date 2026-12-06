import json

import pandas as pd
import streamlit as st

from src.app.auth_ui import allow_prediction
from src.app.common import disclaimer, football_matches, football_model, football_table, footer, league_picker, \
    saved_fixtures
from src.analysis import football as football_analysis
from src.app.ui import match_row, page_header, show_analysis
from src.models import predict_football as pf

page_header("Football predictions", "Pick a match to see who is likely to win, how many goals to expect, and why.",
            kicker="Predictions")
disclaimer()

league = league_picker("football_league")
if league is None:
    st.stop()

matches = football_matches(league)
fixtures = saved_fixtures(league)
now = pd.Timestamp.now(tz="UTC")
upcoming = (fixtures[fixtures["status"].isin(["SCHEDULED", "TIMED"]) & (fixtures["kickoff_utc"] > now)
                     & fixtures["p_home"].notna()] if not fixtures.empty else fixtures)
bundle, explainer = football_model(league)

UPCOMING, CUSTOM = "Upcoming matches", "Compare any two teams"
mode = st.segmented_control("Choose", [UPCOMING, CUSTOM], default=UPCOMING if len(upcoming) else CUSTOM,
                            label_visibility="collapsed") or UPCOMING


def show_prediction(home: str, away: str, probs: dict, factors: pd.DataFrame, ou: dict | None = None,
                    when: str | None = None, match_date=None) -> None:
    analysis = football_analysis.analyse(matches, home, away, probs, factors, ou, football_table(league), match_date)
    show_analysis(analysis, f"{home} vs {away}", when)
    with st.expander("Full league table"):
        table = football_table(league)
        st.dataframe(table.drop(columns=["Elo"]), hide_index=True, width="stretch", height=38 * (len(table) + 1))


if mode == UPCOMING:
    if upcoming.empty:
        st.info("No upcoming matches in this league in the next two weeks. Try another league, or compare "
                "any two teams.", icon=":material/event_busy:")
        footer()
        st.stop()
    st.caption(f"{len(upcoming)} matches in the next 14 days. Times are UTC (Lagos is UTC+1).")
    for day, games in upcoming.groupby(upcoming["kickoff_utc"].dt.date):
        st.markdown(f"**{pd.Timestamp(day):%A %d %B}**")
        for fx in games.itertuples():
            key = f"fixture:{fx.id}"
            with st.container(border=True):
                left, right = st.columns([4, 1], vertical_alignment="center")
                with left:
                    match_row(f"{fx.kickoff_utc:%H:%M}", fx.home_team, fx.away_team)
                if right.button("See prediction", key=f"btn_{fx.id}", type="primary", width="stretch") \
                        and allow_prediction(key):
                    st.session_state["shown"] = key
            if st.session_state.get("shown") == key:
                f = upcoming.set_index("id").loc[fx.id]
                probs = {"Home win": f["p_home"], "Draw": f["p_draw"], "Away win": f["p_away"]}
                factors = pd.DataFrame(json.loads(f["factors_json"]))
                ou = ({"p_over": f["p_over"], "factors": pd.DataFrame(json.loads(f["ou_factors_json"]))}
                      if pd.notna(f.get("p_over")) and f.get("ou_factors_json") else None)
                show_prediction(fx.home_team, fx.away_team, probs, factors, ou,
                                f"{fx.kickoff_utc:%A %d %B, %H:%M} UTC · {pf.LEAGUE_NAMES[league]}", fx.kickoff_utc)
else:
    current_season = matches["season"].max()
    teams = sorted(set(matches.loc[matches["season"] == current_season, "home_team"])
                   | set(matches.loc[matches["season"] == current_season, "away_team"]))
    st.caption("Pick any two teams from this season. We predict the result as if they played today.")
    col1, col2 = st.columns(2)
    home = col1.selectbox("Home team", teams, index=0)
    away = col2.selectbox("Away team", [t for t in teams if t != home], index=0)
    key = f"pair:{league}:{home}:{away}"
    if st.button("See prediction", type="primary") and allow_prediction(key):
        st.session_state["shown"] = key
    if st.session_state.get("shown") == key:
        result = pf.predict_fixture(matches, bundle, explainer, home, away)
        show_prediction(home, away, result["probs"], result["factors"], result.get("ou"))

footer()
