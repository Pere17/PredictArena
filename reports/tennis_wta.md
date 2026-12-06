# PredictArena: WTA (women) tennis model report

Created 2026-12-05. Trained on 2003-2024 (53,284 matches), tested on **2025** (2,409 matches the model never saw).

## Who wins

|                                           |   accuracy |   log_loss |   brier |   matches |
|:------------------------------------------|-----------:|-----------:|--------:|----------:|
| Website: long-term + recent results (50%) |      0.648 |      0.634 |   0.222 |  2409.000 |
| Logistic regression (all 5 factors)       |      0.650 |      0.622 |   0.217 |  2409.000 |
| Plain Elo (no training)                   |      0.646 |      0.634 |   0.221 |  2409.000 |
| Higher-ranked player wins                 |      0.621 |      5.236 |   0.379 |  2409.000 |

No bookmaker odds in this data, so the world ranking is the baseline.

## Weight of each factor (log-odds per unit)

|                  |   weight |
|:-----------------|---------:|
| elo_diff         |   0.0020 |
| surface_elo_diff |   0.0013 |
| rank_diff        |   0.1351 |
| form_diff        |   0.1356 |
| h2h_balance      |   0.0337 |

The saved website model was retrained on all 56,957 matches (2003 to 25 May 2026).

Data: Jeff Sackmann, tennis_atp / tennis_wta (CC BY-NC-SA 4.0).

_Probabilities, not guarantees. Not betting advice._