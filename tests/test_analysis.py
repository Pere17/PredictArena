"""Match analysis: facts belong to the right participants, missing data is admitted, never invented."""

import pandas as pd
import pytest

from src.analysis import SPORTS
from src.analysis import football as fa
from src.analysis import golf as ga
from src.analysis import nba as na
from src.analysis import tennis as ta
from src.analysis.base import Analysis, record, short_record


def test_registry_and_helpers():
    assert set(SPORTS) == {"football", "tennis", "nba", "golf"}
    assert record(["W", "W", "D", "L", "W"]) == "3 wins, 1 draw, 1 loss"
    assert record(["W", "L"]) == "1 win, 1 loss"
    assert short_record(["W", "D", "L", "W"]) == "2W 1D 1L"


def check_common(a: Analysis, left: str, right: str):
    assert a.left == left and a.right == right
    assert 0 < a.chance <= 1 and abs(sum(a.probs.values()) - 1) < 1e-6
    assert a.summary and f"{a.chance:.0%}" in a.summary
    assert a.missing  # we always say what we could not check
    assert {k.direction for k in a.factors} <= {"for", "against", "neutral"}
    assert a.evidence[0] in {"Strong evidence", "Good evidence", "Limited evidence"}


# ---------------------------------------------------------------- football
def toy_football():
    rows = [("2025-08-10", "A", "B", 2, 0), ("2025-08-17", "C", "A", 1, 1), ("2025-08-24", "B", "C", 3, 1),
            ("2025-08-31", "A", "C", 0, 2), ("2025-09-07", "B", "A", 1, 2)]
    df = pd.DataFrame(rows, columns=["date", "home_team", "away_team", "home_goals", "away_goals"])
    df["date"] = pd.to_datetime(df["date"])
    df["result"] = ["H" if h > a else "A" if a > h else "D" for h, a in zip(df.home_goals, df.away_goals)]
    df["season"] = "2025/26"
    return df


def factors(names):
    return pd.DataFrame({"factor": names, "push": [0.3, -0.1, 0.0, 0.2, 0.0][:len(names)], "detail": ["x"] * len(names)})


def test_football_facts_belong_to_the_right_team():
    m = toy_football()
    g = fa.team_games(m, "A", 5)
    assert len(g) == 4 and "A" not in set(g["opponent"])
    assert list(g["result"]) == ["W", "D", "L", "W"]  # A: 2-0 win, 1-1, 0-2 loss, 2-1 away win
    assert list(g["gf"]) == [2, 1, 0, 2] and list(g["ga"]) == [0, 1, 2, 1]
    probs = {"Home win": 0.5, "Draw": 0.3, "Away win": 0.2}
    a = fa.analyse(m, "A", "B", probs, factors(["Team strength (Elo)", "Recent form", "Home / away form",
                                                  "Head-to-head", "Rest days"]))
    check_common(a, "A", "B")
    assert a.pick == "A win"
    assert "A won 2, B won 0" in a.h2h_note  # both meetings: A 2-0 B, B 1-2 A
    assert set(a.h2h["Match"].str.contains("A") & a.h2h["Match"].str.contains("B")) == {True}
    assert any("only 4 league games" in g for g in a.gaps)  # fewer than 5: admitted, not padded
    assert any("Injuries" in x for x in a.missing)


def test_football_no_meetings_is_admitted():
    m = toy_football()
    m = m[~(m["home_team"].isin(["A", "B"]) & m["away_team"].isin(["A", "B"]))]
    a = fa.analyse(m, "A", "B", {"Home win": 0.4, "Draw": 0.3, "Away win": 0.3}, factors(["Head-to-head"]))
    assert a.h2h is None and "no head-to-head" in a.h2h_note.lower()


# ---------------------------------------------------------------- tennis
def test_tennis_analysis_real_players():
    from src.models import predict_tennis as pt
    matches, state = pt.history("atp")
    bundle = pt.load_bundle("atp")
    a, b = pt.active_players(matches, state)[:2]
    r = pt.predict(bundle, state, a, b, "Hard")
    an = ta.analyse(matches, r, a, b, "Hard")
    check_common(an, a, b)
    for p in (a, b):
        assert p not in set(an.last5[p]["Opponent"])
        assert len(an.last5[p]) == 5
    if an.h2h is not None:
        assert set(an.h2h["Winner"]) <= {a, b}
    sr = ta.serve_return(ta.player_matches(matches, a))
    assert all(0 <= sr[k] <= 1 for k in ("first_in", "first_won", "second_won", "return_won"))
    # data ends in May 2026: the analysis says so
    assert any("data ends" in g for g in an.gaps)


# ---------------------------------------------------------------- basketball
def test_nba_analysis_uses_the_right_box_scores():
    from src.data.nba import load_box
    from src.models import predict_nba as pn
    games, done, state = pn.history()
    bundle = pn.load_bundle()
    home, away = "Boston Celtics", "Los Angeles Lakers"
    feats = state.features(home, away, pd.Timestamp.today().normalize())
    r = pn.predict(bundle, feats, home, away)
    box = load_box()
    an = na.analyse(done, r, feats, home, away, box)
    check_common(an, home, away)
    g = na.team_games(done, home, 10)
    merged = box.merge(g[["game_id", "team_id"]].astype({"game_id": str, "team_id": int}), on=["game_id", "team_id"])
    assert set(merged["team_id"]) <= {1610612738}  # only the Celtics' own rows
    if an.h2h is not None:
        assert set(an.h2h["Winner"]) <= {home, away}
    assert any("injur" in x.lower() for x in an.missing)


# ---------------------------------------------------------------- golf
def test_golf_old_data_means_limited_evidence():
    from src.models import predict_golf as pg
    results, state = pg.history()
    bundle = pg.load_bundle()
    a, b = "Scottie Scheffler", "Rory McIlroy"
    course = results.loc[results["tournament"] == "Masters Tournament", "course"].iloc[0]
    an = ga.analyse(results, pg.predict(bundle, state, a, b), a, b, course)
    check_common(an, a, b)
    assert an.evidence[0] == "Limited evidence"  # data ends June 2022
    assert any("world ranking" in x.lower() for x in an.missing)
    hist = dict(an.extra)[f"History at {course}"]
    assert set(hist) == {a, b} and all(len(df) for df in hist.values())
