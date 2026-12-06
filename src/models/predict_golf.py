"""Predict golf: who finishes higher (head-to-head) and each player's top-10 chance.

The head-to-head model has no intercept, so each factor's push is exactly
weight x difference (log-odds): the SHAP values relative to "two identical players".
"""

from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np

import pandas as pd

from src.data.load_golf import load
from src.features.golf_features import GolfState, build_features

MODELS_DIR = Path(__file__).resolve().parents[2] / "models_saved"
ACTIVE_DAYS = 365
FACTORS = {"d_avg_ott": "Off the tee", "d_avg_app": "Approach shots", "d_avg_arg": "Around the green",
           "d_avg_putt": "Putting", "d_sg_form": "Recent form (last 5 events)", "d_cut_rate": "Cuts made",
           "d_sg_long": "Overall strokes gained"}


def is_available() -> bool:
    return (MODELS_DIR / "golf.joblib").exists()


def load_bundle() -> dict:
    return joblib.load(MODELS_DIR / "golf.joblib")


def load_backtests() -> tuple[pd.DataFrame, pd.DataFrame]:
    return (pd.read_csv(MODELS_DIR / "golf_backtest_h2h.csv", parse_dates=["date"]),
            pd.read_csv(MODELS_DIR / "golf_backtest_top10.csv", parse_dates=["date"]))


def history() -> tuple[pd.DataFrame, GolfState]:
    return build_features(load())


def active_players(results: pd.DataFrame, state: GolfState) -> list[str]:
    cutoff = results["date"].max() - pd.Timedelta(days=ACTIVE_DAYS)
    names = [p for p, d in state.last_date.items() if d >= cutoff and state.events[p] >= 5]
    return sorted(names, key=lambda p: -state.player(p)["sg_long"])


def top10_chance(bundle: dict, f: dict) -> float:
    typical = bundle["typical_field"]
    x = pd.DataFrame([{"rel_sg_long": f["sg_long"] - typical["sg_long"],
                       "rel_sg_form": f["sg_form"] - typical["sg_form"], "cut_rate": f["cut_rate"]}])
    return float(bundle["top10_model"].predict_proba(x[bundle["top10_features"]])[0, 1])


def predict(bundle: dict, state: GolfState, a: str, b: str) -> dict:
    fa, fb = state.player(a), state.player(b)
    cols = bundle["h2h_features"]
    diffs = pd.Series({c: fa[c[2:]] - fb[c[2:]] for c in cols})
    p_a = float(bundle["h2h_model"].predict_proba(diffs.to_frame().T[cols])[0, 1])
    weights = bundle["h2h_model"][-1].coef_[0] / bundle["h2h_model"][0].scale_
    w = bundle.get("recent_weight", 0.0)
    if w:  # half long-term strength, half recent results (src/models/blend.py)
        rm, rcols = bundle["recent_model"], bundle["recent_features"]
        rd = pd.DataFrame([{c: fa[c[2:]] - fb[c[2:]] for c in rcols}])
        p_a = (1 - w) * p_a + w * float(rm.predict_proba(rd)[0, 1])
        rweights = dict(zip(rcols, rm[-1].coef_[0] / rm[0].scale_))
        weights = np.array([(1 - w) * wt + w * rweights.get(c, 0.0) for c, wt in zip(cols, weights)])
    fav = a if p_a >= 0.5 else b
    sign = 1 if fav == a else -1
    factors = pd.DataFrame([{"factor": FACTORS[c], "push": float(sign * w * diffs[c]),
                             "detail": describe(c, fa, fb, a, b)} for c, w in zip(cols, weights)])
    factors = factors.sort_values("push", key=abs, ascending=False, ignore_index=True)
    return {"probs": {a: p_a, b: 1 - p_a}, "favourite": fav, "factors": factors,
            "top10": {a: top10_chance(bundle, fa), b: top10_chance(bundle, fb)}, "features": {a: fa, b: fb}}


def describe(col: str, fa: dict, fb: dict, a: str, b: str) -> str:
    key = col[2:]
    if key == "cut_rate":
        return f"Cuts made (recent events): {a} {fa['cut_rate']:.0%}, {b} {fb['cut_rate']:.0%}"
    what = {"avg_ott": "off the tee", "avg_app": "on approach shots", "avg_arg": "around the green",
            "avg_putt": "putting", "sg_form": "over the last 5 events", "sg_long": "overall"}[key]
    return f"Strokes gained per round {what}: {a} {fa[key]:+.2f}, {b} {fb[key]:+.2f}"


def last_results(results: pd.DataFrame, player: str, n: int = 5) -> pd.DataFrame:
    g = results[results["player"] == player].tail(n).iloc[::-1]
    return pd.DataFrame({"Date": g["date"].dt.strftime("%d %b %Y"), "Tournament": g["tournament"],
                         "Finish": g["finish"], "Strokes gained / round": g["sg"].round(2)})


def meetings(results: pd.DataFrame, a: str, b: str) -> dict:
    """Tournaments both played (and both got a result): how often each finished higher."""
    both = results[results["player"].isin([a, b]) & results["rank"].notna()]
    wide = both.pivot_table(index="tournament_id", columns="player", values="rank", aggfunc="first").dropna()
    if a not in wide or b not in wide:
        return {"events": 0, a: 0, b: 0}
    return {"events": int(len(wide)), a: int((wide[a] < wide[b]).sum()), b: int((wide[b] < wide[a]).sum())}


