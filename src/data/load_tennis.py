"""Load and clean tennis singles matches (ATP men, WTA women), 2000 to today.

Source: Jeff Sackmann's tennis_atp / tennis_wta data (archive copy), licence
CC BY-NC-SA 4.0 (non-commercial, credit required): see data/tennis/LICENSE.

Each file row is "winner beat loser". A model must not learn "the first name
always wins", so every match gets a fair coin flip deciding who is player 1.
The flip is fixed (based on the match itself), so results are repeatable.

Run:
    python -m src.data.load_tennis
"""

from __future__ import annotations

import sys
import zlib
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parents[2] / "data" / "tennis"
TOUR_NAMES = {"atp": "ATP (men)", "wta": "WTA (women)"}
SURFACES = ["Hard", "Clay", "Grass"]  # carpet counts as hard (indoor, fast)

# Team events (Davis Cup, Billie Jean King Cup) and lower ITF events are left out.
SKIP_LEVELS = {"D", "50+H", "35+H"}
SERVE_STATS = ["ace", "df", "svpt", "1stIn", "1stWon", "2ndWon", "bpSaved", "bpFaced"]
ROUND_ORDER = {"ER": 0, "RR": 1, "R128": 2, "R64": 3, "R32": 4, "R16": 5, "QF": 6, "SF": 7, "BR": 8, "F": 9}
LEVEL_NAMES = {"G": "Grand Slam", "M": "Masters 1000", "PM": "WTA 1000", "P": "WTA 1000/500", "F": "Tour Finals",
               "A": "Tour event", "I": "WTA 500/250", "O": "Olympics"}


def load_tour(tour: str) -> pd.DataFrame:
    files = sorted((DATA_DIR / tour).glob("*.csv"))
    if not files:
        raise FileNotFoundError(f"No tennis files in {DATA_DIR / tour}")
    return pd.concat((pd.read_csv(f, low_memory=False) for f in files), ignore_index=True)


def _coin(row) -> int:
    """1 if the winner becomes player 1. Fixed for each match, 50/50 over all matches."""
    key = f"{row.tourney_id}|{row.match_num}|{row.winner_id}|{row.loser_id}"
    return zlib.crc32(key.encode()) & 1


def clean(raw: pd.DataFrame, tour: str) -> pd.DataFrame:
    df = raw[~raw["tourney_level"].isin(SKIP_LEVELS)].copy()
    df = df[~df["score"].astype(str).str.contains("W/O|DEF|unfinished", case=False, na=False)]  # walkovers
    df = df.dropna(subset=["winner_name", "loser_name", "tourney_date"])
    df["date"] = pd.to_datetime(df["tourney_date"].astype(int).astype(str), format="%Y%m%d")
    surface = df["surface"].astype(str).str.capitalize().replace({"Carpet": "Hard"})
    df["surface"] = surface.where(surface.isin(SURFACES), "Hard")
    df["round_order"] = df["round"].map(ROUND_ORDER).fillna(1)

    w_first = df.apply(_coin, axis=1).astype(bool)
    out = pd.DataFrame({
        "date": df["date"], "tour": tour, "tourney": df["tourney_name"], "level": df["tourney_level"],
        "surface": df["surface"], "round": df["round"], "round_order": df["round_order"],
        "best_of": df["best_of"], "match_num": df["match_num"], "score": df["score"],
    })
    for col in ("name", "rank", "age"):
        winner, loser = df[f"winner_{col}"], df[f"loser_{col}"]
        suffix = "" if col == "name" else f"_{col}"
        out[f"p1{suffix}"] = winner.where(w_first, loser)  # winner is player 1 if the coin says so
        out[f"p2{suffix}"] = loser.where(w_first, winner)
    # Serve statistics (for the match analysis only; the models don't use them). Missing for about 1% of matches.
    for stat in SERVE_STATS:
        winner, loser = df[f"w_{stat}"], df[f"l_{stat}"]
        out[f"p1_{stat}"] = winner.where(w_first, loser)
        out[f"p2_{stat}"] = loser.where(w_first, winner)
    out["p1_won"] = w_first.astype(int)
    out["year"] = out["date"].dt.year
    # Matches in the order they were played: date, tournament, round.
    out = out.sort_values(["date", "tourney", "round_order", "match_num"], kind="stable", ignore_index=True)
    return out


def load(tour: str) -> pd.DataFrame:
    return clean(load_tour(tour), tour)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    for tour in TOUR_NAMES:
        df = load(tour)
        print(f"{TOUR_NAMES[tour]}: {len(df):,} matches, {df['date'].min():%Y-%m-%d} to {df['date'].max():%Y-%m-%d}, "
              f"player 1 won {df['p1_won'].mean():.1%} (should be about 50%)")
        print("  surfaces:", df["surface"].value_counts().to_dict())


if __name__ == "__main__":
    main()
