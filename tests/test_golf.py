"""Golf: data parsing, no-leakage features and model symmetry."""

import numpy as np
import pandas as pd
import pytest

from src.data.load_golf import CUT_RANK, finish_rank, load
from src.features.golf_features import PART_FEATURES, build_features
from src.models import predict_golf as pg


def test_finish_rank():
    assert finish_rank("T17") == 17 and finish_rank("1") == 1
    assert finish_rank("CUT") == CUT_RANK and finish_rank("MDF") == CUT_RANK
    assert np.isnan(finish_rank("WD")) and np.isnan(finish_rank("DQ"))


@pytest.fixture(scope="module")
def results():
    return load()


def test_loader(results):
    assert not results.duplicated(["tournament_id", "player_id"]).any()
    assert results["rank"].notna().mean() > 0.97  # only withdrawals / DQs have no result
    assert results["sg"].notna().mean() > 0.95    # strokes gained, or score vs field where missing
    assert (results.loc[results["rank"] <= 10, "top10"] == 1).all()


def toy():
    """Three tournaments (two on the same day), players P and Q."""
    rows = []
    for tid, day, sg_p, sg_q in [(1, "2021-01-03", 2.0, -1.0), (2, "2021-01-10", 1.0, 0.0), (3, "2021-01-10", 0.5, 0.5)]:
        for name, sg in (("P", sg_p), ("Q", sg_q)):
            rows.append({"date": pd.Timestamp(day), "season": 2021, "tournament_id": tid, "tournament": f"T{tid}",
                         "player": name, "finish": "1" if sg > 0 else "2", "rank": 1.0 if sg > 0 else 2.0,
                         "made_cut": 1, "no_cut": 0, "sg": sg, "sg_ott": sg / 4, "sg_app": sg / 4,
                         "sg_arg": sg / 4, "sg_putt": sg / 4})
    return pd.DataFrame(rows)


def test_features_use_only_earlier_tournaments():
    df, _ = build_features(toy())
    assert (df.loc[df["tournament_id"] == 1, "sg_long"] == 0).all()  # nothing known before the first event
    # Tournaments 2 and 3 end the same day: they see tournament 1 only, not each other.
    p = df[df["player"] == "P"]
    assert p.loc[p["tournament_id"] == 2, "sg_long"].iloc[0] == p.loc[p["tournament_id"] == 3, "sg_long"].iloc[0]
    changed = toy()
    changed.loc[changed["tournament_id"] == 3, "sg"] = 9.0
    df2, _ = build_features(changed)
    pd.testing.assert_series_equal(df["sg_long"], df2["sg_long"])
    # feature names never clash with the tournament's own results
    assert all(c in df.columns for c in PART_FEATURES) and "sg_ott" in df.columns


def test_symmetry_and_identical_players():
    bundle = pg.load_bundle()
    _, state = build_features(toy())
    r1, r2 = pg.predict(bundle, state, "P", "Q"), pg.predict(bundle, state, "Q", "P")
    assert r1["probs"]["P"] == pytest.approx(r2["probs"]["P"])
    assert r1["favourite"] == "P"
    same = pg.predict(bundle, state, "New A", "New B")
    assert same["probs"]["New A"] == pytest.approx(0.5)
    assert 0 < same["top10"]["New A"] < 0.3
