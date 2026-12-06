# PredictArena: ATP (men) tennis model report

Created 2026-12-05. Trained on 2003-2024 (58,637 matches), tested on **2025** (2,588 matches the model never saw).

## Who wins

|                                           |   accuracy |   log_loss |   brier |   matches |
|:------------------------------------------|-----------:|-----------:|--------:|----------:|
| Website: long-term + recent results (50%) |      0.638 |      0.630 |   0.220 |  2588.000 |
| Logistic regression (all 5 factors)       |      0.640 |      0.625 |   0.218 |  2588.000 |
| Plain Elo (no training)                   |      0.636 |      0.642 |   0.224 |  2588.000 |
| Higher-ranked player wins                 |      0.645 |      4.906 |   0.355 |  2588.000 |

No bookmaker odds in this data, so the world ranking is the baseline.

## Weight of each factor (log-odds per unit)

|                  |   weight |
|:-----------------|---------:|
| elo_diff         |   0.0011 |
| surface_elo_diff |   0.0021 |
| rank_diff        |   0.1676 |
| form_diff        |   0.0818 |
| h2h_balance      |   0.0330 |

The saved website model was retrained on all 62,535 matches (2003 to 25 May 2026).

Data: Jeff Sackmann, tennis_atp / tennis_wta (CC BY-NC-SA 4.0).

_Probabilities, not guarantees. Not betting advice._