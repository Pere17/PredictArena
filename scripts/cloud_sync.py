"""Copy the update job's working files to and from a private Supabase Storage bucket.

The twice-daily update (fixtures, NBA games, predictions, website feed) runs on GitHub
Actions, which starts from a clean checkout every time. The files the job builds on and
produces are kept between runs in the private bucket `predictarena-data`:

  data/predictarena.db         fixtures + predictions frozen at kick-off (never public)
  data/nba/api_*.csv, box_*.csv  NBA seasons downloaded so far (kept if the NBA site blocks us)
  data/logos.json              which crests are downloaded, and when
  web/data/feed.json           what the website shows (holds every prediction: never public)
  web/public/logos/**          team crests and league emblems

The website on Vercel reads feed.json and the crests from the same bucket, server-side.

    python -m scripts.cloud_sync pull     # before the update
    python -m scripts.cloud_sync push     # after it

Needs SUPABASE_URL and SUPABASE_SERVICE_KEY (from .env locally, GitHub secrets in the
cloud). The service key never leaves the server; nothing in the bucket is public.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
BUCKET = "predictarena-data"
FILES = ["data/predictarena.db", "data/logos.json", "web/data/feed.json"]
GLOBS = ["data/nba/api_*.csv", "data/nba/box_*.csv"]
LOGO_DIR = "web/public/logos"
TIMEOUT = 60


def _config() -> tuple[str, dict]:
    load_dotenv(ROOT / ".env")
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
    if not url or not key:
        sys.exit("SUPABASE_URL and SUPABASE_SERVICE_KEY are needed.")
    return f"{url}/storage/v1", {"apikey": key, "Authorization": f"Bearer {key}"}


def _list(base: str, h: dict, prefix: str) -> list[str]:
    """Every object path under prefix (folders walked recursively)."""
    out, offset = [], 0
    while True:
        r = requests.post(f"{base}/object/list/{BUCKET}", headers=h, timeout=TIMEOUT,
                          json={"prefix": prefix, "limit": 1000, "offset": offset})
        r.raise_for_status()
        items = r.json()
        for it in items:
            path = f"{prefix}/{it['name']}" if prefix else it["name"]
            out.extend([path] if it.get("id") else _list(base, h, path))  # no id = folder
        if len(items) < 1000:
            return out
        offset += 1000


def _upload(base: str, h: dict, rel: str) -> None:
    data = (ROOT / rel).read_bytes()
    r = requests.post(f"{base}/object/{BUCKET}/{rel}", data=data, timeout=TIMEOUT,
                      headers=h | {"x-upsert": "true", "Content-Type": "application/octet-stream"})
    r.raise_for_status()


def _download(base: str, h: dict, rel: str) -> bool:
    r = requests.get(f"{base}/object/{BUCKET}/{rel}", headers=h, timeout=TIMEOUT)
    if r.status_code in (400, 404):
        return False
    r.raise_for_status()
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(r.content)
    return True


def _local_files() -> list[str]:
    rels = [f for f in FILES if (ROOT / f).exists()]
    for pattern in GLOBS:
        rels += [p.relative_to(ROOT).as_posix() for p in sorted(ROOT.glob(pattern))]
    return rels


def push() -> None:
    base, h = _config()
    files = _local_files()
    for rel in files:
        _upload(base, h, rel)
    remote_logos = set(_list(base, h, LOGO_DIR))
    new_logos = [p.relative_to(ROOT).as_posix() for p in sorted((ROOT / LOGO_DIR).rglob("*")) if p.is_file()]
    new_logos = [rel for rel in new_logos if rel not in remote_logos]  # crests rarely change
    for rel in new_logos:
        _upload(base, h, rel)
    print(f"pushed {len(files)} files and {len(new_logos)} new logos")


def pull() -> None:
    base, h = _config()
    remote = _list(base, h, "data") + _list(base, h, "web/data")
    if "data/predictarena.db" not in remote:
        # Never let a run start from an empty database: its push would wipe the stored predictions.
        sys.exit("data/predictarena.db is not in the bucket; refusing to continue.")
    got = sum(_download(base, h, rel) for rel in remote)
    logos = [rel for rel in _list(base, h, LOGO_DIR) if not (ROOT / rel).exists()]
    for rel in logos:
        _download(base, h, rel)
    print(f"pulled {got} files and {len(logos)} logos")


if __name__ == "__main__":
    {"push": push, "pull": pull}.get(sys.argv[1] if len(sys.argv) > 1 else "", lambda: sys.exit(__doc__))()
