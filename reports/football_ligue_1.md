# PredictArena: Ligue 1 model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (4,691 matches), tested on **2025/26** (306 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.484 |      1.024 |   0.613 |   306.000 |
| Logistic regression                |      0.510 |      1.000 |   0.597 |   306.000 |
| XGBoost                            |      0.510 |      1.007 |   0.601 |   306.000 |
| Baseline: training-set frequencies |      0.461 |      1.063 |   0.642 |   306.000 |
| Bookmakers (average odds)          |      0.542 |      0.973 |   0.580 |   306.000 |

**Best model:** Logistic regression. The saved website models were retrained on all 5,105 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.07 |     0.00 |    3.00 |
| 10-20% |        0.16 |     0.17 |   89.00 |
| 20-30% |        0.26 |     0.24 |  418.00 |
| 30-40% |        0.35 |     0.36 |  162.00 |
| 40-50% |        0.45 |     0.42 |  118.00 |
| 50-60% |        0.55 |     0.56 |   82.00 |
| 60-70% |        0.64 |     0.76 |   38.00 |
| 70-80% |        0.72 |     0.57 |    7.00 |
| 80-90% |        0.81 |     1.00 |    1.00 |

![calibration](football_ligue_1_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.265 |
| h2h_balance   |        0.062 |
| venue_gd_diff |        0.031 |
| form_gd_diff  |        0.028 |
| a_rest_days   |        0.022 |
| h2h_draws     |        0.015 |
| h_rest_days   |        0.011 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.559 |      0.687 |   0.247 |   306.000 |
| Baseline: training-set over rate |      0.474 |      0.694 |   0.250 |   306.000 |
| Bookmakers (average odds)        |      0.621 |      0.673 |   0.240 |   306.000 |

_Probabilities, not guarantees. Not betting advice._