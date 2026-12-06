"""Tennis: data, no-leakage features and model symmetry."""

import pandas as pd
import pytest

from src.data.load_tennis import load
from src.features.tennis_features import MODEL_FEATURES, build_features
from src.models import predict_tennis as pt


def toy(results):
    """Matches between A, B and C on hard court, one per day: (p1, p2, p1_won)."""
    return pd.DataFrame([{"date": pd.Timestamp("2024-01-01") + pd.Timedelta(days=i), "surface": "Hard",
                          "p1": p1, "p2": p2, "p1_won": w, "p1_rank": 10, "p2_rank": 20}
                         for i, (p1, p2, w) in enumerate(results)])


@pytest.fixture(scope="module")
def atp():
    return load("atp")


def test_loader(atp):
    assert (atp["p1"] != atp["p2"]).all()  # regression: p2 once got p1's name
    assert 0.48 < atp["p1_won"].mean() < 0.52  # the coin flip is fair
    assert not atp["score"].astype(str).str.contains("W/O").any()  # walkovers removed
    assert atp["date"].is_monotonic_increasing
    assert set(atp["surface"]) <= {"Hard", "Clay", "Grass"}


def test_features_use_only_earlier_matches():
    games = [("A", "B", 1), ("A", "B", 1), ("B", "C", 0), ("A", "C", 1)]
    base, _ = build_features(toy(games))
    first = base.iloc[0]
    assert first["elo_diff"] == 0 and first["h2h_balance"] == 0 and first["form_diff"] == 0

    # Changing the LAST result must not change any feature of any match (including the last one).
    changed, _ = build_features(toy(games[:-1] + [("A", "C", 0)]))
    pd.testing.assert_frame_equal(base[MODEL_FEATURES], changed[MODEL_FEATURES])

    # Second match: A already beat B once.
    assert base.iloc[1]["h2h_balance"] == 1 and base.iloc[1]["elo_diff"] > 0


def test_probabilities_are_symmetric_and_fair():
    bundle = pt.load_bundle("atp")
    _, state = build_features(toy([("A", "B", 1), ("B", "C", 1)]))
    assert pt.probability_check(bundle, state, "A", "C", "Clay") == pytest.approx(1.0)
    # Two players nobody has seen: exactly 50%.
    r = pt.predict(bundle, state, "New One", "New Two", "Grass")
    assert r["probs"]["New One"] == pytest.approx(0.5)


def test_better_player_is_favourite():
    bundle = pt.load_bundle("atp")
    _, state = build_features(toy([("A", "B", 1)] * 8))
    r = pt.predict(bundle, state, "B", "A", "Hard")
    assert r["favourite"] == "A" and r["probs"]["A"] > 0.6
    assert set(r["factors"]["factor"]) == set(pt.FACTORS)
