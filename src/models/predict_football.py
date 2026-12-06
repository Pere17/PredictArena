"""Predict a football fixture and explain the prediction with SHAP.

SHAP splits a prediction into pushes from each feature: "team strength pushed
the home-win chance up, head-to-head pushed it down", and so on. We add the
pushes of related features together so the explanation reads as 5 factors.
"""

from __future__ import annotations

from datetime import date as Date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap

from src.data.load_football import LEAGUE_NAMES
from src.features.football_features import features_for_fixtures

MODELS_DIR = Path(__file__).resolve().parents[2] / "models_saved"
OUTCOMES = ["Home win", "Draw", "Away win"]

# Factor -> model features that belong to it (features missing from a model are ignored).
FACTORS = {
    "Team strength (Elo)": ["h_elo", "a_elo", "elo_diff"],
    "Recent form": ["form_gd_diff", "form_points_diff"],
    "Home / away form": ["venue_gd_diff", "venue_points_diff"],
    "Head-to-head": ["h2h_balance", "h2h_draws", "h2h_home_wins", "h2h_away_wins", "h2h_games"],
    "Rest days": ["h_rest_days", "a_rest_days", "rest_diff"],
}


def available_leagues() -> dict[str, str]:
    """League key -> display name, for leagues that have a trained model."""
    return {k: v for k, v in LEAGUE_NAMES.items() if (MODELS_DIR / f"football_{k}.joblib").exists()}


def load_bundle(league: str) -> dict:
    return joblib.load(MODELS_DIR / f"football_{league}.joblib")


def load_backtest(league: str) -> pd.DataFrame:
    return pd.read_csv(MODELS_DIR / f"football_{league}_backtest.csv", parse_dates=["date"])


# Over/under factor -> features (each feature is its own factor here).
OU_FACTORS = {
    "Home team attack": ["h_gf20"],
    "Home team defence": ["h_ga20"],
    "Away team attack": ["a_gf20"],
    "Away team defence": ["a_ga20"],
    "League scoring level": ["league_goals"],
    "Mismatch between teams": ["abs_elo_diff"],
}


def _linear_explainer(model, background: pd.DataFrame):
    prep, linear = model[:-1], model[-1]  # imputer + scaler, then the regression
    return shap.LinearExplainer(linear, shap.maskers.Independent(prep.transform(background)))


def make_explainer(bundle: dict) -> dict:
    """SHAP explainers for the result model ("1x2") and the over/under model ("ou")."""
    if bundle["model_name"] == "XGBoost":
        result = shap.TreeExplainer(bundle["model"])
    else:
        result = _linear_explainer(bundle["model"], bundle["background"])
    ou = _linear_explainer(bundle["ou_model"], bundle["ou_background"]) if "ou_model" in bundle else None
    recent = (_linear_explainer(bundle["recent_model"], bundle["recent_background"])
              if "recent_model" in bundle else None)
    return {"1x2": result, "ou": ou, "recent": recent}


def _shap_matrix(explainers: dict, bundle: dict, x: pd.DataFrame, which: str = "1x2") -> np.ndarray:
    """SHAP values as an array of shape (features, outcomes) for one match."""
    explainer = explainers[which]
    if which == "1x2" and bundle["model_name"] == "XGBoost":
        values = explainer.shap_values(x)
    else:
        model = bundle["model"] if which == "1x2" else bundle["recent_model"]
        values = explainer.shap_values(model[:-1].transform(x))
    values = np.asarray(values)
    if values.ndim == 3 and values.shape[0] == 3:  # older shap: (outcomes, rows, features)
        values = values.transpose(1, 2, 0)
    return values[0]


def predict_fixture(matches: pd.DataFrame, bundle: dict, explainer, home: str, away: str,
                    match_date: Date | None = None) -> dict:
    """Probabilities, features and a factor-level explanation for one fixture."""
    match_date = pd.Timestamp(match_date or Date.today())
    fixture = pd.DataFrame([{
        "date": match_date, "league": bundle["league"], "season": matches["season"].max(),
        "home_team": home, "away_team": away,
    }])
    feats = features_for_fixtures(matches, fixture).iloc[[0]]
    return explain_row(bundle, explainer, feats, home, away)


def explain_row(bundle: dict, explainer, feats: pd.DataFrame, home: str, away: str) -> dict:
    """Probabilities + explanation for one row of already-built features."""
    x = feats[bundle["features"]]
    probs = bundle["model"].predict_proba(x)[0]
    w = bundle.get("recent_weight", 0.0) if explainer.get("recent") is not None else 0.0
    if w:  # half long-term strength, half recent results (src/models/blend.py)
        xr = feats[bundle["recent_features"]]
        probs = (1 - w) * probs + w * bundle["recent_model"].predict_proba(xr)[0]
    favourite = int(np.argmax(probs))

    contrib = (1 - w) * pd.Series(_shap_matrix(explainer, bundle, x)[:, favourite], index=bundle["features"])
    if w:
        recent = pd.Series(_shap_matrix(explainer, bundle, xr, "recent")[:, favourite], index=bundle["recent_features"])
        contrib = contrib.add(w * recent, fill_value=0)
    row = feats.iloc[0]
    factors = pd.DataFrame([
        {"factor": name, "push": float(contrib.reindex(cols).fillna(0).sum()),
         "detail": describe(name, row, home, away)}
        for name, cols in FACTORS.items()
    ]).sort_values("push", key=abs, ascending=False, ignore_index=True)

    out = {"probs": dict(zip(OUTCOMES, map(float, probs))), "favourite": OUTCOMES[favourite],
           "factors": factors, "features": row}
    if explainer.get("ou") is not None:
        out["ou"] = explain_over_under(bundle, explainer["ou"], feats, home, away)
    return out


def explain_over_under(bundle: dict, explainer, feats: pd.DataFrame, home: str, away: str) -> dict:
    """Chance of over 2.5 goals, and what pushed it towards the more likely side."""
    x = feats[bundle["ou_features"]]
    p_over = float(bundle["ou_model"].predict_proba(x)[0, 1])
    values = np.asarray(explainer.shap_values(bundle["ou_model"][:-1].transform(x))).reshape(-1)
    sign = 1 if p_over >= 0.5 else -1  # make "push" point towards the favoured side
    contrib = pd.Series(values * sign, index=bundle["ou_features"])
    row = feats.iloc[0]
    factors = pd.DataFrame([
        {"factor": name, "push": float(contrib.reindex(cols).fillna(0).sum()),
         "detail": describe_ou(name, row, home, away, bundle["league"])}
        for name, cols in OU_FACTORS.items()
    ]).sort_values("push", key=abs, ascending=False, ignore_index=True)
    return {"p_over": p_over, "favourite": "Over 2.5" if p_over >= 0.5 else "Under 2.5", "factors": factors}


def describe_ou(factor: str, r: pd.Series, home: str, away: str, league: str) -> str:
    if factor == "Home team attack":
        return f"{home} score {_num(r['h_gf20'], missing='?')} goals per game (last 20)"
    if factor == "Home team defence":
        return f"{home} concede {_num(r['h_ga20'], missing='?')} goals per game (last 20)"
    if factor == "Away team attack":
        return f"{away} score {_num(r['a_gf20'], missing='?')} goals per game (last 20)"
    if factor == "Away team defence":
        return f"{away} concede {_num(r['a_ga20'], missing='?')} goals per game (last 20)"
    if factor == "League scoring level":
        return f"{league} games average {_num(r['league_goals'], '{:.2f}', '?')} goals (last 12 months)"
    if factor == "Mismatch between teams":
        return f"Elo gap of {r['abs_elo_diff']:.0f} points"
    return ""


def _num(v, fmt="{:.1f}", missing="no recent games"):
    return missing if pd.isna(v) else fmt.format(v)


def describe(factor: str, r: pd.Series, home: str, away: str) -> str:
    """Plain-language facts behind each factor."""
    if factor == "Team strength (Elo)":
        return f"Elo rating: {home} {r['h_elo']:.0f}, {away} {r['a_elo']:.0f}"
    if factor == "Recent form":
        return (f"Goal difference per game, last 5: {home} {_num(r['h_form_gf'] - r['h_form_ga'], '{:+.1f}')}, "
                f"{away} {_num(r['a_form_gf'] - r['a_form_ga'], '{:+.1f}')}")
    if factor == "Home / away form":
        return (f"Goal difference per game: {home} at home "
                f"{_num(r['h_home_form_gf'] - r['h_home_form_ga'], '{:+.1f}')}, "
                f"{away} away {_num(r['a_away_form_gf'] - r['a_away_form_ga'], '{:+.1f}')}")
    if factor == "Head-to-head":
        n = int(r["h2h_games"])
        if n == 0:
            return "No recent league meetings"
        return (f"Last {n} meetings: {home} won {int(r['h2h_home_wins'])}, "
                f"{int(r['h2h_draws'])} draws, {away} won {int(r['h2h_away_wins'])}")
    if factor == "Rest days":
        return (f"Days since last league game: {home} {_num(r['h_rest_days'], '{:.0f}', '?')}, "
                f"{away} {_num(r['a_rest_days'], '{:.0f}', '?')}")
    return ""


def last_results(matches: pd.DataFrame, team: str, n: int = 5) -> pd.DataFrame:
    """A team's last n league games, newest first, with W/D/L."""
    games = matches[(matches["home_team"] == team) | (matches["away_team"] == team)].tail(n)
    rows = []
    for _, g in games.iloc[::-1].iterrows():
        at_home = g["home_team"] == team
        gf, ga = (g["home_goals"], g["away_goals"]) if at_home else (g["away_goals"], g["home_goals"])
        rows.append({
            "Date": g["date"].strftime("%d %b %Y"),
            "Opponent": (g["away_team"] if at_home else g["home_team"]) + (" (H)" if at_home else " (A)"),
            "Score": f"{gf}-{ga}",
            "Result": "W" if gf > ga else "D" if gf == ga else "L",
        })
    return pd.DataFrame(rows)
