# PredictArena: NBA model report

Created 2026-12-05. Trained on 27,060 games, tested on **2025/26** (1,322 games the model never saw).

|                                           |   accuracy |   log_loss |   brier |   matches |
|:------------------------------------------|-----------:|-----------:|--------:|----------:|
| Website: long-term + recent results (50%) |      0.672 |      0.603 |   0.208 |  1322.000 |
| Logistic regression                       |      0.685 |      0.600 |   0.207 |  1322.000 |
| Plain Elo (no training)                   |      0.675 |      0.612 |   0.211 |  1322.000 |
| Home team always wins                     |      0.555 |      0.689 |   0.248 |  1322.000 |

## Weight of each factor (log-odds per unit)

|           |   weight |
|:----------|---------:|
| elo_diff  |   0.0050 |
| form_diff |   0.0114 |
| rest_diff |   0.0111 |
| b2b_diff  |  -0.2557 |

Home court (intercept): +0.351 log-odds.

The saved website model was retrained on all 28,707 games.

Data: Kaggle NBA games (2003-2022) + stats.nba.com via nba_api (2022-today).

_Probabilities, not guarantees. Not betting advice._