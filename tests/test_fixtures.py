"""Tests for fetching and storing fixtures. No real API calls are made."""

from datetime import datetime, timedelta, timezone

import pandas as pd
import pytest

from src.data import db, fixtures
from src.data.team_names import api_to_csv_name


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    monkeypatch.setattr(fixtures.time, "sleep", lambda s: None)  # don't actually wait


def api_match(mid, home, away, kickoff, status="TIMED", score=(None, None)):
    return {
        "id": mid, "utcDate": kickoff, "status": status,
        "season": {"startDate": "2026-08-21"},
        "homeTeam": {"shortName": home}, "awayTeam": {"shortName": away},
        "score": {"fullTime": {"home": score[0], "away": score[1]}},
    }


class FakeResponse:
    def __init__(self, status, matches=None, headers=None):
        self.status_code, self.headers, self.text = status, headers or {}, "error"
        self._matches = matches or []

    def json(self):
        return {"matches": self._matches}


def iso(days_from_now):
    t = datetime.now(timezone.utc) + timedelta(days=days_from_now)
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def test_api_names_map_to_csv_names():
    assert api_to_csv_name("Nottingham") == "Nott'm Forest"
    assert api_to_csv_name("AZ") == "AZ Alkmaar"
    assert api_to_csv_name("NEC") == "Nijmegen"
    assert api_to_csv_name("Arsenal") == "Arsenal"


def test_to_rows_maps_names_season_and_results():
    rows = fixtures.to_rows([
        api_match(1, "Coventry City", "Ipswich Town", "2026-12-01T20:00:00Z", "FINISHED", (2, 0)),
        api_match(2, "Chelsea", "Liverpool", "2026-12-05T12:30:00Z"),
    ], "premier_league")
    assert rows[0]["home_team"] == "Coventry" and rows[0]["result"] == "H"
    assert rows[0]["season"] == "2026/27"
    assert rows[1]["result"] is None and rows[1]["home_goals"] is None


def test_403_is_logged_and_skipped(monkeypatch):
    monkeypatch.setattr(fixtures.requests, "get", lambda *a, **k: FakeResponse(403))
    assert fixtures.fetch_matches("TSL", "2026-12-01", "2026-12-14", "key") is None


def test_429_waits_and_retries_once(monkeypatch):
    calls = []

    def fake_get(*a, **k):
        calls.append(1)
        return FakeResponse(429, headers={"X-RequestCounter-Reset": "5"}) if len(calls) == 1 \
            else FakeResponse(200, [api_match(1, "Arsenal", "Chelsea", iso(2))])

    monkeypatch.setattr(fixtures.requests, "get", fake_get)
    assert len(fixtures.fetch_matches("PL", "a", "b", "key")) == 1
    assert len(calls) == 2


def test_network_error_keeps_saved_fixtures(monkeypatch):
    with db.connect() as conn:
        db.upsert_fixtures(conn, fixtures.to_rows([api_match(1, "Arsenal", "Chelsea", iso(2))], "premier_league"))

    def boom(*a, **k):
        raise fixtures.requests.ConnectionError("offline")

    monkeypatch.setattr(fixtures.requests, "get", boom)
    assert fixtures.fetch_matches("PL", "a", "b", "key") is None
    assert len(db.read_fixtures("premier_league")) == 1  # old data still there


def test_upsert_updates_score_without_duplicating():
    with db.connect() as conn:
        db.upsert_fixtures(conn, fixtures.to_rows([api_match(7, "Arsenal", "Chelsea", iso(-1))], "premier_league"))
        db.upsert_fixtures(conn, fixtures.to_rows(
            [api_match(7, "Arsenal", "Chelsea", iso(-1), "FINISHED", (3, 1))], "premier_league"))
    saved = db.read_fixtures("premier_league")
    assert len(saved) == 1 and saved.iloc[0]["result"] == "H"


def test_predictions_saved_for_upcoming_and_frozen_after_kickoff():
    """Needs the trained Premier League model."""
    rows = fixtures.to_rows([
        api_match(1, "Arsenal", "Chelsea", iso(3)),                  # not started: predict
        api_match(2, "Liverpool", "Everton", iso(-0.05), "IN_PLAY"),  # started: never predict
    ], "premier_league")
    with db.connect() as conn:
        db.upsert_fixtures(conn, rows)
    assert fixtures.predict_upcoming("premier_league") == 1

    saved = db.read_fixtures("premier_league").set_index("id")
    p = saved.loc[1, ["p_home", "p_draw", "p_away"]]
    assert p.sum() == pytest.approx(1.0)
    assert pd.isna(saved.loc[2, "p_home"])


def test_finished_api_results_extend_history_without_duplicates():
    rows = fixtures.to_rows([
        api_match(1, "Arsenal", "Chelsea", "2030-01-01T15:00:00Z", "FINISHED", (1, 0)),
    ], "premier_league")
    rows[0]["season"] = "2030/31"
    with db.connect() as conn:
        db.upsert_fixtures(conn, rows)
    saved = db.read_fixtures("premier_league")
    history = fixtures.match_history("premier_league", saved)
    assert history["date"].max() == pd.Timestamp("2030-01-01")
    again = fixtures.match_history("premier_league", pd.concat([saved, saved]))
    assert len(again) == len(history)


def test_same_day_predictions_match_single_predictions():
    """Each stored prediction must equal predicting that fixture on its own."""
    from src.data.load_football import clean, load_league
    from src.models import predict_football as pf
    kickoff = iso(3)
    pairs = [("Chelsea", "Liverpool"), ("Man United", "Coventry"), ("Aston Villa", "Crystal Palace")]
    rows = fixtures.to_rows([api_match(i, h, a, kickoff) for i, (h, a) in enumerate(pairs)], "premier_league")
    with db.connect() as conn:
        db.upsert_fixtures(conn, rows)
    fixtures.predict_upcoming("premier_league")
    saved = db.read_fixtures("premier_league").set_index("id")

    matches = fixtures.match_history("premier_league", db.read_fixtures("premier_league"))
    bundle = pf.load_bundle("premier_league")
    explainer = pf.make_explainer(bundle)
    for i, (h, a) in enumerate(pairs):
        alone = pf.predict_fixture(matches, bundle, explainer, h, a, pd.Timestamp(kickoff[:10]))
        assert saved.loc[i, "p_home"] == pytest.approx(alone["probs"]["Home win"])
