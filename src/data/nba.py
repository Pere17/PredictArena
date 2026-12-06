"""NBA games: your Kaggle file (2003/04 to Dec 2022) plus fresh seasons from the
free official NBA stats site (nba_api, no key needed), 2022/23 to today, including
this season's upcoming games.

Only regular season, play-in and playoff games (no pre-season or All-Star games).
Team names are today's franchise names (e.g. the Seattle SuperSonics' history
counts for the Oklahoma City Thunder), using the official team IDs.

Run (also done by scripts/update_fixtures.bat):
    python -m src.data.nba            # refresh the current season, show a summary
    python -m src.data.nba --all      # re-download every season from 2022/23

The NBA stats site often refuses cloud servers (GitHub Actions). When it does, this
season's results, upcoming games and box scores come from ESPN's public scoreboard
instead (checked game by game against the NBA's own data: same games and scores).
"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parents[2] / "data" / "nba"
KAGGLE_FILE = DATA_DIR / "kaggle_games.csv"
FIRST_API_SEASON = 2022          # 2022/23: the Kaggle file stops in Dec 2022
KEEP_TYPES = {"2": "Regular season", "4": "Playoffs", "5": "Play-in", "6": "NBA Cup final"}
LOG_DIR = Path(__file__).resolve().parents[2] / "logs"
log = logging.getLogger("nba")
COLUMNS = ["game_id", "date", "tipoff_utc", "season", "game_type", "home_id", "away_id",
           "home_pts", "away_pts", "status"]


def team_names() -> dict[int, str]:
    from nba_api.stats.static import teams
    return {t["id"]: t["full_name"] for t in teams.get_teams()}


def season_label(start_year: int) -> str:
    return f"{start_year}/{str(start_year + 1)[-2:]}"


def current_season(today: pd.Timestamp | None = None) -> int:
    today = today or pd.Timestamp.today()
    return today.year if today.month >= 9 else today.year - 1


def load_kaggle() -> pd.DataFrame:
    g = pd.read_csv(KAGGLE_FILE).drop_duplicates("GAME_ID").dropna(subset=["PTS_home", "PTS_away"])
    kind = g["GAME_ID"].astype(str).str[0]
    g = g[kind.isin(KEEP_TYPES) & (g["SEASON"] < FIRST_API_SEASON)]
    return pd.DataFrame({
        "game_id": g["GAME_ID"].astype(str).str.zfill(10), "date": pd.to_datetime(g["GAME_DATE_EST"]),
        "tipoff_utc": pd.NaT, "season": g["SEASON"].astype(int),
        "game_type": g["GAME_ID"].astype(str).str[0].map(KEEP_TYPES),
        "home_id": g["HOME_TEAM_ID"].astype(int), "away_id": g["VISITOR_TEAM_ID"].astype(int),
        "home_pts": g["PTS_home"].astype(int), "away_pts": g["PTS_away"].astype(int), "status": "final",
    })


def fetch_season(start_year: int) -> pd.DataFrame:
    """Every game of one season (finished and upcoming) from the official schedule."""
    from nba_api.stats.endpoints import scheduleleaguev2
    s = scheduleleaguev2.ScheduleLeagueV2(season=f"{start_year}-{str(start_year + 1)[-2:]}",
                                          league_id="00", timeout=60).get_data_frames()[0]
    kind = s["gameId"].str[2]
    s = s[kind.isin(KEEP_TYPES) & s["homeTeam_teamId"].gt(0) & s["awayTeam_teamId"].gt(0)]
    final = s["gameStatus"] == 3
    return pd.DataFrame({
        "game_id": s["gameId"], "date": pd.to_datetime(s["gameDate"], format="%m/%d/%Y %H:%M:%S"),
        "tipoff_utc": pd.to_datetime(s["gameDateTimeUTC"], utc=True, errors="coerce"),
        "season": start_year, "game_type": s["gameId"].str[2].map(KEEP_TYPES),
        "home_id": s["homeTeam_teamId"].astype(int), "away_id": s["awayTeam_teamId"].astype(int),
        "home_pts": s["homeTeam_score"].where(final), "away_pts": s["awayTeam_score"].where(final),
        "status": final.map({True: "final", False: "scheduled"}),
    })


BOX_COLUMNS = ["GAME_ID", "TEAM_ID", "GAME_DATE", "PTS", "FG_PCT", "FG3_PCT", "FT_PCT", "REB", "AST", "TOV", "STL",
               "BLK"]


def fetch_box(start_year: int) -> pd.DataFrame:
    """Team box scores (shooting, rebounds, assists, turnovers) for every game of a season.
    Used by the match analysis only; the model doesn't use them."""
    from nba_api.stats.endpoints import leaguegamefinder
    label = f"{start_year}-{str(start_year + 1)[-2:]}"
    parts = []
    for kind in ("Regular Season", "PlayIn", "Playoffs"):
        g = leaguegamefinder.LeagueGameFinder(season_nullable=label, league_id_nullable="00",
                                              season_type_nullable=kind, timeout=60).get_data_frames()[0]
        parts.append(g)
        time.sleep(1.5)
    box = pd.concat(parts, ignore_index=True)
    return box[[c for c in BOX_COLUMNS if c in box.columns]].drop_duplicates(["GAME_ID", "TEAM_ID"])


def box_file(start_year: int) -> Path:
    return DATA_DIR / f"box_{start_year}.csv"


def load_box() -> pd.DataFrame:
    """All saved team box scores (empty if none downloaded yet)."""
    files = sorted(DATA_DIR.glob("box_*.csv"))
    if not files:
        return pd.DataFrame(columns=["game_id", "team_id"])
    box = pd.concat((pd.read_csv(f, dtype={"GAME_ID": str}) for f in files), ignore_index=True)
    box.columns = [c.lower() for c in box.columns]
    return box


# ---------------- ESPN fallback (when stats.nba.com blocks us) ----------------

ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
ESPN_ABBR = {"NY": "NYK", "GS": "GSW", "UTAH": "UTA", "WSH": "WAS", "NO": "NOP", "SA": "SAS"}
ESPN_TYPES = {2: "Regular season", 3: "Playoffs", 5: "Play-in"}


def _espn_team_ids() -> dict[str, int]:
    from nba_api.stats.static import teams
    return {t["abbreviation"]: t["id"] for t in teams.get_teams()}


def _espn_day(day: pd.Timestamp, ids: dict[str, int]) -> list[dict]:
    """One US (Eastern) date of ESPN's scoreboard as rows in our format, plus the ESPN event id."""
    import requests
    r = requests.get(f"{ESPN}/scoreboard", params={"dates": day.strftime("%Y%m%d"), "limit": 100}, timeout=30)
    r.raise_for_status()
    rows = []
    for e in r.json().get("events", []):
        kind = ESPN_TYPES.get(e.get("season", {}).get("type"))
        comp = e["competitions"][0]
        side = {c["homeAway"]: c for c in comp["competitors"]}
        home = ids.get(ESPN_ABBR.get(side["home"]["team"]["abbreviation"], side["home"]["team"]["abbreviation"]))
        away = ids.get(ESPN_ABBR.get(side["away"]["team"]["abbreviation"], side["away"]["team"]["abbreviation"]))
        if not kind or not home or not away:
            continue  # All-Star, pre-season or an unknown team
        final = comp["status"]["type"].get("completed", False)
        rows.append({"espn_id": e["id"], "date": day.normalize(), "tipoff_utc": pd.Timestamp(e["date"]),
                     "game_type": kind, "home_id": home, "away_id": away,
                     "home_pts": float(side["home"]["score"]) if final else float("nan"),
                     "away_pts": float(side["away"]["score"]) if final else float("nan"),
                     "status": "final" if final else "scheduled"})
    return rows


def update_from_espn(start_year: int, saved: pd.DataFrame, days_ahead: int = 8) -> tuple[pd.DataFrame, list[dict]]:
    """Fill in results and upcoming games of the saved season file from ESPN.
    Games are matched on date + home + away and keep the NBA's game id; games the file
    doesn't have yet (Cup knockouts, play-in, playoffs) are added with an "E" + ESPN id.
    Returns the updated season and the finished games seen (for box scores)."""
    ids = _espn_team_ids()
    g = saved.copy()
    g["date"] = pd.to_datetime(g["date"]).dt.normalize()
    g["tipoff_utc"] = pd.to_datetime(g["tipoff_utc"], utc=True, errors="coerce")
    today = pd.Timestamp.today().normalize()
    open_past = g.loc[(g["status"] != "final") & (g["date"] <= today), "date"]
    start = min(open_past.min(), today - pd.Timedelta(days=2)) if len(open_past) else today - pd.Timedelta(days=2)
    seen = []
    for day in pd.date_range(start, today + pd.Timedelta(days=days_ahead)):
        rows = _espn_day(day, ids)
        for row in rows:
            hit = (g["date"] == row["date"]) & (g["home_id"] == row["home_id"]) & (g["away_id"] == row["away_id"])
            if hit.any():
                i = g.index[hit][0]
                g.loc[i, ["tipoff_utc", "home_pts", "away_pts", "status"]] = [row["tipoff_utc"], row["home_pts"], row["away_pts"], row["status"]]
                row["game_id"] = g.loc[i, "game_id"]
            else:
                row["game_id"] = f"E{row['espn_id']}"
                g = pd.concat([g, pd.DataFrame([{**{c: row.get(c) for c in COLUMNS}, "season": start_year}])], ignore_index=True)
            if row["status"] == "final":
                seen.append(row)
        time.sleep(0.3)
    g["tipoff_utc"] = pd.to_datetime(g["tipoff_utc"], utc=True, errors="coerce")
    return g[COLUMNS].sort_values(["date", "game_id"], ignore_index=True), seen


def box_from_espn(finished_games: list[dict], saved: pd.DataFrame) -> pd.DataFrame:
    """Team box scores from ESPN for finished games the saved file doesn't have yet."""
    import requests
    ids = _espn_team_ids()
    have = set(saved["GAME_ID"].astype(str)) if len(saved) else set()
    rows = []
    for game in finished_games:
        if str(game["game_id"]) in have:
            continue
        r = requests.get(f"{ESPN}/summary", params={"event": game["espn_id"]}, timeout=30)
        if not r.ok:
            continue
        for t in r.json().get("boxscore", {}).get("teams", []):
            st = {x["name"]: x["displayValue"] for x in t.get("statistics", [])}
            team = ids.get(ESPN_ABBR.get(t["team"]["abbreviation"], t["team"]["abbreviation"]))
            if not team or not st:
                continue

            def pct(key: str) -> float:
                made, att = (int(v) for v in st[key].split("-"))
                return round(made / att, 3) if att else float("nan")
            pts = game["home_pts"] if team == game["home_id"] else game["away_pts"]
            rows.append({"GAME_ID": game["game_id"], "TEAM_ID": team, "GAME_DATE": game["date"].strftime("%Y-%m-%d"),
                         "PTS": int(pts), "FG_PCT": pct("fieldGoalsMade-fieldGoalsAttempted"),
                         "FG3_PCT": pct("threePointFieldGoalsMade-threePointFieldGoalsAttempted"),
                         "FT_PCT": pct("freeThrowsMade-freeThrowsAttempted"), "REB": int(st["totalRebounds"]),
                         "AST": int(st["assists"]), "TOV": int(st["turnovers"]), "STL": int(st["steals"]),
                         "BLK": int(st["blocks"])})
        time.sleep(0.3)
    return pd.concat([saved, pd.DataFrame(rows, columns=BOX_COLUMNS)], ignore_index=True) if rows else saved


def season_file(start_year: int) -> Path:
    return DATA_DIR / f"api_{start_year}.csv"


def update(all_seasons: bool = False) -> None:
    """Download the current season (and older API seasons if missing or --all).
    On any error: log it and keep the files we already have."""
    LOG_DIR.mkdir(exist_ok=True)
    logging.basicConfig(filename=LOG_DIR / "nba.log", level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(message)s")
    now = current_season()
    espn_finished: list[dict] = []
    for year in range(FIRST_API_SEASON, now + 1):
        path = season_file(year)
        if path.exists() and year < now and not all_seasons:
            continue
        try:
            games = fetch_season(year)
            games.to_csv(path, index=False)
            log.info("season %s: %d games saved", season_label(year), len(games))
            print(f"{season_label(year)}: {len(games)} games ({(games['status'] == 'final').sum()} finished)")
        except Exception as err:  # network down, blocked, site changed...
            log.warning("season %s: download failed (%s), keeping saved file", season_label(year), err)
            print(f"{season_label(year)}: download failed ({err.__class__.__name__})", end="")
            if year == now and path.exists():
                try:
                    games, espn_finished = update_from_espn(year, pd.read_csv(path, dtype={"game_id": str}))
                    games.to_csv(path, index=False)
                    log.info("season %s: %d games saved from ESPN", season_label(year), len(games))
                    print(f"; ESPN instead: {len(games)} games ({(games['status'] == 'final').sum()} finished)")
                except Exception as err2:
                    log.warning("season %s: ESPN failed too (%s)", season_label(year), err2)
                    print(f"; ESPN failed too ({err2.__class__.__name__}), keeping saved data")
            else:
                print(", keeping saved data")
        time.sleep(1.5)  # be polite
    # Box scores for this season and last season (for the match analysis).
    for year in (now - 1, now):
        path = box_file(year)
        if path.exists() and year < now and not all_seasons:
            continue
        try:
            box = fetch_box(year)
            box.to_csv(path, index=False)
            log.info("box scores %s: %d team games saved", season_label(year), len(box))
            print(f"{season_label(year)} box scores: {len(box)} team games")
        except Exception as err:
            log.warning("box scores %s: download failed (%s), keeping saved file", season_label(year), err)
            if year == now and espn_finished and path.exists():
                saved = pd.read_csv(path, dtype={"GAME_ID": str})
                box = box_from_espn(espn_finished, saved)
                box.to_csv(path, index=False)
                print(f"{season_label(year)} box scores: ESPN added {len(box) - len(saved)} team games")
            else:
                print(f"{season_label(year)} box scores: download failed, keeping saved data ({err.__class__.__name__})")


def load_all() -> pd.DataFrame:
    """Every game (finished and upcoming) with team names, in date order."""
    parts = [load_kaggle()]
    for path in sorted(DATA_DIR.glob("api_*.csv")):
        parts.append(pd.read_csv(path, dtype={"game_id": str}, parse_dates=["date", "tipoff_utc"]))
    games = pd.concat(parts, ignore_index=True)
    games["tipoff_utc"] = pd.to_datetime(games["tipoff_utc"], utc=True, errors="coerce")
    names = team_names()
    games["home_team"] = games["home_id"].map(names)
    games["away_team"] = games["away_id"].map(names)
    games = games.dropna(subset=["home_team", "away_team"])
    games["season_label"] = games["season"].map(season_label)
    return games.sort_values(["date", "game_id"], ignore_index=True)


def finished(games: pd.DataFrame) -> pd.DataFrame:
    out = games[games["status"] == "final"].copy()
    out[["home_pts", "away_pts"]] = out[["home_pts", "away_pts"]].astype(int)
    out["home_win"] = (out["home_pts"] > out["away_pts"]).astype(int)
    return out.reset_index(drop=True)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--all", action="store_true", help="re-download every season from 2022/23")
    args = parser.parse_args()
    update(args.all)
    games = load_all()
    done = finished(games)
    print(f"\n{len(done):,} finished games, {done['date'].min():%d %b %Y} to {done['date'].max():%d %b %Y}; "
          f"{(games['status'] == 'scheduled').sum()} upcoming. Home teams won {done['home_win'].mean():.1%}.")
    print(done.groupby("season_label").size().to_string())


if __name__ == "__main__":
    main()
