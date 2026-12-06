"""Train and honestly evaluate the golf models.

  Head-to-head: does player A finish higher than player B in a tournament?
  Top 10:       does a player finish in the top 10?

  1. Build features (only earlier tournaments) for every result, 2015 to June 2022.
  2. TEST: train on 2016-2020, score on the 2021 season, which the models never see.
  3. FINAL: retrain on every season (incl. 2022 to June) and save.

Run:
    python -m src.models.train_golf
"""

from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src.data.load_golf import load
from src.models.blend import RECENT_FEATURES, RECENT_WEIGHT, blend
from src.features.golf_features import H2H_FEATURES, PART_FEATURES, TOP10_FEATURES, build_features, flipped, make_pairs

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "models_saved"
REPORTS_DIR = PROJECT_ROOT / "reports"
FIRST_SEASON, TEST_SEASON, BACKTEST_FIRST = 2016, 2021, 2019
H2H_SETS = {"Overall strokes gained + form + cuts": H2H_FEATURES,
            "Four skill areas + form + cuts": [f"d_{c}" for c in PART_FEATURES] + ["d_sg_form", "d_cut_rate"]}


def h2h_model():
    # No intercept / centring: two identical players get exactly 50%.
    return make_pipeline(StandardScaler(with_mean=False), LogisticRegression(fit_intercept=False, max_iter=2000))


def top10_model():
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))


def fit_h2h(pairs: pd.DataFrame, cols: list[str]):
    both = pd.concat([pairs, flipped(pairs, cols)], ignore_index=True)
    return h2h_model().fit(both[cols], both["a_ahead"])


RECENT = RECENT_FEATURES["golf"]


def predict_blend(train: pd.DataFrame, test: pd.DataFrame, cols: list[str]) -> np.ndarray:
    """Long-term model blended with the recent-results model (src/models/blend.py)."""
    return blend(fit_h2h(train, cols).predict_proba(test[cols])[:, 1],
                 fit_h2h(train, RECENT).predict_proba(test[RECENT])[:, 1])


def score(y, p) -> dict:
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    return {"accuracy": float(((p >= 0.5) == (y == 1)).mean()), "log_loss": float(log_loss(y, p, labels=[0, 1])),
            "auc": float(roc_auc_score(y, p)) if len(set(y)) > 1 else float("nan"), "count": int(len(y))}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    df, _ = build_features(load())
    df = df[df["season"] >= FIRST_SEASON].reset_index(drop=True)
    ranked = df[df["rank"].notna()]
    pairs = make_pairs(df)
    p_train, p_test = pairs[pairs["season"] < TEST_SEASON], pairs[pairs["season"] == TEST_SEASON]
    t_train, t_test = ranked[ranked["season"] < TEST_SEASON], ranked[ranked["season"] == TEST_SEASON]
    print(f"=== Golf: training on {FIRST_SEASON}-{TEST_SEASON - 1}, testing on {TEST_SEASON} "
          f"({p_test['tournament_id'].nunique()} tournaments)\n")

    # ---------------- Head-to-head ----------------
    y = p_test["a_ahead"].to_numpy()
    h2h = {name: score(y, fit_h2h(p_train, cols).predict_proba(p_test[cols])[:, 1]) for name, cols in H2H_SETS.items()}
    h2h["Better recent strokes gained finishes higher"] = score(y, (p_test["d_sg_long"] > 0).astype(float))
    h2h["Coin flip"] = score(y, np.full(len(y), 0.5))
    h2h_report = pd.DataFrame(h2h).T
    print("Head-to-head (who finishes higher):")
    print(h2h_report.to_string(float_format=lambda v: f"{v:.3f}"))
    best = min(H2H_SETS, key=lambda n: h2h[n]["log_loss"])
    cols = H2H_SETS[best]
    print(f"Chosen: {best}")
    blended_name = f"Website: {best.lower()} + recent results ({RECENT_WEIGHT:.0%})"
    h2h[blended_name] = score(y, predict_blend(p_train, p_test, cols))
    print(f"{blended_name}: accuracy {h2h[blended_name]['accuracy']:.3f}, log loss {h2h[blended_name]['log_loss']:.3f}\n")
    h2h_report = pd.DataFrame(h2h).T

    # ---------------- Top 10 ----------------
    y10 = t_test["top10"].to_numpy()
    top10 = top10_model().fit(t_train[TOP10_FEATURES], t_train["top10"])
    t10 = {"Logistic regression": score(y10, top10.predict_proba(t_test[TOP10_FEATURES])[:, 1]),
           "Same chance for everyone": score(y10, np.full(len(y10), t_train["top10"].mean()))}
    t10_report = pd.DataFrame(t10).T
    print("Top-10 finish:")
    print(t10_report.to_string(float_format=lambda v: f"{v:.3f}"))

    # ---------------- Final models + backtest ----------------
    final_h2h = fit_h2h(pairs, cols)
    final_top10 = top10_model().fit(ranked[TOP10_FEATURES], ranked["top10"])
    field_means = df.groupby("tournament_id")[["sg_long", "sg_form"]].mean().mean()
    MODELS_DIR.mkdir(exist_ok=True)
    joblib.dump({
        "h2h_model": final_h2h, "h2h_features": cols, "h2h_name": best,
        "top10_model": final_top10, "top10_features": TOP10_FEATURES,
        "typical_field": {"sg_long": float(field_means["sg_long"]), "sg_form": float(field_means["sg_form"])},
        "trained_on": f"{FIRST_SEASON} to {df['date'].max():%b %Y}", "trained_events": int(df["tournament_id"].nunique()),
        "test_season": TEST_SEASON, "h2h_test_metrics": h2h[blended_name], "h2h_long_term_metrics": h2h[best],
        "recent_model": fit_h2h(pairs, RECENT), "recent_features": RECENT, "recent_weight": RECENT_WEIGHT, "top10_test_metrics": t10["Logistic regression"],
        "h2h_simple_metrics": h2h["Better recent strokes gained finishes higher"],
        "top10_base_metrics": t10["Same chance for everyone"],
        "data_until": df["date"].max().strftime("%Y-%m-%d"), "created": date.today().isoformat(),
    }, MODELS_DIR / "golf.joblib")

    bt_pairs, bt_top10 = [], []
    for season in range(BACKTEST_FIRST, df["season"].max() + 1):
        ptr, pte = pairs[pairs["season"] < season], pairs[pairs["season"] == season].copy()
        pte["p_a"] = predict_blend(ptr, pte, cols)
        bt_pairs.append(pte[["date", "season", "tournament", "a", "b", "a_finish", "b_finish", "a_ahead", "p_a"]])
        ttr, tte = ranked[ranked["season"] < season], ranked[ranked["season"] == season].copy()
        tte["p_top10"] = top10_model().fit(ttr[TOP10_FEATURES], ttr["top10"]).predict_proba(tte[TOP10_FEATURES])[:, 1]
        bt_top10.append(tte[["date", "season", "tournament", "player", "finish", "top10", "p_top10"]])
    bp = pd.concat(bt_pairs, ignore_index=True)
    bp["correct"] = (bp["p_a"] >= 0.5) == (bp["a_ahead"] == 1)
    bp.to_csv(MODELS_DIR / "golf_backtest_h2h.csv", index=False)
    pd.concat(bt_top10, ignore_index=True).to_csv(MODELS_DIR / "golf_backtest_top10.csv", index=False)

    weights = pd.Series(final_h2h[-1].coef_[0] / final_h2h[0].scale_, index=cols)
    REPORTS_DIR.mkdir(exist_ok=True)
    lines = [
        "# PredictArena: golf model report", "",
        f"Created {date.today().isoformat()}. Trained on {FIRST_SEASON}-{TEST_SEASON - 1}, tested on the "
        f"**{TEST_SEASON}** season ({p_test['tournament_id'].nunique()} tournaments the models never saw).", "",
        "## Head-to-head: who finishes higher", "", h2h_report.to_markdown(floatfmt=".3f"), "",
        f"Chosen: {best}.", "", weights.to_frame("weight per stroke").to_markdown(floatfmt=".3f"), "",
        "## Top-10 finish", "", t10_report.to_markdown(floatfmt=".3f"), "",
        "Data: Kaggle, ASA All PGA Raw Data - Tourn Level (2015 to June 2022).", "",
        "_Probabilities, not guarantees. Not betting advice._",
    ]
    (REPORTS_DIR / "golf.md").write_text("\n".join(lines), encoding="utf-8")
    (REPORTS_DIR / "golf.json").write_text(json.dumps({"h2h": h2h, "top10": t10}, indent=2))
    print(f"\nSaved model, backtests ({len(bp):,} pairs) and reports/golf.md")
    print(weights.to_string())


if __name__ == "__main__":
    main()
