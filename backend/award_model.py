"""Award features and odds, shared by scripts/train_models.py and the live API.

Pure Python on purpose: the site must score players exactly as the models were
trained, without installing numpy on Vercel.

A player is a dict of season-to-date per-game averages:
  id, name, team, gp, min, pts, reb, ast, stl, blk, tov, fga, fta (None if unknown)
  team_gp, win_pct, team_def (points allowed per 100 possessions, lower is better)
  bench (share of games off the bench), years (seasons since debut, rookie = 0)
  prev (last season's player dict, or None), won (awards won in the last 3 seasons)
"""

import math

RULE_65_FROM = 2024   # first season (by end year) of the 65-game rule
GAMES = 82

# award -> [(feature, slider group)]
FEATURES = {
    "mvp": [("pts", "scoring"), ("ast", "allround"), ("reb", "allround"),
            ("stocks", "allround"), ("win", "winning"),
            ("gp", "availability"), ("won", "reputation")],
    "dpoy": [("blk", "blocks"), ("stl", "steals"), ("reb", "rebounding"),
             ("team_def", "team"), ("win", "team"), ("min", "availability"),
             ("gp", "availability"), ("won", "reputation")],
    "roy": [("pts", "scoring"), ("reb", "allround"), ("ast", "allround"),
            ("ts", "efficiency"), ("win", "winning"), ("gp", "availability")],
    "smoy": [("pts", "scoring"), ("reb", "allround"), ("ast", "allround"),
             ("ts", "efficiency"), ("win", "winning"), ("gp", "availability"),
             ("bench", "bench"), ("won", "reputation")],
    "mip": [("d_pts", "scoring"), ("d_reb", "allround"), ("d_ast", "allround"),
            ("d_ts", "efficiency"), ("pts", "level"),
            ("win", "winning"), ("gp", "availability"), ("soph", "level")],
    "coy": [("win", "winning"), ("d_win", "improvement"), ("won", "reputation")],
    "fmvp": [("pts", "scoring"), ("reb", "allround"), ("ast", "allround"),
             ("min", "role")],
}


def ts(p):
    if not p.get("fga") or p.get("fta") is None or p.get("pts") is None:
        return None
    return p["pts"] / (2 * (p["fga"] + 0.44 * p["fta"]))


def stocks(p):
    if p.get("stl") is None or p.get("blk") is None:
        return None
    return p["stl"] + p["blk"]


STATS = {
    **{k: (lambda p, k=k: p.get(k)) for k in ("pts", "reb", "ast", "stl", "blk", "min")},
    "ts": ts,
    "stocks": stocks,
}


def scales(players):
    """Mean and spread of each stat among the season's rotation players."""
    pool = [p for p in players if (p["min"] or 0) >= 12 and p["gp"] >= 0.3 * p["team_gp"]]
    out = {}
    for key, get in STATS.items():
        vals = [v for v in map(get, pool) if v is not None]
        if len(vals) < max(20, 0.5 * len(pool)):
            continue    # not recorded that season
        mean = sum(vals) / len(vals)
        sd = math.sqrt(sum((v - mean) ** 2 for v in vals) / len(vals))
        if sd > 0:
            out[key] = (mean, sd)
    return out


def z(p, key, scale):
    if key not in scale:
        return 0.0
    v = STATS[key](p)
    if v is None:
        return 0.0
    mean, sd = scale[key]
    return max(-4.0, min(6.0, (v - mean) / sd))


def most_games(p):
    """The most games a player can still finish with; injuries lower it live."""
    return p.get("max_gp", p["gp"] + GAMES - p["team_gp"])


def can_reach_65(p):
    return most_games(p) >= 65


def qualify_chance(weights, gp, team_gp, most):
    """Chance a player still in the running finishes with 65 games."""
    left = max(0, GAMES - team_gp)
    slack = most - 65
    if slack < 0:
        return 0.0
    if gp >= 65 or not left:
        return 1.0
    x = weights[0] + weights[1] * slack / left + weights[2] * min(1.0, gp / team_gp) + weights[3] * left / GAMES
    return 1 / (1 + math.exp(-x))


def eligible(award, p, year):
    share = p["gp"] / p["team_gp"] if p["team_gp"] else 0
    minutes = p["min"] or 0
    if award in ("mvp", "dpoy", "mip") and year >= RULE_65_FROM and not can_reach_65(p):
        return False
    if award == "mvp":
        return share >= 0.55 and minutes >= 25
    if award == "dpoy":
        return share >= 0.5 and minutes >= 20
    if award == "roy":
        return p["years"] == 0 and share >= 0.3 and minutes >= 12
    if award == "smoy":
        return p["bench"] is not None and p["bench"] > 0.5 and share >= 0.5 and minutes >= 14
    if award == "mip":
        prev = p["prev"]
        return (p["years"] >= 1 and prev is not None and prev["gp"] >= 20
                and share >= 0.5 and minutes >= 20)
    if award == "fmvp":
        return share >= 0.25 and minutes >= 15
    raise KeyError(award)


def player_features(award, p, scale, prev_scale=None, team_def_z=0.0):
    f = {}
    for name, _ in FEATURES[award]:
        if name == "win":
            f[name] = (p["win_pct"] - 0.5) / 0.15
        elif name == "gp":
            f[name] = (min(1.0, p["gp"] / p["team_gp"]) - 0.85) / 0.12
        elif name == "won":
            f[name] = 1.0 if award in p["won"] else 0.0
        elif name == "team_def":
            f[name] = team_def_z
        elif name == "bench":
            f[name] = (p["bench"] - 0.9) / 0.15
        elif name == "soph":
            f[name] = 1.0 if p["years"] == 1 else 0.0
        elif name.startswith("d_"):
            f[name] = z(p, name[2:], scale) - z(p["prev"], name[2:], prev_scale)
        else:
            f[name] = z(p, name, scale)
    return f


def coach_features(win_pct, prev_win_pct, won):
    return {"win": (win_pct - 0.5) / 0.15, "d_win": (win_pct - prev_win_pct) / 0.15,
            "won": 1.0 if won else 0.0}


def z_by_team(values, lower_is_better=True):
    """{team: value} -> {team: z}, where higher always means better."""
    known = [v for v in values.values() if v is not None]
    if len(known) < 2:
        return dict.fromkeys(values, 0.0)
    mean = sum(known) / len(known)
    sd = math.sqrt(sum((v - mean) ** 2 for v in known) / len(known)) or 1.0
    sign = -1 if lower_is_better else 1
    return {t: 0.0 if v is None else sign * (v - mean) / sd for t, v in values.items()}


def sharpness(model, done):
    """How firmly to trust the stats, given the share of the season played."""
    points = [(0.0, model["sharpness"][0][1] * 0.5), *map(tuple, model["sharpness"])]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if done <= x1:
            return y0 + (y1 - y0) * (done - x0) / (x1 - x0)
    return points[-1][1]


def group_scores(award, features, model, done):
    """Each slider group's contribution to a candidate's score."""
    k, out = sharpness(model, done), {}
    for name, group in FEATURES[award]:
        out[group] = out.get(group, 0.0) + k * model["weights"][name] * features[name]
    return out


def softmax(scores):
    if not scores:
        return []
    top = max(scores)
    e = [math.exp(s - top) for s in scores]
    total = sum(e)
    return [v / total for v in e]
