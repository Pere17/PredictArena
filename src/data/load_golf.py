"""Load and clean PGA Tour tournament results, 2015 to June 2022.

Source: Kaggle, "ASA All PGA Raw Data - Tourn Level" (Advanced Sports Analytics,
scraped from public PGA Tour / ESPN results). One row per player per tournament:
finishing position and strokes gained (SG) per round.

Strokes gained = shots better (+) or worse (-) than the average player in the field,
per round. Split into off the tee, approach, around the green and putting. It is
missing at courses without ShotLink tracking (about 1 result in 5); there we use the
player's score per round compared with the field instead, which measures the same thing.

Run:
    python -m src.data.load_golf
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

DATA_FILE = Path(__file__).resolve().parents[2] / "data" / "golf" / "pga_tournaments.csv"
CUT_RANK = 999          # missed the cut: behind everyone who made it
SG_PARTS = ["sg_ott", "sg_app", "sg_arg", "sg_putt"]


def finish_rank(finish: str) -> float:
    """'T17' -> 17, '1' -> 1, CUT / MDF -> 999, WD / DQ -> NaN (no result)."""
    f = str(finish).strip().upper()
    if f in {"CUT", "MDF", "MC"}:
        return CUT_RANK
    f = f.lstrip("T")
    return float(f) if f.isdigit() else np.nan


def load() -> pd.DataFrame:
    raw = pd.read_csv(DATA_FILE, low_memory=False)
    df = raw.drop_duplicates(["tournament id", "player id"]).copy()
    df = df[df["n_rounds"] > 0]
    out = pd.DataFrame({
        "date": pd.to_datetime(df["date"]), "season": df["season"].astype(int),
        "tournament_id": df["tournament id"].astype(int), "tournament": df["tournament name"],
        "course": df["course"], "player_id": df["player id"].astype(int), "player": df["player"],
        "finish": df["Finish"].astype(str), "rounds": df["n_rounds"].astype(int),
        "made_cut": df["made_cut"].astype(int), "no_cut": df["no_cut"].astype(int),
        "to_par_per_round": (df["strokes"] - df["hole_par"]) / df["n_rounds"],
    })
    # "Finish" is sometimes empty: fall back to the position column, then to the cut flag.
    rank = df["Finish"].map(lambda f: finish_rank(f) if pd.notna(f) else np.nan)
    rank = rank.fillna(df["pos"]).where(df["Finish"].notna() | df["pos"].notna() | (df["made_cut"] == 1),
                                         rank.fillna(CUT_RANK))
    out["rank"] = rank.astype(float)
    shown = rank.map(lambda r: "CUT" if r == CUT_RANK else "" if pd.isna(r) else str(int(r)))
    out["finish"] = df["Finish"].where(df["Finish"].notna(), shown).astype(str)
    for c in SG_PARTS + ["sg_total"]:
        out[c] = df[c].astype(float)
    # Score vs field per round (positive = better than the field), for courses without SG.
    field = out.groupby("tournament_id")["to_par_per_round"].transform("mean")
    out["score_vs_field"] = field - out["to_par_per_round"]
    out["sg"] = out["sg_total"].fillna(out["score_vs_field"])
    out["top10"] = (out["rank"] <= 10).astype(int)
    return out.sort_values(["date", "tournament_id", "rank"], ignore_index=True)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    df = load()
    print(f"{len(df):,} results, {df['tournament_id'].nunique()} tournaments, {df['player'].nunique()} players, "
          f"{df['date'].min():%d %b %Y} to {df['date'].max():%d %b %Y}")
    print(f"Strokes gained recorded for {df['sg_total'].notna().mean():.0%}; "
          f"correlation with score vs field where both exist: "
          f"{df[['sg_total', 'score_vs_field']].dropna().corr().iloc[0, 1]:.2f}")
    print(f"No result (withdrew / disqualified): {df['rank'].isna().sum()}")


if __name__ == "__main__":
    main()
