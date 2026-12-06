"""Aviator-style crash game simulator: an EDUCATIONAL tool with pretend money.

It shows why crash games cannot be predicted or beaten. It never predicts rounds.

Crash model (from the project plan): for each round draw u ~ Uniform(0, 1) and
    multiplier = max(1, 0.96 / (1 - u))
You win a round when the multiplier reaches your cash-out target. Then

    P(win) = 0.96 / target      (for targets of 1 or more)
    average return per bet = target x 0.96 / target - 1 = -4%   (the house edge)

for EVERY target. No strategy changes that, because every round is independent.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

HOUSE = 0.96          # 0.96 -> 4% house edge
RUNS = 20


def crash_multipliers(n: int, rng: np.random.Generator) -> np.ndarray:
    u = rng.random(n)
    return np.maximum(1.0, HOUSE / (1.0 - u))


def win_chance(target: float) -> float:
    """Exact chance that a round reaches the target."""
    return min(1.0, HOUSE / target)


def longest_streak(flags: np.ndarray) -> int:
    """Longest run of True values."""
    best = cur = 0
    for f in flags:
        cur = cur + 1 if f else 0
        best = max(best, cur)
    return best


@dataclass
class Result:
    balances: np.ndarray        # (runs, rounds + 1), starting balance first
    wins: np.ndarray            # (runs, rounds) True/False; False also after going broke
    played: np.ndarray          # (runs, rounds) True if a bet was placed
    broke: np.ndarray           # (runs,) True if the run could no longer afford a bet
    start: float

    @property
    def win_rate(self) -> float:
        return float(self.wins[self.played].mean()) if self.played.any() else 0.0

    @property
    def average_final(self) -> float:
        return float(self.balances[:, -1].mean())

    @property
    def losing_streaks(self) -> np.ndarray:
        return np.array([longest_streak(p & ~w) for p, w in zip(self.played, self.wins)])

    @property
    def runs_broke(self) -> int:
        return int(self.broke.sum())

    @property
    def runs_ahead(self) -> int:
        return int((self.balances[:, -1] > self.start).sum())


def simulate(start: float, bet: float, target: float, rounds: int, runs: int = RUNS,
             seed: int | None = None) -> Result:
    """Play `runs` separate sessions of `rounds` rounds each with the same settings.
    A session stops betting when its balance is below one bet (it went broke)."""
    if bet <= 0 or start <= 0 or target < 1 or rounds < 1:
        raise ValueError("balance and bet must be positive, target at least 1x, rounds at least 1")
    rng = np.random.default_rng(seed)
    hits = crash_multipliers(runs * rounds, rng).reshape(runs, rounds) >= target
    balances = np.empty((runs, rounds + 1))
    balances[:, 0] = start
    played = np.zeros((runs, rounds), dtype=bool)
    balance = np.full(runs, float(start))
    for r in range(rounds):
        can_bet = balance >= bet
        played[:, r] = can_bet
        balance = balance + np.where(can_bet, np.where(hits[:, r], bet * (target - 1), -bet), 0.0)
        balances[:, r + 1] = balance
    return Result(balances=balances, wins=hits & played, played=played, broke=balance < bet, start=float(start))


def target_win_rates(targets=(1.5, 2, 5, 10), rounds: int = 1000, runs: int = RUNS,
                     seed: int | None = None) -> list[dict]:
    """Simulated vs exact win rate for several cash-out targets."""
    rng = np.random.default_rng(seed)
    out = []
    for t in targets:
        sim = float((crash_multipliers(rounds * runs, rng) >= t).mean())
        out.append({"target": f"{t:g}x", "simulated": sim, "exact": win_chance(t),
                    "average_return": win_chance(t) * t - 1})
    return out


def reality_check(rounds: int = 20_000, lags: int = 10, target: float = 2.0, seed: int | None = None) -> dict:
    """Try to 'predict' whether the next round reaches `target` from the last `lags`
    multipliers, like the apps that claim to. Train on the first 75% of rounds, test on
    the rest (split by time). Result: no better than guessing, because rounds are independent."""
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import roc_auc_score
    from xgboost import XGBClassifier

    rng = np.random.default_rng(seed)
    m = crash_multipliers(rounds + lags, rng)
    x = np.log(np.lib.stride_tricks.sliding_window_view(m[:-1], lags))   # previous rounds
    y = (m[lags:] >= target).astype(int)                                  # this round
    cut = int(len(y) * 0.75)
    base = max(y[:cut].mean(), 1 - y[:cut].mean())  # always guess the more common answer
    out = {"rounds": rounds, "target": target, "test_rounds": len(y) - cut,
           "always_guess": float(max(y[cut:].mean(), 1 - y[cut:].mean())), "train_base": float(base)}
    models = {"Logistic regression": LogisticRegression(max_iter=1000),
              "XGBoost (decision trees)": XGBClassifier(n_estimators=200, max_depth=4, learning_rate=0.05,
                                                        eval_metric="logloss", random_state=0)}
    out["models"] = {}
    for name, model in models.items():
        model.fit(x[:cut], y[:cut])
        p = model.predict_proba(x[cut:])[:, 1]
        out["models"][name] = {"accuracy": float(((p >= 0.5) == y[cut:]).mean()),
                               "auc": float(roc_auc_score(y[cut:], p))}
    return out
