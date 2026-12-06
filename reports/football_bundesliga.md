# PredictArena: Bundesliga model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (3,978 matches), tested on **2025/26** (306 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.536 |      0.994 |   0.591 |   306.000 |
| Logistic regression                |      0.552 |      0.976 |   0.579 |   306.000 |
| XGBoost                            |      0.533 |      0.982 |   0.582 |   306.000 |
| Baseline: training-set frequencies |      0.438 |      1.071 |   0.648 |   306.000 |
| Bookmakers (average odds)          |      0.549 |      0.953 |   0.563 |   306.000 |

**Best model:** Logistic regression. The saved website models were retrained on all 4,383 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.08 |     0.06 |   17.00 |
| 10-20% |        0.16 |     0.14 |   99.00 |
| 20-30% |        0.25 |     0.25 |  406.00 |
| 30-40% |        0.35 |     0.30 |  131.00 |
| 40-50% |        0.45 |     0.47 |  125.00 |
| 50-60% |        0.55 |     0.61 |   76.00 |
| 60-70% |        0.64 |     0.65 |   46.00 |
| 70-80% |        0.73 |     0.88 |   16.00 |
| 80-90% |        0.82 |     0.50 |    2.00 |

![calibration](football_bundesliga_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.273 |
| h2h_balance   |        0.068 |
| h_rest_days   |        0.054 |
| venue_gd_diff |        0.040 |
| a_rest_days   |        0.040 |
| h2h_draws     |        0.023 |
| form_gd_diff  |        0.023 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.627 |      0.645 |   0.227 |   306.000 |
| Baseline: training-set over rate |      0.637 |      0.661 |   0.234 |   306.000 |
| Bookmakers (average odds)        |      0.634 |      0.639 |   0.224 |   306.000 |

_Probabilities, not guarantees. Not betting advice._