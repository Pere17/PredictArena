"""Combine the season CSVs of a league into one clean table.

Input:  data/football/<league>/<season>.csv   (e.g. premier_league/2425.csv)
Output: data/processed/football_matches.csv

Columns in the clean table:
    date, season, league, home_team, away_team,
    home_goals, away_goals, result (H = home win, D = draw, A = away win),
    odds_home, odds_draw, odds_away      average bookmaker odds before kick-off
    odds_over25, odds_under25            average odds for over/under 2.5 goals

Run:
    python -m src.data.load_football                  (Premier League only)
    python -m src.data.load_football --league all     (every league)
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

from src.data.team_names import clean_team_name

PROJECT_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = PROJECT_ROOT / "data" / "football"
OUT_PATH = PROJECT_ROOT / "data" / "processed" / "football_matches.csv"

LEAGUE_NAMES = {
    "premier_league": "Premier League",
    "la_liga": "La Liga",
    "bundesliga": "Bundesliga",
    "serie_a": "Serie A",
    "ligue_1": "Ligue 1",
    "super_lig": "Süper Lig",
    "eredivisie": "Eredivisie",
}

# Clean column name -> possible source column names, in order of preference.
# The "BbAv" names were used before 2019, the "Avg" names from 2019 onwards.
ODDS_COLUMNS = {
    "odds_home": ["AvgH", "BbAvH", "B365H"],
    "odds_draw": ["AvgD", "BbAvD", "B365D"],
    "odds_away": ["AvgA", "BbAvA", "B365A"],
    "odds_over25": ["Avg>2.5", "BbAv>2.5", "B365>2.5"],
    "odds_under25": ["Avg<2.5", "BbAv<2.5", "B365<2.5"],
}

# Match statistics (for the match analysis only; the models don't use them).
# Missing for results added from the fixtures API.
STAT_COLUMNS = {"home_shots": "HS", "away_shots": "AS", "home_sot": "HST", "away_sot": "AST",
                "home_corners": "HC", "away_corners": "AC"}

OUTPUT_COLUMNS = [
    "date", "season", "league", "home_team", "away_team",
    "home_goals", "away_goals", "result", *ODDS_COLUMNS, *STAT_COLUMNS,
]


def season_label(code: str) -> str:
    """'2425' -> '2024/25'."""
    return f"20{code[:2]}/{code[2:]}"


def read_season(path: Path, league: str) -> pd.DataFrame:
    """Read one season file and return it in the clean format."""
    # Some files end with a trailing comma, which adds empty "Unnamed" columns.
    try:
        raw = pd.read_csv(path, encoding="utf-8-sig")
    except UnicodeDecodeError:
        raw = pd.read_csv(path, encoding="latin-1")
    raw = raw.dropna(subset=["HomeTeam", "AwayTeam"])  # drop blank rows

    df = pd.DataFrame({
        # Older files use 2-digit years (13/08/11), newer ones 4-digit (11/08/2017).
        "date": pd.to_datetime(raw["Date"], format="mixed", dayfirst=True),
        "season": season_label(path.stem),
        "league": LEAGUE_NAMES[league],
        "home_team": raw["HomeTeam"].map(clean_team_name),
        "away_team": raw["AwayTeam"].map(clean_team_name),
        "home_goals": pd.to_numeric(raw["FTHG"], errors="coerce"),
        "away_goals": pd.to_numeric(raw["FTAG"], errors="coerce"),
        "result": raw["FTR"],
    })

    for clean_col, options in ODDS_COLUMNS.items():
        source = next((c for c in options if c in raw.columns), None)
        df[clean_col] = pd.to_numeric(raw[source], errors="coerce") if source else float("nan")

    for clean_col, source in STAT_COLUMNS.items():
        df[clean_col] = pd.to_numeric(raw[source], errors="coerce") if source in raw.columns else float("nan")

    return df


def load_league(league: str) -> pd.DataFrame:
    """Combine every season of one league into one table."""
    files = sorted((RAW_DIR / league).glob("*.csv"))
    if not files:
        raise FileNotFoundError(f"No CSV files found in {RAW_DIR / league}")
    return pd.concat([read_season(f, league) for f in files], ignore_index=True)


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Drop unplayed / broken rows and duplicates, then sort by date."""
    df = df.dropna(subset=["date", "home_goals", "away_goals"])
    df = df[df["result"].isin(["H", "D", "A"])].copy()
    df["home_goals"] = df["home_goals"].astype(int)
    df["away_goals"] = df["away_goals"].astype(int)
    df = df.drop_duplicates(subset=["league", "date", "home_team", "away_team"])
    return df.sort_values(["date", "league", "home_team"]).reset_index(drop=True)[OUTPUT_COLUMNS]


def check(df: pd.DataFrame) -> list[str]:
    """Sanity checks. Returns a list of problems (empty list = all good)."""
    problems = []
    # The result letter must agree with the score.
    expected = pd.Series("D", index=df.index)
    expected[df["home_goals"] > df["away_goals"]] = "H"
    expected[df["home_goals"] < df["away_goals"]] = "A"
    bad = (expected != df["result"]).sum()
    if bad:
        problems.append(f"{bad} rows where result does not match the score")
    if (df["home_team"] == df["away_team"]).any():
        problems.append("a team plays itself")
    return problems


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # so "Süper Lig" prints correctly on Windows
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--league", default="premier_league", choices=list(LEAGUE_NAMES) + ["all"])
    args = parser.parse_args()

    leagues = list(LEAGUE_NAMES) if args.league == "all" else [args.league]
    df = clean(pd.concat([load_league(lg) for lg in leagues], ignore_index=True))

    problems = check(df)
    for p in problems:
        print("WARNING:", p)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT_PATH, index=False)

    print(f"\nSaved {len(df):,} matches to {OUT_PATH.relative_to(PROJECT_ROOT)}\n")
    summary = df.groupby(["league", "season"]).agg(
        matches=("result", "size"),
        teams=("home_team", "nunique"),
        home_win_pct=("result", lambda r: round((r == "H").mean() * 100, 1)),
        missing_odds=("odds_home", lambda o: int(o.isna().sum())),
    )
    print(summary.to_string())


if __name__ == "__main__":
    main()
