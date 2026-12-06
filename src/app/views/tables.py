import streamlit as st

from src.app.common import football_matches, football_table, footer, highlight_teams, league_picker
from src.app.ui import page_header

page_header("Football league tables", "This season's standings, with each team's last five results.", kicker="More")

league = league_picker("tables_league")
if league is None:
    st.stop()

matches = football_matches(league)
table = football_table(league).rename(columns={"Elo": "Strength"})
season = matches["season"].max()

st.caption(f"{season} season, up to {matches['date'].max():%d %B %Y}.")
team = st.selectbox("Highlight a team", ["None"] + sorted(table["Team"]))
st.dataframe(
    highlight_teams(table, [team]).format({"Strength": "{:.0f}"}), hide_index=True, width="stretch",
    height=38 * (len(table) + 1),
    column_config={
        "Pos": st.column_config.NumberColumn("#", width="small"),
        "P": st.column_config.NumberColumn("Played", width="small"),
        "GF": st.column_config.NumberColumn("Goals for", width="small"),
        "GA": st.column_config.NumberColumn("Goals against", width="small"),
        "GD": st.column_config.NumberColumn("Goal diff.", width="small"),
        "Form": st.column_config.TextColumn("Last 5", help="Oldest to newest. W = win, D = draw, L = loss"),
        "Strength": st.column_config.NumberColumn(
            help="Long-term team strength, built from every result over several seasons. 1500 is average."),
    },
)
st.caption("Strength can differ from the table: a big club in a bad run drops quickly in the table, "
           "but its long-term strength falls slowly.")
footer()
