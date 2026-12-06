import streamlit as st

from src.app.auth_ui import allow_prediction
from src.app.common import disclaimer, footer, tennis_history, tennis_model, tour_picker
from src.analysis import tennis as tennis_analysis
from src.app.ui import page_header, show_analysis
from src.data.load_tennis import SURFACES
from src.models import predict_tennis as pt

page_header("Tennis predictions", "Pick two players and a court surface to see who is more likely to win, and why.",
            kicker="Predictions")
disclaimer()

tour = tour_picker("tennis_tour")
if tour is None:
    st.stop()
matches, state = tennis_history(tour)
bundle = tennis_model(tour)
players = pt.active_players(matches, state)

c1, c2 = st.columns(2)
a = c1.selectbox("Player 1", players, index=0, key=f"t_a_{tour}", help="Strongest players first")
b = c2.selectbox("Player 2", [p for p in players if p != a], index=0, key=f"t_b_{tour}")
surface = st.segmented_control("Court surface", SURFACES, default="Hard", key="t_surface") or "Hard"
st.caption(f"Based on every tour match up to {matches['date'].max():%d %B %Y}.")

key = f"tennis:{tour}:{surface}:{a}:{b}"
if st.button("See prediction", type="primary") and allow_prediction(key):
    st.session_state["shown"] = key

if st.session_state.get("shown") == key:
    r = pt.predict(bundle, state, a, b, surface)
    analysis = tennis_analysis.analyse(matches, r, a, b, surface)
    show_analysis(analysis, f"{a} vs {b}", f"{surface} court", [f"{a} wins", f"{b} wins"])

footer()
