"""Aviator simulator: the maths, the money logic and the reality check."""

import numpy as np
import pytest

from src.sim import aviator as av


def test_multipliers_follow_the_crash_model():
    m = av.crash_multipliers(400_000, np.random.default_rng(0))
    assert m.min() >= 1.0
    for t in (1.5, 2, 5, 10):
        assert (m >= t).mean() == pytest.approx(0.96 / t, abs=0.005)


def test_house_edge_is_four_percent_for_every_target():
    for t in (1.1, 2, 3.7, 10):
        assert av.win_chance(t) * t - 1 == pytest.approx(-0.04)


def test_balances_never_go_below_zero_and_broke_runs_stop():
    r = av.simulate(start=50, bet=10, target=10, rounds=2000, seed=1)
    assert r.balances.shape == (av.RUNS, 2001) and (r.balances[:, 0] == 50).all()
    assert r.balances.min() >= 0
    for run in np.flatnonzero(r.broke):
        last_bet = np.flatnonzero(r.played[run]).max()
        assert not r.played[run, last_bet + 1:].any()  # no bets after going broke
        assert (r.balances[run, last_bet + 1:] == r.balances[run, last_bet + 1]).all()


def test_money_adds_up():
    r = av.simulate(start=1000, bet=10, target=2.5, rounds=300, seed=2)
    wins, losses = r.wins.sum(axis=1), (r.played & ~r.wins).sum(axis=1)
    np.testing.assert_allclose(r.balances[:, -1], 1000 + wins * 15 - losses * 10)


def test_average_balance_falls_over_many_rounds():
    r = av.simulate(start=100_000, bet=10, target=2, rounds=10_000, runs=20, seed=3)
    assert r.average_final < 100_000  # the house edge wins in the long run


def test_longest_streak():
    assert av.longest_streak(np.array([1, 1, 0, 1, 1, 1, 0], dtype=bool)) == 3
    assert av.longest_streak(np.array([], dtype=bool)) == 0


def test_reality_check_is_no_better_than_chance():
    rc = av.reality_check(rounds=10_000, seed=4)
    for v in rc["models"].values():
        assert 0.45 < v["auc"] < 0.55
        assert v["accuracy"] <= rc["always_guess"] + 0.02


def test_bad_settings_are_refused():
    with pytest.raises(ValueError):
        av.simulate(start=100, bet=0, target=2, rounds=10)
