"""Live award odds, upcoming games and title odds.

History is learned offline (scripts/train_models.py) and shipped in
backend/data/. This module only applies it to the current season from ESPN.
"""

import json
import math
import random
import re
import unicodedata
from datetime import timedelta
from pathlib import Path

import requests as req

import award_model as am

DATA = Path(__file__).parent / "data"
MODELS = json.loads((DATA / "models.json").read_text("utf8"))
HISTORY = json.loads((DATA / "award_history.json").read_text("utf8"))
GAME = MODELS["games"]

MIN_TEAM_GAMES = 10     # before this, stats are too thin to say anything
SIMS = 3000
CANDIDATES = 40         # the rest have next to no chance
HOME_PATTERN = (True, True, False, False, True, False, True)   # 2-2-1-1-1

RULE_65 = ("mvp", "dpoy", "mip", "opoy")    # awards that need 65 games

AWARD_LABELS = {
    "mvp": "Most Valuable Player", "dpoy": "Defensive Player of the Year",
    "opoy": "Offensive Player of the Year", "roy": "Rookie of the Year",
    "smoy": "Sixth Man of the Year", "mip": "Most Improved Player",
    "coy": "Coach of the Year", "fmvp": "Finals MVP",
}

# The NBA has no such award, so this is a set formula rather than a fitted model.
am.FEATURES["opoy"] = [("pts", "scoring"), ("ast", "playmaking"), ("ts", "efficiency"),
                       ("gp", "availability")]
OPOY = {"weights": {"pts": 2.4, "ast": 1.0, "ts": 0.9, "gp": 0.4},
        "sharpness": MODELS["awards"]["mvp"]["sharpness"]}


def name_key(name):
    s = unicodedata.normalize("NFD", name or "")
    s = re.sub(r"[^a-z ]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())
    return re.sub(r" (jr|sr|ii|iii|iv)$", "", s.strip()).replace(" ", "")


def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def impact(p):
    """Rough points per game above a replacement player (as in train_models.py)."""
    if None in (p["pts"], p["fga"], p["fta"], p["reb"], p["min"]):
        return 0.0
    score = (p["pts"] + 0.4 * p["fgm"] - 0.7 * p["fga"] - 0.4 * (p["fta"] - p["ftm"])
             + 0.4 * p["reb"] + p["stl"] + 0.7 * p["ast"] + 0.7 * p["blk"]
             - 0.4 * p["pf"] - p["tov"])
    return max(0.0, score - 0.25 * p["min"])


def register(app, srv):
    abbr_of = srv.TEAM_ABBR

    # ── Season data ───────────────────────────────────────────────────────────

    def load_players(year):
        """Per-game averages for everyone who has played this season."""
        def build():
            data = srv.fetch(f"{srv.WEB}/statistics/byathlete", season=year,
                             seasontype=srv.REGULAR, limit=1000)
            names = {c["name"]: c["names"] for c in data.get("categories", [])}
            fields = {
                "min": "avgMinutes", "pts": "avgPoints", "reb": "avgRebounds", "ast": "avgAssists",
                "stl": "avgSteals", "blk": "avgBlocks", "tov": "avgTurnovers", "pf": "avgFouls",
                "fgm": "avgFieldGoalsMade", "fga": "avgFieldGoalsAttempted",
                "ftm": "avgFreeThrowsMade", "fta": "avgFreeThrowsAttempted",
            }
            out = {}
            for row in data.get("athletes", []):
                v = {n: x for c in row["categories"]
                     for n, x in zip(names[c["name"]], c.get("values", []))}
                a = row["athlete"]
                if not v.get("gamesPlayed"):
                    continue
                out[int(a["id"])] = {
                    "id": int(a["id"]), "name": a["displayName"],
                    "team": abbr_of.get(str(a.get("teamId"))), "gp": int(v["gamesPlayed"]),
                    "debut": a.get("debutYear"), **{k: v.get(s) for k, s in fields.items()},
                }
            return out
        return srv.cached(f"ptable:{year}", 1800 if year >= srv.current_season() else 86400, build)

    def load_slate(year, month):
        """Every regular-season game in a month, played or not."""
        def build():
            data = srv.fetch(f"{srv.SITE}/scoreboard", dates=f"{year}{month:02d}", limit=1000)
            games = []
            for e in data.get("events", []):
                if e["season"]["type"] != srv.REGULAR:
                    continue
                comp = e["competitions"][0]
                side = {c["homeAway"]: c for c in comp["competitors"]}
                ids = side["home"]["team"]["id"], side["away"]["team"]["id"]
                state = e["status"]["type"]
                if not all(i in abbr_of for i in ids) or state["name"] in (
                        "STATUS_POSTPONED", "STATUS_CANCELED"):
                    continue
                games.append({
                    "id": e["id"], "time": e["date"], "date": srv.et_date(e["date"]),
                    "home": abbr_of[ids[0]], "away": abbr_of[ids[1]],
                    "neutral": bool(comp.get("neutralSite")), "state": state["state"],
                    "done": bool(state.get("completed")),
                    # The NBA Cup final is not part of the standings or season stats.
                    "cup_final": comp.get("type", {}).get("abbreviation") == "CC",
                    "score": [srv.whole(side[s].get("score")) for s in ("home", "away")],
                })
            return games
        return srv.cached(f"slate:{year}{month:02d}", 300, build)

    def load_schedule():
        end = srv.current_season()
        months = [(end - 1, m) for m in (10, 11, 12)] + [(end, m) for m in (1, 2, 3, 4)]
        games = [g for part in srv.parallel(lambda ym: load_slate(*ym), months) for g in part]
        return sorted(games, key=lambda g: (g["time"], g["id"]))

    def load_injuries():
        """Player id -> {status, back} for everyone on the injury report."""
        def build():
            out = {}
            for team in srv.fetch(f"{srv.SITE}/injuries").get("injuries", []):
                for i in team.get("injuries", []):
                    links = " ".join(x.get("href", "") for x in i["athlete"].get("links", []))
                    pid = re.search(r"/id/(\d+)", links)
                    if pid:
                        out[int(pid[1])] = {
                            "status": i.get("status") or "",
                            "back": (i.get("details") or {}).get("returnDate"),
                        }
            return out
        try:
            return srv.cached("injuries", 900, build)
        except (req.RequestException, srv.NotFound):
            return {}

    def possessions(team_id):
        """A team's possessions per game."""
        year = srv.current_season()

        def build():
            data = srv.fetch(f"{srv.CORE}/seasons/{year}/types/{srv.REGULAR}/teams/{team_id}/statistics")
            s = {x["name"]: x.get("value") for c in data["splits"]["categories"] for x in c["stats"]}
            return s["estimatedPossessions"] / s["gamesPlayed"]
        try:
            return srv.cached(f"poss:{team_id}", 3600, build)
        except (req.RequestException, srv.NotFound, KeyError, TypeError, ZeroDivisionError):
            return None

    def load_teams():
        """abbr -> record, ratings per 100 possessions, pace and form."""
        def build():
            table = srv.load_standings(srv.current_season())
            pace = dict(zip([t["id"] for t in table],
                            srv.parallel(possessions, [t["id"] for t in table])))
            known = [v for v in pace.values() if v]
            typical = sum(known) / len(known) if known else 100.0
            played = {}
            for g in load_schedule():
                if g["done"] and not g["cup_final"] and None not in g["score"]:
                    h, a = g["score"]
                    played.setdefault(g["home"], []).append(h - a)
                    played.setdefault(g["away"], []).append(a - h)
            out = {}
            for t in table:
                poss = pace[t["id"]] or typical
                off, dfn = 100 * t["ppg"] / poss, 100 * t["opp_ppg"] / poss
                last = played.get(t["abbreviation"], [])[-10:]
                form = 100 * sum(last) / len(last) / poss - (off - dfn) if last else 0.0
                out[t["abbreviation"]] = {
                    "id": t["id"], "abbr": t["abbreviation"], "name": f"{t['city']} {t['name']}",
                    "conf": t["conference"], "wins": t["wins"], "losses": t["losses"],
                    "win_pct": t["win_pct"], "seed": t["playoff_seed"],
                    "ppg": t["ppg"], "opp_ppg": t["opp_ppg"], "l10": t["l10"],
                    "off": round(off, 1), "def": round(dfn, 1), "pace": round(poss, 1),
                    "form": round(form, 1),
                }
            return out
        return srv.cached("pteams", 300, build)

    def season_done(teams):
        games = [t["wins"] + t["losses"] for t in teams.values()]
        return (sum(games) / len(games) / am.GAMES if games else 0.0), min(games, default=0)

    def absence(p, teams):
        """What a team loses, in impact points per game, without this player."""
        t = teams[p["team"]]
        return impact(p) * min(1.0, p["gp"] / max(1, t["wins"] + t["losses"]))

    # ── Title odds ────────────────────────────────────────────────────────────

    def simulate():
        """Play out the rest of the season and the playoffs many times."""
        year = srv.current_season()
        teams, players, injuries = load_teams(), load_players(year), load_injuries()
        done, fewest = season_done(teams)
        w, home_edge, sd = GAME["weights"], GAME["weights"]["home"], GAME["sd"]
        mean_off = sum(t["off"] for t in teams.values()) / len(teams)
        base = {a: w["offense"] * (t["off"] - mean_off) + w["defense"] * (mean_off - t["def"])
                for a, t in teams.items()}
        playoffs_start = f"{year}-04-15"
        for pid, inj in injuries.items():
            p = players.get(pid)
            if p and p["team"] in teams and inj["status"] == "Out" and (inj["back"] or "") > playoffs_start:
                base[p["team"]] -= w["injuries"] * absence(p, teams)
        xs, ys = [0.0] + [d[0] for d in GAME["drift"]], [GAME["drift"][0][2] * 1.3] + [d[2] for d in GAME["drift"]]
        i = max(j for j, x in enumerate(xs) if x <= done)
        wobble = ys[i] if i == len(xs) - 1 else ys[i] + (ys[i + 1] - ys[i]) * (done - xs[i]) / (xs[i + 1] - xs[i])

        left = [(g["home"], g["away"], 0.0 if g["neutral"] else home_edge)
                for g in load_schedule() if not g["done"] and not g["cup_final"]]
        playoff_year, playoff_games = srv.load_playoffs()
        series, met = {}, {}
        if playoff_year == year and playoff_games:
            left = []
            for g in sorted(playoff_games, key=lambda g: g["date"]):
                h, a = g["home_abbr"], g["away_abbr"]
                tally = series.setdefault(frozenset((h, a)), {h: 0, a: 0})
                tally[h if g["home_score"] > g["away_score"] else a] += 1
                met.setdefault(h, a)    # first opponent = first-round opponent
                met.setdefault(a, h)

        rng = random.Random(f"{year}:{sum(t['wins'] for t in teams.values())}")
        k = 1.7 / sd    # logistic stand-in for the normal curve
        exp, rand = math.exp, rng.random
        abbrs = list(teams)
        confs = {c: [a for a in abbrs if teams[a]["conf"] == c] for c in {t["conf"] for t in teams.values()}}
        tally = {a: {"wins": 0, "playoffs": 0, "finals": 0, "title": 0} for a in abbrs}

        def beats(s, a, b, edge):
            return rand() < 1 / (1 + exp(-k * (s[a] - s[b] + edge)))

        def best_of_7(s, a, b, wins):
            """a has home court."""
            start = series.get(frozenset((a, b)))
            wa, wb = (start[a], start[b]) if start else (0, 0)
            while wa < 4 and wb < 4:
                if beats(s, a, b, home_edge if HOME_PATTERN[wa + wb] else -home_edge):
                    wa += 1
                else:
                    wb += 1
            return a if wa == 4 else b

        for _ in range(SIMS):
            s = {a: base[a] + rng.gauss(0, wobble) for a in abbrs}
            wins = {a: teams[a]["wins"] for a in abbrs}
            for h, a, edge in left:
                wins[h if beats(s, h, a, edge) else a] += 1
            champs = []
            for conf in confs.values():
                if met:
                    order = sorted(conf, key=lambda a: teams[a]["seed"])
                    top = order[:4]
                    rivals = [met.get(a) or order[7 - j] for j, a in enumerate(top)]
                    seeds = top + rivals[::-1]
                else:
                    order = sorted(conf, key=lambda a: wins[a] + rand(), reverse=True)
                    s7, s8, s9, s10 = order[6:10]
                    hi, lo = (s7, s8) if beats(s, s7, s8, home_edge) else (s8, s7)
                    alive = s9 if beats(s, s9, s10, home_edge) else s10
                    seeds = order[:6] + [hi, lo if beats(s, lo, alive, home_edge) else alive]
                for a in seeds:
                    tally[a]["playoffs"] += 1
                rank = {a: j for j, a in enumerate(seeds)}

                def play(a, b):
                    return best_of_7(s, *((a, b) if rank[a] < rank[b] else (b, a)), wins)
                semi1 = play(play(seeds[0], seeds[7]), play(seeds[3], seeds[4]))
                semi2 = play(play(seeds[1], seeds[6]), play(seeds[2], seeds[5]))
                champ = play(semi1, semi2)
                tally[champ]["finals"] += 1
                champs.append(champ)
            a, b = sorted(champs, key=lambda x: wins[x], reverse=True)
            tally[best_of_7(s, a, b, wins)]["title"] += 1
            for x in abbrs:
                tally[x]["wins"] += wins[x]
        rows = [{
            **{f: teams[a][f] for f in ("id", "abbr", "name", "conf", "wins", "losses")},
            "projected_wins": round(t["wins"] / SIMS, 1), "playoffs": t["playoffs"] / SIMS,
            "finals": t["finals"] / SIMS, "title": t["title"] / SIMS,
        } for a, t in tally.items()]
        return {"season": srv.season_label(year), "sims": SIMS, "ready": fewest >= MIN_TEAM_GAMES,
                "teams": sorted(rows, key=lambda r: (-r["title"], -r["projected_wins"]))}

    def load_title():
        return srv.cached("title", 1800, simulate)

    # ── Awards ────────────────────────────────────────────────────────────────

    def recent_winners(award, year):
        seasons = {srv.season_label(year - b) for b in (1, 2, 3)}
        return [h for h in HISTORY.get(award, []) if h["season"] in seasons]

    def load_squad(team_id):
        try:
            return srv.load_roster(team_id)
        except (req.RequestException, srv.NotFound):
            return None

    def bench_share(p):
        try:
            started = srv.load_season_stats(p["id"], srv.current_season()).get("gamesStarted")
        except (req.RequestException, KeyError):
            return None
        return None if started is None else max(0.0, 1 - started / p["gp"])

    def build_awards():
        year = srv.current_season()
        teams = load_teams()
        done, fewest = season_done(teams)
        base = {"season": srv.season_label(year), "done": round(done, 3),
                "through": MODELS["through"], "ready": fewest >= MIN_TEAM_GAMES}
        if not base["ready"]:
            return {**base, "awards": []}

        now, last_table, injuries = load_players(year), load_players(year - 1), load_injuries()
        last_teams = {t["abbreviation"]: t for t in srv.load_standings(year - 1)}
        today = srv.now_et().strftime("%Y-%m-%d")
        ahead, cup = {}, set()
        for g in load_schedule():
            if g["cup_final"]:
                # It still counts as a game played under the 65-game rule.
                cup |= {g["home"], g["away"]}
            elif not g["done"]:
                ahead.setdefault(g["home"], []).append(g["date"])
                ahead.setdefault(g["away"], []).append(g["date"])

        for p in last_table.values():
            t = last_teams.get(p["team"])
            p["team_gp"] = t["wins"] + t["losses"] if t else am.GAMES
        last_scale = am.scales(last_table.values())
        won = {a: {name_key(h["name"]) for h in recent_winners(a, year)} for a in MODELS["awards"]}

        squads = srv.parallel(load_squad, abbr_of)
        experience = {p["id"]: srv.whole(p["exp"]) for r in squads if r for p in r["players"]}

        def years(raw):
            """Seasons since a player's debut; 0 for a rookie."""
            exp = experience.get(raw["id"])
            if exp is None:
                exp = year - 1 - raw["debut"] if raw["debut"] else 99
            return max(exp, 1) if raw["id"] in last_table else exp

        players = []
        for raw in now.values():
            t = teams.get(raw["team"])
            if not t:
                continue
            inj = injuries.get(raw["id"])
            out = bool(inj and inj["status"] == "Out")
            back = (inj["back"] or today) if out else today
            p = {**raw, "team_gp": t["wins"] + t["losses"], "win_pct": t["win_pct"], "bench": None,
                 "years": years(raw),
                 "prev": last_table.get(raw["id"]), "out": out, "injury": inj,
                 "won": {a for a, names in won.items() if name_key(raw["name"]) in names}}
            p["max_gp"] = p["gp"] + sum(d >= back for d in ahead.get(raw["team"], []))
            p["max_gp"] += raw["team"] in cup
            players.append(p)
        scale = am.scales(players)
        def_z = am.z_by_team({a: t["def"] for a, t in teams.items()})

        # Starts need one request per player, so only ask about plausible sixth men.
        maybe = sorted((p for p in players if 14 <= (p["min"] or 0) <= 34
                        and p["gp"] >= 0.5 * p["team_gp"]), key=lambda p: -(p["pts"] or 0))[:130]
        for p, share in zip(maybe, srv.parallel(bench_share, maybe)):
            p["bench"] = share

        pool = [p for p in players if (p["min"] or 0) >= 12 and p["gp"] >= 0.5 * p["team_gp"]]
        ranks = {}
        for key, words in (("pts", "scoring"), ("reb", "rebounds"), ("ast", "assists"),
                           ("stl", "steals"), ("blk", "blocks")):
            for i, p in enumerate(sorted(pool, key=lambda p: -(p[key] or 0))[:10], 1):
                ranks.setdefault(p["id"], []).append((i, key, f"{ordinal(i)} in {words}"))
        rookies = sorted((p for p in pool if p["years"] == 0), key=lambda p: -(p["pts"] or 0))
        rookie_rank = {p["id"]: i for i, p in enumerate(rookies[:5], 1)}
        defence = {a: i for i, a in enumerate(sorted(teams, key=lambda a: teams[a]["def"]), 1)}

        def reasons(award, p):
            t, r = teams[p["team"]], []
            wanted = {"dpoy": ("blk", "stl", "reb"), "opoy": ("pts", "ast")}.get(
                award, ("pts", "ast", "reb", "blk", "stl"))
            if award == "roy" and p["id"] in rookie_rank:
                r.append(f"{ordinal(rookie_rank[p['id']])} in scoring among rookies")
            if award == "mip" and p["prev"]:
                gain = p["pts"] - p["prev"]["pts"]
                r.append(f"{gain:+.1f} points per game from last season")
            if award == "smoy":
                r.append(f"Off the bench in {round(p['bench'] * p['gp'])} of {p['gp']} games")
            r += [text for _, key, text in sorted(ranks.get(p["id"], [])) if key in wanted][:2]
            if award == "dpoy" and defence[p["team"]] <= 10:
                r.append(f"Team has the {ordinal(defence[p['team']])}-best defense"
                         if defence[p["team"]] > 1 else "Team has the best defense")
            elif award != "opoy":
                r.append(f"Team on pace for {round(t['win_pct'] * am.GAMES)} wins")
            if award in p["won"]:
                r.append("Won it in the last three seasons")
            return r[:4]

        def warning(award, p):
            if p["out"]:
                back = p["injury"]["back"]
                return f"Out injured{f', expected back {back}' if back else ''}"
            slack = am.most_games(p) - 65
            if award in RULE_65 and slack <= 8:
                return f"Can miss {slack} more game{'s' if slack != 1 else ''} and still qualify"
            return None

        def card(award, p, groups):
            return {"id": p["id"], "name": p["name"], "team": p["team"],
                    "stats": {k: round(p[k], 1) for k in ("pts", "reb", "ast", "stl", "blk")
                              if p[k] is not None},
                    "gp": p["gp"], "groups": {g: round(v, 4) for g, v in groups.items()},
                    "reasons": reasons(award, p), "warning": warning(award, p),
                    **({"qualify": round(am.qualify_chance(
                        MODELS["qualify"], p["gp"], p["team_gp"], am.most_games(p)), 3)}
                       if award in RULE_65 else {})}

        def pack(award, cards, **extra):
            model = MODELS["awards"].get(award)
            cards.sort(key=lambda c: -sum(c["groups"].values()))
            return {"key": award, "label": AWARD_LABELS[award], "official": award != "opoy",
                    "backtest": model["backtest"] if model else None, "candidates": cards, **extra}

        awards = []
        for award in ("mvp", "dpoy", "opoy", "roy", "smoy", "mip"):
            model = MODELS["awards"].get(award, OPOY)
            rule = "mvp" if award == "opoy" else award
            cards = [
                card(award, p, am.group_scores(
                    award, am.player_features(award, p, scale, last_scale, def_z[p["team"]]), model, done))
                for p in players if am.eligible(rule, p, year)
            ]
            packed = pack(award, cards)
            packed["candidates"] = packed["candidates"][:CANDIDATES]
            awards.append(packed)

        coaches = {r["team"]["abbreviation"]: r.get("coach") for r in squads if r}
        champs = {(name_key(h["name"]), h["team"].split()[-1]) for h in recent_winners("coy", year)}
        cards = []
        for a, t in teams.items():
            before = last_teams[a]["win_pct"] if a in last_teams else t["win_pct"]
            coach = coaches.get(a) or f"{t['name']} coach"
            has_won = (name_key(coach), t["name"].split()[-1]) in champs
            pace, last_wins = round(t["win_pct"] * am.GAMES), round(before * am.GAMES)
            why = [f"On pace for {pace} wins", f"{pace - last_wins:+d} wins on last season"
                   if pace != last_wins else "Same pace as last season"]
            if has_won:
                why.append("Won it in the last three seasons")
            groups = am.group_scores("coy", am.coach_features(t["win_pct"], before, has_won),
                                     MODELS["awards"]["coy"], done)
            cards.append({"id": f"coach-{a}", "name": coach, "team": a, "coach": True,
                          "record": f"{t['wins']}-{t['losses']}",
                          "groups": {g: round(v, 4) for g, v in groups.items()},
                          "reasons": why, "warning": None})
        awards.append(pack("coy", cards))

        title = {t["abbr"]: t["title"] for t in load_title()["teams"]}
        cards, model = [], MODELS["awards"]["fmvp"]
        for a, chance in title.items():
            if not chance:
                continue
            squad = [card("fmvp", p, am.group_scores(
                "fmvp", am.player_features("fmvp", p, scale), model, 1.0))
                for p in players if p["team"] == a and am.eligible("fmvp", p, year)]
            squad.sort(key=lambda c: -sum(c["groups"].values()))
            for c in squad[:7]:
                nick = teams[a]["name"].split()[-1]
                c["reasons"] = [f"{nick} win the title in {chance:.0%} of simulations"
                                if chance >= 0.01 else f"{nick} rarely win the title in simulations",
                                *c["reasons"][:2]]
                cards.append({**c, "title": chance})
        awards.append(pack("fmvp", cards))
        return {**base, "awards": awards}

    # ── Games ─────────────────────────────────────────────────────────────────

    def build_games():
        year = srv.current_season()
        teams, injuries = load_teams(), load_injuries()
        squads = {}
        for p in load_players(year).values():
            if p["team"] in teams and (p["min"] or 0) >= 10:
                inj = injuries.get(p["id"])
                squads.setdefault(p["team"], []).append({
                    "id": p["id"], "name": p["name"], "min": round(p["min"], 1),
                    "pts": round(p["pts"] or 0, 1), "value": round(absence(p, teams), 2),
                    "out": bool(inj and inj["status"] == "Out"),
                    "status": inj["status"] if inj else None, "back": inj["back"] if inj else None,
                })
        schedule = load_schedule()
        days = {}
        for g in schedule:
            for a in (g["home"], g["away"]):
                days.setdefault(a, set()).add(g["date"])

        def tired(abbr, day):
            y, m, d = map(int, day.split("-"))
            before = srv.datetime(y, m, d) - timedelta(days=1)
            return before.strftime("%Y-%m-%d") in days[abbr]
        today = srv.now_et().strftime("%Y-%m-%d")
        ahead = [g for g in schedule if g["state"] == "pre" and g["date"] >= today]
        shown = sorted({g["date"] for g in ahead})[:3]
        upcoming = [{**{k: g[k] for k in ("id", "time", "date", "home", "away", "neutral")},
                     "homeTired": tired(g["home"], g["date"]), "awayTired": tired(g["away"], g["date"])}
                    for g in ahead if g["date"] in shown]
        for squad in squads.values():
            squad.sort(key=lambda p: -p["min"])
        return {"season": srv.season_label(year), "ready": season_done(teams)[1] >= MIN_TEAM_GAMES,
                "model": GAME, "upcoming": upcoming,
                "teams": sorted(({**t, "players": squads.get(a, [])[:12]} for a, t in teams.items()),
                                key=lambda t: t["name"])}

    def build_seasons():
        """Everyone's averages, and the 20 players producing the most per game."""
        players = load_players(srv.current_season())
        most = max((p["gp"] for p in players.values()), default=0)
        # Half a season's games, so a hot week doesn't make the list.
        regulars = [p for p in players.values() if p["gp"] >= most / 2 and p["team"]]

        def line(p):
            return {"gp": p["gp"], "fg": round(100 * p["fgm"] / p["fga"], 1) if p["fga"] else None,
                    **{k: round(p[k] or 0, 1) for k in ("min", "pts", "reb", "ast", "stl", "blk")}}
        return {"top": [{"id": p["id"], "name": p["name"], "team": p["team"]}
                        for p in sorted(regulars, key=impact, reverse=True)[:20]],
                "seasons": {str(i): line(p) for i, p in players.items()}}

    # ── Routes ────────────────────────────────────────────────────────────────

    @app.get("/api/players/season")
    def player_seasons():
        return srv.reply(srv.cached("player-seasons", 1800, build_seasons), 1800)

    @app.get("/api/predict/awards")
    def predict_awards():
        return srv.reply(srv.cached("awards-odds", 1800, build_awards), 1800)

    @app.get("/api/predict/awards/history")
    def predict_award_history():
        return srv.reply(HISTORY, 86400)

    @app.get("/api/predict/games")
    def predict_games():
        return srv.reply(srv.cached("predict-games", 300, build_games), 300)

    @app.get("/api/predict/title")
    def predict_title():
        return srv.reply(load_title(), 1800)
