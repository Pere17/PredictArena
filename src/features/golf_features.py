"""Golf features, built only from tournaments that finished BEFORE each tournament.

For every player we keep:
  sg_long    average strokes gained per round, last 24 events
  sg_form    the same over the last 5 events (recent form)
  avg_ott / avg_app / avg_arg / avg_putt   the four skill areas, last 24 events with tracking
             (named avg_ so they can never be mixed up with the tournament's own sg_ results)
  cut_rate   share of cuts made, last 10 events with a cut
Averages are pulled towards 0 (an average tour player) when a player has played
only a few events, so one lucky week does not make a newcomer look like a star.

Two predictions use them:
  head-to-head  who finishes higher (differences between the two players)
  top 10        chance of a top-10 finish (player compared with the field average)
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from src.data.load_golf import SG_PARTS

LONG, FORM, CUTS = 24, 5, 10
SHRINK_LONG, SHRINK_FORM, SHRINK_CUT = 4, 2, 4
PRIOR_CUT = 0.6

PART_FEATURES = ["avg_" + c[3:] for c in SG_PARTS]   # avg_ott, avg_app, avg_arg, avg_putt
PLAYER_FEATURES = ["sg_long", "sg_form", "cut_rate"] + PART_FEATURES
H2H_FEATURES = ["d_sg_long", "d_sg_form", "d_cut_rate"]
TOP10_FEATURES = ["rel_sg_long", "rel_sg_form", "cut_rate"]


def _shrunk(values, k) -> float:
    vals = [v for v in values if not np.isnan(v)]
    return sum(vals) / (len(vals) + k)


@dataclass
class GolfState:
    sg: dict = field(default_factory=lambda: defaultdict(lambda: deque(maxlen=LONG)))
    parts: dict = field(default_factory=lambda: defaultdict(lambda: deque(maxlen=LONG)))
    cuts: dict = field(default_factory=lambda: defaultdict(lambda: deque(maxlen=CUTS)))
    events: dict = field(default_factory=lambda: defaultdict(int))
    last_date: dict = field(default_factory=dict)
    finishes: dict = field(default_factory=lambda: defaultdict(lambda: deque(maxlen=FORM)))

    def player(self, name: str) -> dict:
        sg, parts, cuts = self.sg[name], self.parts[name], self.cuts[name]
        out = {"sg_long": _shrunk(sg, SHRINK_LONG), "sg_form": _shrunk(list(sg)[-FORM:], SHRINK_FORM),
               "cut_rate": (sum(cuts) + PRIOR_CUT * SHRINK_CUT) / (len(cuts) + SHRINK_CUT),
               "events": self.events[name], "cut_events": len(cuts)}
        for i, c in enumerate(PART_FEATURES):
            out[c] = _shrunk([p[i] for p in parts], SHRINK_LONG)
        return out

    def update(self, r) -> None:
        name = r.player
        self.events[name] += 1
        self.last_date[name] = r.date
        if not np.isnan(r.sg):
            self.sg[name].append(r.sg)
        if not np.isnan(r.sg_ott):
            self.parts[name].append(tuple(getattr(r, c) for c in SG_PARTS))
        if not r.no_cut and not np.isnan(r.rank):
            self.cuts[name].append(int(r.made_cut))
        self.finishes[name].append(r.finish)


def build_features(results: pd.DataFrame) -> tuple[pd.DataFrame, GolfState]:
    """Player features for every result, from earlier tournaments only.
    Tournaments ending on the same day never see each other."""
    state = GolfState()
    rows = []
    for _, day in results.groupby("date", sort=True):
        rows += [{"_i": i, **state.player(p)} for i, p in zip(day.index, day["player"])]
        for r in day.itertuples(index=False):
            state.update(r)
    feats = pd.DataFrame(rows).set_index("_i").loc[results.index]
    df = pd.concat([results, feats], axis=1)
    for c in ("sg_long", "sg_form"):
        df[f"rel_{c}"] = df[c] - df.groupby("tournament_id")[c].transform("mean")
    return df, state


def make_pairs(df: pd.DataFrame, per_event: int = 300, seed: int = 0) -> pd.DataFrame:
    """Random pairs of players from the same tournament with different finishes.
    a_ahead = 1 if player A finished higher."""
    rng = np.random.default_rng(seed)
    out = []
    for tid, g in df[df["rank"].notna()].groupby("tournament_id"):
        if len(g) < 2:
            continue
        i = rng.integers(0, len(g), per_event)
        j = rng.integers(0, len(g), per_event)
        a, b = g.iloc[i].reset_index(drop=True), g.iloc[j].reset_index(drop=True)
        keep = (a["rank"] != b["rank"]).to_numpy()
        a, b = a[keep], b[keep]
        pair = pd.DataFrame({"tournament_id": tid, "date": a["date"].to_numpy(), "season": a["season"].to_numpy(),
                             "tournament": a["tournament"].to_numpy(), "a": a["player"].to_numpy(),
                             "b": b["player"].to_numpy(), "a_finish": a["finish"].to_numpy(),
                             "b_finish": b["finish"].to_numpy(),
                             "a_ahead": (a["rank"].to_numpy() < b["rank"].to_numpy()).astype(int)})
        for c in ["sg_long", "sg_form", "cut_rate"] + PART_FEATURES:
            pair[f"d_{c}"] = a[c].to_numpy() - b[c].to_numpy()
        out.append(pair.drop_duplicates(["a", "b"]))
    return pd.concat(out, ignore_index=True)


def flipped(pairs: pd.DataFrame, cols: list[str]) -> pd.DataFrame:
    out = pairs.copy()
    out[cols] = -out[cols]
    out["a_ahead"] = 1 - out["a_ahead"]
    out[["a", "b"]] = out[["b", "a"]].to_numpy()
    return out
