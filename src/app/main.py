"""PredictArena: Streamlit entry point.

Run from the project folder:
    streamlit run src/app/main.py
"""

import sys
from pathlib import Path

# Let the pages import "src.…" no matter where Streamlit was started from.
PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import streamlit as st  # noqa: E402

st.set_page_config(page_title="PredictArena", page_icon=":material/sports_soccer:", layout="wide")

from src.app.auth_ui import account_bar, status  # noqa: E402
from src.app.ui import inject_css  # noqa: E402

VIEWS = Path(__file__).parent / "views"
pages = {
    "": [st.Page(VIEWS / "home.py", title="Home", icon=":material/home:", default=True)],
    "Predictions": [
        st.Page(VIEWS / "football.py", title="Football", icon=":material/sports_soccer:"),
        st.Page(VIEWS / "tennis.py", title="Tennis", icon=":material/sports_tennis:"),
        st.Page(VIEWS / "nba.py", title="Basketball (NBA)", icon=":material/sports_basketball:"),
        st.Page(VIEWS / "golf.py", title="Golf", icon=":material/golf_course:"),
    ],
    "More": [
        st.Page(VIEWS / "track_record.py", title="Our track record", icon=":material/verified:"),
        st.Page(VIEWS / "tables.py", title="Football league tables", icon=":material/leaderboard:"),
        st.Page(VIEWS / "aviator.py", title="Aviator simulator", icon=":material/flight_takeoff:"),
    ],
    "Account": [
        st.Page(VIEWS / "account.py", title="My account", icon=":material/person:"),
        st.Page(VIEWS / "upgrade.py", title="Go Pro", icon=":material/workspace_premium:", url_path="upgrade"),
        st.Page(VIEWS / "privacy.py", title="Privacy", icon=":material/lock:"),
    ],
}

# Admin pages (incl. the detailed technical accuracy analysis) are only in the menu for admins;
# each page and the database check again.
if (status() or {}).get("admin"):
    pages["Admin"] = [
        st.Page(VIEWS / "admin.py", title="Admin dashboard", icon=":material/shield_person:"),
        st.Page(VIEWS / "accuracy.py", title="Technical accuracy: football", icon=":material/analytics:"),
        st.Page(VIEWS / "tennis_accuracy.py", title="Technical accuracy: tennis", icon=":material/analytics:"),
        st.Page(VIEWS / "nba_accuracy.py", title="Technical accuracy: NBA", icon=":material/analytics:"),
        st.Page(VIEWS / "golf_accuracy.py", title="Technical accuracy: golf", icon=":material/analytics:"),
    ]

nav = st.navigation(pages, position="top")
inject_css()
account_bar()
nav.run()
