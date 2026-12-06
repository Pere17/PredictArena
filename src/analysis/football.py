"""Football match analysis: last 5 games, home/away form, goals, shots, head-to-head, table.

Uses only league matches in our data. Team news (injuries, suspensions, line-ups)
has no reliable free source, so it is listed as "not checked" instead of guessed.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from src.analysis.base import Analysis, KeyFactor, direction, join_sentences, num, record, short_record, note_staleness

OUTCOME_ORDER = ["Home win", "Draw", "Away win"]


def team_games(matches: pd.DataFrame, team: str, n: int = 5, venue: str | None = None,
               before: pd.Timestamp | None = None) -> pd.DataFrame:
    """A team's last n league games from its own point of view (oldest first).
    venue: None = all, "H" = home only, "A" = away only."""
    m = matches if before is None else matches[matches["date"] < before]
    home = m["home_team"] == team
    away = m["away_team"] == team
    mask = home if venue == "H" else away if venue == "A" else home | away
    g = m[mask].tail(n)
    at_home = g["home_team"] == team

    def side(h_col, a_col):
        if h_col not in g:
            return pd.Series(np.nan, index=g.index)
        return np.where(at_home, g[h_col], g[a_col]).astype(float)

    out = pd.DataFrame({
        "date": g["date"], "venue": np.where(at_home, "H", "A"),
        "opponent": np.where(at_home, g["away_team"], g["home_team"]),
        "gf": side("home_goals", "away_goals").astype(int), "ga": side("away_goals", "home_goals").astype(int),
        "sot_for": side("home_sot", "away_sot"), "sot_against": side("away_sot", "home_sot"),
    })
    out["result"] = np.where(out["gf"] > out["ga"], "W", np.where(out["gf"] == out["ga"], "D", "L"))
    return out.reset_index(drop=True)


def show_games(g: pd.DataFrame) -> pd.DataFrame:
    """Newest first, readable columns."""
    return pd.DataFrame({
        "Date": g["date"].dt.strftime("%d %b"), "Opponent": g["opponent"] + np.where(g["venue"] == "H", " (H)", " (A)"),
        "Score": g["gf"].astype(str) + "-" + g["ga"].astype(str), "Result": g["result"],
    }).iloc[::-1].reset_index(drop=True)


def meetings(matches: pd.DataFrame, home: str, away: str, n: int = 5) -> pd.DataFrame:
    m = matches[((matches["home_team"] == home) & (matches["away_team"] == away))
                | ((matches["home_team"] == away) & (matches["away_team"] == home))].tail(n)
    return m


def analyse(matches: pd.DataFrame, home: str, away: str, probs: dict, factors: pd.DataFrame,
            ou: dict | None = None, table: pd.DataFrame | None = None,
            match_date: pd.Timestamp | None = None) -> Analysis:
    match_date = pd.Timestamp(match_date or pd.Timestamp.now()).tz_localize(None).normalize()
    favourite = max(OUTCOME_ORDER, key=lambda k: probs[k])
    pick = {"Home win": f"{home} win", "Draw": "Draw", "Away win": f"{away} win"}[favourite]
    fav_team = {"Home win": home, "Away win": away}.get(favourite)

    last = {t: team_games(matches, t, 5) for t in (home, away)}
    venue = {home: team_games(matches, home, 5, "H"), away: team_games(matches, away, 5, "A")}
    h2h = meetings(matches, home, away)

    a = Analysis(sport="football", left=home, right=away, pick=pick, chance=float(probs[favourite]), outcomes=3,
                 probs={f"{home} win": probs["Home win"], "Draw": probs["Draw"], f"{away} win": probs["Away win"]},
                 data_until=matches["date"].max())
    a.last5 = {t: show_games(g) for t, g in last.items()}
    a.form = {t: list(g["result"]) for t, g in last.items()}

    # ---------------- sentences for each model factor, from real numbers ----------------
    def goals_line(t):
        g = last[t]
        return f"{t}: {record(list(g['result']))}, scoring {g['gf'].mean():.1f} and conceding {g['ga'].mean():.1f} a game"

    pos = {}
    if table is not None and not table.empty:
        for t in (home, away):
            row = table[table["Team"] == t]
            pos[t] = None if row.empty else row.iloc[0]

    def strength_text():
        parts = []
        for t in (home, away):
            r = pos.get(t)
            if r is not None:
                parts.append(f"{t} are {int(r['Pos'])}{_suffix(int(r['Pos']))} with {int(r['Pts'])} points")
        base = "Over the last few seasons " + (f"{fav_team} have the stronger record" if fav_team else
                                              "the two teams have been evenly matched")
        return base + (f" ({'; '.join(parts)})." if parts else ".")

    def venue_text():
        h, w = venue[home], venue[away]
        return (f"At home, {home} have {record(list(h['result']))} in their last {len(h)}. "
                f"Away from home, {away} have {record(list(w['result']))} in their last {len(w)}.")

    def h2h_text():
        if h2h.empty:
            return "They have not met in the league in our records, so there is no head-to-head history."
        hw = int((((h2h["home_team"] == home) & (h2h["result"] == "H")) | ((h2h["away_team"] == home) & (h2h["result"] == "A"))).sum())
        aw = int((((h2h["home_team"] == away) & (h2h["result"] == "H")) | ((h2h["away_team"] == away) & (h2h["result"] == "A"))).sum())
        d = len(h2h) - hw - aw
        return f"In their last {len(h2h)} meetings, {home} won {hw}, {away} won {aw} and {d} ended level."

    def rest_text(detail):
        return detail.replace("Days since last league game", "Days of rest since their last league game") + "."

    texts = {"Team strength (Elo)": strength_text, "Recent form": lambda: f"Last 5 games. {goals_line(home)}. {goals_line(away)}.",
             "Home / away form": venue_text, "Head-to-head": h2h_text}
    for _, f in factors.iterrows():
        name = f["factor"]
        text = texts[name]() if name in texts else rest_text(str(f["detail"]))
        d = direction(float(f["push"]))
        if d == "neutral" and name in ("Recent form", "Home / away form"):
            text += (" These results already count towards each team's overall strength, so on their own "
                     "they add little extra.")
        a.factors.append(KeyFactor(text, d, abs(float(f["push"]))))
    a.factors.sort(key=lambda k: -k.weight)

    # ---------------- extra facts (not part of the model) ----------------
    sot = {t: last[t]["sot_for"].mean() for t in (home, away)}
    if all(pd.notna(v) for v in sot.values()) and fav_team:
        other = away if fav_team == home else home
        better = sot[fav_team] >= sot[other]
        a.factors.append(KeyFactor(
            f"Shots on target, last 5: {home} {sot[home]:.1f} a game, {away} {sot[away]:.1f}.",
            "for" if better else "against", 0, kind="context"))

    # ---------------- comparison table ----------------
    def avg(t, col):
        return num(last[t][col].mean())

    def cs(t):
        g = last[t]
        return f"{int((g['ga'] == 0).sum())} of {len(g)}"

    a.stats = [
        (avg(home, "gf"), "Goals scored per game (last 5)", avg(away, "gf")),
        (avg(home, "ga"), "Goals conceded per game (last 5)", avg(away, "ga")),
        (cs(home), "Clean sheets (last 5)", cs(away)),
        (f"{int((last[home]['gf'] == 0).sum())} of {len(last[home])}", "Games without scoring (last 5)",
         f"{int((last[away]['gf'] == 0).sum())} of {len(last[away])}"),
        (avg(home, "sot_for"), "Shots on target per game (last 5)", avg(away, "sot_for")),
        (short_record(list(venue[home]["result"])), "Record at home / away (last 5)",
         short_record(list(venue[away]["result"]))),
    ]
    if pos.get(home) is not None and pos.get(away) is not None:
        a.stats.insert(0, (f"{int(pos[home]['Pos'])}{_suffix(int(pos[home]['Pos']))} · {int(pos[home]['Pts'])} pts",
                           "League position", f"{int(pos[away]['Pos'])}{_suffix(int(pos[away]['Pos']))} · {int(pos[away]['Pts'])} pts"))
    a.stats_note = f"Record row: {home}'s last 5 home games and {away}'s last 5 away games."

    # ---------------- head-to-head ----------------
    if not h2h.empty:
        a.h2h = pd.DataFrame({"Date": h2h["date"].dt.strftime("%d %b %Y"),
                              "Match": h2h["home_team"] + " " + h2h["home_goals"].astype(str) + "-"
                              + h2h["away_goals"].astype(str) + " " + h2h["away_team"]}).iloc[::-1]
    a.h2h_note = h2h_text()

    # ---------------- goals ----------------
    if ou is not None and pd.notna(ou.get("p_over")):
        p_over = float(ou["p_over"])
        total = {t: last[t]["gf"].mean() + last[t]["ga"].mean() for t in (home, away)}
        a.extra.append(("How many goals?", f"We expect **{'3 or more goals' if p_over >= 0.5 else '2 goals or fewer'}** "
                                 f"({max(p_over, 1 - p_over):.0%} chance). {home}'s last 5 games averaged "
                                 f"{total[home]:.1f} goals in total, {away}'s {total[away]:.1f}."))

    # ---------------- what we could not check / weaknesses ----------------
    a.missing = ["Injuries, suspensions and expected line-ups (no reliable free source)",
                 "Cup and European games (only league matches are in our data)"]
    for t in (home, away):
        if len(last[t]) < 5:
            a.gaps.append(f"{t} have only {len(last[t])} league games in our records.")
    if len(h2h) < 2:
        a.gaps.append("Few or no previous league meetings between these teams.")
    if all(np.isnan(v) for v in sot.values()):
        a.gaps.append("Shot statistics are not available for the most recent games.")
    note_staleness(a, match_date, "football")

    a.summary = _summary(a, fav_team, probs, home, away)
    return a


def _suffix(n: int) -> str:
    return "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")


def _summary(a: Analysis, fav_team: str | None, probs: dict, home: str, away: str) -> str:
    model = [f for f in a.factors if f.kind == "model"]
    pro = [f for f in model if f.direction == "for"][:2]
    con = [f for f in model if f.direction == "against"][:1]
    if fav_team:
        lead = f"We lean towards **{fav_team} to win** ({a.chance:.0%} chance)."
    else:
        lead = f"We think a **draw** is the single most likely result ({a.chance:.0%} chance), but it is close."
    why = ("Main reasons: " + " ".join(f.text for f in pro)) if pro else ""
    but = ("On the other hand: " + con[0].text) if con else ""
    other = sorted(((k, v) for k, v in a.probs.items() if k != a.pick), key=lambda kv: -kv[1])[0]
    other_text = "a draw" if other[0] == "Draw" else f"{other[0].removesuffix(' win')} winning"
    rest = f"{other_text[0].upper() + other_text[1:]} is still possible ({other[1]:.0%}), so this is not a certainty."
    return join_sentences([lead, why, but, rest])

