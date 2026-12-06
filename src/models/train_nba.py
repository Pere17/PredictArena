"""Train and honestly evaluate the NBA model (does the home team win?).

  1. Build features (only earlier games) for every game since 2003/04.
  2. TEST: train on 2004/05-2024/25, score on 2025/26, which the model never sees.
     Compare with "the home team always wins" and with plain Elo.
  3. FINAL: retrain on every game (including this season so far) and save it.

Run:
    python -m src.models.train_nba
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
from sklearn.metrics import log_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src.data.nba import finished, load_all, season_label
from src.features.nba_features import HOME_ELO, MODEL_FEATURES, build_features
from src.models.blend import RECENT_FEATURES, RECENT_WEIGHT, blend

RECENT = RECENT_FEATURES["nba"]

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "models_saved"
REPORTS_DIR = PROJECT_ROOT / "reports"
FIRST_SEASON, TEST_SEASON, BACKTEST_FIRST = 2004, 2025, 2021  # season = starting year


def make_model():
    # No centring: two equal, equally rested teams (all differences 0) -> only home court counts.
    return make_pipeline(StandardScaler(with_mean=False), LogisticRegression(C=1.0, max_iter=2000))


def score(y, p) -> dict:
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    return {"accuracy": float(((p >= 0.5) == (y == 1)).mean()), "log_loss": float(log_loss(y, p, labels=[0, 1])),
            "brier": float(((p - y) ** 2).mean()), "matches": int(len(y))}


def elo_probability(df: pd.DataFrame) -> np.ndarray:
    return (1 / (1 + 10 ** (-(df["elo_diff"] + HOME_ELO) / 400))).to_numpy()


def predict_blend(train: pd.DataFrame, test: pd.DataFrame) -> np.ndarray:
    """Long-term model blended with the recent-results model (src/models/blend.py)."""
    return blend(make_model().fit(train[MODEL_FEATURES], train["home_win"]).predict_proba(test[MODEL_FEATURES])[:, 1],
                 make_model().fit(train[RECENT], train["home_win"]).predict_proba(test[RECENT])[:, 1])


def backtest(df: pd.DataFrame) -> pd.DataFrame:
    out = []
    for season in range(BACKTEST_FIRST, df["season"].max() + 1):
        train, test = df[df["season"] < season], df[df["season"] == season]
        part = test[["date", "season", "season_label", "game_type", "home_team", "away_team",
                     "home_pts", "away_pts", "home_win"]].copy()
        part["p_home"] = predict_blend(train, test)
        out.append(part)
    preds = pd.concat(out, ignore_index=True)
    preds["correct"] = (preds["p_home"] >= 0.5) == (preds["home_win"] == 1)
    return preds


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    df, _ = build_features(finished(load_all()))
    df = df[df["season"] >= FIRST_SEASON].reset_index(drop=True)
    train, test = df[df["season"] < TEST_SEASON], df[df["season"] == TEST_SEASON]
    y = test["home_win"].to_numpy()
    print(f"=== NBA: training on {season_label(FIRST_SEASON)}-{season_label(TEST_SEASON - 1)} "
          f"({len(train):,} games), testing on {season_label(TEST_SEASON)} ({len(test):,} games)\n")

    model = make_model().fit(train[MODEL_FEATURES], train["home_win"])
    results = {
        f"Website: long-term + recent results ({RECENT_WEIGHT:.0%})": score(y, predict_blend(train, test)),
        "Logistic regression": score(y, model.predict_proba(test[MODEL_FEATURES])[:, 1]),
        "Plain Elo (no training)": score(y, elo_probability(test)),
        "Home team always wins": score(y, np.full(len(y), train["home_win"].mean())),
    }
    report = pd.DataFrame(results).T
    print(report.to_string(float_format=lambda v: f"{v:.3f}"))

    final = make_model().fit(df[MODEL_FEATURES], df["home_win"])
    weights = pd.Series(final[-1].coef_[0] / final[0].scale_, index=MODEL_FEATURES)
    MODELS_DIR.mkdir(exist_ok=True)
    joblib.dump({
        "model": final, "features": MODEL_FEATURES,
        "trained_on": f"{season_label(df['season'].min())} to {df['date'].max():%d %b %Y}",
        "trained_matches": int(len(df)), "test_season": season_label(TEST_SEASON),
        "test_metrics": results[f"Website: long-term + recent results ({RECENT_WEIGHT:.0%})"],
        "long_term_test_metrics": results["Logistic regression"],
        "recent_model": make_model().fit(df[RECENT], df["home_win"]), "recent_features": RECENT,
        "recent_weight": RECENT_WEIGHT, "elo_test_metrics": results["Plain Elo (no training)"],
        "home_test_metrics": results["Home team always wins"],
        "home_rate": float(df[df["season"] > df["season"].max() - 5]["home_win"].mean()),  # last 5 seasons
        "created": date.today().isoformat(),
    }, MODELS_DIR / "nba.joblib")
    preds = backtest(df)
    preds.to_csv(MODELS_DIR / "nba_backtest.csv", index=False)

    REPORTS_DIR.mkdir(exist_ok=True)
    lines = [
        "# PredictArena: NBA model report", "",
        f"Created {date.today().isoformat()}. Trained on {len(train):,} games, tested on "
        f"**{season_label(TEST_SEASON)}** ({len(test):,} games the model never saw).", "",
        report.to_markdown(floatfmt=".3f"), "",
        "## Weight of each factor (log-odds per unit)", "",
        weights.to_frame("weight").to_markdown(floatfmt=".4f"), "",
        f"Home court (intercept): {final[-1].intercept_[0]:+.3f} log-odds.", "",
        f"The saved website model was retrained on all {len(df):,} games.", "",
        "Data: Kaggle NBA games (2003-2022) + stats.nba.com via nba_api (2022-today).", "",
        "_Probabilities, not guarantees. Not betting advice._",
    ]
    (REPORTS_DIR / "nba.md").write_text("\n".join(lines), encoding="utf-8")
    (REPORTS_DIR / "nba.json").write_text(json.dumps(results, indent=2))
    print(f"\nSaved model, {len(preds):,} past predictions and reports/nba.md")
    print(weights.to_string(), f"\nhome court {final[-1].intercept_[0]:+.3f}")


if __name__ == "__main__":
    main()
