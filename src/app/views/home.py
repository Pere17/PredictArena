import pandas as pd
import streamlit as st

from src.app.common import APP_NAME, disclaimer, footer, saved_fixtures
from src.app.ui import hero, match_row
from src.models.predict_football import available_leagues

hero(f"Know the odds before kick-off",
     f"{APP_NAME} predicts football, tennis, basketball and golf results, shows how likely each "
     "outcome is, and explains why in plain words.")


def link(page: str, label: str, icon: str) -> None:
    try:
        st.page_link(page, label=label, icon=icon)
    except Exception:  # outside the full app (tests)
        st.caption(label)


# ---------------- Sports ----------------
st.subheader("Choose a sport")
SPORTS = [
    ("views/football.py", "Football", ":material/sports_soccer:",
     "Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Eredivisie and Süper Lig. Win, draw or lose, plus goals."),
    ("views/tennis.py", "Tennis", ":material/sports_tennis:",
     "Men's and women's tours. Pick any two players and a court surface."),
    ("views/nba.py", "Basketball", ":material/sports_basketball:",
     "Every upcoming NBA game, or compare any two teams."),
    ("views/golf.py", "Golf", ":material/golf_course:",
     "PGA Tour players: who finishes higher, and top-10 chances."),
]
cols = st.columns(4)
for col, (page, name, icon, text) in zip(cols, SPORTS):
    with col, st.container(border=True, height="stretch"):
        link(page, f"**{name}**", icon)
        st.caption(text)

# ---------------- How it works ----------------
st.subheader("How it works")
steps = [("1", "Pick a match", "Choose an upcoming game or any two teams or players."),
         ("2", "See the chances", "We show how likely each result is, and how confident we are."),
         ("3", "Understand why", "Form, strength, home advantage and past meetings, explained simply.")]
for col, (n, title, text) in zip(st.columns(3), steps):
    with col:
        st.html(f'<div class="pa-step">{n}</div><div style="font-weight:700;font-size:1.05rem">{title}</div>'
                f'<div class="pa-muted">{text}</div>')

# ---------------- Coming up ----------------
leagues = available_leagues()
upcoming = []
now = pd.Timestamp.now(tz="UTC")
for key, name in leagues.items():
    f = saved_fixtures(key)
    if not f.empty:
        f = f[f["status"].isin(["SCHEDULED", "TIMED"]) & (f["kickoff_utc"] > now)].assign(league=name)
        upcoming.append(f)
upcoming = pd.concat(upcoming).sort_values("kickoff_utc").head(6) if upcoming else pd.DataFrame()
if not upcoming.empty:
    st.subheader("Coming up in football")
    with st.container(border=True):
        for g in upcoming.itertuples():
            match_row(f"{g.kickoff_utc:%a %d %b · %H:%M}", g.home_team, g.away_team, g.league)
    link("views/football.py", "See all fixtures and predictions", ":material/arrow_forward:")

# ---------------- Trust ----------------
c1, c2 = st.columns(2)
with c1, st.container(border=True, height="stretch"):
    st.markdown("**Honest about our record**")
    st.caption("We publish how our past predictions turned out, right and wrong.")
    link("views/track_record.py", "See our track record", ":material/verified:")
with c2, st.container(border=True, height="stretch"):
    st.markdown("**Why random games can't be predicted**")
    st.caption("Try the Aviator simulator with pretend money. We never make predictions for random games.")
    link("views/aviator.py", "Open the simulator", ":material/flight_takeoff:")

disclaimer()
footer()
