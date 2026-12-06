"""Make sure features only use past games. Run: python -m pytest"""

import numpy as np
import pandas as pd
import pytest

from src.features.football_features import FEATURE_COLUMNS, bookmaker_probabilities, build_features


def make_matches(rows):
    """rows: (date, home, away, home_goals, away_goals)"""
    df = pd.DataFrame(rows, columns=["date", "home_team", "away_team", "home_goals", "away_goals"])
    df["date"] = pd.to_datetime(df["date"])
    df["season"] = "2024/25"
    df["league"] = "Test League"
    df["result"] = np.select([df.home_goals > df.away_goals, df.home_goals == df.away_goals], ["H", "D"], "A")
    return df


MATCHES = make_matches([
    ("2024-08-10", "A", "B", 2, 0),
    ("2024-08-17", "C", "A", 1, 1),
    ("2024-08-24", "B", "C", 0, 3),
    ("2024-08-31", "B", "A", 1, 2),
    ("2024-09-07", "A", "C", 4, 0),
])


def test_first_match_has_no_history():
    f = build_features(MATCHES).iloc[0]
    assert np.isnan(f["h_form_points"]) and np.isnan(f["a_form_points"])
    assert np.isnan(f["h_rest_days"])
    assert f["h2h_games"] == 0
    assert f["h_elo"] == f["a_elo"]  # nobody has played yet


def test_form_uses_only_earlier_games():
    f = build_features(MATCHES)
    # Match 4: B v A. Before it, A won 2-0 and drew 1-1 -> 2 points per game average.
    m4 = f.iloc[3]
    assert m4["a_form_points"] == pytest.approx(2.0)
    assert m4["a_form_gf"] == pytest.approx(1.5)
    assert m4["h_form_points"] == pytest.approx(0.0)  # B lost both
    assert m4["h_rest_days"] == 7


def test_head_to_head_counts_past_meetings_from_home_side():
    m4 = build_features(MATCHES).iloc[3]  # B (home) v A; A beat B once before
    assert m4["h2h_games"] == 1
    assert m4["h2h_away_wins"] == 1
    assert m4["h2h_home_wins"] == 0


def test_changing_a_future_result_does_not_change_past_features():
    """The key leakage test: rewrite the last match and compare everything before it."""
    original = build_features(MATCHES)
    changed_matches = MATCHES.copy()
    changed_matches.loc[4, ["home_goals", "away_goals", "result"]] = [0, 5, "A"]
    changed = build_features(changed_matches)

    pd.testing.assert_frame_equal(original[FEATURE_COLUMNS], changed[FEATURE_COLUMNS])  # incl. match 5 itself
    assert original.loc[4, "label"] != changed.loc[4, "label"]  # only the target changed


def test_winning_raises_elo():
    f = build_features(MATCHES)
    assert f.iloc[1]["a_elo"] > f.iloc[0]["h_elo"]  # A's rating went up after beating B


def test_bookmaker_probabilities_sum_to_one():
    odds = pd.DataFrame({"odds_home": [2.0], "odds_draw": [3.4], "odds_away": [3.8]})
    probs = bookmaker_probabilities(odds)
    assert probs.sum(axis=1).iloc[0] == pytest.approx(1.0)
    assert probs["home"].iloc[0] > probs["away"].iloc[0]


def test_upcoming_fixture_uses_same_features_as_training():
    """Features for an unplayed fixture must equal the training features for that match."""
    from src.features.football_features import features_for_fixtures
    played = MATCHES.iloc[:4]
    fixture = MATCHES.iloc[[4]][["date", "league", "season", "home_team", "away_team"]]
    upcoming = features_for_fixtures(played, fixture)
    expected = build_features(MATCHES).iloc[[4]].reset_index(drop=True)
    pd.testing.assert_frame_equal(upcoming[FEATURE_COLUMNS], expected[FEATURE_COLUMNS])


def test_upcoming_fixture_ignores_results_on_or_after_its_date():
    from src.features.football_features import features_for_fixtures
    fixture = pd.DataFrame([{"date": pd.Timestamp("2024-08-24"), "league": "Test League",
                             "season": "2024/25", "home_team": "A", "away_team": "B"}])
    with_future = features_for_fixtures(MATCHES, fixture)          # MATCHES has later results
    without = features_for_fixtures(MATCHES.iloc[:2], fixture)     # only earlier results
    pd.testing.assert_frame_equal(with_future[FEATURE_COLUMNS], without[FEATURE_COLUMNS])


def test_several_fixtures_same_day_keep_their_own_features():
    """Regression test: fixtures given in kick-off order (not alphabetical) must each
    get their own features. A bug once paired Chelsea v Liverpool with another match."""
    from src.features.football_features import features_for_fixtures
    fixtures = pd.DataFrame([
        {"date": pd.Timestamp("2024-09-14"), "league": "Test League", "season": "2024/25",
         "home_team": h, "away_team": a}
        for h, a in [("C", "B"), ("A", "C"), ("B", "A")]   # deliberately not alphabetical
    ])
    out = features_for_fixtures(MATCHES, fixtures)
    assert list(out["home_team"]) == ["C", "A", "B"]
    assert list(out["away_team"]) == ["B", "C", "A"]
    full = build_features(MATCHES)
    last_elo = {}
    for _, r in full.iterrows():  # Elo after all 5 matches, rebuilt independently
        last_elo[r.home_team], last_elo[r.away_team] = r.h_elo, r.a_elo
    # The team with more wins (A) must have the highest Elo in its own rows.
    a_row = out[out["home_team"] == "A"].iloc[0]
    assert a_row["h_elo"] > a_row["a_elo"]


def test_league_goals_ignores_same_day_and_future_results():
    """League scoring level must use earlier days only - not games kicking off the same day."""
    rows = [(f"2024-01-{d:02d}" if d <= 31 else f"2024-02-{d - 31:02d}", f"T{d % 6}", f"T{(d + 1) % 6}", 1, 1)
            for d in range(1, 41)]                                  # 40 days of 1-1 draws: 2 goals/game
    rows += [("2024-02-20", "T0", "T2", 0, 0), ("2024-02-20", "T3", "T5", 0, 0)]  # same day
    base = build_features(make_matches(rows))
    assert base.iloc[-1]["league_goals"] == pytest.approx(2.0)

    changed = make_matches(rows)
    changed.loc[len(changed) - 2, ["home_goals", "away_goals", "result"]] = [5, 4, "H"]  # same-day game
    after = build_features(changed)
    # The other game that day must not see the 9-goal thriller.
    other = after[(after.date == "2024-02-20") & (after.home_team == "T3")].iloc[0]
    assert other["league_goals"] == pytest.approx(2.0)
