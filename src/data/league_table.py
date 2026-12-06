"""Build a league table from match results.

Sorted by points, then goal difference, then goals scored. (Some leagues use
head-to-head as a tie-breaker; this simple table does not.)
"""

from __future__ import annotations

import pandas as pd

from src.features.football_features import current_elo


def league_table(matches: pd.DataFrame, season: str | None = None) -> pd.DataFrame:
    """Table for one season (default: the newest season in `matches`)."""
    season = season or matches["season"].max()
    games = matches[matches["season"] == season].sort_values("date")

    rows = []
    for side, opp, gf_col, ga_col in (("home_team", "away_team", "home_goals", "away_goals"),
                                      ("away_team", "home_team", "away_goals", "home_goals")):
        part = pd.DataFrame({"Team": games[side], "date": games["date"],
                             "GF": games[gf_col], "GA": games[ga_col]})
        rows.append(part)
    long = pd.concat(rows, ignore_index=True).sort_values("date")
    long["result"] = (long["GF"] > long["GA"]).map({True: "W"}).fillna(
        (long["GF"] == long["GA"]).map({True: "D", False: "L"}))

    table = long.groupby("Team").agg(
        P=("result", "size"),
        W=("result", lambda r: (r == "W").sum()),
        D=("result", lambda r: (r == "D").sum()),
        L=("result", lambda r: (r == "L").sum()),
        GF=("GF", "sum"), GA=("GA", "sum"),
        Form=("result", lambda r: " ".join(r.tail(5))),  # oldest -> newest
    )
    table["GD"] = table["GF"] - table["GA"]
    table["Pts"] = 3 * table["W"] + table["D"]

    elo = current_elo(matches)
    table["Elo"] = table.index.map(elo).astype(float).round(0)

    table = table.sort_values(["Pts", "GD", "GF"], ascending=False).reset_index()
    table.insert(0, "Pos", range(1, len(table) + 1))
    return table[["Pos", "Team", "P", "W", "D", "L", "GF", "GA", "GD", "Pts", "Form", "Elo"]]


def ordinal(n: int) -> str:
    """1 -> '1st', 2 -> '2nd', 11 -> '11th'."""
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"
