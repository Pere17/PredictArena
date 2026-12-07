# PredictArena website

Next.js 16 + Tailwind CSS 4. Lives beside the Python/Streamlit app and shares its
accounts (Supabase), payments (Paystack) and predictions (the trained models).

```bash
cd web
npm install
npm run build && npm start -- -p 3210   # http://localhost:3210
```

Secrets are read on the server from the repository's root `.env` (the same file the
Python app uses): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`,
`PAYSTACK_TEST_SECRET_KEY`. Nothing secret is sent to the browser. Optional:
`WEB_APP_URL` (public address, used for the Paystack return link; defaults to the
request's own address) and `SESSION_SECRET` (cookie signing; defaults to a key
derived from the service key).

## Live data

`python -m scripts.export_web_feed` (from the repo root) writes `web/data/feed.json`:
football fixtures + stored predictions from `data/predictarena.db`, NBA games predicted
with `models_saved/nba.joblib`, form, head-to-head, league tables and backtest accuracy.
It runs at the end of `scripts/update_fixtures.bat`, so the site refreshes with the
update job (every 3 hours). The file is git-ignored and never served directly: it holds every
prediction. Without it the site falls back to the illustrative sample data.

On Vercel there is no local feed: `readFeed()` downloads it (server-side, service key) from
the private Supabase bucket `predictarena-data`, which the GitHub Actions job fills; crests come
from the same bucket through `/crest/...`. See the root README's Deploy section.

Team crests, NBA logos and league emblems are downloaded by `scripts/fetch_logos.py`
(called from the export; it only goes online when logos are missing or a month old)
into `web/public/logos/` (git-ignored), so visitors' browsers never call outside servers.
Any team without a logo falls back to the coloured monogram badge.

Sports news comes from `scripts/fetch_news.py` (also called from the export): public RSS
feeds from BBC Sport, The Guardian and CBS Sports. Only the headline, a short summary,
the publisher's thumbnail, the source and the link are kept; stories open on the publisher's
site. Thumbnails load straight from the publisher's image server (BBC, Guardian, CBS only,
never copied). They are the publishers' photos: review this before a public commercial
launch (to turn them off, drop `image` in `_feed()` in `fetch_news.py`). Betting stories
and quizzes are dropped. Headlines are tagged with the teams they mention, so match
pages show "Team news" for the two sides. The home page section is `components/news/`.

### Estimated goal markets

The football models are trained for match result and over/under 2.5 only. The Markets tab
also shows over/under 1.5 and 3.5, both teams to score and a "Halves" group (each team to
win either half, a goal before half-time), labelled **Estimate**. They are not separate
models: `estimatedMarkets()` in `src/data/live.ts` takes the expected goals that match the
model's own probabilities (the same ones behind the likely score), treats each team's goals
as Poisson, and gives the first half 44% of the goals (44.0% across the 37,309 matches with
half-time scores in `data/football`; 43.5–44.6% by league).

The method was checked offline on 37,306 of those matches, fed with calibrated historical
win and over-2.5 probabilities. Average estimate against what actually happened:

| Estimate | Estimated | Actual |
|---|---|---|
| Over 1.5 | 76.4% | 77.1% |
| Over 3.5 | 31.2% | 31.4% |
| Both teams score | 52.0% | 53.8% |
| Home team wins either half | 57.7% | 58.6% |
| Away team wins either half | 44.8% | 44.8% |
| Goal before half-time | 70.6% | 71.1% |

Each probability band was also within about 2 points (both teams to score runs about 2 points
low). The check tests the method given good inputs; on the site the inputs come from the
model, so the estimates are only as sharp as its predictions.

Tennis and golf have no fixture feed in the Python app, so they stay illustrative
sample data (labelled as such).

## Where things are

| Path | What |
|---|---|
| `src/app/page.tsx` | Home page (reads the cached public feed) |
| `src/app/login`, `signup`, `account`, `match/[id]` | Log in, sign up, account dashboard, match detail |
| `src/app/api/` | `auth/*`, `predictions` (+ `/[id]` unlock), `checkout/initialize`, `checkout/verify`, `account` |
| `src/lib/server/` | Server-only: Supabase, session cookies, Paystack, feed reader, env |
| `src/lib/account.ts` | Browser store: who is logged in, plan, released predictions |
| `src/lib/entitlements.ts` | Lock rules for cards (login / limit / Premium sport) |
| `src/data/live.ts` | Turns the feed into fixture cards (likely score from the model's probabilities) |
| `src/data/mypick.ts` | "My prediction": plain facts (head-to-head, each side's last 10 results via the feed's `recent`, table) and the call (result + goals) taken from the model's probabilities |
| `src/components/match/LastFive.tsx` | Match page "Last 5 matches": each side's last 5 games (opponent, home/away, date, score), from the feed's `last5` |
| `src/data/mock.ts` | Illustrative data for tennis and golf (and fallback) |
| `src/data/plans.ts` | Prices in naira and the comparison table |

## How access works

* **Guests** see every fixture, finished games with their prediction (the track
  record) and one featured prediction. Upcoming predictions are not in the page at all.
* **Free accounts** get 3 football predictions a day. Each new fixture calls the
  `use_prediction()` database function, the same counter as the Python app, so the
  limit is enforced on the server. Re-opening a fixture the same day is free.
* **Pro / Premium** (`profiles.is_premium`) receive every prediction. Premium is the top tier
  (by the amount of the member's latest payment) and adds CSV export.

## Favourite team

After log-in or sign-up, members who have not chosen yet get a "Pick your favourite team"
dialog (`components/account/FavouriteTeamDialog.tsx`) listing every team in the league tables
and NBA standings. The choice is saved in the member's own Supabase user metadata
(`favourite_team`, plus `favourite_asked` so "Skip for now" is remembered), written with their
own log-in token through `POST /api/account/favourite`: no table or migration needed, and it
follows them to any device. With a team set, the Predictions Hub shows a "Your team" strip
(next match, last result, latest headline naming the team; `predictions/YourTeam.tsx`), their
match is tagged and listed first, and the account page has a Change button.

## Admin dashboard

`/admin` (linked from the account menu for admins only; `components/admin/AdminDashboard.tsx`)
shows members, Premium share, free picks used today, payments, data health (last feed
refresh, fixture counts, finished games still missing a result), sign-ups per week, model
accuracy and the admin log. Admins can give or remove Premium and reset a member's daily
count. Every call goes through `/api/admin*` with the admin's own token, and the
`supabase/admin.sql` functions check `is_admin` inside the database and write to `admin_log`,
so a non-admin gets 403 even if they call the API directly.

## Payments (Paystack)

Checkout logs a pending row in `public.payments`, then sends the member to Paystack's
hosted page (card, bank transfer, USSD). Paystack returns them to `/account?reference=…`,
where the server verifies the transaction with Paystack (reference, amount and
currency must match) before setting `is_premium`. Repeating the check is safe. Only
`sk_test_` keys are accepted, as in the Python app.

Plans, in this order: Free; Pro ₦5,000/month or ₦48,000/year (every prediction, all four sports);
Premium ₦10,000/month or ₦96,000/year (everything in Pro plus analytics extras and CSV export).
The tier comes from the amount of the member's latest payment; payments at the earlier prices
(₦2,000 full access) count as Pro. The Streamlit app's upgrade costs ₦5,000, the same as Pro.
One payment covers the period; nothing renews automatically.

## Kept from Phase 2

Favourites (this browser), filters, Ctrl+K search, CSV export (Pro), and the Aviator
simulator (`Simulator.tsx`, same model as `src/sim/aviator.py`: chance = 0.96 ÷ target).
