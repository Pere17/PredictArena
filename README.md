# PredictArena

A school project that predicts sports results as **probabilities**, with a short reason for each prediction.

> Probabilities, not guarantees. Not betting advice.

## Status

| Phase | What | Status |
|---|---|---|
| 1 | Football data: load and clean the season CSVs | ✅ Done |
| 2 | Football features and baseline model | ✅ Done (Premier League) |
| 3 | Football website page | ✅ Done |
| 3B | Upcoming fixtures from an API | ✅ Done (Süper Lig not yet: not in the free API plan) |
| 4 | All leagues + over/under 2.5 | ✅ Done |
| 5 | Accounts and free limit | ✅ Done |
| 6 | Payments (Paystack test mode) | ✅ Done |
| 6B | Admin dashboard | ✅ Done |
| 7 | Tennis and NBA | ✅ Done |
| 8 | Aviator simulator (educational) | ✅ Done |
| 8B | Golf (PGA Tour) | ✅ Done |
| 9 | Tests, README, deploy | ✅ Done |

## Setup (Windows)

```powershell
cd sports-predictor
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env      # fill in keys later; .env is never committed
```

## Deploy (website on Vercel, updates on GitHub Actions)

Nothing depends on a home PC:

```
GitHub Actions (5 times a day)  ->  private Supabase bucket  <-  website on Vercel
  fixtures, NBA, predictions,       predictarena-data              reads the feed and crests
  website feed                      (database, feed, crests)       server-side
```

* **Update job**: `.github/workflows/update.yml` runs `scripts.cloud_sync pull`, the fixtures,
  NBA and feed scripts, then `scripts.cloud_sync push`. It needs three repository secrets
  (Settings -> Secrets and variables -> Actions): `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`,
  `FOOTBALL_DATA_ORG_KEY`. Run it by hand from the Actions tab with **Run workflow**.
* **Private bucket** `predictarena-data` holds `data/predictarena.db`, the NBA season files,
  `web/data/feed.json` and the crests. These hold every upcoming prediction, so they are never
  committed (this repository is public). The bucket is not public; only the service key opens it.
* **Website**: import the repository on https://vercel.com/new, set **Root Directory** to `web`
  (framework Next.js is detected), and add the environment variables `SUPABASE_URL`,
  `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `PAYSTACK_TEST_SECRET_KEY`, `SESSION_SECRET`
  (a long random string) and `WEB_APP_URL` (the site's address, e.g. `https://predictarena.vercel.app`,
  used for the Paystack return link). The site reads the feed from the bucket (refreshed every
  5 minutes) and serves crests through `/crest/...`. Locally it still reads `web/data/feed.json`.
* **This PC** (optional): `scripts\update_fixtures.bat` pulls the bucket's copy first and pushes
  back at the end, so local and cloud runs share one database. The Windows tasks can be turned off.

The Streamlit app (`src/app`) is not deployed; run it locally with `streamlit run src/app/main.py`
after `python -m scripts.cloud_sync pull` to get the latest fixtures.

## Phase 1: build the clean football table

```powershell
python -m src.data.load_football                 # Premier League only
python -m src.data.load_football --league all    # all 7 leagues
python -m pytest                                 # run the tests
```

Output: `data/processed/football_matches.csv` with one row per match:
`date, season, league, home_team, away_team, home_goals, away_goals, result (H/D/A)`,
plus average bookmaker odds (`odds_home/draw/away`, `odds_over25/under25`) for comparison in Phase 2.

To refresh the current season with the latest results:

```powershell
python -m src.data.download_football --current-only
```

## Run the website

```powershell
streamlit run src/app/main.py
```

Pages: Home, Predict a match (probabilities + SHAP "why" + last 5 games), Past predictions vs results
(each season predicted by a model trained only on earlier seasons), Privacy.
Streamlit usage statistics are switched off in `.streamlit/config.toml`.

## Recent results count for 50% (all sports)

Since 5 Dec 2026 every percentage is **half long-term strength, half recent results**
(`src/models/blend.py`, `RECENT_WEIGHT = 0.5`, the project owner's choice):

| Sport | "Recent results" prediction uses |
|---|---|
| Football | goal difference and points in the last 5 games; home team's last 5 at home vs away team's last 5 away |
| Tennis | share of the last 10 matches won |
| Basketball | average points margin over the last 10 games, rest, back-to-back nights |
| Golf | strokes gained over the last 5 events |

Test before choosing (`python -m src.models.recency_test`, `reports/recency_test.md`, seasons 2021-2025):
20-30% recent kept accuracy unchanged; 50% costs about 0.5-1 point of accuracy (e.g. basketball 65.8% -> 64.6%)
but makes the percentages react much more to form. The track record and all reports use the blended version.

## Match analysis (every sport)

`src/analysis/` turns each prediction into an evidence-based explanation. Every sport returns the same
`Analysis` structure (`base.py`), shown by one layout (`src/app/ui.py: show_analysis`):
prediction + chance, "In short" summary, key factors (ordered by how much they moved the prediction, each
written from real statistics), last 5, last 5 meetings, a sport-specific comparison, and "How complete is
this analysis?" (evidence strength, gaps, and what we could not check).

| Sport | Evidence used | Stated as not checked |
|---|---|---|
| Football | last 5 (scores, W/D/L), home/away record, goals for/against, clean sheets, shots on target, league position, last 5 meetings | injuries, suspensions, line-ups; cup games |
| Tennis | last 5, won-lost last 12 months, surface record, ranking, serve & return stats (last 10), big-tournament record, head-to-head (and on this surface) | injuries; Challenger/ITF events |
| NBA | last 5, season and home/road records, points for/against, official box scores (FG%, 3P%, rebounds, assists, turnovers), rest, last 5 meetings | player injuries / availability |
| Golf | last 5 events, cuts made, top-10s, best finish, scoring vs field, skill areas, course history (optional), finishes when both played | world ranking; events after June 2022 |

- The chance shown is the tested model's probability. "Evidence strength" (strong / good / limited) is shown
  separately and drops when data is thin or old (more than a year old = always limited).
- Extra statistics (shots, serve, shooting) are shown as "Also worth knowing": facts, not part of the model.
- To add a sport: write `src/analysis/<sport>.py` returning an `Analysis` and add it to `SPORTS`.
- New data kept for the analysis only: football shots/corners (season CSVs), tennis serve stats, NBA team
  box scores (`python -m src.data.nba` downloads `data/nba/box_<season>.csv`).

## Phase 8B: golf (PGA Tour)

```powershell
python -m src.data.load_golf       # check the golf data
python -m src.models.train_golf    # models + reports/golf.md
```

- Data: Kaggle "ASA All PGA Raw Data - Tourn Level" (`data/golf/pga_tournaments.csv`): 36,843 results from
  333 PGA Tour tournaments, Oct 2014 to 5 June 2022. One row per player per tournament. Licence not stated on
  the file: fine for a school project, check it before any real launch. Newer data would need a paid source.
- Strokes gained (shots better or worse than the field, per round) is missing at 21% of results (no ShotLink);
  there we use score vs the field instead (correlation 0.94 where both exist).
- Features from earlier tournaments only (same-day tournaments never see each other): strokes gained in the
  four skill areas (last 24 events), recent form (last 5 events), share of cuts made. Averages are pulled
  towards 0 for players with few events.
- **Who finishes higher** (random pairs from the same tournament): no-intercept logistic regression trained on
  both orders, so identical players get 50%. Tested on 2021: **64.4%** right (coin flip 50%).
- **Top-10 chance** (in a typical field): AUC 0.72 on 2021, better log loss than giving everyone the same chance.
- The page shows predictions as of June 2022 and says so clearly.

## Phase 8: Aviator simulator (educational, pretend money)

Page "Learn -> Aviator simulator". No log-in needed, and **no predictions**: it shows why crash games
can't be predicted.

- Inputs: starting balance, bet per round, cash-out target (1.1x to 10x), rounds (100 / 1,000 / 10,000).
- Crash model: `multiplier = max(1, 0.96 / (1 - u))`, `u ~ Uniform(0, 1)`. So P(win) = 0.96 / target and the
  average return is -4% for every target (the house edge).
- 20 runs: win rate, average final balance, longest losing streak, runs that went broke; balance chart
  (faint line per run, bold average) and win rate for 1.5x / 2x / 5x / 10x (simulated vs exact).
- Reality check: logistic regression and XGBoost trained on 15,000 past rounds to "predict" whether the
  next round reaches 2x score AUC about 0.5 on 5,000 new rounds, i.e. pure guessing.
- Code: `src/sim/aviator.py`, tests: `tests/test_aviator.py`.

## Phase 7: tennis and NBA

```powershell
python -m src.data.load_tennis       # check the tennis data
python -m src.models.train_tennis    # ATP + WTA models, reports/tennis_atp.md, tennis_wta.md
python -m src.data.nba               # download the newest NBA games (also run by the scheduler)
python -m src.models.train_nba       # NBA model, reports/nba.md
```

**Tennis** (ATP men, WTA women, singles, 2000 to 25 May 2026; data `data/tennis/<tour>/<year>.csv`).
- Each match's two players are put in a fixed random order (coin flip), so the model can't learn "first name wins".
- Features from earlier matches only: overall Elo, Elo on that surface, world ranking (log scale),
  share of the last 10 matches won, head-to-head.
- The model is trained on both orders of every match, with no intercept: P(A beats B) = 1 - P(B beats A),
  and two equal players get exactly 50%.
- Tested on 2025 (unseen): ATP 64.0% (always picking the higher-ranked player: 64.5%),
  WTA 65.0% (ranking: 62.1%), with much better probabilities than the ranking (log loss 0.62).
- No live tennis fixtures (no free source): pick any two players who played in the last year.
- Data: Jeff Sackmann's tennis_atp / tennis_wta, **CC BY-NC-SA 4.0: non-commercial use only, with credit.**
  A paid launch would need a different tennis data source.

**NBA** (regular season, play-in and playoffs, 2003/04 to today).
- 2003 to Dec 2022 from the Kaggle file (`data/nba/kaggle_games.csv`); 2022/23 to today, plus this season's
  upcoming games, from the official NBA stats site via `nba_api` (free, no key) into `data/nba/api_<year>.csv`.
- Features from earlier games only: Elo (FiveThirtyEight style: margin of victory counts, 25% back to
  average each season), points margin over the last 10 games, rest days, back-to-back games.
  Home court is the model's starting point.
- Tested on 2025/26 (unseen): 68.5% (always picking the home team: 55.5%, plain Elo: 67.5%).
- Injuries and trades are not in the model.

## Phase 6B: admin dashboard

1. In Supabase: SQL Editor -> paste `supabase/admin.sql` -> Run.
2. `python -m src.accounts.seed_demo` creates `demo_free`, `demo_premium` and `demo_admin`.
   Random passwords are saved in `.env` (`DEMO_FREE_PASSWORD`, ...), never printed.
   `--make-admin USERNAME` gives an existing user admin rights.

- The "Admin dashboard" page appears in the menu only for admins.
- Shows: users (username, plan, predictions today / in total), the payment log, the admin log,
  totals, and model accuracy per league.
- Actions: make premium, remove premium, reset today's counter.
- Security in three layers: hidden menu, a check on the page, and a check **inside the database**.
  Every admin action is a database function that refuses non-admins and writes to `admin_log`
  in the same step, so it cannot be skipped by changing the website (tested in `tests/test_admin.py`).

## Phase 6: payments (Paystack TEST MODE, no real money)

1. Free Paystack account -> Settings -> API Keys -> copy the **Test** Secret Key into `.env`
   as `PAYSTACK_TEST_SECRET_KEY` (the app refuses `sk_live_` keys).
2. In Supabase: SQL Editor -> paste `supabase/payments.sql` -> Run.

- Upgrade page: Pro for NGN 5,000 a month (test money; the website's Pro price), paid on Paystack's own checkout page.
  Test card: 4084 0840 8408 4081, expiry 12/30, CVV 408, PIN 0000, OTP 123456.
- After paying, the server verifies the payment directly with Paystack (status, amount, currency)
  before marking the user premium. Verifying twice is safe.
- No card details are ever seen or stored. Paystack gets a made-up email built from the random
  payment reference (`pa_...@example.com`), never the username.
- A production launch would add a Paystack webhook as a backup (Streamlit cannot receive webhooks).

## Phase 5: accounts and the free limit

1. Create a free Supabase project. Put `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable) and
   `SUPABASE_SERVICE_KEY` (secret, server only) in `.env`.
2. In Supabase: SQL Editor -> paste `supabase/schema.sql` -> Run.

- Username + password only. Accounts are created by the server with a made-up address
  (`<username>@users.predictarena.local`); no email is ever sent.
- Free users: 3 predictions per day (resets 00:00 UTC). Premium: unlimited.
- The limit is checked inside the database (`use_prediction()` function), and row-level security
  means users can only read their own row and can never change their premium flag or counter.
- Live tests (`tests/test_accounts.py`) create throw-away users and delete them afterwards.

## Phase 4: all leagues and over/under 2.5

```powershell
python -m src.models.train_football --league all    # trains all 7 leagues, writes reports/football_summary.md
```

- One model per league. A single shared model with league as a feature scored the same
  (log loss 0.9797 vs 0.9807 over 4 seasons), so the simpler per-league setup was kept.
- Over/under 2.5 goals: logistic regression on goals scored/conceded per game (last 20 games),
  league scoring level (previous 365 days, earlier days only) and the Elo gap.
- Results on 2025/26 (unseen): see `reports/football_summary.md`. Bookmakers are slightly better
  in almost every league; over/under is harder to predict than the match result.

## Phase 3B: upcoming fixtures

Needs a free key from [football-data.org](https://www.football-data.org/client/register) in `.env` as `FOOTBALL_DATA_ORG_KEY`.

```powershell
python -m src.data.fixtures        # fetch fixtures, save results, store predictions
```

- Fetches 3 days back (to collect results) to 14 days ahead for Premier League, La Liga,
  Bundesliga, Serie A, Ligue 1 and Eredivisie, and saves them in `data/predictarena.db` (SQLite).
- Stores a prediction for every fixture that has not kicked off (using only games before its date).
  Predictions are frozen at kick-off; the accuracy page compares them with the final scores.
- On 403 / 429 / no internet it logs the problem (`logs/fixtures.log`) and keeps the last saved fixtures.
- The website only reads the database, never the live API.
- Run it twice a day with Windows Task Scheduler: `scripts/update_fixtures.bat`.
- API team names are mapped to our CSV names in `src/data/team_names.py` (`API_ALIASES`).
- Note: the free football-data.org plan may be limited to personal / educational use.
  Check the terms before any real paid launch.

## Phase 2: features and model

```powershell
python -m src.models.train_football                      # Premier League
python -m src.models.train_football --league la_liga     # any other league
```

Features use only games played **before** each match (tested in `tests/test_football_features.py`):
last-5 form, home/away form, head-to-head, rest days, and an Elo team-strength rating.
The model uses a compact set of 7 (home-minus-away differences, goal difference for form): it scored the same
as the full set over 4 test seasons, and its SHAP explanations make sense.
Evaluation is split by time: train on 2012/13 to 2024/25, test on 2025/26. The saved model is then retrained on all matches.

Premier League results on 2025/26 (380 unseen matches):

| Model | Accuracy | Log loss (lower = better) |
|---|---|---|
| Logistic regression (+ Elo), **chosen** | 48.4% | 1.028 |
| XGBoost | 47.9% | 1.040 |
| Bookmakers' average odds | 49.5% | 1.015 |
| Guessing from past frequencies | 42.6% | 1.083 |

Full report: `reports/football_premier_league.md`. Limitations: draws are almost never the most likely outcome,
rest days ignore cup and European games, and one test season is only 380 matches (noisy).

## Data

Football: [football-data.co.uk](https://www.football-data.co.uk/), seasons 2011/12 to 2026/27 (current season in progress).
Leagues: Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Süper Lig, Eredivisie.
Raw files: `data/football/<league>/<season>.csv` (e.g. `premier_league/2425.csv` = 2024/25).

Data notes:
- 2019/20 Eredivisie and Ligue 1 were cancelled early (COVID), so they have fewer matches.
- 2020/21 home-win rates are low because games were played without fans.
- Team name fixes live in `src/data/team_names.py`.

## Privacy

PredictArena stores only a username, a hashed password, a prediction counter and a premium flag.
No real names, phone numbers, addresses, analytics, trackers or IP logs. Card details are handled by Paystack and never stored.
