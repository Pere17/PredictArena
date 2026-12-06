"""Tennis features, built only from matches played BEFORE each match.

We walk through the matches in the order they were played. For each match we
first write down what was known beforehand (ratings, ranking, form, head-to-head),
and only then update everything with its result.

Features (all "player 1 minus player 2", so 0 means "even"):
  elo_diff          overall Elo rating gap
  surface_elo_diff  Elo gap on this surface (hard, clay or grass) only
  rank_diff         world-ranking gap, on a log scale (no. 1 vs 2 is a bigger gap than 101 vs 102)
  form_diff         share of the last 10 matches won
  h2h_balance       head-to-head wins of player 1 minus player 2
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

START_ELO = 1500.0
UNRANKED = 1500  # ranking used when a player has none
FORM_GAMES = 10
MODEL_FEATURES = ["elo_diff", "surface_elo_diff", "rank_diff", "form_diff", "h2h_balance"]


def k_factor(matches_played: int) -> float:
    """New players' ratings move fast, experienced players' slowly (FiveThirtyEight's tennis Elo)."""
    return 250 / (matches_played + 5) ** 0.4


def expected(r_a: float, r_b: float) -> float:
    return 1 / (1 + 10 ** ((r_b - r_a) / 400))


@dataclass
class TennisState:
    """Everything known about every player at one moment."""
    elo: dict = field(default_factory=lambda: defaultdict(lambda: START_ELO))
    played: dict = field(default_factory=lambda: defaultdict(int))
    surface_elo: dict = field(default_factory=lambda: defaultdict(lambda: START_ELO))  # key (player, surface)
    surface_played: dict = field(default_factory=lambda: defaultdict(int))
    form: dict = field(default_factory=lambda: defaultdict(lambda: deque(maxlen=FORM_GAMES)))
    h2h: dict = field(default_factory=lambda: defaultdict(int))  # key (winner, loser) -> wins
    rank: dict = field(default_factory=dict)
    last_date: dict = field(default_factory=dict)

    def features(self, a: str, b: str, surface: str, rank_a=None, rank_b=None) -> dict:
        ra = rank_a if pd.notna(rank_a) else self.rank.get(a, UNRANKED)
        rb = rank_b if pd.notna(rank_b) else self.rank.get(b, UNRANKED)
        fa, fb = self.form[a], self.form[b]
        return {
            "p1_elo": self.elo[a], "p2_elo": self.elo[b],
            "p1_surface_elo": self.surface_elo[(a, surface)], "p2_surface_elo": self.surface_elo[(b, surface)],
            "p1_rank_now": ra, "p2_rank_now": rb,
            "p1_form_won": sum(fa), "p1_form_games": len(fa), "p2_form_won": sum(fb), "p2_form_games": len(fb),
            "p1_h2h": self.h2h[(a, b)], "p2_h2h": self.h2h[(b, a)],
            "elo_diff": self.elo[a] - self.elo[b],
            "surface_elo_diff": self.surface_elo[(a, surface)] - self.surface_elo[(b, surface)],
            "rank_diff": np.log2(rb) - np.log2(ra),
            "form_diff": (sum(fa) / len(fa) if fa else 0.5) - (sum(fb) / len(fb) if fb else 0.5),
            "h2h_balance": self.h2h[(a, b)] - self.h2h[(b, a)],
        }

    def update(self, winner: str, loser: str, surface: str, date, w_rank=None, l_rank=None) -> None:
        e = expected(self.elo[winner], self.elo[loser])
        kw, kl = k_factor(self.played[winner]), k_factor(self.played[loser])
        self.elo[winner] += kw * (1 - e)
        self.elo[loser] -= kl * (1 - e)
        self.played[winner] += 1
        self.played[loser] += 1

        w, l = (winner, surface), (loser, surface)
        e = expected(self.surface_elo[w], self.surface_elo[l])
        kw, kl = k_factor(self.surface_played[w]), k_factor(self.surface_played[l])
        self.surface_elo[w] += kw * (1 - e)
        self.surface_elo[l] -= kl * (1 - e)
        self.surface_played[w] += 1
        self.surface_played[l] += 1

        self.form[winner].append(1)
        self.form[loser].append(0)
        self.h2h[(winner, loser)] += 1
        for player, rank in ((winner, w_rank), (loser, l_rank)):
            if pd.notna(rank):
                self.rank[player] = int(rank)
            self.last_date[player] = date


def build_features(matches: pd.DataFrame) -> tuple[pd.DataFrame, TennisState]:
    """Features for every match (from earlier matches only) and the final state for new predictions."""
    state = TennisState()
    rows = []
    for m in matches.itertuples(index=False):
        rows.append(state.features(m.p1, m.p2, m.surface, m.p1_rank, m.p2_rank))
        winner, loser = (m.p1, m.p2) if m.p1_won else (m.p2, m.p1)
        w_rank, l_rank = (m.p1_rank, m.p2_rank) if m.p1_won else (m.p2_rank, m.p1_rank)
        state.update(winner, loser, m.surface, m.date, w_rank, l_rank)
    feats = pd.DataFrame(rows, index=matches.index)
    return pd.concat([matches, feats], axis=1), state


def flipped(df: pd.DataFrame) -> pd.DataFrame:
    """The same matches seen from the other player's side (features negated, result swapped).
    Training on both sides makes P(A beats B) = 1 - P(B beats A) exactly."""
    out = df.copy()
    out[MODEL_FEATURES] = -out[MODEL_FEATURES]
    out["p1_won"] = 1 - out["p1_won"]
    return out
