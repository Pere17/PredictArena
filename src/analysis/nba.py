"""NBA game analysis: last 5 games, points for/against, home and road records, rest,
shooting / rebounding / turnovers (official box scores) and head-to-head.
Player injuries and availability have no reliable free source: listed as not checked."""

from __future__ import annotations

import numpy as np
import pandas as pd

from src.analysis.base import Analysis, KeyFactor, direction, join_sentences, num, pct

BOX_STATS = [("fg_pct", "Field-goal %", "pct"), ("fg3_pct", "Three-point %", "pct"), ("reb", "Rebounds", "num"),
             ("ast", "Assists", "num"), ("tov", "Turnovers", "num")]


def team_games(done: pd.DataFrame, team: str, n: int | None = 5, venue: str | None = None,
               season: int | None = None) -> pd.DataFrame:
    m = done if season is None else done[done["season"] == season]
    home, away = m["home_team"] == team, m["away_team"] == team
    g = m[home if venue == "H" else away if venue == "A" else home | away]
    if n:
        g = g.tail(n)
    at_home = g["home_team"] == team
    out = pd.DataFrame({"date": g["date"], "game_id": g["game_id"],
                        "team_id": np.where(at_home, g["home_id"], g["away_id"]),
                        "venue": np.where(at_home, "H", "A"),
                        "opponent": np.where(at_home, g["away_team"], g["home_team"]),
                        "pf": np.where(at_home, g["home_pts"], g["away_pts"]).astype(int),
                        "pa": np.where(at_home, g["away_pts"], g["home_pts"]).astype(int)})
    out["result"] = np.where(out["pf"] > out["pa"], "W", "L")
    return out.reset_index(drop=True)


def box_averages(box: pd.DataFrame, games: pd.DataFrame) -> dict | None:
    if box is None or box.empty or games.empty:
        return None
    b = box.merge(games[["game_id", "team_id"]].astype({"game_id": str, "team_id": int}),
                  on=["game_id", "team_id"])
    if b.empty:
        return None
    return {k: float(b[k].mean()) for k, _, _ in BOX_STATS if k in b} | {"games": len(b)}


def wl(g: pd.DataFrame) -> str:
    return f"{int((g['result'] == 'W').sum())}-{int((g['result'] == 'L').sum())}" if len(g) else "–"


def analyse(done: pd.DataFrame, r: dict, feats: dict, home: str, away: str, box: pd.DataFrame | None = None,
            match_date: pd.Timestamp | None = None) -> Analysis:
    probs, fav = r["probs"], r["favourite"]
    other = away if fav == home else home
    season = int(done["season"].max())
    last = {t: team_games(done, t, 5) for t in (home, away)}
    last10 = {t: team_games(done, t, 10) for t in (home, away)}
    seas = {t: team_games(done, t, None, season=season) for t in (home, away)}
    home_rec = team_games(done, home, None, "H", season)
    road_rec = team_games(done, away, None, "A", season)

    an = Analysis(sport="nba", left=home, right=away, pick=f"{fav} to win", chance=float(probs[fav]), outcomes=2,
                  probs={home: probs[home], away: probs[away]}, data_until=done["date"].max())
    for t in (home, away):
        g = last[t]
        an.form[t] = list(g["result"])
        an.last5[t] = pd.DataFrame({"Date": g["date"].dt.strftime("%d %b"),
                                    "Opponent": g["opponent"] + np.where(g["venue"] == "H", " (H)", " (A)"),
                                    "Score": g["pf"].astype(str) + "-" + g["pa"].astype(str),
                                    "Result": g["result"]}).iloc[::-1].reset_index(drop=True)

    def margin(g):
        return (g["pf"] - g["pa"]).mean()

    texts = {
        "Home court": f"{home} play at home, where they are {wl(home_rec)} this season; {away} are {wl(road_rec)} on the road.",
        "Team strength (Elo)": f"This season: {home} {wl(seas[home])}, {away} {wl(seas[away])} (wins-losses), "
                               "with wins against strong teams counting more.",
        "Recent form": f"Last 10 games: {home} {wl(last10[home])} with an average points margin of "
                       f"{margin(last10[home]):+.1f}; {away} {wl(last10[away])}, {margin(last10[away]):+.1f}.",
        "Rest": _rest_text(feats, home, away),
    }
    for _, row in r["factors"].iterrows():
        an.factors.append(KeyFactor(texts.get(row["factor"], str(row["detail"]) + "."),
                                    direction(float(row["push"])), abs(float(row["push"]))))
    an.factors.sort(key=lambda k: -k.weight)

    bx = {t: box_averages(box, last10[t]) for t in (home, away)}
    if all(bx.values()):
        fb, ob = bx[fav], bx[other]
        an.factors.append(KeyFactor(
            f"Shooting, last 10 games: {fav} make {pct(fb['fg_pct'], 1)} of their shots, {other} {pct(ob['fg_pct'], 1)}. "
            f"Rebounds: {fav} {fb['reb']:.1f} a game, {other} {ob['reb']:.1f}.",
            "for" if fb["fg_pct"] >= ob["fg_pct"] else "against", 0, kind="context"))

    an.stats = [
        (wl(seas[home]), "Wins-losses this season", wl(seas[away])),
        (f"{wl(home_rec)} at home", "Home / road record", f"{wl(road_rec)} on the road"),
        (num(last[home]["pf"].mean()), "Points scored per game (last 5)", num(last[away]["pf"].mean())),
        (num(last[home]["pa"].mean()), "Points allowed per game (last 5)", num(last[away]["pa"].mean())),
    ]
    if all(bx.values()):
        for key, label, kind in BOX_STATS:
            fmt = (lambda v: pct(v, 1)) if kind == "pct" else (lambda v: num(v))
            an.stats.append((fmt(bx[home][key]), f"{label} (last 10)", fmt(bx[away][key])))
    an.stats.append((_rest_short(feats["h_rest"]), "Rest before this game", _rest_short(feats["a_rest"])))
    an.stats_note = "Shooting, rebounds, assists and turnovers come from the official NBA box scores."

    h2h = done[((done["home_team"] == home) & (done["away_team"] == away))
               | ((done["home_team"] == away) & (done["away_team"] == home))].tail(5)
    if len(h2h):
        winner = np.where(h2h["home_win"] == 1, h2h["home_team"], h2h["away_team"])
        an.h2h = pd.DataFrame({"Date": h2h["date"].dt.strftime("%d %b %Y"),
                               "Game": h2h["away_team"] + " " + h2h["away_pts"].astype(str) + " at "
                               + h2h["home_team"] + " " + h2h["home_pts"].astype(str),
                               "Winner": winner}).iloc[::-1].reset_index(drop=True)
        an.h2h_note = (f"Last {len(h2h)} meetings: {home} won {int((winner == home).sum())}, "
                       f"{away} won {int((winner == away).sum())}.")
    else:
        an.h2h_note = "No previous meetings in our records."

    an.missing = ["Player injuries, rest days for stars and other availability news (no reliable free source)",
                  "Trades and roster changes, until they show up in results"]
    for t in (home, away):
        if len(seas[t]) < 5:
            an.gaps.append(f"{t} have played only {len(seas[t])} games this season, so their form is less certain.")
    if not all(bx.values()):
        an.gaps.append("Shooting and rebounding statistics were not available for these teams' recent games.")

    model = [k for k in an.factors if k.kind == "model"]
    pro = [k for k in model if k.direction == "for"][:2]
    con = [k for k in model if k.direction == "against"][:1]
    an.summary = join_sentences([
        f"We favour **{fav}** ({probs[fav]:.0%} chance).",
        ("Main reasons: " + " ".join(k.text for k in pro)) if pro else "",
        ("On the other hand: " + con[0].text) if con else "",
        f"{other} win this {probs[other]:.0%} of the time, and player news we can't see (injuries, rest) "
        "can change the picture.",
    ])
    return an


def _rest_short(days: int) -> str:
    return "Back-to-back" if days == 0 else f"{days}+ days" if days >= 4 else f"{days} day{'s' * (days != 1)}"


def _rest_text(f: dict, home: str, away: str) -> str:
    return f"Rest before the game: {home} {_rest_short(f['h_rest']).lower()}, {away} {_rest_short(f['a_rest']).lower()}" + (
        ". Playing on back-to-back nights usually costs teams a little." if 0 in (f["h_rest"], f["a_rest"]) else ".")
