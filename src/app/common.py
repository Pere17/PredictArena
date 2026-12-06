"""Shared pieces used by every PredictArena page."""

from __future__ import annotations

import pandas as pd
import streamlit as st

from src.data.load_football import clean, load_league
from src.models import predict_football as pf

APP_NAME = "PredictArena"
DISCLAIMER = "Probabilities, not guarantees. Not betting advice."

# Chart colours (validated colour-blind-safe palette)
OUTCOME_COLORS = {"Home win": "#2a78d6", "Draw": "#eda100", "Away win": "#1baf7a"}
TOWARDS, AGAINST = "#2a78d6", "#eb6834"
SERIES = {"PredictArena model": "#2a78d6", "Bookmakers": "#eb6834"}


def disclaimer() -> None:
    st.info(DISCLAIMER, icon=":material/info:")


def footer() -> None:
    st.divider()
    st.caption(
        f"© {APP_NAME} · {DISCLAIMER} · No real names, no tracking, no IP addresses: see Privacy."
    )


@st.cache_data(ttl=600, show_spinner="Loading match history...")
def football_matches(league: str) -> pd.DataFrame:
    """Match history: the CSVs plus newer finished results saved by the fixtures script."""
    from src.data.db import read_fixtures
    from src.data.fixtures import match_history
    saved = read_fixtures(league)
    return match_history(league, saved) if not saved.empty else clean(load_league(league))


@st.cache_data(ttl=600)
def football_table(league: str) -> pd.DataFrame:
    from src.data.league_table import league_table
    return league_table(football_matches(league))


def highlight_teams(table: pd.DataFrame, teams: list[str]):
    """Shade the rows of the given teams (for st.dataframe)."""
    def shade(row):
        return ["background-color: rgba(42, 120, 214, 0.15)" if row["Team"] in teams else ""] * len(row)
    return table.style.apply(shade, axis=1)


@st.cache_resource(show_spinner="Loading model...")
def football_model(league: str):
    bundle = pf.load_bundle(league)
    return bundle, pf.make_explainer(bundle)


@st.cache_data
def football_backtest(league: str) -> pd.DataFrame:
    return pf.load_backtest(league)


@st.cache_data(ttl=600)  # re-read the database at most every 10 minutes
def saved_fixtures(league: str) -> pd.DataFrame:
    from src.data.db import read_fixtures
    return read_fixtures(league)


def league_picker(key: str) -> str | None:
    leagues = pf.available_leagues()
    if not leagues:
        st.info("Football predictions are not available right now.", icon=":material/info:")
        return None
    return st.selectbox("League", list(leagues), format_func=leagues.get, key=key)


# ---------------------------------------------------------------- tennis
PLAYER_COLORS = ("#2a78d6", "#1baf7a")


@st.cache_resource(show_spinner="Loading tennis history (a few seconds the first time)...")
def tennis_history(tour: str):
    """All matches since 2000 and everyone's current ratings."""
    from src.models import predict_tennis as pt
    return pt.history(tour)


@st.cache_resource(show_spinner="Loading model...")
def tennis_model(tour: str) -> dict:
    from src.models import predict_tennis as pt
    return pt.load_bundle(tour)


@st.cache_data
def tennis_backtest(tour: str) -> pd.DataFrame:
    from src.models import predict_tennis as pt
    return pt.load_backtest(tour)


def tour_picker(key: str) -> str | None:
    from src.models import predict_tennis as pt
    tours = pt.available_tours()
    if not tours:
        st.info("Tennis predictions are not available right now.", icon=":material/info:")
        return None
    return st.segmented_control("Tour", list(tours), format_func=tours.get, key=key,
                                default=list(tours)[0]) or list(tours)[0]


# ---------------------------------------------------------------- NBA
@st.cache_resource(ttl=600, show_spinner="Loading NBA games...")
def nba_history():
    """(all games incl. scheduled, finished games with features, ratings now). Re-read every 10 minutes."""
    from src.models import predict_nba as pn
    return pn.history()


@st.cache_data(ttl=600)
def nba_box() -> pd.DataFrame:
    """Official team box scores (shooting, rebounds, ...) for the match analysis."""
    from src.data.nba import load_box
    return load_box()


@st.cache_resource(show_spinner="Loading model...")
def nba_model() -> dict:
    from src.models import predict_nba as pn
    return pn.load_bundle()


@st.cache_data
def nba_backtest() -> pd.DataFrame:
    from src.models import predict_nba as pn
    return pn.load_backtest()


def why_chart(factors: pd.DataFrame, favourite: str, small: float = 0.05) -> None:
    """Bar chart + plain-language lines for factor pushes towards / away from the favourite."""
    import altair as alt
    towards, against = f"Points to {favourite}", f"Points away from {favourite}"
    factors = factors.copy()
    factors["direction"] = factors["push"].map(lambda v: towards if v >= 0 else against)
    bars = alt.Chart(factors).mark_bar(cornerRadiusEnd=4, height=18).encode(
        x=alt.X("push:Q", title=None, axis=alt.Axis(grid=False, labels=False, ticks=False)),
        y=alt.Y("factor:N", sort=list(factors["factor"]), title=None),
        color=alt.Color("direction:N", scale=alt.Scale(domain=[towards, against], range=[TOWARDS, AGAINST]),
                        legend=alt.Legend(orient="bottom", title=None)),
        tooltip=[alt.Tooltip("factor:N", title="Factor"), alt.Tooltip("detail:N", title="Facts"),
                 alt.Tooltip("push:Q", title="Push", format="+.2f")],
    ).properties(height=40 * len(factors) + 30)
    zero = alt.Chart(pd.DataFrame({"x": [0]})).mark_rule(color="#c3c2b7").encode(x="x:Q")
    st.altair_chart(bars + zero, width="stretch")
    for _, f in factors.iterrows():
        verdict = ("barely matters here" if abs(f["push"]) < small
                   else f"points to {favourite}" if f["push"] > 0 else f"points away from {favourite}")
        st.markdown(f"**{f['factor']}** {verdict}. {f['detail']}.")


def two_way_bar(a: str, b: str, p_a: float) -> None:
    """Stacked bar of two win chances."""
    import altair as alt
    df = pd.DataFrame({"side": [a, b], "probability": [p_a, 1 - p_a], "order": [0, 1]})
    st.altair_chart(alt.Chart(df).mark_bar(height=28, stroke="white", strokeWidth=2).encode(
        x=alt.X("probability:Q", stack="zero", axis=None, scale=alt.Scale(domain=[0, 1])),
        color=alt.Color("side:N", scale=alt.Scale(domain=[a, b], range=list(PLAYER_COLORS)),
                        legend=alt.Legend(orient="bottom", title=None)),
        order="order:Q",
        tooltip=[alt.Tooltip("side:N", title="Who"), alt.Tooltip("probability:Q", title="Chance", format=".0%")],
    ).properties(height=60), width="stretch")


# ---------------------------------------------------------------- golf
@st.cache_resource(show_spinner="Loading golf history (a few seconds the first time)...")
def golf_history():
    from src.models import predict_golf as pg
    return pg.history()


@st.cache_resource(show_spinner="Loading model...")
def golf_model() -> dict:
    from src.models import predict_golf as pg
    return pg.load_bundle()


@st.cache_data
def golf_backtests():
    from src.models import predict_golf as pg
    return pg.load_backtests()
