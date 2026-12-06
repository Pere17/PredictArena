# PredictArena: Premier League model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (4,940 matches), tested on **2025/26** (380 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.482 |      1.044 |   0.629 |   380.000 |
| Logistic regression                |      0.484 |      1.028 |   0.619 |   380.000 |
| XGBoost                            |      0.479 |      1.040 |   0.626 |   380.000 |
| Baseline: training-set frequencies |      0.426 |      1.083 |   0.656 |   380.000 |
| Bookmakers (average odds)          |      0.495 |      1.015 |   0.610 |   380.000 |

**Best model:** Logistic regression. The saved website models were retrained on all 5,440 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.08 |     0.14 |    7.00 |
| 10-20% |        0.17 |     0.19 |  101.00 |
| 20-30% |        0.25 |     0.25 |  520.00 |
| 30-40% |        0.35 |     0.37 |  191.00 |
| 40-50% |        0.45 |     0.46 |  150.00 |
| 50-60% |        0.55 |     0.50 |  119.00 |
| 60-70% |        0.64 |     0.62 |   42.00 |
| 70-80% |        0.74 |     0.67 |    9.00 |
| 80-90% |        0.80 |     1.00 |    1.00 |

![calibration](football_premier_league_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.362 |
| h2h_draws     |        0.030 |
| a_rest_days   |        0.026 |
| h2h_balance   |        0.021 |
| venue_gd_diff |        0.015 |
| form_gd_diff  |        0.008 |
| h_rest_days   |        0.001 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.526 |      0.694 |   0.250 |   380.000 |
| Baseline: training-set over rate |      0.550 |      0.688 |   0.248 |   380.000 |
| Bookmakers (average odds)        |      0.553 |      0.687 |   0.247 |   380.000 |

_Probabilities, not guarantees. Not betting advice._