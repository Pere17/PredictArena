"""Tennis match analysis: last 5 matches, surface record, ranking, serve and return,
big-tournament record and head-to-head. Tour matches only (no Challengers or ITF)."""

from __future__ import annotations

import numpy as np
import pandas as pd

from src.analysis.base import Analysis, KeyFactor, direction, join_sentences, pct, note_staleness

BIG_LEVELS = {"G", "M", "PM", "P", "F"}  # Grand Slams, 1000s, Finals


def player_matches(matches: pd.DataFrame, player: str) -> pd.DataFrame:
    """Every match of a player from their point of view (oldest first), incl. serve stats."""
    is1 = matches["p1"] == player
    m = matches[is1 | (matches["p2"] == player)]
    is1 = is1[m.index]
    me, op = np.where(is1, "p1", "p2"), np.where(is1, "p2", "p1")
    out = pd.DataFrame({"date": m["date"], "tourney": m["tourney"], "round": m["round"], "level": m["level"],
                        "surface": m["surface"], "score": m["score"],
                        "opponent": np.where(is1, m["p2"], m["p1"]),
                        "won": np.where(is1, m["p1_won"] == 1, m["p1_won"] == 0)})
    for stat in ("svpt", "1stIn", "1stWon", "2ndWon", "bpSaved", "bpFaced", "ace", "df"):
        out[f"my_{stat}"] = np.where(is1, m[f"p1_{stat}"], m[f"p2_{stat}"])
        out[f"op_{stat}"] = np.where(is1, m[f"p2_{stat}"], m[f"p1_{stat}"])
    del me, op
    return out.reset_index(drop=True)


def serve_return(pm: pd.DataFrame, n: int = 10) -> dict:
    """Serve and return numbers over the last n matches that have statistics."""
    g = pm.dropna(subset=["my_svpt", "op_svpt"]).tail(n)
    g = g[(g["my_svpt"] > 0) & (g["op_svpt"] > 0)]
    if g.empty:
        return {"matches": 0}
    s = g.sum(numeric_only=True)
    second = s["my_svpt"] - s["my_1stIn"]
    return {"matches": len(g), "first_in": s["my_1stIn"] / s["my_svpt"],
            "first_won": s["my_1stWon"] / s["my_1stIn"] if s["my_1stIn"] else np.nan,
            "second_won": s["my_2ndWon"] / second if second else np.nan,
            "bp_saved": s["my_bpSaved"] / s["my_bpFaced"] if s["my_bpFaced"] else np.nan,
            "return_won": 1 - (s["op_1stWon"] + s["op_2ndWon"]) / s["op_svpt"],
            "aces": s["my_ace"] / len(g)}


def wl(df: pd.DataFrame) -> str:
    return f"{int(df['won'].sum())}-{int((~df['won']).sum())}" if len(df) else "no matches"


def analyse(matches: pd.DataFrame, r: dict, a: str, b: str, surface: str,
            match_date: pd.Timestamp | None = None) -> Analysis:
    match_date = pd.Timestamp(match_date or pd.Timestamp.now()).tz_localize(None).normalize()
    probs, fav, f = r["probs"], r["favourite"], r["features"]
    other = b if fav == a else a
    until = matches["date"].max()
    pm = {p: player_matches(matches, p) for p in (a, b)}
    since12, since24 = until - pd.Timedelta(days=365), until - pd.Timedelta(days=730)

    an = Analysis(sport="tennis", left=a, right=b, pick=f"{fav} to win", chance=float(probs[fav]), outcomes=2,
                  probs={a: probs[a], b: probs[b]}, data_until=until)
    for p in (a, b):
        g = pm[p].tail(5)
        an.form[p] = ["W" if w else "L" for w in g["won"]]
        an.last5[p] = pd.DataFrame({"Date": g["date"].dt.strftime("%b %Y"),
                                    "Tournament": g["tourney"] + " (" + g["round"] + ")", "Surface": g["surface"],
                                    "Opponent": g["opponent"], "Result": np.where(g["won"], "W", "L"),
                                    "Score": g["score"]}).iloc[::-1].reset_index(drop=True)

    year = {p: pm[p][pm[p]["date"] >= since12] for p in (a, b)}
    surf = {p: pm[p][(pm[p]["date"] >= since24) & (pm[p]["surface"] == surface)] for p in (a, b)}
    big = {p: pm[p][(pm[p]["date"] >= since24) & pm[p]["level"].isin(BIG_LEVELS)] for p in (a, b)}
    sr = {p: serve_return(pm[p]) for p in (a, b)}

    def rank(x):
        return "unranked" if x >= 1500 else f"no. {int(x)}"

    h2h = pm[a][pm[a]["opponent"] == b]
    h2h_surf = h2h[h2h["surface"] == surface]
    texts = {
        "Overall strength (Elo)": f"Results over the last year: {a} won {wl(year[a])}, {b} won {wl(year[b])} (wins-losses), "
                                  f"weighted by how strong the opponents were.",
        "Strength on this surface": f"On {surface.lower()} courts in the last two years: {a} {wl(surf[a])}, {b} {wl(surf[b])}.",
        "World ranking": f"Ranking: {a} {rank(f['p1_rank_now'])}, {b} {rank(f['p2_rank_now'])}.",
        "Recent form": f"Last 10 matches: {a} won {f['p1_form_won']}, {b} won {f['p2_form_won']}.",
        "Head-to-head": (f"Head-to-head: {a} {int(h2h['won'].sum())} wins, {b} {int((~h2h['won']).sum())} wins"
                         + (f" ({a} {int(h2h_surf['won'].sum())}-{int((~h2h_surf['won']).sum())} on {surface.lower()})."
                            if len(h2h_surf) else ".")) if len(h2h) else "They have never played each other on tour.",
    }
    for _, row in r["factors"].iterrows():
        an.factors.append(KeyFactor(texts.get(row["factor"], str(row["detail"]) + "."),
                                    direction(float(row["push"])), abs(float(row["push"]))))
    an.factors.sort(key=lambda k: -k.weight)

    if sr[a]["matches"] and sr[b]["matches"]:
        fa, fo = sr[fav], sr[other]
        an.factors.append(KeyFactor(
            f"Serve: {fav} wins {pct(fa['first_won'])} of points on their first serve ({other}: {pct(fo['first_won'])}). "
            f"Return: {fav} wins {pct(fa['return_won'])} of points on the opponent's serve ({other}: {pct(fo['return_won'])}).",
            "for" if (fa["first_won"] + fa["return_won"]) >= (fo["first_won"] + fo["return_won"]) else "against",
            0, kind="context"))
    if len(big[a]) or len(big[b]):
        an.factors.append(KeyFactor(
            f"At the biggest tournaments (Grand Slams, 1000s, Finals) in the last two years: {a} {wl(big[a])}, "
            f"{b} {wl(big[b])}.", "neutral", 0, kind="context"))

    an.stats = [
        (rank(f["p1_rank_now"]).capitalize(), "World ranking", rank(f["p2_rank_now"]).capitalize()),
        (wl(year[a]), "Won-lost, last 12 months", wl(year[b])),
        (wl(surf[a]), f"Won-lost on {surface.lower()}, last 2 years", wl(surf[b])),
        (pct(sr[a].get("first_in")), "First serves in", pct(sr[b].get("first_in"))),
        (pct(sr[a].get("first_won")), "Points won on first serve", pct(sr[b].get("first_won"))),
        (pct(sr[a].get("second_won")), "Points won on second serve", pct(sr[b].get("second_won"))),
        (pct(sr[a].get("bp_saved")), "Break points saved", pct(sr[b].get("bp_saved"))),
        (pct(sr[a].get("return_won")), "Return points won", pct(sr[b].get("return_won"))),
        (f"{sr[a].get('aces', np.nan):.1f}" if sr[a]["matches"] else "–", "Aces per match",
         f"{sr[b].get('aces', np.nan):.1f}" if sr[b]["matches"] else "–"),
    ]
    an.stats_note = "Serve and return figures are from each player's last 10 matches with statistics."

    last5 = h2h.tail(5)
    if len(last5):
        an.h2h = pd.DataFrame({"Date": last5["date"].dt.strftime("%b %Y"), "Tournament": last5["tourney"],
                               "Surface": last5["surface"], "Winner": np.where(last5["won"], a, b),
                               "Score": last5["score"]}).iloc[::-1].reset_index(drop=True)
        an.h2h_note = (f"Overall {a} {int(h2h['won'].sum())}-{int((~h2h['won']).sum())} {b}. "
                       f"Last {len(last5)} meetings: {a} won {int(last5['won'].sum())}, {b} won {int((~last5['won']).sum())}.")
    else:
        an.h2h_note = "They have never played each other on tour, so there is no head-to-head record."

    an.missing = ["Injuries and fitness (no reliable free source)",
                  "Lower-level events (Challengers, ITF) and exhibition matches"]
    for p in (a, b):
        if len(pm[p]) < 10:
            an.gaps.append(f"{p} has played only {len(pm[p])} tour matches in our records.")
        if not sr[p]["matches"]:
            an.gaps.append(f"No serve statistics available for {p}.")
    if len(surf[a]) < 3 or len(surf[b]) < 3:
        an.gaps.append(f"Few recent {surface.lower()}-court matches for at least one player.")
    note_staleness(an, match_date, "tennis")

    model = [k for k in an.factors if k.kind == "model"]
    pro = [k for k in model if k.direction == "for"][:2]
    con = [k for k in model if k.direction == "against"][:1]
    an.summary = join_sentences([
        f"We favour **{fav}** ({probs[fav]:.0%} chance) on a {surface.lower()} court.",
        ("Main reasons: " + " ".join(k.text for k in pro)) if pro else "",
        ("On the other hand: " + con[0].text) if con else "",
        f"{other} still wins this {probs[other]:.0%} of the time, so an upset is very possible."
        if probs[other] >= 0.3 else f"An upset by {other} is possible but less likely ({probs[other]:.0%}).",
    ])
    return an
