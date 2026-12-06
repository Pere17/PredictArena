"""Smoke tests: every page runs without errors and shows the disclaimer.
Needs a trained model: python -m src.models.train_football"""

from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

VIEWS = Path(__file__).resolve().parents[1] / "src" / "app" / "views"
DISCLAIMER = "Probabilities, not guarantees. Not betting advice."


def run(page: str) -> AppTest:
    # The home page links to other pages, which only exist in the full app (main.py).
    path = VIEWS.parent / "main.py" if page == "home.py" else VIEWS / page
    at = AppTest.from_file(str(path), default_timeout=120)
    at.run()
    assert not at.exception, at.exception
    return at


@pytest.mark.parametrize("page", ["home.py", "accuracy.py", "privacy.py", "tables.py", "account.py", "upgrade.py",
                                  "track_record.py"])
def test_page_runs(page):
    run(page)


@pytest.mark.parametrize("page", ["home.py", "football.py", "accuracy.py"])
def test_disclaimer_shown(page):
    at = run(page)
    assert any(DISCLAIMER in i.value for i in at.info)


def check_prediction_shown(at: AppTest) -> None:
    assert not at.exception, at.exception
    metrics = [m.value for m in at.metric][:3]  # home / draw / away (over/under follows)
    total = sum(int(v.rstrip("%")) for v in metrics)
    assert 98 <= total <= 102  # rounded percentages add up to ~100
    assert len(at.info) >= 2  # disclaimer at top and next to the prediction


@pytest.fixture
def fake_login(monkeypatch):
    """Pretend a free user is logged in, without calling Supabase."""
    from src.accounts import auth
    state = {"used": 0, "limit": 3, "premium": False}

    def use_prediction(session):
        if not state["premium"] and state["used"] >= state["limit"]:
            return {"allowed": False, **state}
        state["used"] += 1
        return {"allowed": True, **state}

    monkeypatch.setattr(auth, "refresh", lambda s: s)
    monkeypatch.setattr(auth, "use_prediction", use_prediction)
    monkeypatch.setattr(auth, "my_status", lambda s: {"username": "tester", "admin": False, **state})
    session = auth.Session("id-1", "tester", "access", "refresh", 9e12)

    def apply(at: AppTest) -> AppTest:
        at.session_state["session"] = session
        return at
    apply.state = state
    return apply


@pytest.fixture
def temp_db(tmp_path, monkeypatch):
    import streamlit as st
    from src.data import db
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    st.cache_data.clear()
    yield db
    st.cache_data.clear()


def run_logged_in(page: str, login) -> AppTest:
    at = login(AppTest.from_file(str(VIEWS / page), default_timeout=120))
    at.run()
    assert not at.exception, at.exception
    return at


def test_any_two_teams_flow(temp_db, fake_login):
    at = run_logged_in("football.py", fake_login)  # empty database -> "Any two teams" mode
    at.selectbox[1].set_value("Arsenal")  # [0] league, [1] home, [2] away
    at.button[0].click().run()
    check_prediction_shown(at)


def test_over_under_shown(temp_db, fake_login):
    at = run_logged_in("football.py", fake_login)
    at.selectbox[1].set_value("Arsenal")
    at.button[0].click().run()
    assert not at.exception, at.exception
    assert any("How many goals?" in m.value for m in at.markdown)


def test_upcoming_fixture_flow(temp_db, fake_login):
    from datetime import datetime, timedelta, timezone
    from src.data import fixtures
    kickoff = (datetime.now(timezone.utc) + timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%SZ")
    match = {"id": 1, "utcDate": kickoff, "status": "TIMED", "season": {"startDate": "2026-08-21"},
             "homeTeam": {"shortName": "Arsenal"}, "awayTeam": {"shortName": "Chelsea"},
             "score": {"fullTime": {"home": None, "away": None}}}
    with temp_db.connect() as conn:
        temp_db.upsert_fixtures(conn, fixtures.to_rows([match], "premier_league"))
    fixtures.predict_upcoming("premier_league")

    at = run_logged_in("football.py", fake_login)
    at.button[0].click().run()
    check_prediction_shown(at)
    assert any("Arsenal vs Chelsea" in s.value for s in at.subheader)


def test_logged_out_visitor_is_asked_to_log_in(temp_db):
    at = run("football.py")
    at.button[0].click().run()
    assert not at.exception, at.exception
    assert any("Log in" in w.value for w in at.warning)
    assert len(at.metric) == 0  # no prediction shown


def test_free_limit_shows_upgrade_message(temp_db, fake_login):
    fake_login.state["used"] = 3  # already used all 3 today
    at = run_logged_in("football.py", fake_login)
    at.button[0].click().run()
    assert not at.exception, at.exception
    assert any("Upgrade to continue" in w.value for w in at.warning)
    assert len(at.metric) == 0


def test_same_match_twice_counts_once(temp_db, fake_login):
    at = run_logged_in("football.py", fake_login)
    at.button[0].click().run()
    at.button[0].click().run()
    assert fake_login.state["used"] == 1


def test_upgrade_page_shows_test_mode_label():
    at = run("upgrade.py")
    assert any("Test mode: no real money" in w.value for w in at.warning)


def test_admin_page_refuses_normal_users(fake_login):
    at = run_logged_in("admin.py", fake_login)
    assert any("Admins only" in e.value for e in at.error)
    assert len(at.dataframe) == 0


def test_admin_page_for_admins(fake_login, monkeypatch):
    from src.accounts import admin, auth
    calls = []
    users = [{"username": "tester", "is_premium": False, "is_admin": True, "predictions_today": 1,
              "predictions_total": 7, "created_at": "2026-12-01T10:00:00Z"}]
    monkeypatch.setattr(auth, "my_status", lambda s: {"username": "tester", "admin": True, "premium": False,
                                                       "used": 1, "limit": 3})
    monkeypatch.setattr(admin, "list_users", lambda s: users)
    monkeypatch.setattr(admin, "payments", lambda s: [])
    monkeypatch.setattr(admin, "actions", lambda s: [])
    monkeypatch.setattr(admin, "set_premium", lambda s, name, premium: calls.append((name, premium)))
    at = run_logged_in("admin.py", fake_login)
    assert at.metric[0].value == "1"  # users
    assert len(at.dataframe) >= 2  # model accuracy + users
    next(b for b in at.button if b.label == "Make premium").click().run()
    assert not at.exception, at.exception
    assert calls == [("tester", True)]


@pytest.mark.parametrize("page", ["tennis.py", "tennis_accuracy.py"])
def test_tennis_pages_show_disclaimer(page):
    at = run(page)
    assert any(DISCLAIMER in i.value for i in at.info)


def test_tennis_prediction_flow(fake_login):
    at = run_logged_in("tennis.py", fake_login)
    at.button[0].click().run()
    assert not at.exception, at.exception
    values = [int(m.value.rstrip("%")) for m in at.metric][:2]
    assert 99 <= sum(values) <= 101
    assert any("Why we think so" in m.value for m in at.markdown)
    assert fake_login.state["used"] == 1


@pytest.mark.parametrize("page", ["nba.py", "nba_accuracy.py"])
def test_nba_pages_show_disclaimer(page):
    at = run(page)
    assert any(DISCLAIMER in i.value for i in at.info)


def test_nba_prediction_flow(fake_login):
    at = run_logged_in("nba.py", fake_login)
    at.button[0].click().run()
    assert not at.exception, at.exception
    values = [int(m.value.rstrip("%")) for m in at.metric][:2]
    assert 99 <= sum(values) <= 101
    assert fake_login.state["used"] == 1


def test_aviator_page():
    at = run("aviator.py")
    texts = [w.value for w in at.warning] + [i.value for i in at.info]
    assert any("Nobody can predict when the plane flies away. Each round is random." in t for t in texts)
    assert any("Educational tool. Not betting advice." in t for t in texts)
    at.button[0].click().run()  # run 20 simulations (no log-in needed: it is not a prediction)
    assert not at.exception, at.exception
    assert [m.label for m in at.metric] == ["Win rate", "Average final balance", "Longest losing streak",
                                            "Runs that went broke"]
    at.button[1].click().run()  # reality check
    assert not at.exception, at.exception
    assert len(at.dataframe) == 1


@pytest.mark.parametrize("page", ["golf.py", "golf_accuracy.py"])
def test_golf_pages_show_disclaimer(page):
    at = run(page)
    assert any(DISCLAIMER in i.value for i in at.info)


def test_golf_prediction_flow(fake_login):
    at = run_logged_in("golf.py", fake_login)
    at.button[0].click().run()
    assert not at.exception, at.exception
    values = [int(m.value.rstrip("%")) for m in at.metric][:2]
    assert 99 <= sum(values) <= 101
    assert fake_login.state["used"] == 1
