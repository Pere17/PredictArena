# PredictArena: golf model report

Created 2026-12-05. Trained on 2016-2020, tested on the **2021** season (45 tournaments the models never saw).

## Head-to-head: who finishes higher

|                                                                |   accuracy |   log_loss |   auc |     count |
|:---------------------------------------------------------------|-----------:|-----------:|------:|----------:|
| Overall strokes gained + form + cuts                           |      0.643 |      0.631 | 0.696 | 10289.000 |
| Four skill areas + form + cuts                                 |      0.644 |      0.630 | 0.700 | 10289.000 |
| Better recent strokes gained finishes higher                   |      0.637 |      5.021 | 0.637 | 10289.000 |
| Coin flip                                                      |      0.498 |      0.693 | 0.500 | 10289.000 |
| Website: four skill areas + form + cuts + recent results (50%) |      0.640 |      0.637 | 0.691 | 10289.000 |

Chosen: Four skill areas + form + cuts.

|            |   weight per stroke |
|:-----------|--------------------:|
| d_avg_ott  |               0.771 |
| d_avg_app  |               0.495 |
| d_avg_arg  |               0.565 |
| d_avg_putt |               0.340 |
| d_sg_form  |               0.176 |
| d_cut_rate |               0.642 |

## Top-10 finish

|                          |   accuracy |   log_loss |   auc |    count |
|:-------------------------|-----------:|-----------:|------:|---------:|
| Logistic regression      |      0.907 |      0.281 | 0.724 | 5542.000 |
| Same chance for everyone |      0.907 |      0.310 | 0.500 | 5542.000 |

Data: Kaggle, ASA All PGA Raw Data - Tourn Level (2015 to June 2022).

_Probabilities, not guarantees. Not betting advice._