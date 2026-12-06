"""Train and honestly evaluate the football models: home / draw / away and over / under 2.5.

Steps:
  1. Build features (only past games) for every match of the league.
  2. TEST: train on older seasons, score on the newest complete season (2025/26),
     which the model never sees during training. Compare with the bookmakers.
  3. FINAL: retrain the best model on every match and save it for the website.

Run:
    python -m src.models.train_football
    python -m src.models.train_football --league la_liga
    python -m src.models.train_football --league all     (every league + summary)
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")  # save charts to files, no window
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, log_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

from src.data.load_football import LEAGUE_NAMES, clean, load_league
from src.models.blend import RECENT_FEATURES, RECENT_WEIGHT, blend
from src.features.football_features import (
    ELO_FEATURES, LABELS, MODEL_FEATURES, OU_FEATURES, bookmaker_over_probability,
    bookmaker_probabilities, build_features,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "models_saved"
REPORTS_DIR = PROJECT_ROOT / "reports"

TEST_SEASON = "2025/26"   # newest complete season
WARMUP_SEASONS = 1        # skip the first season: teams have no history yet


def make_logistic():
    return make_pipeline(
        SimpleImputer(strategy="median"),  # fills gaps, e.g. a team's very first game
        StandardScaler(),
        LogisticRegression(C=0.1, max_iter=2000),
    )


def make_xgboost():
    # Small, slow-learning trees: football data is noisy and easy to over-fit.
    return XGBClassifier(
        objective="multi:softprob", n_estimators=300, learning_rate=0.02,
        max_depth=3, min_child_weight=10, subsample=0.8, colsample_bytree=0.8,
        reg_lambda=5.0, eval_metric="mlogloss", random_state=42,
    )


MODELS = {
    "Logistic regression (no Elo)": (make_logistic, [c for c in MODEL_FEATURES if c not in ELO_FEATURES]),
    "Logistic regression": (make_logistic, MODEL_FEATURES),
    "XGBoost": (make_xgboost, MODEL_FEATURES),
}


def brier(y: np.ndarray, probs: np.ndarray) -> float:
    """Average squared error of the probabilities (lower is better)."""
    onehot = np.eye(3)[y]
    return float(((probs - onehot) ** 2).sum(axis=1).mean())


def score(y: np.ndarray, probs: np.ndarray) -> dict:
    return {
        "accuracy": float(accuracy_score(y, probs.argmax(axis=1))),
        "log_loss": float(log_loss(y, probs, labels=[0, 1, 2])),
        "brier": brier(y, probs),
        "matches": int(len(y)),
    }


def calibration_table(y: np.ndarray, probs: np.ndarray, bins: int = 10) -> pd.DataFrame:
    """Group every predicted probability (all 3 outcomes) into 10% buckets and
    compare the average prediction with how often it really happened."""
    p = probs.ravel()
    happened = np.eye(3)[y].ravel()
    bucket = np.minimum((p * bins).astype(int), bins - 1)
    table = pd.DataFrame({"bucket": bucket, "predicted": p, "happened": happened})
    out = table.groupby("bucket").agg(
        predicted=("predicted", "mean"), actual=("happened", "mean"), count=("happened", "size"))
    out.index = [f"{b * 10}-{b * 10 + 10}%" for b in out.index]
    return out


def plot_calibration(tables: dict[str, pd.DataFrame], path: Path, title: str) -> None:
    fig, ax = plt.subplots(figsize=(5.5, 5.5))
    ax.plot([0, 1], [0, 1], color="#999", linestyle="--", linewidth=1, label="Perfect")
    for (name, t), color in zip(tables.items(), ["#2a6fdb", "#e07b39"]):
        t = t[t["count"] >= 10]  # tiny buckets are just noise
        ax.plot(t["predicted"], t["actual"], marker="o", color=color, label=name)
    ax.set(xlabel="Predicted probability", ylabel="How often it actually happened",
           xlim=(0, 1), ylim=(0, 1), title=title)
    ax.legend()
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)


BACKTEST_FIRST_SEASON = "2021/22"


def make_logistic_ou():
    return make_pipeline(SimpleImputer(strategy="median"), StandardScaler(),
                         LogisticRegression(C=0.1, max_iter=2000))


def score_ou(y: np.ndarray, p_over: np.ndarray) -> dict:
    """Over/under: accuracy of the more likely side, log loss and Brier."""
    return {
        "accuracy": float(((p_over >= 0.5) == (y == 1)).mean()),
        "log_loss": float(log_loss(y, p_over, labels=[0, 1])),
        "brier": float(((p_over - y) ** 2).mean()),
        "matches": int(len(y)),
    }


RECENT = RECENT_FEATURES["football"]


def backtest(df: pd.DataFrame, factory, cols: list[str]) -> pd.DataFrame:
    """Honest past predictions: each season is predicted by models trained only
    on the seasons before it. Includes the current season played so far."""
    out = []
    for season in sorted(s for s in df["season"].unique() if s >= BACKTEST_FIRST_SEASON):
        train, test = df[df["season"] < season], df[df["season"] == season]
        probs = blend(factory().fit(train[cols], train["label"]).predict_proba(test[cols]),
                      make_logistic().fit(train[RECENT], train["label"]).predict_proba(test[RECENT]))
        p_over = make_logistic_ou().fit(train[OU_FEATURES], train["over25"]).predict_proba(test[OU_FEATURES])[:, 1]
        part = test[["date", "season", "league", "home_team", "away_team",
                     "home_goals", "away_goals", "result", "over25"]].copy()
        part[["p_home", "p_draw", "p_away"]] = probs
        part[["book_home", "book_draw", "book_away"]] = bookmaker_probabilities(test).to_numpy()
        part["p_over"] = p_over
        part["book_over"] = bookmaker_over_probability(test).to_numpy()
        out.append(part)
    preds = pd.concat(out, ignore_index=True)
    preds["predicted"] = np.array(["H", "D", "A"])[preds[["p_home", "p_draw", "p_away"]].to_numpy().argmax(axis=1)]
    preds["correct"] = preds["predicted"] == preds["result"]
    preds["ou_correct"] = (preds["p_over"] >= 0.5) == (preds["over25"] == 1)
    return preds


def train_league(league: str) -> dict:
    """Test, train, save and report for one league. Returns a summary row."""
    league_name = LEAGUE_NAMES[league]
    df = build_features(clean(load_league(league)))
    seasons = sorted(df["season"].unique())
    df = df[df["season"].isin(seasons[WARMUP_SEASONS:])]

    train = df[df["season"] < TEST_SEASON]
    test = df[df["season"] == TEST_SEASON]
    y_train, y_test = train["label"].to_numpy(), test["label"].to_numpy()
    print(f"\n=== {league_name}: training on {train['season'].min()} to {train['season'].max()} "
          f"({len(train):,} matches), testing on {TEST_SEASON} ({len(test)} matches)\n")

    # ---------------- 1a. Home / draw / away on the unseen season ----------------
    results, test_probs = {}, {}
    for name, (factory, cols) in MODELS.items():
        model = factory().fit(train[cols], y_train)
        test_probs[name] = model.predict_proba(test[cols])
        results[name] = score(y_test, test_probs[name])

    base_rates = np.bincount(y_train, minlength=3) / len(y_train)
    results["Baseline: training-set frequencies"] = score(y_test, np.tile(base_rates, (len(y_test), 1)))
    has_odds = test[["odds_home", "odds_draw", "odds_away"]].notna().all(axis=1).to_numpy()
    book = bookmaker_probabilities(test[has_odds]).to_numpy()
    results["Bookmakers (average odds)"] = score(y_test[has_odds], book)

    report = pd.DataFrame(results).T[["accuracy", "log_loss", "brier", "matches"]]
    print(report.to_string(float_format=lambda v: f"{v:.3f}"))

    model_names = [n for n in MODELS if "no Elo" not in n]
    best = min(model_names, key=lambda n: results[n]["log_loss"])
    print(f"Best model (lowest log loss): {best}")
    # The website blends it with a recent-results-only model (src/models/blend.py).
    recent_test = make_logistic().fit(train[RECENT], y_train).predict_proba(test[RECENT])
    blended_name = f"{best} + recent results ({RECENT_WEIGHT:.0%})"
    test_probs[blended_name] = blend(test_probs[best], recent_test)
    results[blended_name] = score(y_test, test_probs[blended_name])
    print(f"Blended with recent results ({RECENT_WEIGHT:.0%}): accuracy {results[blended_name]['accuracy']:.3f}, "
          f"log loss {results[blended_name]['log_loss']:.3f}")
    calib = calibration_table(y_test, test_probs[blended_name])
    calib_book = calibration_table(y_test[has_odds], book)

    # ---------------- 1b. Over / under 2.5 on the unseen season ----------------
    ou_y = test["over25"].to_numpy()
    ou_model = make_logistic_ou().fit(train[OU_FEATURES], train["over25"])
    ou_results = {"Logistic regression": score_ou(ou_y, ou_model.predict_proba(test[OU_FEATURES])[:, 1])}
    ou_results["Baseline: training-set over rate"] = score_ou(ou_y, np.full(len(ou_y), train["over25"].mean()))
    has_ou = test[["odds_over25", "odds_under25"]].notna().all(axis=1).to_numpy()
    ou_results["Bookmakers (average odds)"] = score_ou(
        ou_y[has_ou], bookmaker_over_probability(test[has_ou]).to_numpy())
    ou_report = pd.DataFrame(ou_results).T[["accuracy", "log_loss", "brier", "matches"]]
    print("\nOver/Under 2.5:")
    print(ou_report.to_string(float_format=lambda v: f"{v:.3f}"))

    # ---------------- 2. Final models trained on everything ----------------
    factory, cols = MODELS[best]
    final_model = factory().fit(df[cols], df["label"])
    final_recent = make_logistic().fit(df[RECENT], df["label"])
    final_ou = make_logistic_ou().fit(df[OU_FEATURES], df["over25"])
    MODELS_DIR.mkdir(exist_ok=True)
    model_path = MODELS_DIR / f"football_{league}.joblib"
    joblib.dump({
        "model": final_model, "model_name": best, "features": cols, "labels": LABELS,
        "league": league_name, "trained_on": f"{df['season'].min()} to {df['season'].max()}",
        "trained_matches": int(len(df)), "test_season": TEST_SEASON,
        "test_metrics": results[blended_name], "long_term_test_metrics": results[best],
        "recent_model": final_recent, "recent_features": RECENT, "recent_weight": RECENT_WEIGHT,
        "recent_background": df[RECENT].sample(min(300, len(df)), random_state=42),
        "bookmaker_test_metrics": results["Bookmakers (average odds)"],
        # small sample of training rows: SHAP compares each prediction with these
        "background": df[cols].sample(min(300, len(df)), random_state=42),
        "ou_model": final_ou, "ou_features": OU_FEATURES,
        "ou_background": df[OU_FEATURES].sample(min(300, len(df)), random_state=42),
        "ou_test_metrics": ou_results["Logistic regression"],
        "ou_bookmaker_test_metrics": ou_results["Bookmakers (average odds)"],
        "created": date.today().isoformat(),
    }, model_path)

    preds = backtest(df, factory, cols)
    preds.to_csv(MODELS_DIR / f"football_{league}_backtest.csv", index=False)

    # ---------------- 3. Report ----------------
    REPORTS_DIR.mkdir(exist_ok=True)
    png = REPORTS_DIR / f"football_{league}_calibration.png"
    plot_calibration({best: calib, "Bookmakers": calib_book}, png, f"{league_name} {TEST_SEASON}: calibration")
    if best == "XGBoost":
        importances = pd.Series(final_model.feature_importances_, index=cols)
    else:
        importances = pd.Series(np.abs(final_model[-1].coef_).mean(axis=0), index=cols)
    top = importances.sort_values(ascending=False).head(8)

    lines = [
        f"# PredictArena: {league_name} model report", "",
        f"Created {date.today().isoformat()}. Trained on {train['season'].min()} to "
        f"{train['season'].max()} ({len(train):,} matches), tested on **{TEST_SEASON}** "
        f"({len(test)} matches the models never saw).", "",
        "Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.", "",
        "## Home / draw / away", "",
        report.to_markdown(floatfmt=".3f"), "",
        f"**Best model:** {best}. The saved website models were retrained on all "
        f"{len(df):,} matches ({df['season'].min()} to {df['season'].max()}).", "",
        "### Calibration (do 70% predictions happen about 70% of the time?)", "",
        calib.to_markdown(floatfmt=".2f"), "",
        f"![calibration]({png.name})", "",
        "### Most influential features", "",
        top.to_frame("importance").to_markdown(floatfmt=".3f"), "",
        "## Over / under 2.5 goals", "",
        ou_report.to_markdown(floatfmt=".3f"), "",
        "_Probabilities, not guarantees. Not betting advice._",
    ]
    (REPORTS_DIR / f"football_{league}.md").write_text("\n".join(lines), encoding="utf-8")
    (REPORTS_DIR / f"football_{league}.json").write_text(
        json.dumps({"1x2": results, "over_under": ou_results}, indent=2))
    print(f"Saved model, {len(preds):,} past predictions and report for {league_name}")

    return {
        "League": league_name, "Test matches": len(test),
        "Model accuracy": results[best]["accuracy"],
        "Bookmaker accuracy": results["Bookmakers (average odds)"]["accuracy"],
        "Model log loss": results[best]["log_loss"],
        "Bookmaker log loss": results["Bookmakers (average odds)"]["log_loss"],
        "O/U model accuracy": ou_results["Logistic regression"]["accuracy"],
        "O/U bookmaker accuracy": ou_results["Bookmakers (average odds)"]["accuracy"],
        "O/U model log loss": ou_results["Logistic regression"]["log_loss"],
        "O/U bookmaker log loss": ou_results["Bookmakers (average odds)"]["log_loss"],
        "O/U baseline log loss": ou_results["Baseline: training-set over rate"]["log_loss"],
    }


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--league", default="premier_league", choices=list(LEAGUE_NAMES) + ["all"])
    args = parser.parse_args()

    leagues = list(LEAGUE_NAMES) if args.league == "all" else [args.league]
    summary = pd.DataFrame([train_league(lg) for lg in leagues]).set_index("League")

    if len(leagues) > 1:
        print(f"\n=== Summary, tested on {TEST_SEASON} ===")
        print(summary.to_string(float_format=lambda v: f"{v:.3f}"))
        lines = [
            f"# PredictArena: all leagues, tested on {TEST_SEASON}", "",
            "One model per league. Each was trained on older seasons and tested on "
            f"{TEST_SEASON}, which it never saw.", "",
            summary.to_markdown(floatfmt=".3f"), "",
            "_Probabilities, not guarantees. Not betting advice._",
        ]
        (REPORTS_DIR / "football_summary.md").write_text("\n".join(lines), encoding="utf-8")
        print("Saved reports/football_summary.md")


if __name__ == "__main__":
    main()
