"""How much the prediction leans on recent results, the same for every sport.

    chance = (1 - RECENT_WEIGHT) x long-term prediction + RECENT_WEIGHT x recent-results prediction

Chosen by the project owner on 2026-12-05 (50%). Tested in src/models/recency_test.py
(reports/recency_test.md): 20-30% kept accuracy unchanged; 50% costs about 0.5-1 point of accuracy,
in exchange for percentages that react much more to recent games.
"""

from __future__ import annotations

import numpy as np

RECENT_WEIGHT = 0.5

# "Recent results only" inputs per sport (all from the last 5-10 games / events before the match).
RECENT_FEATURES = {
    "football": ["form_gd_diff", "form_points_diff", "venue_gd_diff", "venue_points_diff"],
    "tennis": ["form_diff"],
    "nba": ["form_diff", "rest_diff", "b2b_diff"],
    "golf": ["d_sg_form"],
}


def blend(long_term, recent, weight: float = RECENT_WEIGHT):
    return (1 - weight) * np.asarray(long_term) + weight * np.asarray(recent)
