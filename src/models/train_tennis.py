"""Train and honestly evaluate the tennis models (who wins: player 1 or player 2).

  1. Build features (only earlier matches) for every ATP / WTA match since 2000.
  2. TEST: train on 2003-2024, score on 2025, which the model never sees.
     Compare with "the higher-ranked player wins" and with plain Elo.
  3. FINAL: retrain on every match (including 2026 so far) and save it.

There are no bookmaker odds in this data, so the ranking is the baseline to beat.

Run:
    python -m src.models.train_tennis              # ATP and WTA
    python -m src.models.train_tennis --tour atp
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src.data.load_tennis import TOUR_NAMES, load
from src.features.tennis_features import MODEL_FEATURES, build_features, expected, flipped
from src.models.blend import RECENT_FEATURES, RECENT_WEIGHT, blend

RECENT = RECENT_FEATURES["tennis"]

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "models_saved"
REPORTS_DIR = PROJECT_ROOT / "reports"

FIRST_YEAR = 2003         # 2000-2002 only warm up the ratings
TEST_YEAR = 2025          # newest complete season
BACKTEST_FIRST_YEAR = 2021


def make_model():
    # No intercept and no centring: equal players (all differences 0) get exactly 50%.
    return make_pipeline(StandardScaler(with_mean=False),
                         LogisticRegression(C=1.0, fit_intercept=False, max_iter=2000))


def fit(train: pd.DataFrame, cols: list[str] = MODEL_FEATURES):
    both = pd.concat([train, flipped(train)], ignore_index=True)
    return make_model().fit(both[cols], both["p1_won"])


def predict_blend(train: pd.DataFrame, test: pd.DataFrame) -> np.ndarray:
    """Long-term model blended with the recent-results model (src/models/blend.py)."""
    return blend(fit(train).predict_proba(test[MODEL_FEATURES])[:, 1],
                 fit(train, RECENT).predict_proba(test[RECENT])[:, 1])


def score(y: np.ndarray, p: np.ndarray) -> dict:
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return {"accuracy": float(((p >= 0.5) == (y == 1)).mean()),
            "log_loss": float(log_loss(y, p, labels=[0, 1])),
            "brier": float(((p - y) ** 2).mean()), "matches": int(len(y))}


def rank_pick(df: pd.DataFrame) -> np.ndarray:
    """1 if player 1 has the better (smaller) ranking, 0.5 if equal / unknown."""
    return np.sign(df["p2_rank_now"] - df["p1_rank_now"]).map({1: 1.0, -1: 0.0, 0: 0.5}).to_numpy()


def backtest(df: pd.DataFrame) -> pd.DataFrame:
    """Each year predicted by a model trained only on the years before it (2026 = so far)."""
    out = []
    for year in range(BACKTEST_FIRST_YEAR, df["year"].max() + 1):
        train, test = df[df["year"] < year], df[df["year"] == year]
        part = test[["date", "year", "tour", "tourney", "level", "surface", "round", "p1", "p2",
                     "p1_rank_now", "p2_rank_now", "score", "p1_won"]].copy()
        part["p_p1"] = predict_blend(train, test)
        out.append(part)
    preds = pd.concat(out, ignore_index=True)
    preds["correct"] = (preds["p_p1"] >= 0.5) == (preds["p1_won"] == 1)
    rp = rank_pick(preds)
    preds["rank_correct"] = np.where(rp == 0.5, np.nan, (rp == 1) == (preds["p1_won"] == 1))
    return preds


def train_tour(tour: str) -> dict:
    name = TOUR_NAMES[tour]
    df, _ = build_features(load(tour))
    df = df[df["year"] >= FIRST_YEAR].reset_index(drop=True)
    train, test = df[df["year"] < TEST_YEAR], df[df["year"] == TEST_YEAR]
    y = test["p1_won"].to_numpy()
    print(f"\n=== {name}: training on {FIRST_YEAR}-{TEST_YEAR - 1} ({len(train):,} matches), "
          f"testing on {TEST_YEAR} ({len(test):,} matches)\n")

    model = fit(train)
    results = {
        f"Website: long-term + recent results ({RECENT_WEIGHT:.0%})": score(y, predict_blend(train, test)),
        "Logistic regression (all 5 factors)": score(y, model.predict_proba(test[MODEL_FEATURES])[:, 1]),
        "Plain Elo (no training)": score(y, expected(test["p1_elo"], test["p2_elo"]).to_numpy()),
        "Higher-ranked player wins": score(y, rank_pick(test)),
    }
    report = pd.DataFrame(results).T
    print(report.to_string(float_format=lambda v: f"{v:.3f}"))

    final = fit(df)
    coefs = pd.Series(final[-1].coef_[0] / final[0].scale_, index=MODEL_FEATURES)
    MODELS_DIR.mkdir(exist_ok=True)
    joblib.dump({
        "model": final, "features": MODEL_FEATURES, "tour": tour, "tour_name": name,
        "trained_on": f"{df['date'].min():%b %Y} to {df['date'].max():%b %Y}", "trained_matches": int(len(df)),
        "test_year": TEST_YEAR, "test_metrics": results[f"Website: long-term + recent results ({RECENT_WEIGHT:.0%})"],
        "long_term_test_metrics": results["Logistic regression (all 5 factors)"],
        "recent_model": fit(df, RECENT), "recent_features": RECENT, "recent_weight": RECENT_WEIGHT,
        "rank_test_metrics": results["Higher-ranked player wins"],
        "elo_test_metrics": results["Plain Elo (no training)"],
        "data_until": df["date"].max().strftime("%Y-%m-%d"), "created": date.today().isoformat(),
    }, MODELS_DIR / f"tennis_{tour}.joblib")

    preds = backtest(df)
    preds.to_csv(MODELS_DIR / f"tennis_{tour}_backtest.csv", index=False)

    REPORTS_DIR.mkdir(exist_ok=True)
    lines = [
        f"# PredictArena: {name} tennis model report", "",
        f"Created {date.today().isoformat()}. Trained on {FIRST_YEAR}-{TEST_YEAR - 1} ({len(train):,} matches), "
        f"tested on **{TEST_YEAR}** ({len(test):,} matches the model never saw).", "",
        "## Who wins", "", report.to_markdown(floatfmt=".3f"), "",
        "No bookmaker odds in this data, so the world ranking is the baseline.", "",
        "## Weight of each factor (log-odds per unit)", "", coefs.to_frame("weight").to_markdown(floatfmt=".4f"), "",
        f"The saved website model was retrained on all {len(df):,} matches ({df['date'].min():%Y} to "
        f"{df['date'].max():%d %b %Y}).", "",
        "Data: Jeff Sackmann, tennis_atp / tennis_wta (CC BY-NC-SA 4.0).", "",
        "_Probabilities, not guarantees. Not betting advice._",
    ]
    (REPORTS_DIR / f"tennis_{tour}.md").write_text("\n".join(lines), encoding="utf-8")
    (REPORTS_DIR / f"tennis_{tour}.json").write_text(json.dumps(results, indent=2))
    print(f"Saved model, {len(preds):,} past predictions and report for {name}")
    return {"Tour": name, **{f"{k} accuracy": v["accuracy"] for k, v in results.items()},
            "Model log loss": results[f"Website: long-term + recent results ({RECENT_WEIGHT:.0%})"]["log_loss"]}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tour", default="all", choices=list(TOUR_NAMES) + ["all"])
    args = parser.parse_args()
    tours = list(TOUR_NAMES) if args.tour == "all" else [args.tour]
    for tour in tours:
        train_tour(tour)


if __name__ == "__main__":
    main()
