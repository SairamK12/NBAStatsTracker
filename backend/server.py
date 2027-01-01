"""
NBA Stats Tracker — Python backend powered by ESPN's public JSON endpoints.

stats.nba.com does not answer requests from cloud hosts such as Vercel, so all
data comes from ESPN instead. Player, team and game ids are ESPN ids.

Run:  python backend/server.py
Port: 5062
"""

import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import requests as req
from flask import Flask, jsonify, request
from flask_cors import CORS
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

import predictions

SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings"
WEB = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba"
CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba"

REGULAR, PLAYOFFS = 2, 3

# ESPN team id -> the standard NBA abbreviation the frontend themes use.
TEAM_ABBR = {
    "1": "ATL", "2": "BOS", "3": "NOP", "4": "CHI", "5": "CLE", "6": "DAL",
    "7": "DEN", "8": "DET", "9": "GSW", "10": "HOU", "11": "IND", "12": "LAC",
    "13": "LAL", "14": "MIA", "15": "MIL", "16": "MIN", "17": "BKN", "18": "NYK",
    "19": "ORL", "20": "PHI", "21": "PHX", "22": "POR", "23": "SAC", "24": "SAS",
    "25": "OKC", "26": "UTA", "27": "WAS", "28": "TOR", "29": "MEM", "30": "CHA",
}

app = Flask(__name__)
CORS(app)


class NotFound(Exception):
    pass


@app.errorhandler(NotFound)
def handle_not_found(e):
    return jsonify({"error": str(e)}), 404


@app.errorhandler(req.RequestException)
def handle_upstream_error(e):
    print(f"[WARN] ESPN request failed: {e}")
    return jsonify({"error": "Could not reach the stats provider. Please try again."}), 502


# ── Helpers ───────────────────────────────────────────────────────────────────

_cache = {}


def cached(key, ttl, build):
    """Return build()'s result, remembered in memory for ttl seconds."""
    entry = _cache.get(key)
    if entry and time.time() - entry[0] < ttl:
        return entry[1]
    data = build()
    _cache[key] = (time.time(), data)
    return data


def reply(data, ttl):
    """JSON response that Vercel's CDN may also reuse for ttl seconds."""
    resp = jsonify(data)
    resp.headers["Cache-Control"] = (
        f"public, max-age=0, s-maxage={ttl}, stale-while-revalidate={ttl}"
    )
    return resp


# Reuse connections, and quietly retry when ESPN drops one.
_http = req.Session()
_http.mount("https://", HTTPAdapter(
    pool_maxsize=20, max_retries=Retry(total=2, connect=2, read=1, backoff_factor=0.3)))


def fetch(url, **params):
    resp = _http.get(url, params=params, timeout=(4, 10))
    if resp.status_code == 404:
        raise NotFound("Not found")
    resp.raise_for_status()
    return resp.json()


def parallel(fn, items):
    items = list(items)
    if not items:
        return []
    with ThreadPoolExecutor(max_workers=10) as pool:
        return list(pool.map(fn, items))


def now_et():
    # A fixed UTC-5 is enough to put every NBA tip-off on its US calendar date.
    return datetime.now(timezone.utc) - timedelta(hours=5)


def et_date(iso):
    """ESPN UTC timestamp -> US calendar date, YYYY-MM-DD."""
    utc = datetime.strptime(iso[:16], "%Y-%m-%dT%H:%M")
    return (utc - timedelta(hours=5)).strftime("%Y-%m-%d")


def current_season():
    """ESPN names a season by the year it ends in; new ones start in October."""
    now = now_et()
    return now.year + 1 if now.month >= 10 else now.year


def season_label(year):
    return f"{year - 1}-{year % 100:02d}"


def num(val):
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def whole(val):
    n = num(val)
    return None if n is None else int(n)


def fraction(val):
    """ESPN percentages are 0-100; the frontend expects 0-1."""
    n = num(val)
    return None if n is None else round(n / 100, 4)


def made_attempted(val):
    made, _, attempted = str(val or "").partition("-")
    return whole(made), whole(attempted)


# ── Players (all 30 current rosters) ─────────────────────────────────────────

def load_roster(team_id):
    def build():
        data = fetch(f"{SITE}/teams/{team_id}/roster")
        team = data["team"]
        return {
            "team": {
                "id":           int(team_id),
                "abbreviation": TEAM_ABBR[str(team_id)],
                "city":         team.get("location", ""),
                "nickname":     team.get("name", ""),
                "full_name":    team.get("displayName", ""),
            },
            "coach": next(
                (f"{c.get('firstName', '')} {c.get('lastName', '')}".strip()
                 for c in data.get("coach") or []), None),
            "players": [
                {
                    "id":       int(a["id"]),
                    "name":     a.get("displayName", ""),
                    "num":      a.get("jersey", ""),
                    "position": a.get("position", {}).get("abbreviation", ""),
                    "height":   a.get("displayHeight", ""),
                    "weight":   a.get("displayWeight", ""),
                    "age":      a.get("age"),
                    "exp":      str(a.get("experience", {}).get("years", "")),
                }
                for a in data.get("athletes", [])
            ],
        }
    return cached(f"roster:{team_id}", 3600, build)


@app.get("/api/players")
def get_all_players():
    players = [
        {
            "id":                p["id"],
            "full_name":         p["name"],
            "is_active":         True,
            "team_abbreviation": r["team"]["abbreviation"],
            "team_city":         r["team"]["city"],
            "team_name":         r["team"]["nickname"],
            "jersey":            p["num"],
            "position":          p["position"],
        }
        for r in parallel(load_roster, TEAM_ABBR)
        for p in r["players"]
    ]
    return reply(players, 3600)


@app.get("/api/team/<int:team_id>/roster")
def get_team_roster(team_id):
    if str(team_id) not in TEAM_ABBR:
        raise NotFound("Team not found")
    return reply(load_roster(team_id), 3600)


# ── Player profile ────────────────────────────────────────────────────────────

@app.get("/api/player/<int:player_id>")
def get_player(player_id):
    def build():
        a = fetch(f"{WEB}/athletes/{player_id}")["athlete"]
        team = a.get("team") or {}
        abbr = TEAM_ABBR.get(str(team.get("id")), "")

        dob = re.fullmatch(r"(\d+)/(\d+)/(\d{4})", a.get("displayDOB") or "")
        birthdate = (
            f"{dob[3]}-{int(dob[2]):02d}-{int(dob[1]):02d}T00:00:00" if dob else None
        )
        draft = re.match(r"(\d{4}): Rd (\d+), Pk (\d+)", a.get("displayDraft") or "")
        exp_text = a.get("displayExperience") or ""
        nth_season = re.match(r"\d+", exp_text)
        if nth_season:
            experience = int(nth_season[0]) - 1
        else:
            experience = 0 if exp_text == "Rookie" else None

        stats = {
            s["name"]: s.get("value")
            for s in (a.get("statsSummary") or {}).get("statistics", [])
        }
        return {
            "info": {
                "display_first_last": a.get("displayName", ""),
                "first_name":         a.get("firstName", ""),
                "last_name":          a.get("lastName", ""),
                "team_abbreviation":  abbr,
                "team_city":          team.get("location", "") if abbr else "",
                "team_name":          team.get("name", "") if abbr else "",
                "rosterstatus":       "Active" if a.get("active") else "Inactive",
                "jersey":             a.get("jersey"),
                "position":           (a.get("position") or {}).get("displayName", ""),
                "height":             a.get("displayHeight"),
                "weight":             (a.get("displayWeight") or "").replace(" lbs", ""),
                "birthdate":          birthdate,
                "birthplace":         a.get("displayBirthPlace"),
                "school":             (a.get("college") or {}).get("name"),
                "season_exp":         experience,
                "draft_year":         draft[1] if draft else None,
                "draft_round":        draft[2] if draft else None,
                "draft_number":       draft[3] if draft else None,
            },
            "headline": {
                "pts": stats.get("avgPoints"),
                "reb": stats.get("avgRebounds"),
                "ast": stats.get("avgAssists"),
            },
        }
    return reply(cached(f"player:{player_id}", 1800, build), 1800)


# ── Career stats ──────────────────────────────────────────────────────────────

def load_career(player_id):
    def build():
        data = fetch(f"{WEB}/athletes/{player_id}/stats")
        averages = next(
            (c for c in data.get("categories", []) if c["name"] == "averages"), None
        )
        if not averages:
            return {"seasons": [], "careerTotals": {}}

        def line(values):
            s = dict(zip(averages["names"], values))
            return {
                "GP":      whole(s.get("gamesPlayed")),
                "MIN":     num(s.get("avgMinutes")),
                "PTS":     num(s.get("avgPoints")),
                "REB":     num(s.get("avgRebounds")),
                "AST":     num(s.get("avgAssists")),
                "STL":     num(s.get("avgSteals")),
                "BLK":     num(s.get("avgBlocks")),
                "FG_PCT":  fraction(s.get("fieldGoalPct")),
                "FG3_PCT": fraction(s.get("threePointFieldGoalPct")),
                "FT_PCT":  fraction(s.get("freeThrowPct")),
            }

        seasons = []
        for row in averages.get("statistics", []):
            # A traded player's combined season row has no team id.
            team_id = row.get("teamId")
            slug = row.get("teamSlug") or ""
            abbr = TEAM_ABBR.get(str(team_id)) or slug[:3].upper() if team_id else "TOT"
            seasons.append({
                "SEASON_ID": season_label(row["season"]["year"]),
                "SEASON_YEAR": row["season"]["year"],
                "TEAM_ABBREVIATION": abbr,
                **line(row["stats"]),
            })
        totals = averages.get("totals")
        return {"seasons": seasons, "careerTotals": line(totals) if totals else {}}
    return cached(f"career:{player_id}", 1800, build)


@app.get("/api/player/<int:player_id>/career")
def get_career(player_id):
    return reply(load_career(player_id), 1800)


def load_season_stats(player_id, year):
    """Every regular-season stat ESPN has for one player-season, by name."""
    def build():
        try:
            data = fetch(
                f"{CORE}/seasons/{year}/types/{REGULAR}/athletes/{player_id}/statistics"
            )
        except NotFound:
            return {}
        return {
            s["name"]: s.get("value")
            for c in data["splits"]["categories"] for s in c["stats"]
        }
    ttl = 1800 if year >= current_season() else 24 * 3600
    return cached(f"season:{player_id}:{year}", ttl, build)


@app.get("/api/player/<int:player_id>/advanced")
def get_advanced(player_id):
    years = sorted({s["SEASON_YEAR"] for s in load_career(player_id)["seasons"]})

    def row(year):
        s = load_season_stats(player_id, year)
        games, plus_minus = s.get("gamesPlayed"), s.get("plusMinus")
        return {
            "GROUP_VALUE": season_label(year),
            "PER":         s.get("PER"),
            # ESPN gives the season total; older seasons have none.
            "PLUS_MINUS":  plus_minus / games if games and plus_minus is not None else None,
        }
    return reply(parallel(row, years), 1800)


@app.get("/api/player/<int:player_id>/shooting")
def get_shooting(player_id):
    """Two-point and three-point shooting for the latest season with shots."""
    def split(s, kind):
        made = int(s.get(f"{kind}PointFieldGoalsMade") or 0)
        tried = int(s.get(f"{kind}PointFieldGoalsAttempted") or 0)
        return {"fgm": made, "fga": tried, "pct": round(made / tried, 3) if tried else None}

    years = sorted({s["SEASON_YEAR"] for s in load_career(player_id)["seasons"]})
    for year in reversed(years[-3:]):
        s = load_season_stats(player_id, year)
        two, three = split(s, "two"), split(s, "three")
        if two["fga"] or three["fga"]:
            return reply({"season": season_label(year), "two": two, "three": three}, 1800)
    raise NotFound("No shooting data for this player")


# ── Game log ──────────────────────────────────────────────────────────────────

@app.get("/api/player/<int:player_id>/gamelog")
def get_gamelog(player_id):
    match = re.match(r"(\d{4})-\d{2}$", request.args.get("season", ""))
    year = int(match[1]) + 1 if match else current_season()

    def build():
        data = fetch(f"{WEB}/athletes/{player_id}/gamelog", season=year)
        names, events = data.get("names", []), data.get("events", {})
        games = []
        for season_type in data.get("seasonTypes", []):
            if "Regular Season" not in season_type.get("displayName", ""):
                continue
            for category in season_type["categories"]:
                for played in category.get("events", []):
                    ev = events.get(played["eventId"])
                    if not ev:
                        continue
                    s = dict(zip(names, played["stats"]))
                    own = TEAM_ABBR.get(str(ev["team"]["id"]), ev["team"].get("abbreviation", ""))
                    opp = TEAM_ABBR.get(str(ev["opponent"]["id"]), ev["opponent"].get("abbreviation", ""))
                    games.append({
                        "GAME_ID":  played["eventId"],
                        "_when":    ev["gameDate"],
                        "GAME_DATE": datetime.strptime(
                            et_date(ev["gameDate"]), "%Y-%m-%d").strftime("%b %d, %Y"),
                        "MATCHUP":  f"{own} {'@' if ev['atVs'] == '@' else 'vs.'} {opp}",
                        "WL":       ev.get("gameResult"),
                        "MIN":      whole(s.get("minutes")),
                        "PTS":      whole(s.get("points")),
                        "REB":      whole(s.get("totalRebounds")),
                        "AST":      whole(s.get("assists")),
                        "STL":      whole(s.get("steals")),
                        "BLK":      whole(s.get("blocks")),
                    })
        games.sort(key=lambda g: g.pop("_when"), reverse=True)
        return games
    return reply(cached(f"gamelog:{player_id}:{year}", 300, build), 300)


# ── Awards ────────────────────────────────────────────────────────────────────

AWARD_NAMES = {"MVP": "Most Valuable Player"}


@app.get("/api/player/<int:player_id>/awards")
def get_awards(player_id):
    def build():
        data = fetch(f"{WEB}/athletes/{player_id}/bio")
        return {
            AWARD_NAMES.get(a["name"], a["name"]): a.get("seasons", [])
            for a in data.get("awards", [])
        }
    return reply({"otherAwards": cached(f"awards:{player_id}", 6 * 3600, build)}, 6 * 3600)


# ── Stats leaders ─────────────────────────────────────────────────────────────

LEADER_CATS = {
    "PTS":  ("Points",     "offensive", "avgPoints"),
    "REB":  ("Rebounds",   "general",   "avgRebounds"),
    "AST":  ("Assists",    "offensive", "avgAssists"),
    "STL":  ("Steals",     "defensive", "avgSteals"),
    "BLK":  ("Blocks",     "defensive", "avgBlocks"),
    "FG3M": ("3-Pointers", "offensive", "avgThreePointFieldGoalsMade"),
}


@app.get("/api/leaders")
def get_leaders():
    def one(item):
        key, (label, group, stat) = item
        data = fetch(
            f"{WEB}/statistics/byathlete", season=current_season(), seasontype=REGULAR,
            limit=10, qualified="true", sort=f"{group}.{stat}:desc",
        )
        names = {c["name"]: c["names"] for c in data.get("categories", [])}
        players = []
        for row in data.get("athletes", []):
            values = {
                n: v for c in row["categories"]
                for n, v in zip(names[c["name"]], c.get("values", []))
            }
            a = row["athlete"]
            players.append({
                "PLAYER_ID": int(a["id"]),
                "PLAYER":    a["displayName"],
                "TEAM":      TEAM_ABBR.get(str(a.get("teamId")), a.get("teamShortName", "")),
                "GP":        whole(values.get("gamesPlayed")),
                key:         values.get(stat),
            })
        return key, {"label": label, "players": players}

    return reply(cached("leaders", 1800, lambda: dict(parallel(one, LEADER_CATS.items()))), 1800)


# ── Standings ─────────────────────────────────────────────────────────────────

def load_standings(year):
    def build():
        teams = []
        for conf in fetch(STANDINGS, level=3, season=year).get("children", []):
            for div in conf.get("children", []):
                for entry in div["standings"]["entries"]:
                    t = entry["team"]
                    s = {x["name"]: x for x in entry["stats"]}

                    def val(name):
                        return s.get(name, {}).get("value") or 0

                    teams.append({
                        "id":           int(t["id"]),
                        "city":         t.get("location", ""),
                        "name":         t.get("name", ""),
                        "abbreviation": TEAM_ABBR.get(str(t["id"]), t.get("abbreviation", "")),
                        "conference":   conf["abbreviation"],
                        "division":     div["name"],
                        "wins":         int(val("wins")),
                        "losses":       int(val("losses")),
                        "win_pct":      round(val("winPercent"), 3),
                        "ppg":          round(val("avgPointsFor"), 1),
                        "opp_ppg":      round(val("avgPointsAgainst"), 1),
                        "diff_ppg":     round(val("differential"), 1),
                        "l10":          s.get("Last Ten Games", {}).get("displayValue", ""),
                        "streak":       s.get("streak", {}).get("displayValue", ""),
                        "playoff_seed": int(val("playoffSeed")),
                    })
        return teams
    return cached(f"standings:{year}", 300, build)


@app.get("/api/standings")
def get_standings():
    return reply(load_standings(current_season()), 300)


# ── Schedule ──────────────────────────────────────────────────────────────────

def parse_event(event, season_type):
    """One finished ESPN event -> a game row, or None if it isn't one."""
    comp = event["competitions"][0]
    if not comp["status"]["type"].get("completed"):
        return None
    sides = {c["homeAway"]: c for c in comp["competitors"]}
    home, away = sides["home"], sides["away"]
    # Skips All-Star exhibitions, whose teams aren't NBA teams.
    if home["team"]["id"] not in TEAM_ABBR or away["team"]["id"] not in TEAM_ABBR:
        return None

    def score(side):
        raw = side.get("score")
        return whole(raw.get("value") if isinstance(raw, dict) else raw)

    if score(home) is None or score(away) is None:
        return None
    return {
        "game_id":     event["id"],
        "date":        et_date(event["date"]),
        "season_type": "Playoffs" if season_type == PLAYOFFS else "Regular Season",
        "home_abbr":   TEAM_ABBR[home["team"]["id"]],
        "away_abbr":   TEAM_ABBR[away["team"]["id"]],
        "home_score":  score(home),
        "away_score":  score(away),
    }


def newest_first(games):
    return sorted(games, key=lambda g: (g["date"], g["game_id"]), reverse=True)


def load_month(year, month, season_type):
    """Finished games of one season type in a calendar month."""
    def build():
        data = fetch(f"{SITE}/scoreboard", dates=f"{year}{month:02d}", limit=1000)
        games = {REGULAR: [], PLAYOFFS: []}
        for event in data.get("events", []):
            kind = event["season"]["type"]
            game = parse_event(event, kind) if kind in games else None
            if game:
                games[kind].append(game)
        return games
    now = now_et()
    months_old = (now.year - year) * 12 + now.month - month
    ttl = 300 if months_old <= 1 else 24 * 3600
    return cached(f"month:{year}{month:02d}", ttl, build)[season_type]


def load_recent_regular(count=100):
    """The latest regular-season games, walking back a month at a time."""
    now, season = now_et(), current_season()
    year, month = now.year, now.month
    games = []
    while len(games) < count and (year, month) >= (season - 1, 10):
        games += load_month(year, month, REGULAR)
        year, month = (year, month - 1) if month > 1 else (year - 1, 12)
    return newest_first(games)[:count]


def load_playoffs():
    """(season year, games) for the latest season whose playoffs have begun."""
    season, now = current_season(), now_et()
    if now >= datetime(season, 4, 1, tzinfo=timezone.utc):
        candidates = [season, season - 1]
    else:
        candidates = [season - 1]
    for year in candidates:
        months = parallel(lambda m: load_month(year, m, PLAYOFFS), (4, 5, 6))
        games = newest_first(g for month in months for g in month)
        if games:
            return year, games
    return season, []


@app.get("/api/schedule")
def get_schedule():
    with ThreadPoolExecutor(max_workers=2) as pool:
        regular = pool.submit(load_recent_regular)
        playoffs = pool.submit(load_playoffs)
        year, playoff_games = playoffs.result()
        return reply({
            "regular":         regular.result(),
            "playoffs":        playoff_games,
            "playoffs_season": season_label(year),
        }, 300)


@app.get("/api/team/<int:team_id>/games")
def get_team_games(team_id):
    if str(team_id) not in TEAM_ABBR:
        raise NotFound("Team not found")

    def one(kind):
        data = fetch(f"{SITE}/teams/{team_id}/schedule", season=current_season(), seasontype=kind)
        return [g for g in (parse_event(e, kind) for e in data.get("events", [])) if g]

    def build():
        return newest_first(g for games in parallel(one, (REGULAR, PLAYOFFS)) for g in games)
    return reply(cached(f"teamgames:{team_id}", 300, build), 300)


def parse_fixture(event):
    """A game still to be played (or in progress) -> a row for the schedule, or None."""
    comp = event["competitions"][0]
    sides = {c["homeAway"]: c["team"]["id"] for c in comp["competitors"]}
    state = comp["status"]["type"]["state"]
    if state == "post" or any(sides.get(s) not in TEAM_ABBR for s in ("home", "away")):
        return None
    return {
        "game_id":   event["id"],
        "date":      et_date(event["date"]),
        "time":      event["date"] if event.get("timeValid", True) else None,
        "live":      state == "in",
        "home_abbr": TEAM_ABBR[sides["home"]],
        "away_abbr": TEAM_ABBR[sides["away"]],
    }


@app.get("/api/team/<int:team_id>/schedule")
def get_team_schedule(team_id):
    """A team's whole season: results, newest first, and what's still to come."""
    if str(team_id) not in TEAM_ABBR:
        raise NotFound("Team not found")

    def one(kind):
        data = fetch(f"{SITE}/teams/{team_id}/schedule", season=current_season(), seasontype=kind)
        return [(e, kind) for e in data.get("events", [])]

    def build():
        events = [pair for season in parallel(one, (REGULAR, PLAYOFFS)) for pair in season]
        ahead = [g for g in (parse_fixture(e) for e, _ in events) if g]
        return {"results": newest_first(g for g in (parse_event(e, k) for e, k in events) if g),
                "upcoming": sorted(ahead, key=lambda g: (g["date"], g["game_id"]))}
    return reply(cached(f"teamschedule:{team_id}", 300, build), 300)


# ── Playoffs bracket ──────────────────────────────────────────────────────────
# Groups playoff games into series, then buckets series into rounds. East/West
# rounds 1-3 are intra-conference and are bucketed by start date; the series
# whose teams sit in different conferences is the NBA Finals.

ROUND_SIZES = [("First Round", 4), ("Conference Semifinals", 2), ("Conference Finals", 1)]


@app.get("/api/playoffs/bracket")
def get_playoffs_bracket():
    year, games = load_playoffs()
    teams = {t["abbreviation"]: t for t in load_standings(year)}

    grouped = {}
    for g in games:
        grouped.setdefault(tuple(sorted((g["home_abbr"], g["away_abbr"]))), []).append(g)

    by_conf = {"East": [], "West": [], "Finals": []}
    for (a, b), played in grouped.items():
        wins = {a: 0, b: 0}
        for g in played:
            wins[g["home_abbr"] if g["home_score"] > g["away_score"] else g["away_abbr"]] += 1
        leader = max(wins, key=wins.get)
        final = wins[leader] >= 4

        def side(abbr):
            return {
                "abbreviation": abbr,
                "seed":         teams[abbr]["playoff_seed"],
                "wins":         wins[abbr],
            }

        conf_a, conf_b = teams[a]["conference"], teams[b]["conference"]
        by_conf[conf_a if conf_a == conf_b else "Finals"].append({
            "teamA":     side(a),
            "teamB":     side(b),
            "winner":    leader if final else None,
            "isFinal":   final,
            "startDate": min(g["date"] for g in played),
        })
    for series in by_conf.values():
        series.sort(key=lambda s: s["startDate"])

    rounds, start = [], 0
    for name, size in ROUND_SIZES:
        rounds.append({
            "name": name,
            "east": by_conf["East"][start:start + size],
            "west": by_conf["West"][start:start + size],
        })
        start += size
    rounds.append({"name": "NBA Finals", "finals": by_conf["Finals"]})
    return reply({"season": season_label(year), "rounds": rounds}, 300)


# ── Box score ─────────────────────────────────────────────────────────────────

BOX_KEYS = {
    "points": "PTS", "rebounds": "REB", "assists": "AST", "turnovers": "TO",
    "steals": "STL", "blocks": "BLK", "offensiveRebounds": "OREB",
    "defensiveRebounds": "DREB", "fouls": "PF", "plusMinus": "PLUS_MINUS",
    "minutes": "MIN",
}
BOX_SPLITS = {
    "fieldGoalsMade-fieldGoalsAttempted": "FG",
    "threePointFieldGoalsMade-threePointFieldGoalsAttempted": "FG3",
    "freeThrowsMade-freeThrowsAttempted": "FT",
}


def load_boxscore(game_id):
    def build():
        data = fetch(f"{SITE}/summary", event=game_id)
        blocks = data.get("boxscore", {}).get("players") or []
        if not blocks:
            raise NotFound("Box score not available for this game yet")

        sides = {
            c["id"]: c["homeAway"]
            for c in data["header"]["competitions"][0]["competitors"]
        }
        teams = []
        for block in blocks:
            table = block["statistics"][0]

            def line(values):
                out = {}
                for key, value in zip(table["keys"], values):
                    if key in BOX_SPLITS:
                        name = BOX_SPLITS[key]
                        out[f"{name}M"], out[f"{name}A"] = made_attempted(value)
                    elif key in BOX_KEYS:
                        out[BOX_KEYS[key]] = whole(value)
                return out

            t = block["team"]
            teams.append({
                "team_id": int(t["id"]),
                "abbr":    TEAM_ABBR.get(t["id"], t.get("abbreviation", "")),
                "city":    t.get("location", ""),
                "name":    t.get("name", ""),
                "side":    sides.get(t["id"]),
                "totals":  line(table["totals"]),
                "players": [
                    {
                        "PLAYER_ID":      int(p["athlete"]["id"]),
                        "PLAYER_NAME":    p["athlete"]["displayName"],
                        "START_POSITION": p["athlete"].get("position", {}).get("abbreviation", "")
                                          if p.get("starter") else "",
                        **line(p["stats"]),
                    }
                    for p in table["athletes"] if p.get("stats")
                ],
            })
        teams.sort(key=lambda t: t["side"] == "home")
        return {"game_id": str(game_id), "teams": teams}
    return cached(f"boxscore:{game_id}", 600, build)


@app.get("/api/game/<int:game_id>/boxscore")
def get_boxscore(game_id):
    return reply(load_boxscore(game_id), 600)


# ── Home page ─────────────────────────────────────────────────────────────────

FEATURED = 4


def game_leaders(game):
    """The game's best player in each home page category; [] without a box score."""
    try:
        teams = load_boxscore(int(game["game_id"]))["teams"]
    except (NotFound, req.RequestException, KeyError, IndexError):
        return []
    players = [{**p, "team": t["abbr"]} for t in teams for p in t["players"]]
    leaders = []
    for stat in ("PTS", "REB", "AST", "STL"):
        # Ties go to whoever scored more.
        best = max(players, key=lambda p: (p.get(stat) or 0, p.get("PTS") or 0), default=None)
        if best and best.get(stat):
            leaders.append({"stat": stat, "value": best[stat], "id": best["PLAYER_ID"],
                            "name": best["PLAYER_NAME"], "team": best["team"]})
    return leaders


def pick_featured(games, teams):
    """The closest recent game, then the ones with the best teams."""
    recent = []
    for date in sorted({g["date"] for g in games}, reverse=True):
        recent += [g for g in games if g["date"] == date]
        if len(recent) >= FEATURED:
            break
    if not recent:
        return []

    def best_record(g):
        return max(teams.get(g[side], {}).get("win_pct", 0) for side in ("home_abbr", "away_abbr"))

    closest = min(recent, key=lambda g: (abs(g["home_score"] - g["away_score"]), -best_record(g)))
    rest = sorted((g for g in recent if g is not closest), key=best_record, reverse=True)
    return [closest, *rest[:FEATURED - 1]]


def load_next_games():
    """Games in progress or still to come on the next day that has any."""
    now = now_et()
    today = f"{now:%Y-%m-%d}"

    def month(year, number):
        games = []
        for event in fetch(f"{SITE}/scoreboard", dates=f"{year}{number:02d}", limit=1000).get("events", []):
            comp = event["competitions"][0]
            sides = {c["homeAway"]: c["team"]["id"] for c in comp["competitors"]}
            state, date = comp["status"]["type"]["state"], et_date(event["date"])
            if any(t not in TEAM_ABBR for t in sides.values()):
                continue
            if state == "in" or (state == "pre" and date >= today):
                games.append({"game_id": event["id"], "date": date, "time": event["date"], "live": state == "in",
                              "home": TEAM_ABBR[sides["home"]], "away": TEAM_ABBR[sides["away"]]})
        return games

    # ESPN takes a day or a month here, but not a range of days.
    games = month(now.year, now.month) or month(now.year + now.month // 12, now.month % 12 + 1)
    first = min((g["date"] for g in games), default=None)
    return sorted((g for g in games if g["date"] == first), key=lambda g: (g["time"], g["game_id"]))


@app.get("/api/home")
def get_home():
    def build():
        with ThreadPoolExecutor(max_workers=4) as pool:
            standings = pool.submit(load_standings, current_season())
            regular = pool.submit(load_recent_regular, 40)
            playoffs = pool.submit(load_playoffs)
            ahead = pool.submit(load_next_games)
            teams = {t["abbreviation"]: t for t in standings.result()}
            games = regular.result() + playoffs.result()[1]
            try:
                upcoming = ahead.result()
            except req.RequestException as e:
                app.logger.warning("No upcoming games: %s", e)
                upcoming = []

        def side(game, where):
            abbr = game[f"{where}_abbr"]
            t = teams.get(abbr, {})
            return {"abbr": abbr, "name": t.get("name", abbr), "score": game[f"{where}_score"],
                    "record": f"{t['wins']}-{t['losses']}" if t else ""}

        featured = pick_featured(games, teams)
        return {
            "featured": [{**g, "home": side(g, "home"), "away": side(g, "away"), "leaders": leaders}
                         for g, leaders in zip(featured, parallel(game_leaders, featured))],
            "today": now_et().strftime("%Y-%m-%d"),
            "upcoming": upcoming,
        }
    return reply(cached("home", 120, build), 120)


# ── Team player averages ──────────────────────────────────────────────────────

@app.get("/api/team/<int:team_id>/stats")
def get_team_stats(team_id):
    if str(team_id) not in TEAM_ABBR:
        raise NotFound("Team not found")

    def build():
        data = fetch(
            f"{SITE}/teams/{team_id}/athletes/statistics",
            season=current_season(), seasontype=REGULAR,
        )
        players = []
        for row in (data.get("results") or [{}])[0].get("leaders", []):
            s = {x["name"]: x.get("value") for c in row["statistics"] for x in c["stats"]}
            players.append({
                "PLAYER_ID":   int(row["athlete"]["id"]),
                "PLAYER_NAME": row["athlete"]["displayName"],
                "GP":          whole(s.get("gamesPlayed")),
                "MIN":         s.get("avgMinutes"),
                "PTS":         s.get("avgPoints"),
                "REB":         s.get("avgRebounds"),
                "AST":         s.get("avgAssists"),
                "STL":         s.get("avgSteals"),
                "BLK":         s.get("avgBlocks"),
                "TOV":         s.get("avgTurnovers"),
                "FG_PCT":      fraction(s.get("fieldGoalPct")),
                "FG3_PCT":     fraction(s.get("threePointFieldGoalPct")),
                "FT_PCT":      fraction(s.get("freeThrowPct")),
            })
        return sorted(players, key=lambda p: p["PTS"] or 0, reverse=True)
    return reply(cached(f"teamstats:{team_id}", 1800, build), 1800)


# ── Predictions ───────────────────────────────────────────────────────────────

predictions.register(app, sys.modules[__name__])


# ── Health check ──────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "season": season_label(current_season())})


if __name__ == "__main__":
    print("NBA Stats API backend starting on http://localhost:5062")
    app.run(port=5062, debug=False)
