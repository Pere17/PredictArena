# PredictArena: all leagues, tested on 2025/26

One model per league. Each was trained on older seasons and tested on 2025/26, which it never saw.

| League         |   Test matches |   Model accuracy |   Bookmaker accuracy |   Model log loss |   Bookmaker log loss |   O/U model accuracy |   O/U bookmaker accuracy |   O/U model log loss |   O/U bookmaker log loss |   O/U baseline log loss |
|:---------------|---------------:|-----------------:|---------------------:|-----------------:|---------------------:|---------------------:|-------------------------:|---------------------:|-------------------------:|------------------------:|
| Premier League |        380.000 |            0.484 |                0.495 |            1.028 |                1.015 |                0.526 |                    0.553 |                0.694 |                    0.687 |                   0.688 |
| La Liga        |        380.000 |            0.524 |                0.545 |            0.979 |                0.964 |                0.576 |                    0.574 |                0.675 |                    0.676 |                   0.693 |
| Bundesliga     |        306.000 |            0.552 |                0.549 |            0.976 |                0.953 |                0.627 |                    0.634 |                0.645 |                    0.639 |                   0.661 |
| Serie A        |        380.000 |            0.524 |                0.542 |            1.002 |                0.980 |                0.539 |                    0.529 |                0.691 |                    0.698 |                   0.697 |
| Ligue 1        |        306.000 |            0.510 |                0.542 |            1.000 |                0.973 |                0.559 |                    0.621 |                0.687 |                    0.673 |                   0.694 |
| Süper Lig      |        306.000 |            0.510 |                0.542 |            0.993 |                0.970 |                0.552 |                    0.565 |                0.675 |                    0.669 |                   0.691 |
| Eredivisie     |        306.000 |            0.503 |                0.539 |            0.988 |                0.975 |                0.618 |                    0.598 |                0.657 |                    0.653 |                   0.666 |

_Probabilities, not guarantees. Not betting advice._