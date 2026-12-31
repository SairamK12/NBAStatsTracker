"""Fit and test the award and game models from scripts/.cache/.

Writes backend/data/models.json and backend/data/award_history.json.
Run scripts/fetch_history.py first.
"""

import json
import math
import re
import sys
import unicodedata
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "scripts")]
import award_model as am  # noqa: E402
from fetch_history import (AWARD_PAGES, BOX, FIRST, FIRST_BENCH, LAST,  # noqa: E402
                           SNAPSHOTS, label, load, snapshot_dates)

AWARDS = ["mvp", "dpoy", "roy", "smoy", "mip", "coy", "fmvp"]
# Earlier bench splits are not available. In 1976-77 ABA veterans look like rookies.
FIRST_TRAIN = {"smoy": FIRST_BENCH}
SKIP = {("roy", 1977)}
RIDGE = 0.5
# Winners whose NBA.com name differs from the one in the game logs.
ALIASES = {"ronartest": "mettaworldpeace", "lewalcindor": "kareemabduljabbar",
           "woodsauldsberry": "woodysauldsberry", "isaacaustin": "ikeaustin"}
# The NBA Cup final counts toward the 65-game rule but is missing from the logs.
CUP_FINALISTS = {2024: ("LAL", "IND"), 2025: ("MIL", "OKC"), 2026: ("NYK", "SAS")}


def name_key(name):
    s = unicodedata.normalize("NFD", name)
    s = re.sub(r"[^a-z ]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())
    return re.sub(r" (jr|sr|ii|iii|iv)$", "", s.strip()).replace(" ", "")


def rows(log):
    return [dict(zip(log["cols"], r)) for r in log["rows"]]


def possessions(t):
    if None in (t["FGA"], t["FTA"], t["OREB"], t["TOV"]):
        return None
    return t["FGA"] + 0.44 * t["FTA"] - t["OREB"] + t["TOV"]


def season_snapshots(year):
    """Player and team tables as they stood 25%, 50%, 75% and 100% through."""
    team_log = load(f"team_{year}")
    dates = snapshot_dates(team_log)
    games = rows(team_log)
    by_game = defaultdict(list)
    for g in games:
        by_game[g["GAME_ID"]].append(g)
    player_rows = sorted(rows(load(f"player_{year}")), key=lambda r: r["GAME_DATE"])
    out = []
    for i, date in enumerate(dates):
        teams = {}
        for pair in by_game.values():
            if len(pair) != 2 or pair[0]["GAME_DATE"] > date:
                continue
            for me, opp in (pair, pair[::-1]):
                t = teams.setdefault(me["TEAM_ID"], {
                    "id": me["TEAM_ID"], "abbr": me["TEAM_ABBREVIATION"], "name": me["TEAM_NAME"],
                    "w": 0, "gp": 0, "allowed": 0, "poss": 0})
                t["gp"] += 1
                t["w"] += me["WL"] == "W"
                p = possessions(opp)
                if p is None or t["poss"] is None:
                    t["poss"] = None
                else:
                    t["poss"] += p
                    t["allowed"] += opp["PTS"]
        for t in teams.values():
            t["win_pct"] = t["w"] / t["gp"]
            t["def"] = 100 * t["allowed"] / t["poss"] if t["poss"] else None

        sums = {}
        for r in player_rows:
            if r["GAME_DATE"] > date:
                break
            s = sums.setdefault(r["PLAYER_ID"], {"n": 0, "tot": [0.0] * len(BOX), "cnt": [0] * len(BOX)})
            s["n"] += 1
            s["name"], s["team"], s["abbr"] = r["PLAYER_NAME"], r["TEAM_ID"], r["TEAM_ABBREVIATION"]
            for j, c in enumerate(BOX):
                if r[c] is not None:
                    s["tot"][j] += r[c]
                    s["cnt"][j] += 1
        bench = {}
        if year >= FIRST_BENCH:
            bench = dict(load(f"bench_{year}_{i}")["rows"])
        players = {}
        for pid, s in sums.items():
            t = teams.get(s["team"])
            if not t:
                continue
            avg = {c.lower(): (s["tot"][j] / s["cnt"][j] if s["cnt"][j] >= 0.3 * s["n"] else None)
                   for j, c in enumerate(BOX)}
            players[pid] = {"id": pid, "name": s["name"], "team": s["team"], "abbr": s["abbr"],
                            "gp": s["n"], "team_gp": t["gp"], "win_pct": t["win_pct"],
                            "bench": bench.get(pid, 0) / s["n"] if bench else None, **avg}
        out.append({"players": players, "teams": teams})
    return year, out


# ── Winners ───────────────────────────────────────────────────────────────────

def load_winners(seasons):
    """award -> year -> {name, team, ids}, checked against ESPN."""
    wins = {a: defaultdict(list) for a in AWARDS}
    for award in AWARD_PAGES:
        for w in load(f"winners_{award}"):
            if name_key(w["name"]) not in [name_key(x["name"]) for x in wins[award][w["year"]]]:
                wins[award][w["year"]].append(w)
    espn = defaultdict(list)
    for y in range(1953, LAST + 1):
        for w in load(f"espn_{y}"):
            espn[w["award"], y].append(w)
    for (a, y), ws in espn.items():
        if a == "mip":
            wins["mip"][y] = [{"year": y, "name": w["name"], "team": None} for w in ws]
    notes = []
    for a in ("mvp", "dpoy", "roy", "smoy", "fmvp"):
        for y in sorted(set(wins[a]) | {yy for aa, yy in espn if aa == a}):
            nba = {name_key(w["name"]) for w in wins[a].get(y, [])}
            esp = {name_key(w["name"]) for w in espn.get((a, y), [])}
            if nba < esp:   # NBA.com's line names only one of two co-winners
                wins[a][y] += [{"year": y, "name": w["name"], "team": None}
                               for w in espn[a, y] if name_key(w["name"]) not in nba]
            if nba != esp:
                notes.append(f"{a} {label(y)}: NBA.com {sorted(nba)} / ESPN {sorted(esp)}")
    for a in AWARDS:
        have = sorted(y for y in wins[a] if wins[a][y])
        gaps = [label(y) for y in range(have[0], LAST + 1) if y not in have]
        notes.append(f"{a}: {len(have)} seasons from {label(have[0])}, missing {gaps or 'none'}")
        for y in have:
            snap = seasons[y][-1]
            for w in wins[a][y]:
                if a == "coy":
                    nick = name_key(w["team"].split()[-1])
                    hit = [t for t in snap["teams"].values() if name_key(t["name"].split()[-1]) == nick]
                else:
                    key = name_key(w["name"])
                    hit = [p for p in snap["players"].values()
                           if name_key(p["name"]) in (key, ALIASES.get(key))]
                w["id"] = hit[0]["id"] if len(hit) == 1 else None
                if w["id"] is None:
                    notes.append(f"  no match: {a} {label(y)} {w['name']} ({len(hit)} hits)")
                elif a != "coy":
                    w["team"] = w["team"] or snap["teams"][hit[0]["team"]]["name"]
                    w["line"] = {k: round(hit[0][k], 1) for k in ("pts", "reb", "ast") if hit[0][k] is not None}
                else:
                    w["line"] = {"w": hit[0]["w"], "l": hit[0]["gp"] - hit[0]["w"]}
    return wins, notes


def champions():
    out = {}
    for y in range(FIRST, LAST + 1):
        log = load(f"playoff_{y}")
        if log["rows"]:
            last = max(rows(log), key=lambda r: (r["GAME_DATE"], r["WL"] == "W"))
            out[y] = last["TEAM_ID"]
    return out


# ── Award datasets ────────────────────────────────────────────────────────────

def build(award, seasons, wins, debut, champs):
    """[(year, snapshot index, X, winner mask, ids)]"""
    names = [n for n, _ in am.FEATURES[award]]
    data, lost = [], []
    for y in sorted(wins[award]):
        ids = {w["id"] for w in wins[award][y]} - {None}
        if not ids or y < FIRST_TRAIN.get(award, 0) or (award, y) in SKIP or y - 1 not in seasons:
            continue
        recent = {w["name"] if award == "coy" else w["id"]
                  for back in (1, 2, 3) for w in wins[award].get(y - back, [])}
        prev = seasons[y - 1][-1]
        prev_scale = am.scales(prev["players"].values())
        for i in range(4) if award != "fmvp" else [3]:
            snap = seasons[y][i]
            feats, cand = [], []
            if award == "coy":
                for tid, t in snap["teams"].items():
                    before = prev["teams"].get(tid)
                    # Coaches' names are only known for winners, so "won" marks a team
                    # whose coach won for that same team in the last three seasons.
                    won = any(w["id"] == tid for b in (1, 2, 3) for w in wins["coy"].get(y - b, []))
                    feats.append(am.coach_features(t["win_pct"], before["win_pct"] if before else t["win_pct"], won))
                    cand.append(tid)
            else:
                scale = am.scales(snap["players"].values())
                dz = am.z_by_team({t["id"]: t["def"] for t in snap["teams"].values()})
                for pid, p in snap["players"].items():
                    p = {**p, "years": y - debut[pid], "prev": prev["players"].get(pid),
                         "won": {award} if pid in recent else set()}
                    if p["abbr"] in CUP_FINALISTS.get(y, ()) and SNAPSHOTS[i] >= 0.5:
                        p["max_gp"] = p["gp"] + am.GAMES - p["team_gp"] + 1
                    if award == "fmvp" and p["team"] != champs.get(y):
                        continue
                    if am.eligible(award, p, y):
                        feats.append(am.player_features(award, p, scale, prev_scale, dz.get(p["team"], 0)))
                        cand.append(pid)
            won = np.array([c in ids for c in cand], float)
            if not won.sum():
                lost.append((y, SNAPSHOTS[i]))
                continue
            data.append((y, i, np.array([[f[n] for n in names] for f in feats]), won / won.sum(), cand))
    return names, data, lost


def objective(data, k, w):
    share = 1 / len(k)
    return RIDGE / 2 * float(w @ w) + share * sum(loss(r, w, k[r[1]]) for r in data)


def fit_weights(data, k, w):
    """Newton's method, with step halving, for a ridge-penalised conditional logit."""
    d, share, now = len(w), 1 / len(k), objective(data, k, w)
    for _ in range(40):
        grad, hess = RIDGE * w, RIDGE * np.eye(d)
        for _, i, X, t, _ in data:
            Z = X * k[i]
            u = Z @ w
            p = np.exp(u - u.max())
            p /= p.sum()
            m = p @ Z
            grad = grad - share * (t @ Z - m)
            hess = hess + share * ((Z * p[:, None]).T @ Z - np.outer(m, m))
        step, size = np.linalg.solve(hess, grad), 1.0
        while (new := objective(data, k, w - size * step)) > now and size > 1e-6:
            size /= 2
        if size <= 1e-6 or now - new < 1e-7:
            break
        w, now = w - size * step, new
    return w


GRID = np.arange(0.2, 1.65, 0.05)


def loss(rec, w, scale):
    u = (rec[2] @ w) * scale
    return -float(rec[3] @ (u - u.max() - math.log(np.exp(u - u.max()).sum())))


def grid_loss(rec, w):
    """loss() at every sharpness in GRID at once."""
    u = GRID[:, None] * (rec[2] @ w)
    u -= u.max(1, keepdims=True)
    return np.log(np.exp(u).sum(1)) - u @ rec[3]


def fit(data, start=None):
    """Weights, plus how sharp the odds should be at each point in the season."""
    if start:
        w, k = start[0], dict(start[1])
    else:
        w, k = np.zeros(data[0][2].shape[1]), {i: 1.0 for i in range(4)}
    if all(r[1] == 3 for r in data):
        return fit_weights(data, {3: 1.0}, w), k
    for _ in range(12):
        old = w
        w = fit_weights(data, k, w)
        for i in range(4):
            k[i] = float(GRID[np.argmin(sum(grid_loss(r, w) for r in data if r[1] == i))])
        # Only the ratio between points in the season matters, so pin the last to 1.
        top = k[3]
        w, k = w * top, {i: v / top for i, v in k.items()}
        if abs(w - old).max() < 0.02:
            break
    return w, k


def evaluate(award, names, data):
    w, k = fit(data)
    result = defaultdict(list)
    for y in sorted({r[0] for r in data}):
        wy, ky = fit([r for r in data if r[0] != y], (w, k))
        for r in (r for r in data if r[0] == y):
            u = (r[2] @ wy) * ky[r[1]]
            p = np.exp(u - u.max())
            p /= p.sum()
            order = np.argsort(-p)
            best = min(int(np.where(order == j)[0][0]) for j in np.where(r[3] > 0)[0])
            result[r[1]].append((y, best + 1, float(p[r[3] > 0].sum()), p, r[3] > 0, r[4][order[0]]))
    report = {}
    for i, recs in sorted(result.items()):
        P = np.concatenate([r[3] for r in recs])
        T = np.concatenate([r[4] for r in recs])
        bins = []
        for lo, hi in ((0, .05), (.05, .2), (.2, .5), (.5, .8), (.8, 1.01)):
            m = (P >= lo) & (P < hi)
            if m.sum():
                bins.append([int(m.sum()), round(float(P[m].mean()), 3), round(float(T[m].mean()), 3)])
        report[SNAPSHOTS[i]] = {
            "seasons": len(recs), "top1": round(float(np.mean([r[1] == 1 for r in recs])), 3),
            "top3": round(float(np.mean([r[1] <= 3 for r in recs])), 3),
            "log_loss": round(-float(np.mean([math.log(max(r[2], 1e-9)) for r in recs])), 3),
            "field": round(float(np.mean([len(r[3]) for r in recs])), 1), "calibration": bins}
    final = {r[0]: r for r in result[3]}
    return award, w, k, report, {y: (r[1], round(r[2], 4), r[5]) for y, r in final.items()}


# ── 65-game risk ──────────────────────────────────────────────────────────────

def fit_qualify(seasons):
    """Logistic model: does a regular who can still reach 65 games get there?"""
    X, T = [], []
    for y in range(2000, LAST + 1):
        final = seasons[y][-1]["players"]
        length = max(t["gp"] for t in seasons[y][-1]["teams"].values())
        scale = am.GAMES / length       # stretch shortened seasons to 82 games
        for snap in seasons[y][:3]:
            for pid, p in snap["players"].items():
                gp, played = p["gp"] * scale, p["team_gp"] * scale
                left = am.GAMES - played
                slack = gp + left - 65
                if (p["min"] or 0) < 25 or gp < 0.55 * played or slack < 0 or gp >= 65 or left <= 0:
                    continue
                X.append([1, slack / left, min(1, gp / played), left / am.GAMES])
                T.append(final[pid]["gp"] * scale >= 64.5)
    X, T, w = np.array(X), np.array(T, float), np.zeros(4)
    for _ in range(30):
        p = 1 / (1 + np.exp(-X @ w))
        w = w + np.linalg.solve(X.T @ (X * (p * (1 - p))[:, None]) + 0.01 * np.eye(4), X.T @ (T - p) - 0.01 * w)
    p = 1 / (1 + np.exp(-X @ w))
    print("65 GAMES", w.round(3), len(T), "players;",
          [(round(float(p[m].mean()), 2), round(float(T[m].mean()), 2), int(m.sum()))
           for lo in np.arange(0, 1, .2) for m in [(p >= lo) & (p < lo + .2)] if m.sum()])
    return [round(float(v), 4) for v in w]


# ── Game model ────────────────────────────────────────────────────────────────

GAME_YEARS = [y for y in range(2016, LAST + 1) if y not in (2020, 2021)]  # no-fan seasons


def value(p):
    """Rough points of impact per game above a replacement player."""
    score = (p["PTS"] + 0.4 * p["FGM"] - 0.7 * p["FGA"] - 0.4 * (p["FTA"] - p["FTM"])
             + 0.4 * p["REB"] + p["STL"] + 0.7 * p["AST"] + 0.7 * p["BLK"]
             - 0.4 * p["PF"] - p["TOV"])
    return score - 0.25 * p["MIN"]


def game_rows(year):
    from datetime import date
    log = sorted(rows(load(f"team_{year}")), key=lambda r: (r["GAME_DATE"], r["GAME_ID"]))
    plog = defaultdict(dict)
    for r in rows(load(f"player_{year}")):
        plog[r["GAME_ID"], r["TEAM_ID"]][r["PLAYER_ID"]] = r
    games = defaultdict(list)
    for r in log:
        games[r["GAME_ID"]].append(r)
    hist, roster, last, out, halves = defaultdict(list), defaultdict(dict), {}, [], []
    total = defaultdict(int)
    for r in log:
        total[r["TEAM_ID"]] += 1
    for pair in games.values():
        if len(pair) != 2:
            continue
        home = next((r for r in pair if "vs." in r["MATCHUP"]), None)
        away = next((r for r in pair if "@" in r["MATCHUP"]), None)
        if not home or not away:
            continue
        day = date.fromisoformat(home["GAME_DATE"])
        state = []
        for t in (home, away):
            tid, h = t["TEAM_ID"], hist[t["TEAM_ID"]]
            if len(h) >= 15:
                n = len(h)
                off, dfn = (100 * sum(g[c] for g in h) / sum(g[2] for g in h) for c in (0, 1))
                r10 = h[-10:]
                form = 100 * sum(g[0] - g[1] for g in r10) / sum(g[2] for g in r10)
                missing = 0.0
                played = plog[t["GAME_ID"], tid]
                for pid, (tot, gp, last_i) in roster[tid].items():
                    if pid not in played and n - last_i <= 10 and gp >= 5 and tot[1] / gp >= 15:
                        missing += max(0.0, tot[0] / gp) * gp / n
                state.append((off, dfn, form - (off - dfn), (day - last[tid]).days == 1, missing,
                              sum(g[2] for g in h) / n, n / total[tid]))
        poss = (possessions(home) + possessions(away)) / 2
        margin = home["PTS"] - away["PTS"]
        if len(state) == 2:
            (o1, d1, f1, b1, m1, p1, frac), (o2, d2, f2, b2, m2, p2, _) = state
            out.append((o1 - o2, d2 - d1, f1 - f2, 1.0, float(b2) - float(b1), m2 - m1, margin,
                        o1 + o2 + d1 + d2, p1 + p2, home["PTS"] + away["PTS"]))
        for t, opp in ((home, away), (away, home)):
            tid = t["TEAM_ID"]
            hist[tid].append((t["PTS"], opp["PTS"], poss))
            last[tid] = day
            for pid, r in plog[t["GAME_ID"], tid].items():
                if None in (r["MIN"], r["FGA"], r["OREB"], r["TOV"]):
                    continue
                tot, gp, _ = roster[tid].get(pid, ([0.0, 0.0], 0, 0))
                roster[tid][pid] = ([tot[0] + value(r), tot[1] + r["MIN"]], gp + 1, len(hist[tid]))
    # How far a team's rest-of-season rating strays from its rating so far.
    for h in hist.values():
        for f in (0.25, 0.5, 0.75):
            c = int(len(h) * f)
            net = [100 * sum(g[0] - g[1] for g in part) / sum(g[2] for g in part) for part in (h[:c], h[c:])]
            halves.append((f, *net))
    return year, out, halves


def fit_games(results):
    names = ["offense", "defense", "form", "home", "rest", "injuries"]
    by_year = {y: np.array(o) for y, o, _ in results}

    def ols(years):
        A = np.concatenate([by_year[y] for y in years])
        w = np.linalg.lstsq(A[:, :6], A[:, 6], rcond=None)[0]
        return w, float((A[:, 6] - A[:, :6] @ w).std())
    phi = np.vectorize(lambda x: 0.5 * (1 + math.erf(x / math.sqrt(2))))
    hit, brier, n, cal = 0, 0.0, 0, []
    for y in by_year:
        w, sd = ols([x for x in by_year if x != y])
        A = by_year[y]
        p, won = phi(A[:, :6] @ w / sd), A[:, 6] > 0
        hit, brier, n = hit + ((p > .5) == won).sum(), brier + ((p - won) ** 2).sum(), n + len(A)
        cal.append(np.c_[p, won])
    cal = np.concatenate(cal)
    bins = [[round(float(cal[m].mean(0)[0]), 3), round(float(cal[m].mean(0)[1]), 3), int(m.sum())]
            for lo in np.arange(0, 1, .2) for m in [(cal[:, 0] >= lo) & (cal[:, 0] < lo + .2)] if m.sum()]
    w, sd = ols(list(by_year))
    A = np.concatenate(list(by_year.values()))
    # Total points: ratings times pace, then a small recalibration.
    base = A[:, 7] / 2 / 100 * A[:, 8] / 2
    tot = np.polyfit(base, A[:, 9], 1)
    halves = np.array([h for _, _, hs in results for h in hs])
    drift = []
    for f in (0.25, 0.5, 0.75):
        H = halves[halves[:, 0] == f]
        b = np.polyfit(H[:, 1], H[:, 2], 1)
        # Take out the noise that a finite number of remaining games adds.
        noise = sd / math.sqrt(82 * (1 - f))
        resid = float((H[:, 2] - np.polyval(b, H[:, 1])).std())
        drift.append([f, round(float(b[0]), 3), round(math.sqrt(max(0.5, resid ** 2 - noise ** 2)), 2)])
    return {"weights": dict(zip(names, map(lambda v: round(float(v), 4), w))), "sd": round(sd, 2),
            "total": [round(float(v), 4) for v in tot], "drift": drift,
            "backtest": {"games": n, "seasons": len(by_year), "accuracy": round(hit / n, 3),
                         "brier": round(brier / n, 4), "calibration": bins,
                         "home_baseline": round(float(cal[:, 1].mean()), 3)}}


def main():
    years = range(FIRST, LAST + 1)
    with ProcessPoolExecutor(4) as pool:
        game_jobs = [pool.submit(game_rows, y) for y in GAME_YEARS]
        seasons = dict(pool.map(season_snapshots, years, chunksize=4))
        games = fit_games([j.result() for j in game_jobs])
        print("GAMES", json.dumps(games, indent=1))

        debut = {}
        for y in years:
            for pid in seasons[y][-1]["players"]:
                debut.setdefault(pid, y)
        wins, notes = load_winners(seasons)
        print("\n".join(notes))
        champs = champions()

        jobs = []
        for a in AWARDS:
            names, data, lost = build(a, seasons, wins, debut, champs)
            if lost:
                print(f"{a}: winner not eligible in", [f"{label(y)}@{s}" for y, s in lost])
            jobs.append((names, pool.submit(evaluate, a, names, data)))
        models, ranks = {}, {}
        for names, job in jobs:
            a, w, k, report, final = job.result()
            models[a] = {"weights": {n: round(float(v), 4) for n, v in zip(names, w)},
                         "sharpness": [[s, round(k[i], 3)] for i, s in enumerate(SNAPSHOTS)],
                         "backtest": {str(s): r for s, r in report.items()}}
            ranks[a] = final
            print(a.upper(), models[a]["weights"], models[a]["sharpness"])
            for s, r in report.items():
                print("  ", s, json.dumps(r))

    history = {}
    for a in AWARDS:
        history[a] = []
        for y in sorted(wins[a], reverse=True):
            for w in wins[a][y]:
                e = {"season": label(y), "name": w["name"], "team": w["team"], "line": w.get("line")}
                if y in ranks[a]:
                    rank, prob, fav = ranks[a][y]
                    e["rank"], e["chance"] = rank, prob
                    if rank > 1:
                        pool_ = seasons[y][-1]["teams" if a == "coy" else "players"]
                        e["favorite"] = pool_[fav]["name"]
                history[a].append(e)

    # Last season's results stand in when the live site can't fetch them.
    out = ROOT / "backend" / "data"
    out.mkdir(exist_ok=True)
    meta = {"through": label(LAST), "first_season": label(FIRST)}
    (out / "models.json").write_text(json.dumps({**meta, "awards": models, "games": games,
                                                "qualify": fit_qualify(seasons)}, indent=1), "utf8")
    (out / "award_history.json").write_text(json.dumps(history, ensure_ascii=False, separators=(",", ":")), "utf8")
    print("wrote", [f"{p.name} {p.stat().st_size // 1024}KB" for p in out.iterdir()])


if __name__ == "__main__":
    main()
