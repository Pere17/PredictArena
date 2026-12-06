"""Export fixtures and model predictions for the PredictArena website (web/).

The website never runs the models itself. After the scheduled jobs refresh the
fixtures (src.data.fixtures, src.data.nba), this script writes one JSON file:

    web/data/feed.json

with
  * football fixtures from data/predictarena.db and the predictions stored for
    them (frozen at kick-off), plus real form, head-to-head and league tables;
  * NBA games: upcoming ones predicted with the trained model, and the last few
    days of finished games with their pre-game prediction from the backtest;
  * model accuracy per sport and recent results, from the backtest files;
  * the latest sports headlines (scripts/fetch_news.py), tagged by team.

The file holds every prediction, so it stays on the server: the website only
sends a prediction to a browser after checking the visitor's plan.

Run:
    python -m scripts.export_web_feed
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from src.data import db
from src.data.load_football import LEAGUE_NAMES
from src.data.fixtures import match_history
from src.data.league_table import league_table

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "data" / "feed.json"
MODELS = ROOT / "models_saved"
RECENT_DAYS = 3


def _num(x, nd: int = 4):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    return round(float(x), nd)


def _iso(ts) -> str:
    return pd.Timestamp(ts).tz_convert("UTC").strftime("%Y-%m-%dT%H:%M:%SZ") if pd.Timestamp(ts).tzinfo \
        else pd.Timestamp(ts).strftime("%Y-%m-%dT%H:%M:%SZ")


# --------------------------------------------------------------------------
# Football
# --------------------------------------------------------------------------

def _team_results(matches: pd.DataFrame, team: str, before: pd.Timestamp, n: int = 5) -> list[str]:
    g = matches[((matches["home_team"] == team) | (matches["away_team"] == team)) & (matches["date"] < before)].tail(n)
    out = []
    for x in g.itertuples():
        gf, ga = (x.home_goals, x.away_goals) if x.home_team == team else (x.away_goals, x.home_goals)
        out.append("W" if gf > ga else "D" if gf == ga else "L")
    return out  # oldest first


def _team_games(matches: pd.DataFrame, team: str, before: pd.Timestamp, n: int = 10) -> list[str]:
    """Last n league games, newest first, as venue + goals for-against: "H2-1", "A0-0"."""
    g = matches[((matches["home_team"] == team) | (matches["away_team"] == team)) & (matches["date"] < before)].tail(n)
    out = []
    for x in g.iloc[::-1].itertuples():
        home = x.home_team == team
        gf, ga = (x.home_goals, x.away_goals) if home else (x.away_goals, x.home_goals)
        out.append(f"{'H' if home else 'A'}{int(gf)}-{int(ga)}")
    return out


def _last5(matches: pd.DataFrame, team: str, before: pd.Timestamp, names: dict, n: int = 5) -> list[dict]:
    """Last n league games, newest first: date, opponent, venue (H/A) and goals for/against."""
    g = matches[((matches["home_team"] == team) | (matches["away_team"] == team)) & (matches["date"] < before)].tail(n)
    out = []
    for x in g.iloc[::-1].itertuples():
        home = x.home_team == team
        opp = x.away_team if home else x.home_team
        gf, ga = (x.home_goals, x.away_goals) if home else (x.away_goals, x.home_goals)
        out.append({"date": x.date.strftime("%Y-%m-%d"), "opp": names.get(opp, opp), "venue": "H" if home else "A",
                    "gf": int(gf), "ga": int(ga)})
    return out


def _h2h(matches: pd.DataFrame, home: str, away: str, before: pd.Timestamp, names: dict) -> list[dict]:
    pair = {home, away}
    g = matches[matches["home_team"].isin(pair) & matches["away_team"].isin(pair) & (matches["date"] < before)].tail(5)
    rows = []
    for x in g.iloc[::-1].itertuples():
        winner = "home" if x.home_goals > x.away_goals else "away" if x.home_goals < x.away_goals else "draw"
        rows.append({"date": x.date.strftime("%Y-%m-%d"), "home": names.get(x.home_team, x.home_team),
                     "away": names.get(x.away_team, x.away_team),
                     "score": f"{int(x.home_goals)}-{int(x.away_goals)}", "winner": winner})
    return rows


def football() -> dict:
    with db.connect() as conn:
        fx = pd.read_sql_query(
            "SELECT f.*, p.model_name, p.p_home, p.p_draw, p.p_away, p.p_over, p.factors_json, "
            "p.ou_factors_json, p.predicted_at FROM fixtures f LEFT JOIN predictions p ON p.fixture_id = f.id "
            "ORDER BY f.kickoff_utc", conn)

    leagues, fixtures = {}, []
    for key in sorted(fx["league"].unique()):
        name = LEAGUE_NAMES.get(key, key)
        part = fx[fx["league"] == key]
        lm = match_history(key, part).copy()
        lm["date"] = pd.to_datetime(lm["date"])
        lm = lm.sort_values("date")
        names = dict(zip(part["home_team"], part["home_api"])) | dict(zip(part["away_team"], part["away_api"]))
        table = league_table(lm) if len(lm) else pd.DataFrame()
        leagues[key] = {
            "name": name,
            "table": [{"pos": int(r.Pos), "team": names.get(r.Team, r.Team), "key": r.Team, "p": int(r.P),
                       "w": int(r.W), "d": int(r.D), "l": int(r.L), "gf": int(r.GF), "ga": int(r.GA),
                       "pts": int(r.Pts)} for r in table.itertuples()],
        }
        for f in part.itertuples():
            ko = pd.Timestamp(f.kickoff_utc).tz_localize(None)
            pred = None
            if f.p_home is not None and not pd.isna(f.p_home):
                pred = {"model": f.model_name, "pHome": _num(f.p_home), "pDraw": _num(f.p_draw),
                        "pAway": _num(f.p_away), "pOver": _num(f.p_over),
                        "factors": json.loads(f.factors_json or "[]"),
                        "ouFactors": json.loads(f.ou_factors_json or "[]"),
                        "predictedAt": f.predicted_at}
            fixtures.append({
                "id": f"fb-{f.id}", "league": key, "season": f.season, "kickoff": f.kickoff_utc,
                "status": f.status, "home": f.home_api, "away": f.away_api,
                "homeKey": f.home_team, "awayKey": f.away_team,
                "score": None if pd.isna(f.home_goals) else [int(f.home_goals), int(f.away_goals)],
                "form": {"home": _team_results(lm, f.home_team, ko), "away": _team_results(lm, f.away_team, ko)},
                "h2h": _h2h(lm, f.home_team, f.away_team, ko, names),
                "recent": {"home": _team_games(lm, f.home_team, ko), "away": _team_games(lm, f.away_team, ko)},
                "last5": {"home": _last5(lm, f.home_team, ko, names), "away": _last5(lm, f.away_team, ko, names)},
                "prediction": pred,
            })
    return {"leagues": leagues, "fixtures": fixtures}


# --------------------------------------------------------------------------
# NBA
# --------------------------------------------------------------------------

def nba() -> dict:
    from src.models import predict_nba as pn
    if not pn.is_available():
        return {"standings": [], "games": []}
    games, done, state = pn.history()
    bundle = pn.load_bundle()
    table = pn.standings(done, state)
    records = {r.Team: f"{r.W}-{r.L}" for r in table.itertuples()}
    positions = {r.Team: int(r.Pos) for r in table.itertuples()}

    def form(team: str, before: pd.Timestamp) -> list[str]:
        g = done[((done["home_team"] == team) | (done["away_team"] == team)) & (done["date"] < before)].tail(5)
        return ["W" if (x.home_team == team) == bool(x.home_win) else "L" for x in g.itertuples()]

    def last5(team: str, before: pd.Timestamp) -> list[dict]:
        g = done[((done["home_team"] == team) | (done["away_team"] == team)) & (done["date"] < before)].tail(5)
        out = []
        for x in g.iloc[::-1].itertuples():
            home = x.home_team == team
            gf, ga = (x.home_pts, x.away_pts) if home else (x.away_pts, x.home_pts)
            out.append({"date": pd.Timestamp(x.date).strftime("%Y-%m-%d"), "opp": x.away_team if home else x.home_team,
                        "venue": "H" if home else "A", "gf": int(gf), "ga": int(ga)})
        return out

    out = []
    now = pd.Timestamp.now(tz="UTC")
    up = pn.upcoming(games, state, now)
    up = up[up["tipoff_utc"] < now + timedelta(days=8)] if len(up) else up
    for g in up.itertuples() if len(up) else []:
        feats = up.loc[g.Index].to_dict()
        r = pn.predict(bundle, feats, g.home_team, g.away_team)
        day = pd.Timestamp(g.tipoff_utc).tz_convert(None).normalize()
        out.append({
            "id": f"nba-{g.game_id}", "tipoff": _iso(g.tipoff_utc), "status": "scheduled",
            "home": g.home_team, "away": g.away_team, "score": None,
            "record": {"home": records.get(g.home_team), "away": records.get(g.away_team)},
            "rank": {"home": positions.get(g.home_team), "away": positions.get(g.away_team)},
            "form": {"home": form(g.home_team, day), "away": form(g.away_team, day)},
            "last5": {"home": last5(g.home_team, day), "away": last5(g.away_team, day)},
            "prediction": {"pHome": _num(r["probs"][g.home_team]),
                           "factors": [{"factor": x.factor, "push": _num(x.push), "detail": x.detail}
                                       for x in r["factors"].itertuples()]},
        })

    # Finished games of the last few days, with the prediction the model makes from the
    # features known before tip-off (the backtest file only updates when the model is retrained).
    recent_done = done[done["date"] > done["date"].max() - timedelta(days=RECENT_DAYS)]
    for x in recent_done.itertuples():
        try:
            p_home = pn.predict(bundle, recent_done.loc[x.Index].to_dict(), x.home_team, x.away_team)["probs"][x.home_team]
        except Exception:
            continue
        out.append({
            "id": f"nba-{x.game_id}", "tipoff": _iso(x.tipoff_utc), "status": "final",
            "home": x.home_team, "away": x.away_team, "score": [int(x.home_pts), int(x.away_pts)],
            "record": {"home": records.get(x.home_team), "away": records.get(x.away_team)},
            "rank": {"home": positions.get(x.home_team), "away": positions.get(x.away_team)},
            "form": {"home": form(x.home_team, x.date), "away": form(x.away_team, x.date)},
            "last5": {"home": last5(x.home_team, x.date), "away": last5(x.away_team, x.date)},
            "prediction": {"pHome": _num(p_home), "factors": []},
        })
    standings = [{"pos": int(r.Pos), "team": r.Team, "w": int(r.W), "l": int(r.L),
                  "pct": 0 if pd.isna(r[4]) else _num(r[4], 3)} for r in table.itertuples(index=False)]
    return {"standings": standings, "games": sorted(out, key=lambda g: g["tipoff"])}


# --------------------------------------------------------------------------
# Accuracy + recent results (backtests: predictions made before each game)
# --------------------------------------------------------------------------

def _window(df: pd.DataFrame, days: int = 30, min_n: int = 150) -> tuple[pd.DataFrame, str]:
    end = df["date"].max()
    w = df[df["date"] > end - timedelta(days=days)]
    if len(w) >= min_n:
        return w, f"last {days} days to {end:%d %b %Y}"
    w = df.tail(500)
    return w, f"latest {len(w)} predictions to {end:%b %Y}"


def accuracy() -> tuple[list[dict], list[dict]]:
    rows, recent = [], []
    fb = pd.concat([pd.read_csv(p, parse_dates=["date"]) for p in MODELS.glob("football_*_backtest.csv")],
                   ignore_index=True).sort_values("date")
    sources = {
        "football": ("Football", fb),
        "basketball": ("Basketball", pd.read_csv(MODELS / "nba_backtest.csv", parse_dates=["date"])),
        "tennis": ("Tennis", pd.concat([pd.read_csv(MODELS / f"tennis_{t}_backtest.csv", parse_dates=["date"])
                                       for t in ("atp", "wta")], ignore_index=True).sort_values("date")),
        "golf": ("Golf", pd.read_csv(MODELS / "golf_backtest_h2h.csv", parse_dates=["date"])),
    }
    for sport, (label, df) in sources.items():
        w, window = _window(df)
        rows.append({"sport": sport, "label": label, "pct": round(100 * w["correct"].mean()), "n": int(len(w)),
                     "window": window})

    for x in fb.tail(3).iloc[::-1].itertuples():
        pick = {"H": f"{x.home_team} win", "D": "Draw", "A": f"{x.away_team} win"}[x.predicted]
        recent.append({"sport": "football", "match": f"{x.home_team} {x.home_goals}-{x.away_goals} {x.away_team}",
                       "pick": pick, "hit": bool(x.correct), "date": x.date.strftime("%Y-%m-%d")})
    bt = sources["basketball"][1]
    for x in bt.tail(2).iloc[::-1].itertuples():
        fav = x.home_team if x.p_home >= 0.5 else x.away_team
        recent.append({"sport": "basketball", "match": f"{x.away_team} {x.away_pts}-{x.home_pts} {x.home_team}",
                       "pick": f"{fav} win", "hit": bool(x.correct), "date": x.date.strftime("%Y-%m-%d")})
    return rows, recent


def main() -> None:
    acc, recent = accuracy()
    try:
        from scripts.fetch_logos import ensure_logos
        logos = ensure_logos()  # network only when missing or a month old
    except Exception as err:  # logos are optional: never block the data refresh
        print(f"logos skipped: {err}")
        logos = {}
    fb, nb = football(), nba()
    try:
        from scripts.fetch_news import fetch_news, team_matchers
        pairs = {(f[side], f[side + "Key"]) for f in fb["fixtures"] for side in ("home", "away")}
        nba_names = {g[side] for g in nb["games"] for side in ("home", "away")} | {r["team"] for r in nb["standings"]}
        news = fetch_news(team_matchers(sorted(pairs), sorted(nba_names)))
    except Exception as err:  # news is optional: never block the data refresh
        print(f"news skipped: {err}")
        news = []
    feed = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "football": fb,
        "nba": nb,
        "accuracy": acc,
        "recent": recent,
        "logos": {g: logos.get(g, {}) for g in ("football", "nba", "leagues")},
        "news": news,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(feed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(OUT)  # atomic: the website never reads a half-written file
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(feed['football']['fixtures'])} football fixtures, "
          f"{len(feed['nba']['games'])} NBA games, {len(news)} headlines")


if __name__ == "__main__":
    main()
