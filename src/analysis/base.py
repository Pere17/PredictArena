"""Shared structure for match analyses, the same for every sport.

Each sport (football.py, tennis.py, nba.py, golf.py) builds an `Analysis` from:
  * the model's prediction (chances of each outcome, and how much each factor pushed it), and
  * real historical evidence (last 5 results, last 5 meetings, sport-specific statistics).
The website shows every Analysis the same way. To add a sport, write one module
that returns an Analysis and register it in src/analysis/__init__.py.

Rules every sport follows:
  * Only facts from our data. If something is missing, say so (`missing` / `gaps`), never guess.
  * The chance shown is the model's probability (tested on past seasons), not a guarantee.
  * "Evidence strength" says how complete the information behind it is.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import pandas as pd

SMALL_PUSH = 0.05  # model pushes smaller than this barely change the chances


@dataclass
class KeyFactor:
    text: str                  # plain sentence, e.g. "Arsenal have won 4 of their last 5 games."
    direction: str             # "for" (supports the pick), "against", or "neutral"
    weight: float = 0.0        # how much it moved the prediction (for ordering)
    kind: str = "model"        # "model" = part of the prediction, "context" = extra fact, not in the model


@dataclass
class Analysis:
    sport: str
    left: str                  # first team / player (home side in team sports)
    right: str
    pick: str                  # e.g. "Arsenal win", "Draw", "Sinner to win"
    chance: float              # probability of the pick
    outcomes: int              # 2 or 3 possible results
    probs: dict[str, float]    # label -> probability, in display order
    summary: str = ""          # short natural-language explanation
    factors: list[KeyFactor] = field(default_factory=list)
    last5: dict[str, pd.DataFrame] = field(default_factory=dict)   # name -> recent results table
    form: dict[str, list[str]] = field(default_factory=dict)       # name -> ["W", "L", ...] oldest first
    h2h: pd.DataFrame | None = None
    h2h_note: str = ""
    stats: list[tuple[str, str, str]] = field(default_factory=list)  # (left value, label, right value)
    stats_note: str = ""
    extra: list[tuple[str, object]] = field(default_factory=list)    # (title, DataFrame or text)
    missing: list[str] = field(default_factory=list)                 # things we could not check
    gaps: list[str] = field(default_factory=list)                    # weaknesses in the evidence we have
    data_until: pd.Timestamp | None = None
    serious: bool = False      # e.g. data more than a year old: evidence is limited whatever else we have

    @property
    def evidence(self) -> tuple[str, str]:
        """(label, css class): how complete the evidence behind this prediction is."""
        if self.serious:
            return "Limited evidence", "slight"
        n = len(self.gaps)
        if n == 0:
            return "Strong evidence", "strong"
        if n == 1:
            return "Good evidence", "clear"
        return "Limited evidence", "slight"


def direction(push: float) -> str:
    if abs(push) < SMALL_PUSH:
        return "neutral"
    return "for" if push > 0 else "against"


def record(results: list[str]) -> str:
    """['W','W','D','L','W'] -> '3 wins, 1 draw, 1 loss' (draws only mentioned if any)."""
    w, d, l = (results.count(x) for x in "WDL")
    parts = [f"{w} win{'s' * (w != 1)}"]
    if d:
        parts.append(f"{d} draw{'s' * (d != 1)}")
    parts.append(f"{l} loss{'es' * (l != 1)}")
    return ", ".join(parts)


def short_record(results: list[str], draws: bool = True) -> str:
    """['W','D','L','W'] -> '2W 1D 1L' (or '2W 1L' without draws)."""
    w, d, l = (results.count(x) for x in "WDL")
    return f"{w}W {d}D {l}L" if draws else f"{w}W {l}L"


def pct(x: float | None, digits: int = 0) -> str:
    return "–" if x is None or pd.isna(x) else f"{x:.{digits}%}"


def num(x: float | None, fmt: str = "{:.1f}") -> str:
    return "–" if x is None or pd.isna(x) else fmt.format(x)


def join_sentences(parts: list[str]) -> str:
    return " ".join(p.strip() for p in parts if p and p.strip())


def note_staleness(an: "Analysis", match_date: pd.Timestamp, what: str) -> None:
    """Add a gap if our newest data is old compared with the match date (serious if over a year)."""
    if an.data_until is None:
        return
    days = (pd.Timestamp(match_date).tz_localize(None) - pd.Timestamp(an.data_until).tz_localize(None)).days
    if days > 45:
        an.gaps.append(f"Our {what} data ends on {pd.Timestamp(an.data_until):%d %B %Y}, so results since then "
                       "are not included.")
    if days > 365:
        an.serious = True
