"""
NBA Stats Tracker — Python backend powered by nba_api.
Wraps nba_api's stats endpoints and static data into a REST API
so the React frontend can fetch reliable NBA data without CORS
or rate-limit issues.

Run:  python backend/server.py
Port: 5001
"""

import time, json
import requests as req
from flask import Flask, jsonify, request, Response
from flask_cors import CORS

from nba_api.stats.static import players as static_players, teams as static_teams
from nba_api.stats.endpoints import (
    commonallplayers,
    commonplayerinfo,
    commonteamroster,
    playercareerstats,
    playergamelog,
    playerawards,
    playerdashboardbyyearoveryear,
    leagueleaders,
    leaguestandingsv3,
    leaguegamefinder,
    leaguedashplayerstats,
    boxscoretraditionalv3,
    shotchartdetail,
)

CURRENT_SEASON = '2025-26'

app = Flask(__name__)
CORS(app)

# ── Simple in-memory cache ────────────────────────────────────────────────────

_cache = {}
CACHE_TTL = {
    "players":   24 * 3600,
    "player":     1 * 3600,
    "career":     1 * 3600,
    "gamelog":    5 * 60,
    "awards":     6 * 3600,
    "advanced":   1 * 3600,  # per-season advanced/+/- splits — 1 hour
    "leaders":   30 * 60,    # stats leaders — 30 min
    "standings":  5 * 60,    # standings — 5 min
    "schedule":  30 * 60,    # schedule — 30 min
    "shotchart":  6 * 3600,  # shot chart zones — 6 hours
    "boxscore":  10 * 60,    # game box scores — 10 min (final games never change but keep fresh for live ones)
    "teamgames": 10 * 60,    # per-team game list — 10 min
    "teamstats":  1 * 3600,  # per-team player season averages — 1 hour
}

def _get(key, ttl_type):
    entry = _cache.get(key)
    if entry:
        if time.time() - entry["ts"] < CACHE_TTL[ttl_type]:
            return entry["data"]
    return None

def _set(key, data, ttl_type):
    _cache[key] = {"data": data, "ts": time.time()}
    return data


# ── Players — full current-season NBA roster from nba.com ────────────────────
# Uses commonallplayers (nba_api → nba.com) as the sole source so every
# player shown is active in the current season with accurate team data.
# Falls back to nba_api static list if the API is unavailable.

@app.get("/api/players")
def get_all_players():
    cached = _get("players", "players")
    if cached:
        return jsonify(cached)

    try:
        cap = commonallplayers.CommonAllPlayers(
            is_only_current_season=1, timeout=25
        )
        df = cap.common_all_players.get_data_frame()

        result = []
        for _, row in df.iterrows():
            result.append({
                "id":               int(row["PERSON_ID"]),
                "full_name":        row["DISPLAY_FIRST_LAST"],
                "is_active":        bool(row["ROSTERSTATUS"]),
                "team_abbreviation": row["TEAM_ABBREVIATION"] or "",
                "team_city":        row["TEAM_CITY"]         or "",
                "team_name":        row["TEAM_NAME"]         or "",
            })

        print(f"[INFO] Loaded {len(result)} current-season players from nba.com")
        return jsonify(_set("players", result, "players"))

    except Exception as e:
        print(f"[WARN] commonallplayers failed ({e}), falling back to static data")
        # Fallback: static list with no team info
        result = [
            {
                "id":               p["id"],
                "full_name":        p["full_name"],
                "is_active":        p["is_active"],
                "team_abbreviation": "",
                "team_city":        "",
                "team_name":        "",
            }
            for p in static_players.get_players()
            if p["is_active"]
        ]
        return jsonify(_set("players", result, "players"))


@app.get("/api/teams")
def get_all_teams():
    return jsonify(static_teams.get_teams())


# ── Player profile (commonplayerinfo) ────────────────────────────────────────

@app.get("/api/player/<int:player_id>")
def get_player(player_id):
    cache_key = f"player:{player_id}"
    cached = _get(cache_key, "player")
    if cached:
        return jsonify(cached)

    try:
        cpi = commonplayerinfo.CommonPlayerInfo(player_id=player_id, timeout=20)
        info_df  = cpi.common_player_info.get_data_frame()
        head_df  = cpi.player_headline_stats.get_data_frame()

        info_row = info_df.iloc[0].to_dict() if not info_df.empty else {}
        head_row = head_df.iloc[0].to_dict() if not head_df.empty else {}

        result = {"info": info_row, "headline": head_row}
        return jsonify(_set(cache_key, result, "player"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Career stats (playercareerstats) ─────────────────────────────────────────

@app.get("/api/player/<int:player_id>/career")
def get_career(player_id):
    cache_key = f"career:{player_id}"
    cached = _get(cache_key, "career")
    if cached:
        return jsonify(cached)

    try:
        cs = playercareerstats.PlayerCareerStats(
            player_id=player_id, per_mode36="PerGame", timeout=20
        )
        seasons = cs.season_totals_regular_season.get_data_frame().to_dict("records")
        totals  = cs.career_totals_regular_season.get_data_frame()
        highs   = cs.career_highs.get_data_frame()
        career_row = totals.iloc[0].to_dict() if not totals.empty else {}
        highs_row  = highs.iloc[0].to_dict()  if not highs.empty  else {}

        result = {
            "seasons":      seasons,
            "careerTotals": career_row,
            "careerHighs":  highs_row,
        }
        return jsonify(_set(cache_key, result, "career"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Per-season advanced splits (playerdashboardbyyearoveryear) ───────────────
# stats.nba.com has no PER (it's a basketball-reference-only metric); this
# endpoint is the source for per-season +/- instead.

@app.get("/api/player/<int:player_id>/advanced")
def get_advanced(player_id):
    cache_key = f"advanced:{player_id}"
    cached = _get(cache_key, "advanced")
    if cached:
        return jsonify(cached)

    try:
        dash = playerdashboardbyyearoveryear.PlayerDashboardByYearOverYear(
            player_id=player_id, per_mode_detailed="PerGame", timeout=20
        )
        by_year = dash.by_year_player_dashboard.get_data_frame().to_dict("records")
        return jsonify(_set(cache_key, by_year, "advanced"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Game log (playergamelog) ──────────────────────────────────────────────────

@app.get("/api/player/<int:player_id>/gamelog")
def get_gamelog(player_id):
    season = request.args.get("season", "2025-26")
    cache_key = f"gamelog:{player_id}:{season}"
    cached = _get(cache_key, "gamelog")
    if cached:
        return jsonify(cached)

    try:
        gl = playergamelog.PlayerGameLog(
            player_id=player_id, season=season,
            season_type_all_star="Regular Season", timeout=20
        )
        games = gl.player_game_log.get_data_frame().to_dict("records")
        return jsonify(_set(cache_key, games, "gamelog"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Awards (playerawards) ─────────────────────────────────────────────────────

@app.get("/api/player/<int:player_id>/awards")
def get_awards(player_id):
    cache_key = f"awards:{player_id}"
    cached = _get(cache_key, "awards")
    if cached:
        return jsonify(cached)

    try:
        pa = playerawards.PlayerAwards(player_id=player_id, timeout=20)
        awards = pa.player_awards.get_data_frame().to_dict("records")

        all_star_years = sorted([
            a["SEASON"] for a in awards if a.get("DESCRIPTION") == "All-Star"
        ])
        other = {}
        for a in awards:
            desc = a.get("DESCRIPTION", "")
            if desc and desc != "All-Star":
                other.setdefault(desc, []).append(a.get("SEASON", ""))

        result = {"allStarYears": all_star_years, "otherAwards": other, "raw": awards}
        return jsonify(_set(cache_key, result, "awards"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Player headshot proxy ─────────────────────────────────────────────────────
# Proxies NBA CDN photos through the local server so they load reliably
# in all browser contexts (avoids Akamai bot-detection in headless envs).

_photo_cache = {}  # {player_id: bytes}

PHOTO_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Referer": "https://www.nba.com/",
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
}

@app.get("/api/photo/<int:player_id>")
def get_photo(player_id):
    if player_id in _photo_cache:
        return Response(_photo_cache[player_id], mimetype="image/png",
                        headers={"Cache-Control": "public, max-age=86400"})
    try:
        url = f"https://cdn.nba.com/headshots/nba/latest/260x190/{player_id}.png"
        resp = req.get(url, headers=PHOTO_HEADERS, timeout=8)
        if resp.status_code == 200 and resp.content:
            _photo_cache[player_id] = resp.content
            return Response(resp.content, mimetype="image/png",
                            headers={"Cache-Control": "public, max-age=86400"})
    except Exception:
        pass
    return Response(status=404)


# ── Stats leaders ────────────────────────────────────────────────────────────

LEADER_CATS = {
    'PTS':  'Points',
    'REB':  'Rebounds',
    'AST':  'Assists',
    'STL':  'Steals',
    'BLK':  'Blocks',
    'FG3M': '3-Pointers',
}

@app.get("/api/leaders")
def get_leaders():
    cached = _get("leaders", "leaders")
    if cached:
        return jsonify(cached)

    result = {}
    for stat, label in LEADER_CATS.items():
        try:
            ll = leagueleaders.LeagueLeaders(
                league_id='00',
                per_mode48='PerGame',
                stat_category_abbreviation=stat,
                season=CURRENT_SEASON,
                season_type_all_star='Regular Season',
                timeout=20,
            )
            df = ll.league_leaders.get_data_frame().head(10)
            result[stat] = {
                "label":   label,
                "players": df.to_dict('records'),
            }
            time.sleep(0.4)  # respect rate limits between calls
        except Exception as e:
            print(f"[WARN] leaders/{stat} failed: {e}")
            result[stat] = {"label": label, "players": []}

    return jsonify(_set("leaders", result, "leaders"))


# ── Standings → teams by conference / division ────────────────────────────────

def _fetch_standings():
    """Live standings, by team. Raises on failure."""
    cached = _get("standings", "standings")
    if cached:
        return cached

    st = leaguestandingsv3.LeagueStandingsV3(
        league_id='00',
        season=CURRENT_SEASON,
        season_type='Regular Season',
        timeout=20,
    )
    df = st.standings.get_data_frame()
    # Build abbreviation lookup from static data (standings has no abbr column)
    abbr_map = {t["id"]: t["abbreviation"] for t in static_teams.get_teams()}
    teams = []
    for _, r in df.iterrows():
        tid = int(r["TeamID"])
        teams.append({
            "id":           tid,
            "city":         r["TeamCity"],
            "name":         r["TeamName"],
            "abbreviation": abbr_map.get(tid, ""),
            "conference":   r["Conference"],
            "division":     r["Division"],
            "wins":         int(r["WINS"]),
            "losses":       int(r["LOSSES"]),
            "win_pct":      round(float(r["WinPCT"]), 3),
            "ppg":          round(float(r.get("PointsPG", 0)), 1),
            "opp_ppg":      round(float(r.get("OppPointsPG", 0)), 1),
            "diff_ppg":     round(float(r.get("DiffPointsPG", 0)), 1),
            "l10":          r.get("L10", ""),
            "streak":       r.get("strCurrentStreak", ""),
            "playoff_seed": int(r["PlayoffSeeding"]) if r.get("PlayoffSeeding") and str(r["PlayoffSeeding"]) not in ("nan","None","") else 0,
        })
    return _set("standings", teams, "standings")


@app.get("/api/standings")
def get_standings():
    try:
        return jsonify(_fetch_standings())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Schedule: regular season (recent) + full playoffs ────────────────────────

def _parse_games(df, season_type):
    """Collapse team-per-row into one row per game.

    If season_type is None, it's derived per-row from SEASON_ID (prefix
    "4" = Playoffs, else Regular Season) — needed when a query mixes both.
    """
    games = {}
    for _, r in df.iterrows():
        gid = r["GAME_ID"]
        if gid not in games:
            st = season_type
            if st is None:
                st = "Playoffs" if str(r.get("SEASON_ID", "")).startswith("4") else "Regular Season"
            games[gid] = {
                "game_id":     gid,
                "date":        r["GAME_DATE"],
                "season_type": st,
                "home_abbr":   "",
                "away_abbr":   "",
                "home_score":  None,
                "away_score":  None,
            }
        matchup = r.get("MATCHUP", "")
        pts = int(r["PTS"]) if r["PTS"] is not None and str(r["PTS"]) != "nan" else None
        if "vs." in matchup:                       # home
            games[gid]["home_abbr"]  = r["TEAM_ABBREVIATION"]
            games[gid]["home_score"] = pts
        elif "@" in matchup:                       # away
            games[gid]["away_abbr"]  = r["TEAM_ABBREVIATION"]
            games[gid]["away_score"] = pts
    return list(games.values())


@app.get("/api/schedule")
def get_schedule():
    cached = _get("schedule", "schedule")
    if cached:
        return jsonify(cached)

    result = {"regular": [], "playoffs": []}

    # Regular season: recent 100 games (last team-rows = last 50 games)
    try:
        gf = leaguegamefinder.LeagueGameFinder(
            league_id_nullable='00',
            season_nullable=CURRENT_SEASON,
            season_type_nullable='Regular Season',
            timeout=25,
        )
        df = gf.get_data_frames()[0].head(200)  # 200 team-rows ≈ 100 games
        result["regular"] = sorted(
            _parse_games(df, "Regular Season"),
            key=lambda g: g["date"], reverse=True
        )
        time.sleep(0.5)
    except Exception as e:
        print(f"[WARN] schedule/regular failed: {e}")

    # Full playoffs
    try:
        gf2 = leaguegamefinder.LeagueGameFinder(
            league_id_nullable='00',
            season_nullable=CURRENT_SEASON,
            season_type_nullable='Playoffs',
            timeout=25,
        )
        df2 = gf2.get_data_frames()[0]
        result["playoffs"] = sorted(
            _parse_games(df2, "Playoffs"),
            key=lambda g: g["date"], reverse=True
        )
    except Exception as e:
        print(f"[WARN] schedule/playoffs failed: {e}")

    return jsonify(_set("schedule", result, "schedule"))


# ── Playoffs bracket ──────────────────────────────────────────────────────────
# Groups playoff games into best-of-7 series, then buckets series into rounds.
# East/West rounds 1–3 are intra-conference, so they're bucketed independently
# by start date (conferences don't finish their rounds in lockstep); the one
# series whose two teams sit in different conferences is the NBA Finals.

ROUND_NAMES = ["First Round", "Conference Semifinals", "Conference Finals"]

@app.get("/api/playoffs/bracket")
def get_playoffs_bracket():
    cached = _get("bracket", "schedule")
    if cached:
        return jsonify(cached)

    try:
        seed_map = {t["abbreviation"]: t for t in _fetch_standings()}
    except Exception:
        seed_map = {}

    try:
        gf = leaguegamefinder.LeagueGameFinder(
            league_id_nullable='00',
            season_nullable=CURRENT_SEASON,
            season_type_nullable='Playoffs',
            timeout=25,
        )
        df = gf.get_data_frames()[0]
    except Exception as e:
        return jsonify({"error": str(e)}), 500

    games = _parse_games(df, "Playoffs")

    series_by_pair = {}
    for g in games:
        if not g["home_abbr"] or not g["away_abbr"]:
            continue
        pair = tuple(sorted([g["home_abbr"], g["away_abbr"]]))
        s = series_by_pair.setdefault(pair, {"teams": pair, "games": [], "start_date": g["date"]})
        s["games"].append(g)
        if g["date"] < s["start_date"]:
            s["start_date"] = g["date"]

    def conf_of(abbr):
        return seed_map.get(abbr, {}).get("conference", "")

    def build_series(s):
        a, b = s["teams"]
        wins = {a: 0, b: 0}
        for g in s["games"]:
            if g["home_score"] is None or g["away_score"] is None:
                continue
            winner = g["home_abbr"] if g["home_score"] > g["away_score"] else g["away_abbr"]
            if winner in wins:
                wins[winner] += 1
        leader = a if wins[a] >= wins[b] else b
        is_final = wins[leader] >= 4

        def team_info(abbr):
            t = seed_map.get(abbr, {})
            return {
                "abbreviation": abbr,
                "seed":         t.get("playoff_seed", 0),
                "wins":         wins[abbr],
            }

        return {
            "teamA":     team_info(a),
            "teamB":     team_info(b),
            "winner":    leader if is_final else None,
            "isFinal":   is_final,
            "startDate": s["start_date"],
        }

    finals_series, east_series, west_series = [], [], []
    for s in series_by_pair.values():
        a, b = s["teams"]
        ca, cb = conf_of(a), conf_of(b)
        if ca and cb and ca != cb:
            finals_series.append(s)
        elif ca == "East":
            east_series.append(s)
        elif ca == "West":
            west_series.append(s)

    east_series.sort(key=lambda s: s["start_date"])
    west_series.sort(key=lambda s: s["start_date"])

    rounds = []
    offset = 0
    for size, name in zip([4, 2, 1], ROUND_NAMES):
        rounds.append({
            "name": name,
            "east": [build_series(s) for s in east_series[offset:offset + size]],
            "west": [build_series(s) for s in west_series[offset:offset + size]],
        })
        offset += size

    finals_series.sort(key=lambda s: s["start_date"])
    rounds.append({
        "name":   "NBA Finals",
        "finals": [build_series(s) for s in finals_series],
    })

    return jsonify(_set("bracket", rounds, "schedule"))


# ── Team roster (commonteamroster) ───────────────────────────────────────────

def _roster_from_allplayers(team_id, team_info):
    """Build a basic roster from commonallplayers or static data as a fallback."""
    abbr = team_info.get("abbreviation", "")

    # Prefer the already-cached all-players response (no extra network call)
    cached_all = _get("players", "players")
    if cached_all and abbr:
        players = [
            {"id": p["id"], "name": p["full_name"],
             "num": "", "position": "", "height": "", "weight": "", "age": None, "exp": ""}
            for p in cached_all
            if p.get("team_abbreviation") == abbr
        ]
        if players:
            return players

    # Live fallback: fetch commonallplayers filtered to this team
    try:
        cap = commonallplayers.CommonAllPlayers(is_only_current_season=1, timeout=25)
        df = cap.common_all_players.get_data_frame()
        team_df = df[df["TEAM_ID"] == team_id]
        return [
            {"id": int(r["PERSON_ID"]), "name": r["DISPLAY_FIRST_LAST"],
             "num": "", "position": "", "height": "", "weight": "", "age": None, "exp": ""}
            for _, r in team_df.iterrows()
        ]
    except Exception as e2:
        print(f"[WARN] allplayers fallback also failed ({e2})")
        return []


@app.get("/api/team/<int:team_id>/roster")
def get_team_roster(team_id):
    cache_key = f"roster:{team_id}"
    cached = _get(cache_key, "player")
    if cached:
        return jsonify(cached)

    team_info = next((t for t in static_teams.get_teams() if t["id"] == team_id), {})

    # Try the full roster endpoint (jersey numbers, positions, heights)
    seasons_to_try = dict.fromkeys([CURRENT_SEASON, "2024-25", "2023-24"])  # deduplicated
    for season in seasons_to_try:
        try:
            ctr = commonteamroster.CommonTeamRoster(
                team_id=team_id, season=season, timeout=20,
            )
            df = ctr.common_team_roster.get_data_frame()
            if df.empty:
                continue
            players = [
                {
                    "id":       int(row["PLAYER_ID"]),
                    "name":     row["PLAYER"],
                    "num":      str(row.get("NUM", "") or ""),
                    "position": str(row.get("POSITION", "") or ""),
                    "height":   str(row.get("HEIGHT", "") or ""),
                    "weight":   str(row.get("WEIGHT", "") or ""),
                    "age":      row.get("AGE", ""),
                    "exp":      str(row.get("EXP", "") or ""),
                }
                for _, row in df.iterrows()
            ]
            result = {"team": team_info, "players": players}
            return jsonify(_set(cache_key, result, "player"))
        except Exception as e:
            print(f"[WARN] commonteamroster failed for team {team_id} season {season}: {e}")

    # Fallback: build roster from commonallplayers (no jersey/position/height)
    print(f"[INFO] Using allplayers fallback roster for team {team_id}")
    players = _roster_from_allplayers(team_id, team_info)
    result = {"team": team_info, "players": players}
    if players:
        _set(cache_key, result, "player")
    return jsonify(result)


# ── Box score (boxscoretraditionalv3) ────────────────────────────────────────
# Full per-game stat lines for both teams, plus team totals. Used by the
# "click a game" box score view on the schedule and team pages.
# V3 columns are camelCase; normalised to the UPPER_SNAKE shape the frontend
# already expects from the rest of this API (e.g. /career, /gamelog).

PLAYER_COL_MAP = {
    "personId": "PLAYER_ID", "position": "START_POSITION", "minutes": "MIN",
    "fieldGoalsMade": "FGM", "fieldGoalsAttempted": "FGA", "fieldGoalsPercentage": "FG_PCT",
    "threePointersMade": "FG3M", "threePointersAttempted": "FG3A", "threePointersPercentage": "FG3_PCT",
    "freeThrowsMade": "FTM", "freeThrowsAttempted": "FTA", "freeThrowsPercentage": "FT_PCT",
    "reboundsOffensive": "OREB", "reboundsDefensive": "DREB", "reboundsTotal": "REB",
    "assists": "AST", "steals": "STL", "blocks": "BLK", "turnovers": "TO",
    "foulsPersonal": "PF", "points": "PTS", "plusMinusPoints": "PLUS_MINUS",
}
TEAM_COL_MAP = {
    "fieldGoalsMade": "FGM", "fieldGoalsAttempted": "FGA", "fieldGoalsPercentage": "FG_PCT",
    "threePointersMade": "FG3M", "threePointersAttempted": "FG3A", "threePointersPercentage": "FG3_PCT",
    "freeThrowsMade": "FTM", "freeThrowsAttempted": "FTA", "freeThrowsPercentage": "FT_PCT",
    "reboundsOffensive": "OREB", "reboundsDefensive": "DREB", "reboundsTotal": "REB",
    "assists": "AST", "steals": "STL", "blocks": "BLK", "turnovers": "TO",
    "foulsPersonal": "PF", "points": "PTS",
}

def _find_game_in_schedule(game_id):
    sched = _get("schedule", "schedule")
    if not sched:
        return None, None
    for g in [*sched.get("regular", []), *sched.get("playoffs", [])]:
        if str(g["game_id"]) == str(game_id):
            return g["home_abbr"], g["away_abbr"]
    return None, None


@app.get("/api/game/<game_id>/boxscore")
def get_boxscore(game_id):
    cache_key = f"boxscore:{game_id}"
    cached = _get(cache_key, "boxscore")
    if cached:
        return jsonify(cached)

    try:
        bs = boxscoretraditionalv3.BoxScoreTraditionalV3(game_id=game_id, timeout=20)
        player_df = bs.player_stats.get_data_frame()
        team_df   = bs.team_stats.get_data_frame()

        if team_df.empty:
            return jsonify({"error": "Box score not available for this game yet"}), 404

        home_abbr, away_abbr = _find_game_in_schedule(game_id)

        def team_block(row):
            abbr = row["teamTricode"]
            players = player_df[
                (player_df["teamId"] == row["teamId"]) & (player_df["minutes"] != "")
            ]
            player_rows = []
            for _, p in players.iterrows():
                rec = {dst: p[src] for src, dst in PLAYER_COL_MAP.items() if src in p.index}
                rec["PLAYER_NAME"] = f"{p['firstName']} {p['familyName']}".strip()
                player_rows.append(rec)
            totals = {dst: row[src] for src, dst in TEAM_COL_MAP.items() if src in row.index}
            return {
                "team_id": int(row["teamId"]),
                "abbr":    abbr,
                "city":    row.get("teamCity", ""),
                "name":    row.get("teamName", ""),
                "totals":  totals,
                "players": player_rows,
            }

        teams = [team_block(r) for _, r in team_df.iterrows()]
        if home_abbr and away_abbr:
            order = {away_abbr: 0, home_abbr: 1}
            teams.sort(key=lambda t: order.get(t["abbr"], 2))

        result = {
            "game_id":   game_id,
            "home_abbr": home_abbr,
            "away_abbr": away_abbr,
            "teams":     teams,
        }
        return jsonify(_set(cache_key, result, "boxscore"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Per-team games + season player averages ──────────────────────────────────
# Powers the "Schedule" and "Stats" tabs on a team's page.

def _parse_team_games(df):
    """One row per game for a single team's perspective (leaguegamefinder
    filtered by team_id_nullable returns one row per game, not two)."""
    games = []
    for _, r in df.iterrows():
        matchup = r.get("MATCHUP", "")
        is_home = " vs. " in matchup
        opp_abbr = matchup.split(" vs. " if is_home else " @ ")[-1]
        team_abbr = r["TEAM_ABBREVIATION"]
        season_type = "Playoffs" if str(r.get("SEASON_ID", "")).startswith("4") else "Regular Season"

        own_pts = r["PTS"]
        own_pts = int(own_pts) if own_pts is not None and str(own_pts) != "nan" else None
        pm = r.get("PLUS_MINUS")
        opp_pts = int(own_pts - pm) if own_pts is not None and pm is not None and str(pm) != "nan" else None

        games.append({
            "game_id":     r["GAME_ID"],
            "date":        r["GAME_DATE"],
            "season_type": season_type,
            "home_abbr":   team_abbr if is_home else opp_abbr,
            "away_abbr":   opp_abbr if is_home else team_abbr,
            "home_score":  own_pts if is_home else opp_pts,
            "away_score":  opp_pts if is_home else own_pts,
        })
    return sorted(games, key=lambda g: g["date"], reverse=True)


@app.get("/api/team/<int:team_id>/games")
def get_team_games(team_id):
    cache_key = f"teamgames:{team_id}"
    cached = _get(cache_key, "teamgames")
    if cached:
        return jsonify(cached)

    try:
        gf = leaguegamefinder.LeagueGameFinder(
            league_id_nullable='00',
            season_nullable=CURRENT_SEASON,
            team_id_nullable=team_id,
            timeout=25,
        )
        df = gf.get_data_frames()[0]
        games = _parse_team_games(df)
        return jsonify(_set(cache_key, games, "teamgames"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.get("/api/team/<int:team_id>/stats")
def get_team_stats(team_id):
    cache_key = f"teamstats:{team_id}"
    cached = _get(cache_key, "teamstats")
    if cached:
        return jsonify(cached)

    try:
        ld = leaguedashplayerstats.LeagueDashPlayerStats(
            team_id_nullable=team_id,
            season=CURRENT_SEASON,
            season_type_all_star='Regular Season',
            per_mode_detailed='PerGame',
            timeout=25,
        )
        df = ld.league_dash_player_stats.get_data_frame()
        cols = [
            "PLAYER_ID", "PLAYER_NAME", "GP", "MIN", "PTS", "REB", "AST",
            "STL", "BLK", "TOV", "FG_PCT", "FG3_PCT", "FT_PCT", "PLUS_MINUS",
        ]
        cols = [c for c in cols if c in df.columns]
        players = df[cols].sort_values("PTS", ascending=False).to_dict("records")
        return jsonify(_set(cache_key, players, "teamstats"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Shot chart zones ─────────────────────────────────────────────────────────
# Aggregates shot attempts by zone (paint / mid-range / three) for one season.
# Falls back to the previous season if the current one has no data yet.

PAINT_ZONES    = {'Restricted Area', 'In The Paint (Non-RA)'}
MIDRANGE_ZONES = {'Mid-Range'}
THREE_ZONES    = {'Left Corner 3', 'Right Corner 3', 'Above the Break 3'}

def _zone_stats(df, zone_set):
    sub   = df[df['SHOT_ZONE_BASIC'].isin(zone_set)]
    made  = int(sub['SHOT_MADE_FLAG'].sum())
    total = len(sub)
    return {'fgm': made, 'fga': total, 'pct': round(made / total, 3) if total else None}


@app.get("/api/player/<int:player_id>/shotchart")
def get_shotchart(player_id):
    cache_key = f"shotchart:{player_id}"
    cached = _get(cache_key, "shotchart")
    if cached:
        return jsonify(cached)

    for season in dict.fromkeys([CURRENT_SEASON, "2024-25", "2023-24"]):
        try:
            sc = shotchartdetail.ShotChartDetail(
                player_id=player_id,
                team_id=0,
                season_nullable=season,
                context_measure_simple='FGA',
                season_type_all_star='Regular Season',
                timeout=25,
            )
            df = sc.get_data_frames()[0]
            if df.empty:
                continue

            result = {
                'season':   season,
                'paint':    _zone_stats(df, PAINT_ZONES),
                'midrange': _zone_stats(df, MIDRANGE_ZONES),
                'three':    _zone_stats(df, THREE_ZONES),
            }
            return jsonify(_set(cache_key, result, "shotchart"))
        except Exception as e:
            print(f"[WARN] shotchart failed for player {player_id} season {season}: {e}")

    return jsonify({'error': 'Shot chart data unavailable'}), 500


# ── Health check ──────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "players": len(static_players.get_players())})


if __name__ == "__main__":
    print("NBA Stats API backend starting on http://localhost:5062")
    print(f"  Static players loaded: {len(static_players.get_players())}")
    print(f"  Static teams loaded:   {len(static_teams.get_teams())}")
    app.run(port=5062, debug=False)
