/**
 * NBA Stats Tracker — API layer.
 *
 * All data is now served by the Python nba_api backend (backend/server.py).
 * The backend wraps the official nba_api library which handles rate limiting,
 * headers, and caching against stats.nba.com automatically.
 *
 * Static player/team lists come from nba_api's bundled offline JSON files
 * (5 100+ players, 30 teams) — no network call needed on the Python side.
 */

const BASE = '/api';
export const CURRENT_SEASON = '2025-26';

async function get(path) {
  const resp = await fetch(`${BASE}${path}`);
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.error || `API error (${resp.status})`);
  }
  return resp.json();
}

// ── Player search (static data — instant, 5 100+ players) ────────────────────

let _playerCache = null;
const SESSION_KEY = 'nba-players-v3';

export async function loadAllPlayers() {
  if (_playerCache) return _playerCache;

  const stored = sessionStorage.getItem(SESSION_KEY);
  if (stored) {
    _playerCache = JSON.parse(stored);
    return _playerCache;
  }

  // Static JSON bundled with nba_api — no rate limits, instant response
  const raw = await get('/players');

  _playerCache = raw.map(p => ({
    id:       p.id,
    fullName: p.full_name,
    teamAbbr: p.team_abbreviation || '',
    teamCity: p.team_city         || '',
    teamName: p.team_name         || '',
    isActive: p.is_active,
    toYear:   null,
  }));

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(_playerCache));
  return _playerCache;
}

export function filterPlayers(allPlayers, query) {
  const q = query.toLowerCase();
  return allPlayers
    .filter(p => p.fullName.toLowerCase().includes(q))
    .sort((a, b) => {
      const aStarts = a.fullName.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.fullName.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      if (a.isActive !== b.isActive) return (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0);
      return a.fullName.localeCompare(b.fullName);
    })
    .slice(0, 25);
}

// ── Teams (standings) ──────────────────────────────────────────────────────────

let _teamsCache = null;

export async function loadAllTeams() {
  if (_teamsCache) return _teamsCache;
  _teamsCache = await get('/standings');
  return _teamsCache;
}

export function filterTeams(allTeams, query) {
  const q = query.toLowerCase();
  return allTeams
    .filter(t => `${t.city} ${t.name} ${t.abbreviation}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const aStarts = `${a.city} ${a.name}`.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = `${b.city} ${b.name}`.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return b.wins - a.wins;
    })
    .slice(0, 6);
}

// ── Recent games (schedule) ────────────────────────────────────────────────────

let _gamesCache = null;

export async function loadRecentGames() {
  if (_gamesCache) return _gamesCache;
  const data = await get('/schedule');
  _gamesCache = [...(data.regular || []), ...(data.playoffs || [])];
  return _gamesCache;
}

export function filterGames(allGames, query) {
  const q = query.toLowerCase();
  return allGames
    .filter(g => `${g.home_abbr} ${g.away_abbr}`.toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
}

// ── Player profile ────────────────────────────────────────────────────────────

export async function getPlayerInfo(playerId) {
  const data = await get(`/player/${playerId}`);

  // Normalise field names so components work unchanged
  // nba_api returns CamelCase snake_case mixed; we upper-case the keys
  const normalise = obj =>
    Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.toUpperCase(), v]));

  return {
    info:     normalise(data.info     || {}),
    headline: normalise(data.headline || {}),
  };
}

// ── Career stats ──────────────────────────────────────────────────────────────

export async function getCareerStats(playerId) {
  const data = await get(`/player/${playerId}/career`);

  const normalise = obj =>
    Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.toUpperCase(), v]));

  const seasons = (data.seasons || []).map(normalise);

  // Traded players have one row per team plus a "TOT" combined row for that
  // season — keep just the TOT row so each season appears once in the table.
  const bySeason = new Map();
  for (const row of seasons) {
    const existing = bySeason.get(row.SEASON_ID);
    if (!existing || row.TEAM_ABBREVIATION === 'TOT') {
      bySeason.set(row.SEASON_ID, row);
    }
  }

  return {
    seasons:      Array.from(bySeason.values()),
    careerTotals: normalise(data.careerTotals || {}),
    careerHighs:  normalise(data.careerHighs  || {}),
  };
}

// ── Game log ──────────────────────────────────────────────────────────────────

export async function getGameLog(playerId, season = CURRENT_SEASON) {
  const games = await get(`/player/${playerId}/gamelog?season=${encodeURIComponent(season)}`);

  // nba_api returns "Apr 13, 2025" format; normalise field names to UPPER
  return (games || []).map(g =>
    Object.fromEntries(Object.entries(g).map(([k, v]) => [k.toUpperCase(), v]))
  );
}

// ── Per-season advanced splits (+/-) ──────────────────────────────────────────

export async function getAdvancedSplits(playerId) {
  const data = await get(`/player/${playerId}/advanced`);

  const normalise = obj =>
    Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.toUpperCase(), v]));

  return (data || []).map(normalise);
}

// ── Awards ────────────────────────────────────────────────────────────────────

export async function getPlayerAwards(playerId) {
  return get(`/player/${playerId}/awards`);
}

// ── Shot chart zones ──────────────────────────────────────────────────────────

export async function getShotZones(playerId) {
  return get(`/player/${playerId}/shotchart`);
}

// ── Playoffs bracket ──────────────────────────────────────────────────────────

export async function getPlayoffBracket() {
  return get('/playoffs/bracket');
}

// ── League team stats (ESPN, for prediction page) ────────────────────────────

const ESPN_BASE = 'https://site.api.espn.com/apis/v2/sports/basketball/nba';

export async function getESPNTeamStats() {
  const resp = await fetch(`${ESPN_BASE}/standings?seasontype=2&level=1`);
  if (!resp.ok) throw new Error(`ESPN standings error (${resp.status})`);
  const data = await resp.json();

  const entries = [
    ...(data.standings?.entries ?? []),
    ...(data.children ?? []).flatMap(c => c.standings?.entries ?? []),
  ];
  if (!entries.length) throw new Error('ESPN returned no standings entries');

  return entries.map(entry => {
    const abbr    = entry.team?.abbreviation ?? '';
    const statsMap = Object.fromEntries(
      (entry.stats ?? []).map(s => [s.name, s.value ?? Number(s.displayValue)])
    );
    const wins   = Number(statsMap.wins   ?? 0);
    const losses = Number(statsMap.losses ?? 0);
    const gp     = wins + losses || 1;
    const wPct   = wins / gp;
    const rawPF  = Number(statsMap.pointsFor     ?? 0);
    const rawPA  = Number(statsMap.pointsAgainst ?? 0);
    const ppg    = rawPF  > 500 ? rawPF  / gp : rawPF  || 112;
    const oppPpg = rawPA  > 500 ? rawPA  / gp : rawPA  || 112;
    const margin = ppg - oppPpg;
    const l10W   = Number(statsMap.Last10Wins   ?? -1);
    const l10L   = Number(statsMap.Last10Losses ?? -1);
    const recentWinPct = l10W >= 0
      ? l10W / Math.max(l10W + l10L, 1)
      : wPct;

    return {
      TEAM_ABBREVIATION: abbr,
      TEAM_NAME:         entry.team?.displayName ?? abbr,
      W: wins, L: losses,
      W_PCT:       parseFloat(wPct.toFixed(3)),
      PTS:         parseFloat(ppg.toFixed(1)),
      OPP_PTS:     parseFloat(oppPpg.toFixed(1)),
      OFF_RATING:  parseFloat((ppg   + 2).toFixed(1)),
      DEF_RATING:  parseFloat((oppPpg + 2).toFixed(1)),
      NET_RATING:  parseFloat(margin.toFixed(1)),
      PACE:        98.5,
      recentWinPct: parseFloat(recentWinPct.toFixed(3)),
    };
  });
}
