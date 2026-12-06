# PredictArena: Süper Lig model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (4,312 matches), tested on **2025/26** (306 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.497 |      1.010 |   0.606 |   306.000 |
| Logistic regression                |      0.510 |      0.993 |   0.597 |   306.000 |
| XGBoost                            |      0.500 |      0.998 |   0.600 |   306.000 |
| Baseline: training-set frequencies |      0.422 |      1.086 |   0.658 |   306.000 |
| Bookmakers (average odds)          |      0.542 |      0.970 |   0.579 |   306.000 |

**Best model:** Logistic regression. The saved website models were retrained on all 4,735 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.09 |     0.00 |   12.00 |
| 10-20% |        0.16 |     0.13 |   92.00 |
| 20-30% |        0.25 |     0.27 |  419.00 |
| 30-40% |        0.35 |     0.32 |  139.00 |
| 40-50% |        0.44 |     0.46 |  112.00 |
| 50-60% |        0.54 |     0.53 |   91.00 |
| 60-70% |        0.65 |     0.66 |   38.00 |
| 70-80% |        0.73 |     0.87 |   15.00 |

![calibration](football_super_lig_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.291 |
| h_rest_days   |        0.050 |
| h2h_balance   |        0.039 |
| a_rest_days   |        0.026 |
| form_gd_diff  |        0.019 |
| venue_gd_diff |        0.019 |
| h2h_draws     |        0.017 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.552 |      0.675 |   0.241 |   306.000 |
| Baseline: training-set over rate |      0.529 |      0.691 |   0.249 |   306.000 |
| Bookmakers (average odds)        |      0.565 |      0.669 |   0.238 |   306.000 |

_Probabilities, not guarantees. Not betting advice._