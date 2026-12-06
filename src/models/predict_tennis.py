"""Predict a tennis match and explain it.

The model is a logistic regression with no intercept, so each factor's push is
exactly weight x value (on the log-odds scale) and two equal players get 50%.
These pushes are the SHAP values of this model relative to "two equal players".
"""

from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from src.data.load_tennis import TOUR_NAMES, load
from src.features.tennis_features import MODEL_FEATURES, TennisState, build_features

MODELS_DIR = Path(__file__).resolve().parents[2] / "models_saved"
ACTIVE_DAYS = 365  # players listed on the website: played in the last year of data

FACTORS = {
    "Overall strength (Elo)": "elo_diff",
    "Strength on this surface": "surface_elo_diff",
    "World ranking": "rank_diff",
    "Recent form": "form_diff",
    "Head-to-head": "h2h_balance",
}


def available_tours() -> dict[str, str]:
    return {k: v for k, v in TOUR_NAMES.items() if (MODELS_DIR / f"tennis_{k}.joblib").exists()}


def load_bundle(tour: str) -> dict:
    return joblib.load(MODELS_DIR / f"tennis_{tour}.joblib")


def load_backtest(tour: str) -> pd.DataFrame:
    return pd.read_csv(MODELS_DIR / f"tennis_{tour}_backtest.csv", parse_dates=["date"])


def history(tour: str) -> tuple[pd.DataFrame, TennisState]:
    """All matches and the ratings after the last one (a few seconds; the website caches it)."""
    return build_features(load(tour))


def active_players(matches: pd.DataFrame, state: TennisState) -> list[str]:
    """Players with a match in the last year of data, strongest (Elo) first."""
    cutoff = matches["date"].max() - pd.Timedelta(days=ACTIVE_DAYS)
    names = [p for p, d in state.last_date.items() if d >= cutoff]
    return sorted(names, key=lambda p: -state.elo[p])


def predict(bundle: dict, state: TennisState, a: str, b: str, surface: str) -> dict:
    feats = state.features(a, b, surface)
    x = pd.DataFrame([feats])[MODEL_FEATURES]
    p_a = float(bundle["model"].predict_proba(x)[0, 1])
    weights = bundle["model"][-1].coef_[0] / bundle["model"][0].scale_
    push = weights * x.iloc[0].to_numpy()          # towards player a (log-odds)
    w = bundle.get("recent_weight", 0.0)
    if w:  # half long-term strength, half recent results (src/models/blend.py)
        xr = pd.DataFrame([feats])[bundle["recent_features"]]
        p_a = (1 - w) * p_a + w * float(bundle["recent_model"].predict_proba(xr)[0, 1])
        rw = bundle["recent_model"][-1].coef_[0] / bundle["recent_model"][0].scale_
        push = (1 - w) * push
        for col, val in zip(bundle["recent_features"], rw * xr.iloc[0].to_numpy()):
            push[MODEL_FEATURES.index(col)] += w * val
    favourite = a if p_a >= 0.5 else b
    sign = 1 if favourite == a else -1
    factors = pd.DataFrame([
        {"factor": name, "push": float(sign * push[MODEL_FEATURES.index(col)]),
         "detail": describe(name, feats, a, b, surface)}
        for name, col in FACTORS.items()
    ]).sort_values("push", key=abs, ascending=False, ignore_index=True)
    return {"probs": {a: p_a, b: 1 - p_a}, "favourite": favourite, "factors": factors, "features": feats}


def _rank(r) -> str:
    return "unranked" if r >= 1500 else f"no. {int(r)}"


def describe(factor: str, f: dict, a: str, b: str, surface: str) -> str:
    if factor == "Overall strength (Elo)":
        return f"Elo rating: {a} {f['p1_elo']:.0f}, {b} {f['p2_elo']:.0f}"
    if factor == "Strength on this surface":
        return f"{surface}-court Elo: {a} {f['p1_surface_elo']:.0f}, {b} {f['p2_surface_elo']:.0f}"
    if factor == "World ranking":
        return f"Ranking at their last match: {a} {_rank(f['p1_rank_now'])}, {b} {_rank(f['p2_rank_now'])}"
    if factor == "Recent form":
        return (f"Wins in the last {max(f['p1_form_games'], f['p2_form_games'])} matches: "
                f"{a} {f['p1_form_won']} of {f['p1_form_games']}, {b} {f['p2_form_won']} of {f['p2_form_games']}")
    if factor == "Head-to-head":
        if f["p1_h2h"] + f["p2_h2h"] == 0:
            return "They have never played each other on tour (since 2000)"
        return f"Head-to-head: {a} {f['p1_h2h']} wins, {b} {f['p2_h2h']} wins"
    return ""


def last_results(matches: pd.DataFrame, player: str, n: int = 5) -> pd.DataFrame:
    games = matches[(matches["p1"] == player) | (matches["p2"] == player)].tail(n)
    rows = []
    for _, g in games.iloc[::-1].iterrows():
        is_p1 = g["p1"] == player
        won = bool(g["p1_won"]) == is_p1
        rows.append({"Date": g["date"].strftime("%b %Y"), "Tournament": f"{g['tourney']} ({g['round']})",
                     "Surface": g["surface"], "Opponent": g["p2"] if is_p1 else g["p1"],
                     "Result": "W" if won else "L", "Score": g["score"]})
    return pd.DataFrame(rows)


def meetings(matches: pd.DataFrame, a: str, b: str, n: int = 10) -> pd.DataFrame:
    games = matches[((matches["p1"] == a) & (matches["p2"] == b)) | ((matches["p1"] == b) & (matches["p2"] == a))]
    rows = [{"Date": g["date"].strftime("%b %Y"), "Tournament": f"{g['tourney']} ({g['round']})",
             "Surface": g["surface"], "Winner": g["p1"] if g["p1_won"] else g["p2"], "Score": g["score"]}
            for _, g in games.tail(n).iloc[::-1].iterrows()]
    return pd.DataFrame(rows)


def probability_check(bundle: dict, state: TennisState, a: str, b: str, surface: str) -> float:
    """P(a beats b) + P(b beats a); should be exactly 1 (used in tests)."""
    return predict(bundle, state, a, b, surface)["probs"][a] + predict(bundle, state, b, a, surface)["probs"][b]
