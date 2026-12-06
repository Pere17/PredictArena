# PredictArena: Serie A model report

Created 2026-12-05. Trained on 2012/13 to 2024/25 (4,940 matches), tested on **2025/26** (380 matches the models never saw).

Lower log loss and Brier = better probabilities. Accuracy = how often the most likely outcome happened.

## Home / draw / away

|                                    |   accuracy |   log_loss |   brier |   matches |
|:-----------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression (no Elo)       |      0.518 |      1.031 |   0.616 |   380.000 |
| Logistic regression                |      0.524 |      1.002 |   0.598 |   380.000 |
| XGBoost                            |      0.503 |      1.009 |   0.603 |   380.000 |
| Baseline: training-set frequencies |      0.389 |      1.090 |   0.661 |   380.000 |
| Bookmakers (average odds)          |      0.542 |      0.980 |   0.584 |   380.000 |

**Best model:** Logistic regression. The saved website models were retrained on all 5,450 matches (2012/13 to 2026/27).

### Calibration (do 70% predictions happen about 70% of the time?)

|        |   predicted |   actual |   count |
|:-------|------------:|---------:|--------:|
| 0-10%  |        0.08 |     0.10 |   20.00 |
| 10-20% |        0.16 |     0.19 |  124.00 |
| 20-30% |        0.26 |     0.25 |  502.00 |
| 30-40% |        0.35 |     0.32 |  179.00 |
| 40-50% |        0.45 |     0.50 |  139.00 |
| 50-60% |        0.54 |     0.49 |  103.00 |
| 60-70% |        0.64 |     0.75 |   57.00 |
| 70-80% |        0.74 |     0.67 |   15.00 |
| 80-90% |        0.80 |     0.00 |    1.00 |

![calibration](football_serie_a_calibration.png)

### Most influential features

|               |   importance |
|:--------------|-------------:|
| elo_diff      |        0.399 |
| venue_gd_diff |        0.048 |
| h2h_balance   |        0.041 |
| form_gd_diff  |        0.037 |
| a_rest_days   |        0.037 |
| h_rest_days   |        0.029 |
| h2h_draws     |        0.017 |

## Over / under 2.5 goals

|                                  |   accuracy |   log_loss |   brier |   matches |
|:---------------------------------|-----------:|-----------:|--------:|----------:|
| Logistic regression              |      0.539 |      0.691 |   0.249 |   380.000 |
| Baseline: training-set over rate |      0.458 |      0.697 |   0.252 |   380.000 |
| Bookmakers (average odds)        |      0.529 |      0.698 |   0.252 |   380.000 |

_Probabilities, not guarantees. Not betting advice._