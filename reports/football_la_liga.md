# PredictArena: La Liga model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (4,940 matches), tested on **2025/26** (380 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.513 |      1.006 |   0.599 |   380.000 |
| Logistic regression                |      0.518 |      0.989 |   0.585 |   380.000 |
| XGBoost                            |      0.524 |      0.979 |   0.581 |   380.000 |
| Baseline: training-set frequencies |      0.489 |      1.048 |   0.631 |   380.000 |
| Bookmakers (average odds)          |      0.545 |      0.964 |   0.571 |   380.000 |

**Best model:** XGBoost. The saved website models were retrained on all 5,459 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.08 |     0.08 |   24.00 |
| 10-20% |        0.16 |     0.12 |  121.00 |
| 20-30% |        0.26 |     0.25 |  460.00 |
| 30-40% |        0.34 |     0.35 |  235.00 |
| 40-50% |        0.45 |     0.45 |  139.00 |
| 50-60% |        0.54 |     0.59 |   98.00 |
| 60-70% |        0.65 |     0.67 |   33.00 |
| 70-80% |        0.74 |     0.85 |   26.00 |
| 80-90% |        0.81 |     1.00 |    4.00 |

![calibration](football_la_liga_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.389 |
| h2h_balance   |        0.164 |
| form_gd_diff  |        0.135 |
| venue_gd_diff |        0.098 |
| h2h_draws     |        0.073 |
| a_rest_days   |        0.072 |
| h_rest_days   |        0.068 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.576 |      0.675 |   0.241 |   380.000 |
| Baseline: training-set over rate |      0.500 |      0.693 |   0.250 |   380.000 |
| Bookmakers (average odds)        |      0.574 |      0.676 |   0.241 |   380.000 |

_Probabilities, not guarantees. Not betting advice._