"""Latest sports headlines for the website, from publishers' public RSS feeds.

Only the headline, a short summary, the publisher's thumbnail, the source, the time
and the link are kept: the site sends readers to the publisher for the full story.
Thumbnails are shown from the publisher's own image server (never copied), and only
from the hosts in IMAGE_HOSTS. Stories about betting
are dropped (the site is non-gambling). Each headline is tagged with the teams it
mentions, so match pages can show news for the two teams playing.

Called from export_web_feed.py. Try it alone with:
    python -m scripts.fetch_news
"""

from __future__ import annotations

import hashlib
import html
import re
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

import requests

TIMEOUT = 15
MAX_AGE_DAYS = 4
PER_SPORT = 24
SUMMARY_CHARS = 200

FEEDS = [
    ("football", "BBC Sport", "https://feeds.bbci.co.uk/sport/football/rss.xml"),
    ("football", "The Guardian", "https://www.theguardian.com/football/rss"),
    ("basketball", "BBC Sport", "https://feeds.bbci.co.uk/sport/basketball/rss.xml"),
    ("basketball", "The Guardian", "https://www.theguardian.com/sport/nba/rss"),
    ("basketball", "CBS Sports", "https://www.cbssports.com/rss/headlines/nba/"),
    ("tennis", "BBC Sport", "https://feeds.bbci.co.uk/sport/tennis/rss.xml"),
    ("tennis", "The Guardian", "https://www.theguardian.com/sport/tennis/rss"),
    ("golf", "BBC Sport", "https://feeds.bbci.co.uk/sport/golf/rss.xml"),
    ("golf", "The Guardian", "https://www.theguardian.com/sport/golf/rss"),
]

MEDIA = "{http://search.yahoo.com/mrss/}"
IMAGE_HOSTS = ("https://ichef.bbci.co.uk/", "https://i.guim.co.uk/", "https://sportshub.cbsistatic.com/")

# Betting content never reaches the site.
GAMBLING = re.compile(
    r"\b(bet|bets|betting|bettor|odds|wager\w*|gambl\w*|bookmaker\w*|bookies?|sportsbook\w*|parlay\w*|"
    r"accumulator\w*|acca|spread|over/under|best picks?|expert picks?|picks|tipster\w*|fantasy|dfs)\b",
    re.IGNORECASE,
)

# Puzzles and quizzes are not news.
NOT_NEWS = re.compile(r"\b(?:quiz\w*|who am i|crossword|wordle)\b", re.IGNORECASE)

# Extra names headlines use for football clubs, by the feed's team key. Names that
# are also ordinary words or other clubs ("Inter", "Nice", "Athletic") are matched
# only in a longer form.
FOOTBALL_ALIASES: dict[str, list[str]] = {
    "Man United": ["Manchester United", "Man Utd", "Man United"],
    "Man City": ["Manchester City", "Man City"],
    "Tottenham": ["Tottenham", "Spurs"],
    "Wolves": ["Wolves", "Wolverhampton"],
    "Nott'm Forest": ["Nottingham Forest", "Nott'm Forest", "Forest"],
    "Newcastle": ["Newcastle United", "Newcastle"],
    "West Ham": ["West Ham"],
    "Brighton": ["Brighton"],
    "Leeds": ["Leeds United", "Leeds"],
    "Ipswich": ["Ipswich"],
    "Hull": ["Hull City"],
    "Coventry": ["Coventry"],
    "Paris SG": ["Paris Saint-Germain", "PSG"],
    "Bayern Munich": ["Bayern Munich", "Bayern"],
    "Dortmund": ["Borussia Dortmund", "Dortmund"],
    "Leverkusen": ["Bayer Leverkusen", "Leverkusen"],
    "RB Leipzig": ["RB Leipzig", "Leipzig"],
    "Ein Frankfurt": ["Eintracht Frankfurt"],
    "M'gladbach": ["Borussia Monchengladbach", "Gladbach"],
    "Inter": ["Inter Milan", "Internazionale"],
    "Milan": ["AC Milan", "(?<!Inter )Milan"],
    "Juventus": ["Juventus", "Juve"],
    "Napoli": ["Napoli"],
    "Roma": ["Roma"],
    "Lazio": ["Lazio"],
    "Ath Madrid": ["Atletico Madrid", "Atletico", "Atleti"],
    "Ath Bilbao": ["Athletic Bilbao", "Athletic Club"],
    "Barcelona": ["Barcelona", "Barca"],
    "Real Madrid": ["Real Madrid"],
    "Betis": ["Real Betis"],
    "Sociedad": ["Real Sociedad"],
    "Vallecano": ["Rayo Vallecano"],
    "Celta": ["Celta Vigo"],
    "Lyon": ["Lyon"],
    "Marseille": ["Marseille"],
    "Monaco": ["Monaco"],
    "Nice": ["OGC Nice"],
    "Lens": ["Lens"],
    "Rennes": ["Rennes"],
    "PSV Eindhoven": ["PSV"],
    "Ajax": ["Ajax"],
    "Feyenoord": ["Feyenoord"],
    "AZ Alkmaar": ["AZ Alkmaar"],
}
NBA_ALIASES: dict[str, list[str]] = {
    "Philadelphia 76ers": ["Sixers"], "Cleveland Cavaliers": ["Cavs"], "Dallas Mavericks": ["Mavs"],
    "Portland Trail Blazers": ["Blazers"], "Minnesota Timberwolves": ["Wolves"], "Los Angeles Clippers": ["LA Clippers"],
    "Los Angeles Lakers": ["LA Lakers"], "Oklahoma City Thunder": ["OKC"],
}
# Names in the fixture list that are too vague to search for on their own.
FOOTBALL_SKIP = {"Athletic", "Inter", "Milan", "Nice", "AZ", "NEC", "Sparta", "Deportivo", "Celta", "Atleti",
                 "Nottingham", "Bremen", "Frankfurt", "Sittard", "Go Ahead", "Paris FC", "Hull", "Hull City", "Forest"}


def _plain(text: str) -> str:
    """Accents removed, so 'Atlético' matches 'Atletico'."""
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()


def _clean(text: str | None) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    return re.sub(r"\s+", " ", text).strip()


def _shorten(text: str, n: int = SUMMARY_CHARS) -> str:
    if len(text) <= n:
        return text
    cut = text[:n].rsplit(" ", 1)[0].rstrip(",;:.-")
    return cut + "…"


def _summary(raw: str | None) -> str:
    """First real paragraphs of the description, without link lists ('Live scores | Tables')."""
    blocks = [_clean(b) for b in re.split(r"</?(?:p|li|ul|ol|div)[^>]*>|<br\s*/?>", raw or "", flags=re.IGNORECASE)]
    good = [b for b in blocks if len(b) > 20 and "|" not in b and not re.match(r"^[^\w\"'‘“]", b)]
    text = ""
    for b in good:
        joiner = " " if not text or text[-1] in ".!?:…\"”’" else ". "
        text = f"{text}{joiner}{b}".strip()
        if len(text) >= SUMMARY_CHARS * 0.6:
            break
    return _shorten(text)


def _image(item: ET.Element) -> str | None:
    """The largest thumbnail the feed offers, from a known publisher image host."""
    cands = []
    for el in [*item.findall(MEDIA + "content"), *item.findall(MEDIA + "thumbnail"), *item.findall("enclosure")]:
        url, kind = el.get("url", ""), el.get("type", "image/")
        if url.startswith(IMAGE_HOSTS) and kind.startswith("image/"):
            cands.append((int(el.get("width") or 0), url))
    if not cands:
        return None
    url = max(cands)[1]
    # BBC serves the same picture at set widths: ask for a sharper one than the feed's 240px.
    return url.replace("/ace/standard/240/", "/ace/standard/800/", 1)


def _when(item: ET.Element) -> datetime | None:
    raw = (item.findtext("pubDate") or item.findtext("{http://purl.org/dc/elements/1.1/}date") or "").strip()
    if not raw:
        return None
    try:
        d = parsedate_to_datetime(raw)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None
    return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def _matchers(names: dict[str, list[str]]) -> list[tuple[str, re.Pattern]]:
    out = []
    for key, aliases in names.items():
        parts = sorted({_plain(a) for a in aliases if a}, key=len, reverse=True)
        if parts:
            body = "|".join(p if p.startswith("(?") else re.escape(p) for p in parts)
            out.append((key, re.compile(rf"(?<![\w'])(?:{body})(?![\w'])")))
    return out


def team_matchers(football: list[tuple[str, str]], nba: list[str]) -> dict[str, list[tuple[str, re.Pattern]]]:
    """football: (display name, key) pairs from the fixture list; nba: full team names."""
    fb: dict[str, list[str]] = {}
    for display, key in football:
        names = fb.setdefault(key, [])
        names += [n for n in (display, key) if n not in FOOTBALL_SKIP]
        names += FOOTBALL_ALIASES.get(key, [])
    # Nicknames are unique in the NBA ("Knicks", "Trail Blazers"); cities are not.
    nb = {name: [name, "Trail Blazers" if name.endswith("Trail Blazers") else name.rsplit(" ", 1)[-1], *NBA_ALIASES.get(name, [])]
          for name in nba}
    return {"football": _matchers(fb), "basketball": _matchers(nb)}


def _feed(sport: str, source: str, url: str) -> list[dict]:
    try:
        r = requests.get(url, timeout=TIMEOUT)
        r.raise_for_status()
        root = ET.fromstring(r.content)
    except (requests.RequestException, ET.ParseError) as err:
        print(f"news: {source} {sport} skipped ({type(err).__name__})")
        return []
    out = []
    for item in root.iter("item"):
        title, link = _clean(item.findtext("title")), (item.findtext("link") or "").strip()
        when = _when(item)
        if not (title and link.startswith("https://") and when):
            continue
        out.append({"sport": sport, "source": source, "title": title, "url": link,
                    "summary": _summary(item.findtext("description")), "image": _image(item), "published": when})
    return out


def fetch_news(matchers: dict[str, list[tuple[str, re.Pattern]]] | None = None) -> list[dict]:
    """Newest headlines per sport, betting stories removed, tagged with team keys."""
    matchers = matchers or {}
    cutoff = datetime.now(timezone.utc) - timedelta(days=MAX_AGE_DAYS)
    seen: set[str] = set()
    by_sport: dict[str, list[dict]] = {}
    items = [i for sport, source, url in FEEDS for i in _feed(sport, source, url)]
    for i in sorted(items, key=lambda x: x["published"], reverse=True):
        text = f"{i['title']} {i['summary']}"
        norm = re.sub(r"\W+", " ", i["title"].lower()).strip()
        if i["published"] < cutoff or norm in seen or GAMBLING.search(text) or NOT_NEWS.search(i["title"]):
            continue
        seen.add(norm)
        plain = _plain(text)
        teams = [key for key, rx in matchers.get(i["sport"], []) if rx.search(plain)]
        # Teams the headline itself names: the story is about them, not just mentioning them.
        title_plain = _plain(i["title"])
        headline = [key for key in teams if any(k == key and rx.search(title_plain) for k, rx in matchers.get(i["sport"], []))]
        bucket = by_sport.setdefault(i["sport"], [])
        if len(bucket) < PER_SPORT:
            bucket.append({
                "id": hashlib.sha1(i["url"].encode()).hexdigest()[:12],
                **{k: i[k] for k in ("sport", "source", "title", "summary", "url", "image")},
                "published": i["published"].strftime("%Y-%m-%dT%H:%M:%SZ"),
                "teams": teams[:4],
                "headlineTeams": headline[:4],
            })
    news = [n for group in by_sport.values() for n in group]
    return sorted(news, key=lambda n: n["published"], reverse=True)


if __name__ == "__main__":
    import sys
    sys.stdout.reconfigure(encoding="utf-8")
    nba_names = ["Atlanta Hawks", "New York Knicks", "Los Angeles Lakers", "Portland Trail Blazers", "Golden State Warriors"]
    found = fetch_news(team_matchers([("Man United", "Man United"), ("Arsenal", "Arsenal"), ("Liverpool", "Liverpool")], nba_names))
    for n in found[:25]:
        print(n["published"][5:16], n["sport"][:6].ljust(6), n["source"].ljust(12), n["teams"], "|", n["title"][:90])
    print(len(found), "headlines")
