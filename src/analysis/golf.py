"""Golf analysis: recent tournaments, finishing positions, cuts, top-10s, scoring against
the field, skill areas, course history and head-to-head (same tournaments).
World ranking isn't in our data and the data ends in June 2022: both are stated, not guessed."""

from __future__ import annotations

import numpy as np
import pandas as pd

from src.analysis.base import Analysis, KeyFactor, direction, join_sentences, note_staleness
from src.data.load_golf import CUT_RANK

SKILLS = {"avg_ott": "driving (off the tee)", "avg_app": "approach shots", "avg_arg": "around the green",
          "avg_putt": "putting"}


def player_events(results: pd.DataFrame, player: str) -> pd.DataFrame:
    return results[results["player"] == player].reset_index(drop=True)


def _finish(rank) -> str:
    return "Missed cut" if rank == CUT_RANK else ("–" if pd.isna(rank) else str(int(rank)))


def _cuts(n: int) -> str:
    return "never missed the cut" if n == 0 else f"missed the cut {n} time{'s' * (n != 1)}"


def course_history(results: pd.DataFrame, player: str, course: str, n: int = 5) -> pd.DataFrame:
    g = results[(results["player"] == player) & (results["course"] == course)].tail(n)
    return pd.DataFrame({"Year": g["date"].dt.year, "Tournament": g["tournament"], "Finish": g["finish"]}).iloc[::-1]


def analyse(results: pd.DataFrame, r: dict, a: str, b: str, course: str | None = None,
            match_date: pd.Timestamp | None = None) -> Analysis:
    match_date = pd.Timestamp(match_date or pd.Timestamp.now()).tz_localize(None).normalize()
    probs, fav, f = r["probs"], r["favourite"], r["features"]
    other = b if fav == a else a
    until = results["date"].max()
    ev = {p: player_events(results, p) for p in (a, b)}
    an = Analysis(sport="golf", left=a, right=b, pick=f"{fav} finishes higher", chance=float(probs[fav]),
                  outcomes=2, probs={a: probs[a], b: probs[b]}, data_until=until)

    for p in (a, b):
        g = ev[p].tail(5)
        an.form[p] = []  # golf has no win/loss form
        an.last5[p] = pd.DataFrame({"Date": g["date"].dt.strftime("%d %b %Y"), "Tournament": g["tournament"],
                                    "Finish": g["finish"].where(g["finish"] != "", g["rank"].map(_finish)),
                                    "Shots vs field / round": g["sg"].round(1).map(lambda v: f"{v:+.1f}")}
                                   ).iloc[::-1].reset_index(drop=True)

    def cuts(p, n=10):
        g = ev[p][(ev[p]["no_cut"] == 0) & ev[p]["rank"].notna()].tail(n)
        return int(g["made_cut"].sum()), len(g)

    def top10(p, n=20):
        g = ev[p].tail(n)
        return int((g["rank"] <= 10).sum()), len(g)

    def best(p):
        g = ev[p][ev[p]["date"] >= until - pd.Timedelta(days=365)]
        return g["rank"].min() if len(g) else np.nan

    fa, fb = f[a], f[b]
    skill_text = {
        "d_avg_ott": "driving", "d_avg_app": "approach shots", "d_avg_arg": "short game (around the green)",
        "d_avg_putt": "putting",
    }
    texts = {}
    for col, words in skill_text.items():
        k = col[2:]
        texts[col] = (f"{words[0].upper() + words[1:]}: shots gained per round on an average tour player, "
                      f"{a} {fa[k]:+.2f}, {b} {fb[k]:+.2f}.")
    texts["d_sg_form"] = (f"Recent form (last 5 events): {a} averaged {fa['sg_form']:+.1f} shots a round better than the "
                          f"field, {b} {fb['sg_form']:+.1f}.")
    ca, cb = cuts(a), cuts(b)
    texts["d_cut_rate"] = f"Cuts made in their last events: {a} {ca[0]} of {ca[1]}, {b} {cb[0]} of {cb[1]}."
    feature_of = {"Off the tee": "d_avg_ott", "Approach shots": "d_avg_app", "Around the green": "d_avg_arg",
                  "Putting": "d_avg_putt", "Recent form (last 5 events)": "d_sg_form", "Cuts made": "d_cut_rate",
                  "Overall strokes gained": "d_sg_long"}
    for _, row in r["factors"].iterrows():
        col = feature_of.get(row["factor"])
        an.factors.append(KeyFactor(texts.get(col, str(row["detail"]) + "."), direction(float(row["push"])),
                                    abs(float(row["push"]))))
    an.factors.sort(key=lambda k: -k.weight)

    ta, tb = top10(a), top10(b)
    an.factors.append(KeyFactor(f"Top-10 finishes in their last 20 events: {a} {ta[0]}, {b} {tb[0]}.",
                                "for" if top10(fav)[0] >= top10(other)[0] else "against", 0, kind="context"))
    if course:
        ch = {p: course_history(results, p, course) for p in (a, b)}
        an.extra.append((f"History at {course}", ch))
        played = {p: len(ch[p]) for p in (a, b)}
        if all(played.values()):
            def avg_rank(p):
                rk = results[(results["player"] == p) & (results["course"] == course)]["rank"]
                return rk.where(rk != CUT_RANK).mean(), int((rk == CUT_RANK).sum())
            ra, rb = avg_rank(a), avg_rank(b)
            an.factors.append(KeyFactor(
                f"At {course.split(' - ')[0]}: {a} played {played[a]} times ({_cuts(ra[1])}), {b} {played[b]} "
                f"times ({_cuts(rb[1])}).", "neutral", 0, kind="context"))
        else:
            an.gaps.append("At least one player has no history at this course in our data.")

    def rank_txt(x):
        return "–" if pd.isna(x) else ("Missed cut" if x == CUT_RANK else str(int(x)))

    an.stats = [
        (f"{r['top10'][a]:.0%}", "Chance of a top-10 finish (typical event)", f"{r['top10'][b]:.0%}"),
        (f"{ca[0]} of {ca[1]}", "Cuts made (last 10 events with a cut)", f"{cb[0]} of {cb[1]}"),
        (f"{ta[0]} of {ta[1]}", "Top-10 finishes (last 20 events)", f"{tb[0]} of {tb[1]}"),
        (rank_txt(best(a)), "Best finish (last 12 months of data)", rank_txt(best(b))),
        (f"{fa['sg_long']:+.1f}", "Shots better than the field per round (recent)", f"{fb['sg_long']:+.1f}"),
    ] + [(f"{fa[k]:+.2f}", f"Shots gained: {label}", f"{fb[k]:+.2f}") for k, label in SKILLS.items()]
    an.stats_note = "\"Shots gained\" compares each player with the average PGA Tour player, per round."

    both = results[results["player"].isin([a, b]) & results["rank"].notna()]
    wide = both.pivot_table(index=["date", "tournament"], columns="player", values="rank", aggfunc="first").dropna()
    if a in wide and b in wide and len(wide):
        last5 = wide.tail(5)
        higher = np.where(last5[a] < last5[b], a, np.where(last5[b] < last5[a], b, "Tie"))
        an.h2h = pd.DataFrame({"Date": [d.strftime("%d %b %Y") for d, _ in last5.index],
                               "Tournament": [t for _, t in last5.index],
                               a: last5[a].map(rank_txt).to_numpy(), b: last5[b].map(rank_txt).to_numpy(),
                               "Finished higher": higher}).iloc[::-1].reset_index(drop=True)
        wa, wb = int((wide[a] < wide[b]).sum()), int((wide[b] < wide[a]).sum())
        an.h2h_note = (f"In {len(wide)} tournaments both played, {a} finished higher {wa} times and {b} {wb} times. "
                       f"Last 5: {a} {int((higher == a).sum())}, {b} {int((higher == b).sum())}.")
    else:
        an.h2h_note = "They haven't both finished the same tournament in our data."

    an.missing = ["Official world ranking (not in our data)", "Injuries and withdrawals",
                  "Tournaments after June 2022"]
    note_staleness(an, match_date, "golf")
    for p in (a, b):
        if len(ev[p]) < 10:
            an.gaps.append(f"{p} has only {len(ev[p])} tournaments in our data.")

    model = [k for k in an.factors if k.kind == "model"]
    pro = [k for k in model if k.direction == "for"][:2]
    con = [k for k in model if k.direction == "against"][:1]
    an.summary = join_sentences([
        f"We think **{fav}** is more likely to finish higher ({probs[fav]:.0%} chance).",
        ("Main reasons: " + " ".join(k.text for k in pro)) if pro else "",
        ("On the other hand: " + con[0].text) if con else "",
        f"Golf is unpredictable week to week: {other} finishes higher {probs[other]:.0%} of the time. "
        f"This is based on results up to {until:%B %Y}.",
    ])
    return an
