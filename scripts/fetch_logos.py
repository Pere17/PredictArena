"""Download team crests and league emblems for the website (web/public/logos/).

Football: football-data.org lists each competition's teams with a crest URL
(6 calls, spaced out for the free plan). NBA: the league's own logo files, by team id.
Images are saved locally so visitors' browsers never call those servers.

Runs from export_web_feed.py, but only does network work when logos are missing
or older than REFRESH_DAYS. Force a refresh with:
    python -m scripts.fetch_logos --refresh
"""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

from src.data.fixtures import COMPETITIONS, SECONDS_BETWEEN_CALLS
from src.data.team_names import api_to_csv_name

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "web" / "public"
LOGO_DIR = PUBLIC / "logos"
MANIFEST = ROOT / "data" / "logos.json"
REFRESH_DAYS = 30
TIMEOUT = 30
NBA_LOGO = "https://cdn.nba.com/logos/nba/{id}/global/L/logo.svg"

load_dotenv(ROOT / ".env")


def _download(url: str, dest_stem: Path) -> str | None:
    """Save an image; returns its web path (/logos/...) or None."""
    try:
        r = requests.get(url, timeout=15)
    except requests.RequestException:
        return None
    ctype = r.headers.get("content-type", "")
    if not r.ok or not ("image" in ctype or url.endswith((".png", ".svg"))):
        return None
    ext = ".svg" if ("svg" in ctype or url.endswith(".svg")) else ".png"
    dest = dest_stem.with_suffix(ext)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(r.content)
    return "/" + dest.relative_to(PUBLIC).as_posix()


def _football(manifest: dict) -> None:
    key = os.getenv("FOOTBALL_DATA_ORG_KEY", "").strip()
    if not key:
        print("logos: FOOTBALL_DATA_ORG_KEY missing, skipping football crests")
        return
    for i, (league, code) in enumerate(COMPETITIONS.items()):
        if i:
            time.sleep(SECONDS_BETWEEN_CALLS)
        try:
            r = requests.get(f"https://api.football-data.org/v4/competitions/{code}/teams",
                             headers={"X-Auth-Token": key}, timeout=TIMEOUT)
        except requests.RequestException as err:
            print(f"logos: {code} network error ({err})")
            continue
        if not r.ok:
            print(f"logos: {code} HTTP {r.status_code}")
            continue
        data = r.json()
        emblem = (data.get("competition") or {}).get("emblem")
        if emblem and (path := _download(emblem, LOGO_DIR / "leagues" / league)):
            manifest["leagues"][league] = path
        for t in data.get("teams", []):
            if not (t.get("crest") and t.get("shortName")):
                continue
            path = _download(t["crest"], LOGO_DIR / "football" / str(t["id"]))
            if path:
                manifest["football"][api_to_csv_name(t["shortName"])] = path
        print(f"logos: {code} {len(data.get('teams', []))} teams")


def _nba(manifest: dict) -> None:
    from src.data.nba import load_all
    games = load_all()
    teams = {}
    for side in ("home", "away"):
        teams.update(dict(zip(games[f"{side}_team"], games[f"{side}_id"])))
    for name, tid in teams.items():
        if isinstance(name, str) and (path := _download(NBA_LOGO.format(id=int(tid)), LOGO_DIR / "nba" / str(int(tid)))):
            manifest["nba"][name] = path
    print(f"logos: NBA {len(manifest['nba'])} teams")


def ensure_logos(refresh: bool = False) -> dict:
    """Logo paths {football: {team: path}, nba: {team: path}, leagues: {league: path}}."""
    old = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else None
    fresh = old and time.time() - old.get("fetched", 0) < REFRESH_DAYS * 86400
    files_ok = old and all((PUBLIC / p.lstrip("/")).exists()
                           for group in ("football", "nba", "leagues") for p in old.get(group, {}).values())
    if old and fresh and files_ok and not refresh:
        return old
    manifest = {"fetched": time.time(), "football": {}, "nba": {}, "leagues": {}}
    _football(manifest)
    _nba(manifest)
    if old:  # keep anything this run could not fetch
        for group in ("football", "nba", "leagues"):
            manifest[group] = {**old.get(group, {}), **manifest[group]}
    MANIFEST.parent.mkdir(exist_ok=True)
    MANIFEST.write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    m = ensure_logos(ap.parse_args().refresh)
    print({k: len(v) for k, v in m.items() if isinstance(v, dict)})
