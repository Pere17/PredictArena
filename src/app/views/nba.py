import pandas as pd
import streamlit as st

from src.app.auth_ui import allow_prediction
from src.app.common import disclaimer, footer, nba_box, nba_history, nba_model
from src.analysis import nba as nba_analysis
from src.app.ui import match_row, page_header, show_analysis
from src.models import predict_nba as pn

page_header("Basketball predictions", "NBA games: who is more likely to win, and why.", kicker="Predictions")
disclaimer()

if not pn.is_available():
    st.info("Basketball predictions are not available right now.", icon=":material/info:")
    st.stop()

games, done, state = nba_history()
bundle = nba_model()
upcoming = pn.upcoming(games, state)
table = pn.standings(done, state)


def show(home: str, away: str, feats: dict, when: str | None = None) -> None:
    r = pn.predict(bundle, feats, home, away)
    analysis = nba_analysis.analyse(done, r, feats, home, away, nba_box())
    show_analysis(analysis, f"{away} at {home}", when, [f"{home} win (home)", f"{away} win (away)"])
    st.caption("No draws in basketball: overtime decides.")


UPCOMING, CUSTOM = "Upcoming games", "Compare any two teams"
mode = st.segmented_control("Choose", [UPCOMING, CUSTOM], default=UPCOMING if len(upcoming) else CUSTOM,
                            label_visibility="collapsed", key="nba_mode") or UPCOMING

if mode == UPCOMING:
    if upcoming.empty:
        st.info("No upcoming games right now (the season may be on a break). Compare any two teams instead.",
                icon=":material/event_busy:")
    else:
        days = sorted(upcoming["tipoff_utc"].dt.date.unique())[:7]
        day = st.pills("Day", days, default=days[0], format_func=lambda d: f"{pd.Timestamp(d):%a %d %b}",
                       key="nba_day") or days[0]
        todays = upcoming[upcoming["tipoff_utc"].dt.date == day]
        st.caption(f"{len(todays)} games. Times are UTC (Lagos is UTC+1).")
        for g in todays.itertuples():
            key = f"nba:{g.game_id}"
            with st.container(border=True):
                left, right = st.columns([4, 1], vertical_alignment="center")
                with left:
                    match_row(f"{g.tipoff_utc:%H:%M}", g.away_team, g.home_team, sep="at")
                if right.button("See prediction", key=f"btn_{g.game_id}", type="primary", width="stretch") \
                        and allow_prediction(key):
                    st.session_state["shown"] = key
            if st.session_state.get("shown") == key:
                row = todays.set_index("game_id").loc[g.game_id]
                show(g.home_team, g.away_team, row.to_dict(), f"{g.tipoff_utc:%A %d %B, %H:%M} UTC")
else:
    names = pn.teams(table)
    st.caption("Pick any two teams. We predict the result as if they played today, both well rested.")
    c1, c2 = st.columns(2)
    home = c1.selectbox("Home team", names, key="nba_home")
    away = c2.selectbox("Away team", [t for t in names if t != home], key="nba_away")
    key = f"nba:{home}:{away}"
    if st.button("See prediction", type="primary") and allow_prediction(key):
        st.session_state["shown"] = key
    if st.session_state.get("shown") == key:
        # "Today with normal rest": both teams rested 1 day.
        feats = state.features(home, away, pd.Timestamp.today().normalize())
        feats.update({"h_rest": 1, "a_rest": 1, "rest_diff": 0, "b2b_diff": 0})
        show(home, away, feats)

with st.expander(f"{done['season_label'].iloc[-1]} standings"):
    st.dataframe(table.rename(columns={"Pos": "Rank", "Elo": "Strength"}), hide_index=True, width="stretch",
                 height=38 * (len(table) + 1), column_config={"Win %": st.column_config.NumberColumn(format="percent")})
footer()
