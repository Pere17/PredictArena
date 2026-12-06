"""Build features for each football match, using ONLY games played before it.

This is the most important rule in the whole project: when we predict a
match, the model must not see anything that happened on or after match day.
Otherwise the accuracy would look great in testing but fail in real life.

Features per match (h_ = home team, a_ = away team):
    Form, last 5 league games anywhere:   wins, points, goals scored, goals conceded
    Venue form, last 5 games:             home team's last 5 HOME games,
                                          away team's last 5 AWAY games
    Head-to-head, last 5 meetings:        home team's wins / draws / losses vs this opponent
    Rest days:                            days since each team's previous league game
    Elo rating:                           running team-strength score (extra, not in the plan)
    *_diff columns:                       home value minus away value
    Goals (for over/under 2.5):           goals scored / conceded per game over the last
                                          20 games, league scoring level over the
                                          previous 365 days (earlier days only)

Note: the CSVs only contain league games, so rest days ignore cup / European games.
"""

from __future__ import annotations

import math
from collections import defaultdict, deque

import numpy as np
import pandas as pd

FORM_WINDOW = 5
GOALS_WINDOW = 20         # scoring ability is steadier than results: longer window
LEAGUE_GOALS_DAYS = "365D"
H2H_WINDOW = 5
MAX_REST_DAYS = 30  # after a summer break, "rest" stops meaning anything

# Elo settings
ELO_START = 1500.0
ELO_NEW_TEAM = 1400.0  # promoted teams are usually weaker than average
ELO_K = 20.0
ELO_HOME_ADVANTAGE = 60.0
ELO_SEASON_REGRESSION = 0.2  # pull 20% back to average each summer

FEATURE_COLUMNS = [
    # overall form
    "h_form_wins", "h_form_points", "h_form_gf", "h_form_ga",
    "a_form_wins", "a_form_points", "a_form_gf", "a_form_ga",
    # venue form
    "h_home_form_points", "h_home_form_gf", "h_home_form_ga",
    "a_away_form_points", "a_away_form_gf", "a_away_form_ga",
    # head to head
    "h2h_home_wins", "h2h_draws", "h2h_away_wins", "h2h_games",
    # rest
    "h_rest_days", "a_rest_days",
    # strength
    "h_elo", "a_elo",
    # differences
    "form_points_diff", "form_gd_diff", "venue_points_diff", "venue_gd_diff", "elo_diff",
    "rest_diff", "h2h_balance",
    # goals
    "h_gf20", "h_ga20", "a_gf20", "a_ga20", "league_goals", "abs_elo_diff",
]

# The compact set the model actually uses. Tests on 4 seasons showed it scores the
# same as all the columns above, and because each idea appears once, the "why"
# explanations make sense (overlapping features gave odd, cancelling weights).
# Goal difference is used for form because points include more luck.
MODEL_FEATURES = [
    "elo_diff",        # team strength
    "form_gd_diff",    # goal difference per game, last 5 games
    "venue_gd_diff",   # home team at home vs away team away, last 5
    "h2h_balance",     # head-to-head wins minus losses, last 5 meetings
    "h2h_draws",
    "h_rest_days", "a_rest_days",
]

# Over/Under 2.5 goals model. Chosen after comparing 5 feature sets over 4 seasons.
OU_FEATURES = [
    "h_gf20", "h_ga20",   # home team: goals scored / conceded per game, last 20
    "a_gf20", "a_ga20",   # away team
    "league_goals",       # average goals per game in this league, previous 365 days
    "abs_elo_diff",       # big mismatches tend to produce more goals
]

ELO_FEATURES = ["h_elo", "a_elo", "elo_diff"]

RESULT_TO_LABEL = {"H": 0, "D": 1, "A": 2}
LABELS = ["home", "draw", "away"]


# --------------------------------------------------------------------------
# Form features (rolling averages over each team's previous games)
# --------------------------------------------------------------------------

def _team_games(matches: pd.DataFrame) -> pd.DataFrame:
    """Turn one row per match into two rows: one per team in that match."""
    common = {"match_idx": matches.index, "date": matches["date"], "league": matches["league"]}
    home = pd.DataFrame({
        **common, "team": matches["home_team"], "is_home": True,
        "gf": matches["home_goals"], "ga": matches["away_goals"],
    })
    away = pd.DataFrame({
        **common, "team": matches["away_team"], "is_home": False,
        "gf": matches["away_goals"], "ga": matches["home_goals"],
    })
    games = pd.concat([home, away], ignore_index=True)
    games["win"] = (games["gf"] > games["ga"]).astype(float)
    games["points"] = np.select(
        [games["gf"] > games["ga"], games["gf"] == games["ga"]], [3.0, 1.0], 0.0)
    unplayed = games["gf"].isna()  # upcoming fixture: no result to learn from
    games.loc[unplayed, ["win", "points"]] = np.nan
    return games.sort_values(["date", "match_idx"]).reset_index(drop=True)


def _rolling_past(games: pd.DataFrame, by: list[str], cols: list[str], window: int) -> pd.DataFrame:
    """Average of the previous `window` games. shift(1) excludes the current game."""
    grouped = games.groupby(by, sort=False)[cols]
    return grouped.transform(lambda s: s.shift(1).rolling(window, min_periods=1).mean())


def add_form_features(matches: pd.DataFrame) -> pd.DataFrame:
    games = _team_games(matches)
    stats = ["win", "points", "gf", "ga"]

    overall = _rolling_past(games, ["league", "team"], stats, FORM_WINDOW)
    venue = _rolling_past(games, ["league", "team", "is_home"], ["points", "gf", "ga"], FORM_WINDOW)
    long_run = _rolling_past(games, ["league", "team"], ["gf", "ga"], GOALS_WINDOW)

    prev_date = games.groupby(["league", "team"], sort=False)["date"].shift(1)
    rest = (games["date"] - prev_date).dt.days.clip(upper=MAX_REST_DAYS)

    games = games.assign(
        form_wins=overall["win"], form_points=overall["points"],
        form_gf=overall["gf"], form_ga=overall["ga"],
        venue_points=venue["points"], venue_gf=venue["gf"], venue_ga=venue["ga"],
        rest_days=rest, gf20=long_run["gf"], ga20=long_run["ga"],
    )

    home = games[games["is_home"]].set_index("match_idx")
    away = games[~games["is_home"]].set_index("match_idx")

    out = matches.copy()
    for side, g in (("h", home), ("a", away)):
        out[f"{side}_form_wins"] = g["form_wins"]
        out[f"{side}_form_points"] = g["form_points"]
        out[f"{side}_form_gf"] = g["form_gf"]
        out[f"{side}_form_ga"] = g["form_ga"]
        out[f"{side}_rest_days"] = g["rest_days"]
        out[f"{side}_gf20"] = g["gf20"]
        out[f"{side}_ga20"] = g["ga20"]
    out["h_home_form_points"] = home["venue_points"]
    out["h_home_form_gf"] = home["venue_gf"]
    out["h_home_form_ga"] = home["venue_ga"]
    out["a_away_form_points"] = away["venue_points"]
    out["a_away_form_gf"] = away["venue_gf"]
    out["a_away_form_ga"] = away["venue_ga"]
    return out


# --------------------------------------------------------------------------
# Head-to-head and Elo (walk through matches in date order)
# --------------------------------------------------------------------------

def add_h2h_and_elo(matches: pd.DataFrame) -> pd.DataFrame:
    """Features are recorded BEFORE each match updates the history."""
    return _walk_matches(matches)[0]


def current_elo(matches: pd.DataFrame) -> dict[str, float]:
    """Each team's Elo rating after its most recent match (for the league table)."""
    matches = matches.sort_values(["date", "league", "home_team"]).reset_index(drop=True)
    ratings = _walk_matches(matches)[1]
    return {team: rating for (_, team), rating in ratings.items()}


def _walk_matches(matches: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Go through matches in date order, recording head-to-head and Elo before each one."""
    out = matches.copy()
    h2h_cols = {c: np.zeros(len(out)) for c in ["h2h_home_wins", "h2h_draws", "h2h_away_wins", "h2h_games"]}
    h_elo = np.zeros(len(out))
    a_elo = np.zeros(len(out))

    meetings: dict[tuple, deque] = defaultdict(lambda: deque(maxlen=H2H_WINDOW))  # pair -> winners
    ratings: dict[tuple, float] = {}
    last_season: dict[str, str] = {}

    for i, (league, season, home, away, hg, ag) in enumerate(zip(
            out["league"], out["season"], out["home_team"], out["away_team"],
            out["home_goals"], out["away_goals"])):

        # New season: pull every rating in this league a bit back to average.
        if last_season.get(league) != season:
            if league in last_season:
                for key in [k for k in ratings if k[0] == league]:
                    ratings[key] += ELO_SEASON_REGRESSION * (ELO_START - ratings[key])
            last_season[league] = season

        # --- record features (only past information) ---
        pair = (league, *sorted((home, away)))
        past = meetings[pair]
        h2h_cols["h2h_home_wins"][i] = sum(w == home for w in past)
        h2h_cols["h2h_away_wins"][i] = sum(w == away for w in past)
        h2h_cols["h2h_draws"][i] = sum(w is None for w in past)
        h2h_cols["h2h_games"][i] = len(past)

        rh = ratings.setdefault((league, home), ELO_NEW_TEAM)
        ra = ratings.setdefault((league, away), ELO_NEW_TEAM)
        h_elo[i], a_elo[i] = rh, ra

        # --- now update the history with this match's result ---
        if pd.isna(hg) or pd.isna(ag):
            continue  # upcoming fixture: nothing to learn yet
        past.append(home if hg > ag else away if ag > hg else None)

        expected_home = 1 / (1 + 10 ** ((ra - rh - ELO_HOME_ADVANTAGE) / 400))
        actual_home = 1.0 if hg > ag else 0.5 if hg == ag else 0.0
        margin = math.log(abs(hg - ag) + 1) + 1  # bigger wins move ratings more
        change = ELO_K * margin * (actual_home - expected_home)
        ratings[(league, home)] = rh + change
        ratings[(league, away)] = ra - change

    for col, values in h2h_cols.items():
        out[col] = values
    out["h_elo"] = h_elo
    out["a_elo"] = a_elo
    return out, ratings


def add_league_goals(df: pd.DataFrame) -> pd.Series:
    """Average goals per game in the league over the previous 365 days.
    Uses whole days only (closed="left"), so games on the same day never
    see each other's results."""
    goals = df["home_goals"] + df["away_goals"]
    daily = (pd.DataFrame({"league": df["league"], "date": df["date"], "goals": goals,
                           "played": goals.notna().astype(float)})
             .groupby(["league", "date"], as_index=False)[["goals", "played"]].sum(min_count=1))
    daily["goals"] = daily["goals"].fillna(0)
    parts = []
    for league, g in daily.groupby("league"):
        g = g.set_index("date").sort_index()
        roll = g[["goals", "played"]].rolling(LEAGUE_GOALS_DAYS, closed="left").sum()
        avg = (roll["goals"] / roll["played"]).where(roll["played"] >= 30)  # need enough games
        parts.append(pd.DataFrame({"league": league, "date": g.index, "league_goals": avg.to_numpy()}))
    lookup = pd.concat(parts, ignore_index=True)
    return df[["league", "date"]].merge(lookup, on=["league", "date"], how="left")["league_goals"].to_numpy()


# --------------------------------------------------------------------------

def build_features(matches: pd.DataFrame) -> pd.DataFrame:
    """Add every feature column. `matches` is the clean table from load_football."""
    matches = matches.sort_values(["date", "league", "home_team"]).reset_index(drop=True)
    df = add_h2h_and_elo(add_form_features(matches))
    df["form_points_diff"] = df["h_form_points"] - df["a_form_points"]
    df["form_gd_diff"] = (df["h_form_gf"] - df["h_form_ga"]) - (df["a_form_gf"] - df["a_form_ga"])
    df["venue_points_diff"] = df["h_home_form_points"] - df["a_away_form_points"]
    df["venue_gd_diff"] = ((df["h_home_form_gf"] - df["h_home_form_ga"])
                           - (df["a_away_form_gf"] - df["a_away_form_ga"]))
    df["h2h_balance"] = df["h2h_home_wins"] - df["h2h_away_wins"]
    df["elo_diff"] = df["h_elo"] - df["a_elo"]
    df["rest_diff"] = df["h_rest_days"] - df["a_rest_days"]
    df["abs_elo_diff"] = df["elo_diff"].abs()
    df["league_goals"] = add_league_goals(df)
    df["label"] = df["result"].map(RESULT_TO_LABEL)
    total = df["home_goals"] + df["away_goals"]
    df["over25"] = (total > 2.5).astype(float).where(total.notna())
    return df


def features_for_fixtures(matches: pd.DataFrame, fixtures: pd.DataFrame) -> pd.DataFrame:
    """Features for upcoming games.

    `matches`: played games (clean table). `fixtures`: columns date, league,
    season, home_team, away_team. Only games played BEFORE the earliest fixture
    date are used, so no result from fixture day onwards can leak in.
    """
    fixtures = fixtures.assign(_fixture=True, _order=np.arange(len(fixtures)),
                               home_goals=np.nan, away_goals=np.nan, result=None)
    history = matches[matches["date"] < fixtures["date"].min()].assign(_fixture=False)
    df = build_features(pd.concat([history, fixtures], ignore_index=True))
    out = df[df["_fixture"].astype(bool)]
    # build_features sorts by date and home team; return rows in the caller's order
    # so row i always belongs to fixture i.
    return out.sort_values("_order").drop(columns=["_fixture", "_order"]).reset_index(drop=True)


def bookmaker_over_probability(df: pd.DataFrame) -> pd.Series:
    """Bookmaker chance of over 2.5 goals, with their margin removed."""
    over, under = 1 / df["odds_over25"], 1 / df["odds_under25"]
    return over / (over + under)


def bookmaker_probabilities(df: pd.DataFrame) -> pd.DataFrame:
    """Turn average odds into probabilities. 1/odds adds up to more than 100%
    (the bookmaker's margin), so we divide by the total to remove it."""
    implied = 1 / df[["odds_home", "odds_draw", "odds_away"]]
    probs = implied.div(implied.sum(axis=1), axis=0)
    probs.columns = LABELS
    return probs
