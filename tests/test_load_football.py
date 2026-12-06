"""Tests for the football loader. Run: python -m pytest"""

import pandas as pd

from src.data.load_football import check, clean, load_league, read_season, season_label
from src.data.team_names import clean_team_name

OLD_FORMAT = """Div,Date,HomeTeam,AwayTeam,FTHG,FTAG,FTR,BbAvH,BbAvD,BbAvA,BbAv>2.5,BbAv<2.5
E0,13/08/11,Blackburn,Wolves,1,2,A,2.1,3.3,3.6,1.9,1.9
,,,,,,,,,,,
"""

NEW_FORMAT = """Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,FTR,AvgH,AvgD,AvgA,Avg>2.5,Avg<2.5
E0,21/08/2026,20:00,Arsenal , Coventry,3,0,H,1.2,6.5,13.0,1.5,2.6
E0,22/08/2026,15:00,Erzurum BB,Chelsea,1,1,D,2.5,3.2,2.9,2.0,1.8
"""


def write(tmp_path, name, text):
    path = tmp_path / name
    path.write_text(text, encoding="utf-8")
    return path


def test_season_label():
    assert season_label("2425") == "2024/25"
    assert season_label("1112") == "2011/12"


def test_clean_team_name_trims_and_maps_aliases():
    assert clean_team_name("  Man  City ") == "Man City"
    assert clean_team_name("Erzurum BB") == "Erzurumspor"


def test_old_format_two_digit_year_and_bbav_odds(tmp_path):
    df = read_season(write(tmp_path, "1112.csv", OLD_FORMAT), "premier_league")
    assert len(df) == 1  # blank row dropped
    row = df.iloc[0]
    assert row["date"] == pd.Timestamp("2011-08-13")
    assert row["season"] == "2011/12"
    assert row["odds_home"] == 2.1
    assert row["odds_over25"] == 1.9


def test_new_format_four_digit_year_avg_odds_and_name_cleaning(tmp_path):
    df = read_season(write(tmp_path, "2627.csv", NEW_FORMAT), "premier_league")
    assert df.iloc[0]["date"] == pd.Timestamp("2026-08-21")
    assert df.iloc[0]["home_team"] == "Arsenal"
    assert df.iloc[0]["away_team"] == "Coventry"
    assert df.iloc[1]["home_team"] == "Erzurumspor"
    assert df.iloc[0]["odds_home"] == 1.2


def test_clean_sorts_dedupes_and_passes_checks(tmp_path):
    raw = pd.concat([
        read_season(write(tmp_path, "2627.csv", NEW_FORMAT), "premier_league"),
        read_season(write(tmp_path, "1112.csv", OLD_FORMAT), "premier_league"),
    ])
    raw = pd.concat([raw, raw.iloc[[0]]])  # add a duplicate
    df = clean(raw)
    assert len(df) == 3
    assert df["date"].is_monotonic_increasing
    assert check(df) == []


def test_check_catches_wrong_result():
    df = pd.DataFrame({"home_team": ["A"], "away_team": ["B"],
                       "home_goals": [2], "away_goals": [0], "result": ["A"]})
    assert check(df) != []


def test_real_premier_league_data():
    df = clean(load_league("premier_league"))
    assert check(df) == []
    full_seasons = df[df["season"] != "2026/27"].groupby("season").size()
    assert (full_seasons == 380).all()
    assert df.groupby("season")["home_team"].nunique().eq(20).all()


def test_league_table_points_and_order():
    from src.data.league_table import league_table, ordinal
    games = pd.DataFrame({
        "date": pd.to_datetime(["2026-08-01", "2026-08-08", "2026-08-15"]),
        "season": "2026/27", "league": "Test",
        "home_team": ["A", "B", "C"], "away_team": ["B", "C", "A"],
        "home_goals": [2, 1, 0], "away_goals": [0, 1, 3], "result": ["H", "D", "A"],
    })
    t = league_table(games).set_index("Team")
    assert t.loc["A", "Pts"] == 6 and t.loc["A", "Pos"] == 1 and t.loc["A", "GD"] == 5
    assert t.loc["B", "Pts"] == 1 and t.loc["C", "Pts"] == 1
    assert t.loc["B", "Pos"] == 2  # same points as C, better goal difference (-2 vs -3)
    assert t.loc["A", "Form"] == "W W"
    assert (ordinal(1), ordinal(2), ordinal(3), ordinal(11), ordinal(22)) == ("1st", "2nd", "3rd", "11th", "22nd")
