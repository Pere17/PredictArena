# PredictArena: Eredivisie model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (3,904 matches), tested on **2025/26** (306 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.487 |      1.009 |   0.602 |   306.000 |
| Logistic regression                |      0.503 |      0.991 |   0.589 |   306.000 |
| XGBoost                            |      0.503 |      0.988 |   0.589 |   306.000 |
| Baseline: training-set frequencies |      0.444 |      1.073 |   0.648 |   306.000 |
| Bookmakers (average odds)          |      0.539 |      0.975 |   0.578 |   306.000 |

**Best model:** XGBoost. The saved website models were retrained on all 4,336 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.08 |     0.06 |   18.00 |
| 10-20% |        0.16 |     0.14 |  115.00 |
| 20-30% |        0.25 |     0.27 |  387.00 |
| 30-40% |        0.35 |     0.40 |  135.00 |
| 40-50% |        0.45 |     0.33 |  121.00 |
| 50-60% |        0.55 |     0.54 |   71.00 |
| 60-70% |        0.64 |     0.71 |   48.00 |
| 70-80% |        0.73 |     0.90 |   20.00 |
| 80-90% |        0.84 |     0.33 |    3.00 |

![calibration](football_eredivisie_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.391 |
| h2h_balance   |        0.141 |
| venue_gd_diff |        0.132 |
| form_gd_diff  |        0.128 |
| a_rest_days   |        0.073 |
| h_rest_days   |        0.069 |
| h2h_draws     |        0.064 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.618 |      0.657 |   0.232 |   306.000 |
| Baseline: training-set over rate |      0.618 |      0.666 |   0.237 |   306.000 |
| Bookmakers (average odds)        |      0.598 |      0.653 |   0.231 |   306.000 |

_Probabilities, not guarantees. Not betting advice._