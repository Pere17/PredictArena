import streamlit as st

from src.app.auth_ui import allow_prediction
from src.app.common import disclaimer, footer, golf_history, golf_model
from src.analysis import golf as golf_analysis
from src.app.ui import page_header, show_analysis
from src.models import predict_golf as pg

page_header("Golf predictions", "Compare two PGA Tour players: who is likely to finish higher, and their chance "
            "of a top-10 finish.", kicker="Predictions")
disclaimer()
if not pg.is_available():
    st.info("Golf predictions are not available right now.", icon=":material/info:")
    st.stop()

results, state = golf_history()
bundle = golf_model()
players = pg.active_players(results, state)

c1, c2 = st.columns(2)
a = c1.selectbox("Player 1", players, index=0, key="g_a", help="Strongest players first")
b = c2.selectbox("Player 2", [p for p in players if p != a], index=0, key="g_b")
ANY = "Any course (no course history)"
courses = sorted(results["course"].dropna().unique())
course = st.selectbox("Course (optional)", [ANY] + courses, key="g_course",
                      help="Adds both players' past results at this course")
st.caption(f"Based on PGA Tour results up to {results['date'].max():%B %Y}, the latest we have.")

key = f"golf:{a}:{b}"
if st.button("See prediction", type="primary") and allow_prediction(key):
    st.session_state["shown"] = key

if st.session_state.get("shown") == key:
    r = pg.predict(bundle, state, a, b)
    analysis = golf_analysis.analyse(results, r, a, b, None if course == ANY else course)
    show_analysis(analysis, f"{a} vs {b}", None if course == ANY else f"Course: {course}",
                  [f"{a} finishes higher", f"{b} finishes higher"])

footer()
