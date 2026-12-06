"""Download / refresh football match CSVs from football-data.co.uk.

You do NOT need this for the first setup if you already have the CSVs.
Use it to refresh the current season (new results are added every week).

Each season is one CSV file. The URL pattern is:
    https://www.football-data.co.uk/mmz4281/<season code>/<league code>.csv
where the season code "2425" means the 2024/25 season.

Run:
    python -m src.data.download_football
"""

from __future__ import annotations

import argparse
import time
from pathlib import Path

import requests

BASE_URL = "https://www.football-data.co.uk/mmz4281/{season}/{code}.csv"
RAW_DIR = Path(__file__).resolve().parents[2] / "data" / "football"

# League name -> football-data.co.uk file code.
# Phase 1 only uses the Premier League; the rest are ready for Phase 4.
LEAGUES = {
    "premier_league": "E0",
    "la_liga": "SP1",
    "bundesliga": "D1",
    "serie_a": "I1",
    "ligue_1": "F1",
    "super_lig": "T1",
    "eredivisie": "N1",
}

# 16 seasons: 2011/12 up to the current 2026/27 season (still in progress).
DEFAULT_SEASONS = [f"{y % 100:02d}{(y + 1) % 100:02d}" for y in range(2011, 2027)]


def download_league(league: str, seasons: list[str], force: bool = False) -> list[Path]:
    """Download every season of one league. Returns the saved file paths."""
    code = LEAGUES[league]
    out_dir = RAW_DIR / league
    out_dir.mkdir(parents=True, exist_ok=True)
    saved = []

    for season in seasons:
        path = out_dir / f"{season}.csv"
        # Past seasons never change, so skip them if we already have them.
        # Always re-download the newest season because it is still being played.
        if path.exists() and not force and season != seasons[-1]:
            print(f"  {league} {season}: already downloaded")
            saved.append(path)
            continue

        url = BASE_URL.format(season=season, code=code)
        try:
            resp = requests.get(url, timeout=30)
            resp.raise_for_status()
        except requests.RequestException as err:
            print(f"  {league} {season}: FAILED ({err})")
            continue

        path.write_bytes(resp.content)
        print(f"  {league} {season}: saved ({len(resp.content) // 1024} KB)")
        saved.append(path)
        time.sleep(1)  # be polite to the free website

    return saved


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--league", default="all", choices=list(LEAGUES) + ["all"])
    parser.add_argument("--force", action="store_true", help="re-download all seasons")
    parser.add_argument("--current-only", action="store_true", help="only refresh the current season")
    args = parser.parse_args()

    seasons = DEFAULT_SEASONS[-1:] if args.current_only else DEFAULT_SEASONS
    leagues = list(LEAGUES) if args.league == "all" else [args.league]
    for league in leagues:
        print(f"Downloading {league}...")
        download_league(league, seasons, force=args.force)


if __name__ == "__main__":
    main()
