"""Download NBA history for the award and game models into scripts/.cache/.

NBA.com does not answer cloud hosts, so run this on your own computer:

    python -m pip install -r scripts/requirements.txt
    python scripts/fetch_history.py
    python scripts/train_models.py

Finished downloads are skipped, so it is safe to stop and rerun.
"""

import gzip
import html
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import requests

CACHE = Path(__file__).parent / ".cache"
FIRST = 1947  # seasons are named by the year they end in
_today = datetime.now()
LAST = _today.year if _today.month >= 7 else _today.year - 1  # last finished season
FIRST_BENCH = 1998  # NBA.com never answers for the 1996-97 bench split
SNAPSHOTS = (0.25, 0.5, 0.75, 1.0)
WORKERS = 3

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
AWARD_PAGES = {
    "mvp":  "mvp-award",
    "dpoy": "defensive-player-of-the-year",
    "roy":  "rookie-of-the-year",
    "smoy": "sixth-man-of-the-year",
    "coy":  "coach-of-the-year",
    "fmvp": "finals-mvp",
}
ESPN = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons"
ESPN_AWARDS = {"33": "mvp", "39": "dpoy", "35": "roy", "40": "smoy", "36": "mip", "43": "fmvp"}

BOX = ["MIN", "FGM", "FGA", "FG3M", "FTM", "FTA", "OREB", "DREB", "REB",
       "AST", "STL", "BLK", "TOV", "PF", "PTS"]
PLAYER_COLS = ["PLAYER_ID", "PLAYER_NAME", "TEAM_ID", "TEAM_ABBREVIATION", "GAME_ID",
               "GAME_DATE", "WL", *BOX]
TEAM_COLS = ["TEAM_ID", "TEAM_ABBREVIATION", "TEAM_NAME", "GAME_ID", "GAME_DATE",
             "MATCHUP", "WL", *BOX]


def label(year):
    return f"{year - 1}-{year % 100:02d}"


def path(name):
    return CACHE / f"{name}.json.gz"


def load(name):
    with gzip.open(path(name), "rt", encoding="utf8") as f:
        return json.load(f)


def save(name, data):
    CACHE.mkdir(exist_ok=True)
    tmp = CACHE / f"{name}.tmp"
    with gzip.open(tmp, "wt", encoding="utf8") as f:
        json.dump(data, f)
    tmp.replace(path(name))


def retry(fn, tries=3):
    for attempt in range(tries):
        try:
            return fn()
        except Exception:
            if attempt == tries - 1:
                raise
            time.sleep(2 * 2 ** attempt)


def table(endpoint, cols=None):
    """An nba_api result as {cols, rows}, keeping only the wanted columns."""
    data = endpoint.get_dict()["resultSets"][0]
    cols = cols or data["headers"]
    idx = [data["headers"].index(c) for c in cols]
    return {"cols": cols, "rows": [[r[i] for i in idx] for r in data["rowSet"]]}


def game_log(year, who, kind):
    from nba_api.stats.endpoints import leaguegamelog
    return table(leaguegamelog.LeagueGameLog(
        season=label(year), player_or_team_abbreviation=who, season_type_all_star=kind,
        timeout=20), PLAYER_COLS if who == "P" else TEAM_COLS)


def snapshot_dates(team_log):
    """Dates by which 25%, 50%, 75% and 100% of a season's games were played."""
    at = team_log["cols"].index("GAME_DATE")
    dates = sorted(r[at] for r in team_log["rows"])
    return [dates[min(len(dates) - 1, int(len(dates) * f) - 1)] for f in SNAPSHOTS]


def bench_games(year, date):
    """Games each player came off the bench up to a date."""
    from nba_api.stats.endpoints import leaguedashplayerstats
    y, m, d = date.split("-")
    return table(leaguedashplayerstats.LeagueDashPlayerStats(
        season=label(year), starter_bench_nullable="Bench",
        date_to_nullable=f"{m}/{d}/{y}", timeout=20), ["PLAYER_ID", "GP"])


def nba_winners(slug):
    r = requests.get(f"https://www.nba.com/news/history-{slug}-winners",
                     headers={"User-Agent": UA}, timeout=25)
    r.raise_for_status()
    out = []
    for p in re.findall(r"(?s)<p>(.*?)</p>", r.content.decode("utf8")):
        text = html.unescape(re.sub(r"<[^>]+>", "", p)).replace("\xa0", " ")
        for line in text.split("\n"):
            m = re.match(r"\s*(\d{4})-(\d\d)\s*[—–:-]+\s*(.+?),\s*([^(]+?)\s*(?:\(|$)", line)
            if m:
                out.append({"year": int(m[1]) + 1, "name": m[3].strip(), "team": m[4].strip()})
    if not out:
        raise RuntimeError(f"No winners found on the {slug} page")
    return out


def espn_winners(year):
    def get(url):
        r = requests.get(url.replace("http:", "https:"), timeout=20)
        r.raise_for_status()
        return r.json()
    out = []
    for item in get(f"{ESPN}/{year}/awards?limit=50")["items"]:
        key = ESPN_AWARDS.get(re.search(r"/awards/(\d+)", item["$ref"])[1])
        if key:
            for w in get(item["$ref"]).get("winners", []):
                ref = (w.get("athlete") or {}).get("$ref")
                if ref:
                    a = get(ref)
                    out.append({"award": key, "year": year, "name": a["displayName"],
                                "espn_id": int(a["id"])})
    return out


def run(jobs, workers):
    todo = [(n, f) for n, f in jobs if not path(n).exists()]
    print(f"{len(todo)} to download, {len(jobs) - len(todo)} already cached", flush=True)
    failed, start = [], time.time()

    def one(job):
        name, fn = job
        try:
            save(name, retry(fn))
        except Exception as e:
            failed.append(name)
            print(f"FAILED {name}: {e!r}"[:200], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        for i, _ in enumerate(pool.map(one, todo), 1):
            if i % 25 == 0:
                print(f"  {i}/{len(todo)} in {time.time() - start:.0f}s", flush=True)
    return failed


def main():
    years = range(FIRST, LAST + 1)
    R, P = "Regular Season", "Playoffs"
    jobs = [(f"team_{y}", lambda y=y: game_log(y, "T", R)) for y in years]
    jobs += [(f"player_{y}", lambda y=y: game_log(y, "P", R)) for y in years]
    jobs += [(f"playoff_{y}", lambda y=y: game_log(y, "P", P)) for y in years]
    jobs += [(f"winners_{k}", lambda s=s: nba_winners(s)) for k, s in AWARD_PAGES.items()]
    jobs += [(f"espn_{y}", lambda y=y: espn_winners(y)) for y in range(1953, LAST + 1)]
    failed = run(jobs, WORKERS)

    bench = []
    for y in range(FIRST_BENCH, LAST + 1):
        if path(f"team_{y}").exists():
            for i, d in enumerate(snapshot_dates(load(f"team_{y}"))):
                bench.append((f"bench_{y}_{i}", lambda y=y, d=d: bench_games(y, d)))
    failed += run(bench, WORKERS)
    print("Done." if not failed else f"{len(failed)} failed; rerun to retry: {failed}")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main()
