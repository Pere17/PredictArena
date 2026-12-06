"""Predict an NBA game and explain it.

Logistic regression: chance = starting point (home court) + weight x value for each
factor (log-odds). Those pushes are the SHAP values of this model relative to
"two equal, equally rested teams".
"""

from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from src.data.nba import finished, load_all
from src.features.nba_features import MODEL_FEATURES, NBAState, build_features, upcoming_features

MODELS_DIR = Path(__file__).resolve().parents[2] / "models_saved"
FACTORS = {"Team strength (Elo)": ["elo_diff"], "Recent form": ["form_diff"], "Rest": ["rest_diff", "b2b_diff"]}


def is_available() -> bool:
    return (MODELS_DIR / "nba.joblib").exists()


def load_bundle() -> dict:
    return joblib.load(MODELS_DIR / "nba.joblib")


def load_backtest() -> pd.DataFrame:
    return pd.read_csv(MODELS_DIR / "nba_backtest.csv", parse_dates=["date"])


def history() -> tuple[pd.DataFrame, pd.DataFrame, NBAState]:
    """(all games incl. scheduled, finished games with features, ratings now)."""
    games = load_all()
    done, state = build_features(finished(games))
    return games, done, state


def upcoming(games: pd.DataFrame, state: NBAState, now: pd.Timestamp | None = None) -> pd.DataFrame:
    now = now or pd.Timestamp.now(tz="UTC")
    sched = games[(games["status"] == "scheduled") & (games["tipoff_utc"] > now)]
    return upcoming_features(state, sched) if len(sched) else sched


def teams(games: pd.DataFrame) -> list[str]:
    return sorted(set(games["home_team"]) | set(games["away_team"]))


def predict(bundle: dict, feats: dict, home: str, away: str) -> dict:
    x = pd.DataFrame([feats])[MODEL_FEATURES]
    p_home = float(bundle["model"].predict_proba(x)[0, 1])
    weights = bundle["model"][-1].coef_[0] / bundle["model"][0].scale_
    push = pd.Series(weights * x.iloc[0].to_numpy(), index=MODEL_FEATURES)
    home_court = float(bundle["model"][-1].intercept_[0])
    w = bundle.get("recent_weight", 0.0)
    if w:  # half long-term strength, half recent results (src/models/blend.py)
        rm, cols = bundle["recent_model"], bundle["recent_features"]
        xr = pd.DataFrame([feats])[cols]
        p_home = (1 - w) * p_home + w * float(rm.predict_proba(xr)[0, 1])
        recent = pd.Series(rm[-1].coef_[0] / rm[0].scale_ * xr.iloc[0].to_numpy(), index=cols)
        push = ((1 - w) * push).add(w * recent, fill_value=0)
        home_court = (1 - w) * home_court + w * float(rm[-1].intercept_[0])
    favourite = home if p_home >= 0.5 else away
    sign = 1 if favourite == home else -1
    rows = [{"factor": "Home court", "push": sign * home_court,
             "detail": f"{home} play at home. Home teams won {bundle.get('home_rate', 0.56):.0%} of games in the last 5 seasons"}]
    rows += [{"factor": name, "push": sign * float(push[cols].sum()), "detail": describe(name, feats, home, away)}
             for name, cols in FACTORS.items()]
    factors = pd.DataFrame(rows).sort_values("push", key=abs, ascending=False, ignore_index=True)
    return {"probs": {home: p_home, away: 1 - p_home}, "favourite": favourite, "factors": factors}


def describe(factor: str, f: dict, home: str, away: str) -> str:
    if factor == "Team strength (Elo)":
        return f"Elo rating: {home} {f['h_elo']:.0f}, {away} {f['a_elo']:.0f}"
    if factor == "Recent form":
        if not (f["h_form_games"] and f["a_form_games"]):
            return "Too early in the season for recent form"
        return (f"Average points margin, last {max(f['h_form_games'], f['a_form_games'])} games: "
                f"{home} {f['h_form']:+.1f}, {away} {f['a_form']:+.1f}")
    if factor == "Rest":
        def r(days):
            return "back-to-back (played yesterday)" if days == 0 else f"{days}+ days" if days >= 4 else \
                f"{days} day{'s' if days != 1 else ''}"
        return f"Rest before the game: {home} {r(f['h_rest'])}, {away} {r(f['a_rest'])}"
    return ""


def last_results(done: pd.DataFrame, team: str, n: int = 5) -> pd.DataFrame:
    g = done[(done["home_team"] == team) | (done["away_team"] == team)].tail(n).iloc[::-1]
    rows = []
    for _, x in g.iterrows():
        home = x["home_team"] == team
        pf, pa = (x["home_pts"], x["away_pts"]) if home else (x["away_pts"], x["home_pts"])
        rows.append({"Date": x["date"].strftime("%d %b %Y"),
                     "Opponent": (x["away_team"] if home else x["home_team"]) + (" (H)" if home else " (A)"),
                     "Score": f"{pf}-{pa}", "Result": "W" if pf > pa else "L"})
    return pd.DataFrame(rows)


def standings(done: pd.DataFrame, state: NBAState) -> pd.DataFrame:
    """This season's win-loss records."""
    season = done[done["season"] == done["season"].max()]
    rows = []
    for team in teams(season):
        g = season[(season["home_team"] == team) | (season["away_team"] == team)]
        won = int(((g["home_team"] == team) & (g["home_win"] == 1)).sum()
                  + ((g["away_team"] == team) & (g["home_win"] == 0)).sum())
        rows.append({"Team": team, "W": won, "L": len(g) - won, "Win %": won / len(g) if len(g) else np.nan,
                     "Elo": round(state.elo[team])})
    t = pd.DataFrame(rows).sort_values(["Win %", "Elo"], ascending=False, ignore_index=True)
    t.insert(0, "Pos", range(1, len(t) + 1))
    return t
