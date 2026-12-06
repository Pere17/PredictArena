"""NBA features, built only from games played BEFORE each game.

Features ("home minus away", so 0 means "even"):
  elo_diff    Elo rating gap (FiveThirtyEight's NBA Elo: winning by more counts more,
              ratings move 25% back to average between seasons)
  form_diff   average points margin over the last 10 games
  rest_diff   days of rest (capped at 4)
  b2b_diff    playing on the second night of back-to-back games (1 = yes)
Home-court advantage is the model's starting point (its intercept).
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass, field

import pandas as pd

START_ELO, MEAN_ELO = 1500.0, 1505.0
K, HOME_ELO = 20, 100
CARRY_OVER = 0.75     # share of last season's rating kept
FORM_GAMES, MAX_REST = 10, 4
MODEL_FEATURES = ["elo_diff", "form_diff", "rest_diff", "b2b_diff"]


@dataclass
class NBAState:
    elo: dict = field(default_factory=lambda: defaultdict(lambda: START_ELO))
    margins: dict = field(default_factory=lambda: defaultdict(lambda: deque(maxlen=FORM_GAMES)))
    last_date: dict = field(default_factory=dict)
    season: int | None = None

    def new_season(self, season: int) -> None:
        if self.season is not None and season != self.season:
            for team in list(self.elo):
                self.elo[team] = CARRY_OVER * self.elo[team] + (1 - CARRY_OVER) * MEAN_ELO
            self.margins.clear()
            self.last_date.clear()
        self.season = season

    def rest(self, team: str, date) -> int:
        last = self.last_date.get(team)
        return MAX_REST if last is None else max(0, min(MAX_REST, (date - last).days - 1))

    def features(self, home: str, away: str, date) -> dict:
        hm, am = self.margins[home], self.margins[away]
        h_form = sum(hm) / len(hm) if hm else 0.0
        a_form = sum(am) / len(am) if am else 0.0
        h_rest, a_rest = self.rest(home, date), self.rest(away, date)
        return {
            "h_elo": self.elo[home], "a_elo": self.elo[away], "h_form": h_form, "a_form": a_form,
            "h_form_games": len(hm), "a_form_games": len(am), "h_rest": h_rest, "a_rest": a_rest,
            "elo_diff": self.elo[home] - self.elo[away], "form_diff": h_form - a_form,
            "rest_diff": h_rest - a_rest, "b2b_diff": int(h_rest == 0) - int(a_rest == 0),
        }

    def played(self, home: str, away: str, date) -> None:
        """A game was played (or is scheduled): only the rest days change."""
        self.last_date[home] = self.last_date[away] = date

    def update(self, home: str, away: str, date, home_pts: int, away_pts: int) -> None:
        margin = home_pts - away_pts
        exp_home = 1 / (1 + 10 ** ((self.elo[away] - self.elo[home] - HOME_ELO) / 400))
        winner_gap = (self.elo[home] + HOME_ELO - self.elo[away]) * (1 if margin > 0 else -1)
        multiplier = (abs(margin) + 3) ** 0.8 / (7.5 + 0.006 * winner_gap)
        change = K * multiplier * ((margin > 0) - exp_home)
        self.elo[home] += change
        self.elo[away] -= change
        self.margins[home].append(margin)
        self.margins[away].append(-margin)
        self.played(home, away, date)


def build_features(games: pd.DataFrame) -> tuple[pd.DataFrame, NBAState]:
    """Features for every finished game (from earlier games only) and the final state."""
    state = NBAState()
    rows = []
    for g in games.itertuples(index=False):
        state.new_season(g.season)
        rows.append(state.features(g.home_team, g.away_team, g.date))
        state.update(g.home_team, g.away_team, g.date, g.home_pts, g.away_pts)
    return pd.concat([games, pd.DataFrame(rows, index=games.index)], axis=1), state


def upcoming_features(state: NBAState, schedule: pd.DataFrame) -> pd.DataFrame:
    """Features for scheduled games, in date order. Each scheduled game counts for the
    next game's rest days; ratings stay as they are now (no results yet)."""
    import copy
    state = copy.deepcopy(state)
    rows = []
    for g in schedule.itertuples(index=False):
        state.new_season(g.season)
        rows.append(state.features(g.home_team, g.away_team, g.date))
        state.played(g.home_team, g.away_team, g.date)
    return pd.concat([schedule.reset_index(drop=True), pd.DataFrame(rows)], axis=1)
