"""Clean team names so the same club always has exactly one name.

football-data.co.uk is mostly consistent, but a few clubs appear under
different spellings in different seasons. Later (Phase 3B) we also need to
match names from the fixtures API, so every alias maps to one canonical name.

To fix a new mismatch, just add a line to ALIASES: "spelling seen": "name we use".
"""

from __future__ import annotations

ALIASES: dict[str, str] = {
    # Turkey: BB Erzurumspor was renamed Erzurumspor FK in 2022 - same club.
    "Erzurum BB": "Erzurumspor",
    # Checked and NOT merged (different clubs): Gaziantep / Gaziantepspor,
    # Ajaccio / Ajaccio GFCO. "Buyuksehyr" is Istanbul Basaksehir.
}


# football-data.org (fixtures API) "shortName" -> name used in our CSVs.
# Names that are already identical are not listed. Written by hand: automatic
# fuzzy matching got many wrong (e.g. "AZ" -> Ajax, "NEC" -> NAC Breda).
API_ALIASES: dict[str, str] = {
    # Premier League
    "Hull City": "Hull", "Leeds United": "Leeds", "Ipswich Town": "Ipswich",
    "Nottingham": "Nott'm Forest", "Brighton Hove": "Brighton", "Coventry City": "Coventry",
    "Wolverhampton": "Wolves", "Leicester City": "Leicester", "Sheffield Utd": "Sheffield United",
    "West Ham": "West Ham", "Luton Town": "Luton", "Norwich": "Norwich", "Watford": "Watford",
    "Southampton": "Southampton", "Burnley": "Burnley", "Middlesbrough": "Middlesbrough",
    # La Liga
    "Athletic": "Ath Bilbao", "Atleti": "Ath Madrid", "Espanyol": "Espanol", "Barça": "Barcelona",
    "Málaga": "Malaga", "Rayo Vallecano": "Vallecano", "Real Betis": "Betis",
    "Real Sociedad": "Sociedad", "Alavés": "Alaves", "Sevilla FC": "Sevilla",
    "Deportivo": "La Coruna", "Mallorca": "Mallorca", "Girona": "Girona", "Real Oviedo": "Oviedo",
    "Las Palmas": "Las Palmas", "Leganés": "Leganes", "Real Valladolid": "Valladolid",
    "Cádiz CF": "Cadiz", "Almería": "Almeria", "Granada": "Granada",
    # Bundesliga
    "1. FC Köln": "FC Koln", "Bayern": "Bayern Munich", "Schalke": "Schalke 04", "HSV": "Hamburg",
    "Bremen": "Werder Bremen", "Frankfurt": "Ein Frankfurt", "SC Paderborn": "Paderborn",
    "Wolfsburg": "Wolfsburg", "Heidenheim": "Heidenheim", "St. Pauli": "St Pauli",
    "Bochum": "Bochum", "Holstein Kiel": "Holstein Kiel", "Darmstadt": "Darmstadt",
    # Serie A
    "Venezia FC": "Venezia", "Como 1907": "Como", "Hellas Verona": "Verona", "Empoli": "Empoli",
    "Pisa": "Pisa", "Cremonese": "Cremonese", "Salernitana": "Salernitana",
    # Ligue 1
    "Olympique Lyon": "Lyon", "PSG": "Paris SG", "Stade Rennais": "Rennes", "Angers SCO": "Angers",
    "RC Lens": "Lens", "Nantes": "Nantes", "Montpellier": "Montpellier", "Saint-Étienne": "St Etienne",
    "Stade de Reims": "Reims", "Metz": "Metz",
    # Eredivisie
    "PSV": "PSV Eindhoven", "AZ": "AZ Alkmaar", "Go Ahead": "Go Ahead Eagles", "NEC": "Nijmegen",
    "Sittard": "For Sittard", "Sparta": "Sparta Rotterdam", "Heracles": "Heracles",
    "Almere City": "Almere City", "Waalwijk": "Waalwijk", "NAC": "NAC Breda", "Volendam": "Volendam",
}


def api_to_csv_name(short_name: str) -> str:
    """Map a fixtures-API team name to the name used in our match history."""
    name = " ".join(str(short_name).split())
    return clean_team_name(API_ALIASES.get(name, name))


def clean_team_name(name: str) -> str:
    """Trim spaces and map known aliases to one canonical name."""
    name = " ".join(str(name).split())  # removes stray / double spaces
    return ALIASES.get(name, name)
