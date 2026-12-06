"""Small SQLite database for fixtures and the predictions made for them.

One file: data/predictarena.db. (Accounts move to Supabase in Phase 5.)

Tables
  fixtures     one row per upcoming / recent match from the fixtures API
  predictions  the probabilities we published for a fixture. Updated until
               kick-off, then frozen, so the accuracy page compares real
               before-the-match predictions with the final results.
"""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path

import pandas as pd

DB_PATH = Path(__file__).resolve().parents[2] / "data" / "predictarena.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS fixtures (
    id            INTEGER PRIMARY KEY,   -- match id from football-data.org
    league        TEXT NOT NULL,         -- our league key, e.g. premier_league
    season        TEXT NOT NULL,         -- e.g. 2026/27
    kickoff_utc   TEXT NOT NULL,         -- ISO time, e.g. 2026-12-05T15:00:00Z
    match_date    TEXT NOT NULL,         -- YYYY-MM-DD
    home_api      TEXT NOT NULL,         -- team names as the API writes them
    away_api      TEXT NOT NULL,
    home_team     TEXT NOT NULL,         -- team names as our match history writes them
    away_team     TEXT NOT NULL,
    status        TEXT NOT NULL,         -- SCHEDULED, TIMED, IN_PLAY, FINISHED, POSTPONED...
    home_goals    INTEGER,
    away_goals    INTEGER,
    result        TEXT,                  -- H / D / A once finished
    updated_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS predictions (
    fixture_id    INTEGER PRIMARY KEY REFERENCES fixtures(id),
    model_name    TEXT NOT NULL,
    model_created TEXT NOT NULL,
    p_home        REAL NOT NULL,
    p_draw        REAL NOT NULL,
    p_away        REAL NOT NULL,
    factors_json  TEXT NOT NULL,         -- the "why" explanation
    p_over        REAL,                  -- chance of over 2.5 goals
    ou_factors_json TEXT,                -- the "why" for over/under
    predicted_at  TEXT NOT NULL
);
"""

# Columns added after the first version: added to old databases automatically.
NEW_COLUMNS = {"predictions": {"p_over": "REAL", "ou_factors_json": "TEXT"}}


def _migrate(conn: sqlite3.Connection) -> None:
    for table, cols in NEW_COLUMNS.items():
        existing = {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}
        for col, kind in cols.items():
            if col not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {col} {kind}")


@contextmanager
def connect(path: Path | None = None):
    path = path or DB_PATH  # looked up at call time, so tests can swap it
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        conn.executescript(SCHEMA)
        _migrate(conn)
        yield conn
        conn.commit()
    finally:
        conn.close()


# A finished match with a saved score never goes back to "not played": football-data.org
# has briefly listed finished games as TIMED (6 Dec 2026, 01:36), which wiped results.
KEEP_FINISHED = "fixtures.status = 'FINISHED' AND fixtures.result IS NOT NULL AND excluded.status != 'FINISHED'"


def upsert_fixtures(conn: sqlite3.Connection, rows: list[dict]) -> None:
    conn.executemany(
        """INSERT INTO fixtures (id, league, season, kickoff_utc, match_date, home_api, away_api,
                                 home_team, away_team, status, home_goals, away_goals, result, updated_at)
           VALUES (:id, :league, :season, :kickoff_utc, :match_date, :home_api, :away_api,
                   :home_team, :away_team, :status, :home_goals, :away_goals, :result, :updated_at)
           ON CONFLICT(id) DO UPDATE SET
               kickoff_utc=excluded.kickoff_utc, match_date=excluded.match_date,
               status=CASE WHEN {kept} THEN fixtures.status ELSE excluded.status END,
               home_goals=CASE WHEN {kept} THEN fixtures.home_goals ELSE excluded.home_goals END,
               away_goals=CASE WHEN {kept} THEN fixtures.away_goals ELSE excluded.away_goals END,
               result=CASE WHEN {kept} THEN fixtures.result ELSE excluded.result END,
               updated_at=excluded.updated_at""".format(kept=KEEP_FINISHED),
        rows,
    )


def save_prediction(conn: sqlite3.Connection, row: dict) -> None:
    conn.execute(
        """INSERT INTO predictions (fixture_id, model_name, model_created, p_home, p_draw, p_away,
                                    factors_json, p_over, ou_factors_json, predicted_at)
           VALUES (:fixture_id, :model_name, :model_created, :p_home, :p_draw, :p_away,
                   :factors_json, :p_over, :ou_factors_json, :predicted_at)
           ON CONFLICT(fixture_id) DO UPDATE SET
               model_name=excluded.model_name, model_created=excluded.model_created,
               p_home=excluded.p_home, p_draw=excluded.p_draw, p_away=excluded.p_away,
               factors_json=excluded.factors_json, p_over=excluded.p_over,
               ou_factors_json=excluded.ou_factors_json, predicted_at=excluded.predicted_at""",
        {"p_over": None, "ou_factors_json": None, **row},
    )


def read_fixtures(league: str, path: Path | None = None) -> pd.DataFrame:
    """All saved fixtures of a league joined with their predictions."""
    path = path or DB_PATH
    if not path.exists():
        return pd.DataFrame()
    with connect(path) as conn:
        df = pd.read_sql_query(
            """SELECT f.*, p.model_name, p.p_home, p.p_draw, p.p_away, p.factors_json,
                      p.p_over, p.ou_factors_json, p.predicted_at
               FROM fixtures f LEFT JOIN predictions p ON p.fixture_id = f.id
               WHERE f.league = ? ORDER BY f.kickoff_utc""",
            conn, params=(league,),
        )
    df["kickoff_utc"] = pd.to_datetime(df["kickoff_utc"], utc=True)
    df["match_date"] = pd.to_datetime(df["match_date"])
    return df
