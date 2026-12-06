"""Fetch upcoming fixtures, save them, and store predictions for them.

Run this on a schedule (once or twice a day), NEVER on every page view.
The website only reads what this script saved.

What it does:
  1. Asks football-data.org for matches from 3 days ago to 14 days ahead
     (recent ones so finished results get saved).
  2. Saves them to data/predictarena.db (new fixtures added, scores updated).
  3. For every fixture that has not kicked off yet, builds features from games
     played before it and saves the predicted probabilities. Once a match
     starts, its prediction is frozen and never changed again.

Errors: on 403 (league not in our plan) or 429 (too many requests) or no
internet, it logs the problem, waits / skips, and the site keeps showing the
last saved fixtures.

Run:
    python -m src.data.fixtures
    python -m src.data.fixtures --days 7
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests
from dotenv import load_dotenv

from src.data import db
from src.data.load_football import LEAGUE_NAMES, clean, load_league
from src.data.team_names import api_to_csv_name
from src.features.football_features import features_for_fixtures

PROJECT_ROOT = Path(__file__).resolve().parents[2]
LOG_PATH = PROJECT_ROOT / "logs" / "fixtures.log"
API_URL = "https://api.football-data.org/v4/competitions/{code}/matches"

# Our league key -> football-data.org competition code.
# Turkey (Süper Lig) is not in the free plan: left out for now.
COMPETITIONS = {
    "premier_league": "PL",
    "la_liga": "PD",
    "bundesliga": "BL1",
    "serie_a": "SA",
    "ligue_1": "FL1",
    "eredivisie": "DED",
}
SECONDS_BETWEEN_CALLS = 6.5   # free plan allows 10 calls per minute
NOT_STARTED = ("SCHEDULED", "TIMED")

log = logging.getLogger("fixtures")


def setup_logging() -> None:
    LOG_PATH.parent.mkdir(exist_ok=True)
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s", "%Y-%m-%d %H:%M:%S")
    for handler in (logging.FileHandler(LOG_PATH, encoding="utf-8"), logging.StreamHandler(sys.stdout)):
        handler.setFormatter(fmt)
        log.addHandler(handler)
    log.setLevel(logging.INFO)


# --------------------------------------------------------------------------
# 1. Fetch
# --------------------------------------------------------------------------

def fetch_matches(code: str, date_from: str, date_to: str, key: str) -> list[dict] | None:
    """Matches from the API, or None if the request failed (caller keeps old data)."""
    for attempt in (1, 2):
        try:
            resp = requests.get(API_URL.format(code=code), headers={"X-Auth-Token": key},
                                params={"dateFrom": date_from, "dateTo": date_to}, timeout=30)
        except requests.RequestException as err:
            log.error("%s: network error (%s). Keeping last saved fixtures.", code, err)
            return None

        if resp.status_code == 200:
            return resp.json().get("matches", [])
        if resp.status_code == 403:
            log.error("%s: 403 - this competition is not allowed on our API plan. Skipping.", code)
            return None
        if resp.status_code == 429 and attempt == 1:
            wait = int(resp.headers.get("X-RequestCounter-Reset", 60)) + 1
            log.warning("%s: 429 - rate limit hit. Waiting %s seconds, then retrying once.", code, wait)
            time.sleep(wait)
            continue
        log.error("%s: HTTP %s (%s). Keeping last saved fixtures.", code, resp.status_code, resp.text[:150])
        return None
    return None


def to_rows(matches: list[dict], league: str) -> list[dict]:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    rows = []
    for m in matches:
        if not (m["homeTeam"].get("shortName") and m["awayTeam"].get("shortName")):
            continue  # teams not decided yet
        start_year = int(m["season"]["startDate"][:4])
        score = m.get("score", {}).get("fullTime", {})
        hg, ag = score.get("home"), score.get("away")
        finished = m["status"] == "FINISHED" and hg is not None
        rows.append({
            "id": m["id"], "league": league,
            "season": f"{start_year}/{(start_year + 1) % 100:02d}",
            "kickoff_utc": m["utcDate"], "match_date": m["utcDate"][:10],
            "home_api": m["homeTeam"]["shortName"], "away_api": m["awayTeam"]["shortName"],
            "home_team": api_to_csv_name(m["homeTeam"]["shortName"]),
            "away_team": api_to_csv_name(m["awayTeam"]["shortName"]),
            "status": m["status"],
            "home_goals": hg if finished else None, "away_goals": ag if finished else None,
            "result": ("H" if hg > ag else "A" if ag > hg else "D") if finished else None,
            "updated_at": now,
        })
    return rows


# --------------------------------------------------------------------------
# 2. Predict
# --------------------------------------------------------------------------

def match_history(league: str, saved: pd.DataFrame) -> pd.DataFrame:
    """CSV history plus finished API results that the CSVs don't have yet."""
    history = clean(load_league(league))
    done = saved[saved["status"].eq("FINISHED") & saved["result"].notna()]
    if not done.empty:
        extra = pd.DataFrame({
            "date": done["match_date"], "season": done["season"], "league": LEAGUE_NAMES[league],
            "home_team": done["home_team"], "away_team": done["away_team"],
            "home_goals": done["home_goals"].astype(int), "away_goals": done["away_goals"].astype(int),
            "result": done["result"],
        })
        known = set(zip(history["season"], history["home_team"], history["away_team"]))
        extra = extra[[k not in known for k in zip(extra["season"], extra["home_team"], extra["away_team"])]]
        history = clean(pd.concat([history, extra], ignore_index=True))  # stats stay empty for these
    return history


def predict_upcoming(league: str) -> int:
    """Save predictions for this league's fixtures that have not kicked off. Returns count."""
    from src.models import predict_football as pf  # loads SHAP, only needed here

    if league not in pf.available_leagues():
        log.info("%s: no trained model yet, fixtures saved without predictions.", league)
        return 0

    saved = db.read_fixtures(league)
    now = pd.Timestamp.now(tz="UTC")
    upcoming = saved[saved["status"].isin(NOT_STARTED) & (saved["kickoff_utc"] > now)]
    if upcoming.empty:
        return 0

    history = match_history(league, saved)
    known_teams = set(history.loc[history["season"] == history["season"].max(), "home_team"])
    bundle = pf.load_bundle(league)
    explainer = pf.make_explainer(bundle)
    predicted_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    count = 0

    with db.connect() as conn:
        # Group by date: each fixture uses every result from before its own day.
        for match_date, group in upcoming.groupby("match_date"):
            unknown = (set(group["home_team"]) | set(group["away_team"])) - known_teams
            if unknown:
                log.warning("%s: unknown team names %s - add them to API_ALIASES in team_names.py",
                            league, sorted(unknown))
                group = group[~group["home_team"].isin(unknown) & ~group["away_team"].isin(unknown)]
                if group.empty:
                    continue
            fixtures = group.assign(date=group["match_date"], league=LEAGUE_NAMES[league])
            feats = features_for_fixtures(history, fixtures[["date", "league", "season", "home_team", "away_team"]])
            feats = feats.set_index(["home_team", "away_team"], drop=False)
            for fx in group.itertuples():
                # match by team names, never by position
                row = feats.loc[[(fx.home_team, fx.away_team)]]
                out = pf.explain_row(bundle, explainer, row, fx.home_team, fx.away_team)
                db.save_prediction(conn, {
                    "fixture_id": fx.id, "model_name": bundle["model_name"],
                    "model_created": bundle["created"],
                    "p_home": out["probs"]["Home win"], "p_draw": out["probs"]["Draw"],
                    "p_away": out["probs"]["Away win"],
                    "factors_json": out["factors"].to_json(orient="records"),
                    "p_over": out["ou"]["p_over"] if "ou" in out else None,
                    "ou_factors_json": out["ou"]["factors"].to_json(orient="records") if "ou" in out else None,
                    "predicted_at": predicted_at,
                })
                count += 1
    return count


# --------------------------------------------------------------------------

def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    setup_logging()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, default=14, help="how many days ahead")
    parser.add_argument("--past-days", type=int, default=3, help="days back, to collect results")
    parser.add_argument("--league", default="all", choices=list(COMPETITIONS) + ["all"])
    args = parser.parse_args()

    load_dotenv(PROJECT_ROOT / ".env")
    key = os.getenv("FOOTBALL_DATA_ORG_KEY", "").strip()
    if not key:
        log.error("FOOTBALL_DATA_ORG_KEY is missing from .env - cannot fetch fixtures.")
        sys.exit(1)

    today = datetime.now(timezone.utc).date()
    date_from = (today - timedelta(days=args.past_days)).isoformat()
    date_to = (today + timedelta(days=args.days)).isoformat()
    leagues = list(COMPETITIONS) if args.league == "all" else [args.league]
    log.info("Updating fixtures %s to %s for %s", date_from, date_to, ", ".join(leagues))

    for i, league in enumerate(leagues):
        if i:
            time.sleep(SECONDS_BETWEEN_CALLS)
        matches = fetch_matches(COMPETITIONS[league], date_from, date_to, key)
        if matches is None:
            continue
        rows = to_rows(matches, league)
        with db.connect() as conn:
            db.upsert_fixtures(conn, rows)
        finished = sum(r["result"] is not None for r in rows)
        predicted = predict_upcoming(league)
        log.info("%s: %d fixtures saved (%d finished), %d predictions stored",
                 league, len(rows), finished, predicted)

    log.info("Done.")


if __name__ == "__main__":
    main()
