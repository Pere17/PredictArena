"""Sport-specific match analysis. Every module returns a base.Analysis, shown the same way on the website.

To add a sport: write src/analysis/<sport>.py with an analyse(...) function returning an Analysis,
and add it to SPORTS below.
"""

from src.analysis import football, golf, nba, tennis
from src.analysis.base import Analysis, KeyFactor

SPORTS = {"football": football, "tennis": tennis, "nba": nba, "golf": golf}

__all__ = ["SPORTS", "Analysis", "KeyFactor"]
