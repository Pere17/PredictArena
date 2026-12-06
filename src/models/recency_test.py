"""Test: what happens if the percentage leans more on RECENT results?

For each sport we build a second, "recent results only" prediction and blend it with the
current one:  chance = (1 - w) x current + w x recent,  for several weights w.
Each season is predicted by models trained only on earlier seasons (same honest test as before).

Lower log loss = more trustworthy percentages. Accuracy = how often the favourite won.

Run:
    python -m src.models.recency_test        -> reports/recency_test.md
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

WEIGHTS = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 1.0]
REPORT = Path(__file__).resolve().parents[2] / "reports" / "recency_test.md"


def lr(intercept=True):
    return make_pipeline(SimpleImputer(strategy="median"), StandardScaler(with_mean=intercept),
                         LogisticRegression(C=0.1 if intercept else 1.0, fit_intercept=intercept, max_iter=2000))


def scores(y, p, outcomes):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    if outcomes == 2:
        return log_loss(y, p, labels=[0, 1]), float(((p >= 0.5) == (y == 1)).mean())
    p = p / p.sum(axis=1, keepdims=True)
    return log_loss(y, p, labels=[0, 1, 2]), float((p.argmax(axis=1) == y).mean())


def evaluate(name, y, current, recent, outcomes):
    rows = []
    for w in WEIGHTS:
        ll, acc = scores(y, (1 - w) * current + w * recent, outcomes)
        rows.append({"sport": name, "recent weight": w, "log loss": ll, "accuracy": acc, "count": len(y)})
    return rows


# ---------------------------------------------------------------- football
def football():
    from src.data.load_football import LEAGUE_NAMES, clean, load_league
    from src.features.football_features import MODEL_FEATURES, build_features
    recent_cols = ["form_gd_diff", "form_points_diff", "venue_gd_diff", "venue_points_diff"]
    ys, cur, rec = [], [], []
    for league in LEAGUE_NAMES:
        df = build_features(clean(load_league(league)))
        seasons = sorted(df["season"].unique())
        df = df[df["season"].isin(seasons[1:])]
        for season in [s for s in seasons if "2021/22" <= s <= "2025/26"]:
            tr, te = df[df["season"] < season], df[df["season"] == season]
            ys.append(te["label"].to_numpy())
            cur.append(lr().fit(tr[MODEL_FEATURES], tr["label"]).predict_proba(te[MODEL_FEATURES]))
            rec.append(lr().fit(tr[recent_cols], tr["label"]).predict_proba(te[recent_cols]))
    return evaluate("Football", np.concatenate(ys), np.vstack(cur), np.vstack(rec), 3)


# ---------------------------------------------------------------- tennis
def tennis():
    from src.data.load_tennis import TOUR_NAMES, load
    from src.features.tennis_features import MODEL_FEATURES, build_features, flipped
    ys, cur, rec = [], [], []
    for tour in TOUR_NAMES:
        df, _ = build_features(load(tour))
        df = df[df["year"] >= 2003]
        for year in range(2021, 2026):
            tr, te = df[df["year"] < year], df[df["year"] == year]
            both = pd.concat([tr, flipped(tr)])
            ys.append(te["p1_won"].to_numpy())
            cur.append(lr(False).fit(both[MODEL_FEATURES], both["p1_won"]).predict_proba(te[MODEL_FEATURES])[:, 1])
            rec.append(lr(False).fit(both[["form_diff"]], both["p1_won"]).predict_proba(te[["form_diff"]])[:, 1])
    return evaluate("Tennis", np.concatenate(ys), np.concatenate(cur), np.concatenate(rec), 2)


# ---------------------------------------------------------------- basketball
def nba():
    from src.data.nba import finished, load_all
    from src.features.nba_features import MODEL_FEATURES, build_features
    df, _ = build_features(finished(load_all()))
    df = df[df["season"] >= 2004]
    recent_cols = ["form_diff", "rest_diff", "b2b_diff"]
    ys, cur, rec = [], [], []
    for season in range(2021, 2026):
        tr, te = df[df["season"] < season], df[df["season"] == season]
        ys.append(te["home_win"].to_numpy())
        cur.append(lr().fit(tr[MODEL_FEATURES], tr["home_win"]).predict_proba(te[MODEL_FEATURES])[:, 1])
        rec.append(lr().fit(tr[recent_cols], tr["home_win"]).predict_proba(te[recent_cols])[:, 1])
    return evaluate("Basketball", np.concatenate(ys), np.concatenate(cur), np.concatenate(rec), 2)


# ---------------------------------------------------------------- golf
def golf():
    from src.data.load_golf import load
    from src.features.golf_features import PART_FEATURES, build_features, flipped, make_pairs
    df, _ = build_features(load())
    pairs = make_pairs(df[df["season"] >= 2016])
    cols = [f"d_{c}" for c in PART_FEATURES] + ["d_sg_form", "d_cut_rate"]
    ys, cur, rec = [], [], []
    for season in range(2019, 2023):
        tr, te = pairs[pairs["season"] < season], pairs[pairs["season"] == season]
        ys.append(te["a_ahead"].to_numpy())
        b1, b2 = pd.concat([tr, flipped(tr, cols)]), pd.concat([tr, flipped(tr, ["d_sg_form"])])
        cur.append(lr(False).fit(b1[cols], b1["a_ahead"]).predict_proba(te[cols])[:, 1])
        rec.append(lr(False).fit(b2[["d_sg_form"]], b2["a_ahead"]).predict_proba(te[["d_sg_form"]])[:, 1])
    return evaluate("Golf", np.concatenate(ys), np.concatenate(cur), np.concatenate(rec), 2)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    rows = []
    for fn in (football, tennis, nba, golf):
        part = fn()
        rows += part
        print(pd.DataFrame(part).to_string(index=False, float_format=lambda v: f"{v:.4f}"), "\n")
    table = pd.DataFrame(rows)
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text("# Leaning on recent results: test\n\n"
                      "chance = (1 - w) x current prediction + w x recent-results-only prediction.\n"
                      "Each season predicted by models trained only on earlier seasons.\n\n"
                      + table.to_markdown(index=False, floatfmt=".4f"), encoding="utf-8")
    print(f"Saved {REPORT}")


if __name__ == "__main__":
    main()
