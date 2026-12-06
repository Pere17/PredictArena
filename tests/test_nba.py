"""NBA: data, no-leakage features and the model."""

import pandas as pd
import pytest

from src.data.nba import finished, load_all
from src.features.nba_features import MODEL_FEATURES, build_features, upcoming_features
from src.models import predict_nba as pn


def toy(results, season=2024):
    """(home, away, home_pts, away_pts) one game per day."""
    return pd.DataFrame([{"date": pd.Timestamp("2024-11-01") + pd.Timedelta(days=i), "season": season,
                          "home_team": h, "away_team": a, "home_pts": hp, "away_pts": ap}
                         for i, (h, a, hp, ap) in enumerate(results)])


@pytest.fixture(scope="module")
def games():
    return load_all()


def test_data(games):
    done = finished(games)
    assert not done["game_id"].duplicated().any()
    assert not done["game_id"].str[2].eq("1").any()  # no pre-season games
    assert done["date"].is_monotonic_increasing
    seasons = done.groupby("season").size()
    assert seasons.loc[2010:2025].min() > 1000  # no missing seasons (2011/12 lockout had ~1,070)
    assert 0.53 < done["home_win"].mean() < 0.62


def test_features_use_only_earlier_games():
    g = [("A", "B", 110, 100), ("B", "C", 90, 95), ("A", "C", 100, 101)]
    base, _ = build_features(toy(g))
    assert base.iloc[0][["elo_diff", "form_diff"]].abs().sum() == 0
    changed, _ = build_features(toy(g[:-1] + [("A", "C", 130, 90)]))  # change only the last score
    pd.testing.assert_frame_equal(base[MODEL_FEATURES], changed[MODEL_FEATURES])
    assert base.iloc[1]["elo_diff"] < 0  # B lost game 1, so B (home) is now rated below C


def test_back_to_back_and_upcoming_rest():
    _, state = build_features(toy([("A", "B", 100, 90)]))  # played 1 Nov
    sched = pd.DataFrame([{"date": pd.Timestamp("2024-11-02"), "season": 2024, "home_team": "A", "away_team": "C"},
                          {"date": pd.Timestamp("2024-11-03"), "season": 2024, "home_team": "C", "away_team": "B"}])
    f = upcoming_features(state, sched)
    assert f.loc[0, "h_rest"] == 0 and f.loc[0, "b2b_diff"] == 1  # A plays again the next day
    assert f.loc[1, "h_rest"] == 0  # C's scheduled game on 2 Nov counts for rest on 3 Nov


def test_home_court_and_symmetry():
    bundle = pn.load_bundle()
    _, state = build_features(toy([("A", "B", 100, 100 - 1)]))
    even = {"h_elo": 1500, "a_elo": 1500, "h_form": 0, "a_form": 0, "h_form_games": 0, "a_form_games": 0,
            "h_rest": 1, "a_rest": 1, "elo_diff": 0, "form_diff": 0, "rest_diff": 0, "b2b_diff": 0}
    r = pn.predict(bundle, even, "X", "Y")
    assert 0.55 < r["probs"]["X"] < 0.65  # equal teams: home team favoured by home court only
    assert r["factors"].iloc[0]["factor"] == "Home court"
    tired = {**even, "h_rest": 0, "rest_diff": -1, "b2b_diff": 1}
    assert pn.predict(bundle, tired, "X", "Y")["probs"]["X"] < r["probs"]["X"]
