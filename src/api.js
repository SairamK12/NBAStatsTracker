/**
 * NBA Stats Tracker — API layer.
 *
 * Data comes from the Python backend (backend/server.py), which reads ESPN's
 * public endpoints. Player, team and game ids are ESPN ids.
 */

const BASE = '/api';

// Seasons run October–June, e.g. "2026-27". Matches current_season() in the backend.
const now = new Date();
const seasonStart = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
export const CURRENT_SEASON = `${seasonStart}-${String(seasonStart + 1).slice(2)}`;

export function photoUrl(playerId) {
  return `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${playerId}.png&w=350&h=254&scale=crop`;
}

async function get(path) {
  const resp = await fetch(`${BASE}${path}`);
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.error || `API error (${resp.status})`);
  }
  return resp.json();
}

// ── Player search (all current rosters) ───────────────────────────────────────

let _playerCache = null;
const SESSION_KEY = 'nba-players-v4';

export async function loadAllPlayers() {
  if (_playerCache) return _playerCache;

  const stored = sessionStorage.getItem(SESSION_KEY);
  if (stored) {
    _playerCache = JSON.parse(stored);
    return _playerCache;
  }

  const raw = await get('/players');

  _playerCache = raw.map(p => ({
    id:       p.id,
    fullName: p.full_name,
    teamAbbr: p.team_abbreviation || '',
    teamCity: p.team_city         || '',
    teamName: p.team_name         || '',
    isActive: p.is_active,
    jersey:   p.jersey || null,
    position: p.position || '',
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

export const getSchedule     = () => get('/schedule');
export const getTeamSchedule = teamId => get(`/team/${teamId}/schedule`);

// ── Season averages ───────────────────────────────────────────────────────────

let _seasons = null;

/** { top: the league's 20 best, seasons: averages by player id } */
export async function getPlayerSeasons() {
  _seasons ??= await get('/players/season');
  return _seasons;
}

// ── Player profile ────────────────────────────────────────────────────────────

export async function getPlayerInfo(playerId) {
  const data = await get(`/player/${playerId}`);

  // Components expect upper-case keys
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
  };
}

// ── Game log ──────────────────────────────────────────────────────────────────

export async function getGameLog(playerId, season = CURRENT_SEASON) {
  return get(`/player/${playerId}/gamelog?season=${encodeURIComponent(season)}`);
}

// ── Per-season advanced stats (PER, +/-) ──────────────────────────────────────────

export async function getAdvancedSplits(playerId) {
  return get(`/player/${playerId}/advanced`);
}

// ── Awards ────────────────────────────────────────────────────────────────────

export async function getPlayerAwards(playerId) {
  return get(`/player/${playerId}/awards`);
}

// ── Two- and three-point shooting ──────────────────────────────────────────────────────────

export async function getShooting(playerId) {
  return get(`/player/${playerId}/shooting`);
}

// ── Playoffs bracket ──────────────────────────────────────────────────────────

export async function getPlayoffBracket() {
  return get('/playoffs/bracket');
}

// ── Home page ─────────────────────────────────────────────────────────────────

export const getHome    = () => get('/home');
export const getLeaders = () => get('/leaders');

// ── Predictions ───────────────────────────────────────────────────────────────

const _once = {};

/** Fetch once per visit; a failed request can be retried. */
function once(path) {
  _once[path] ??= get(path).catch(err => {
    delete _once[path];
    throw err;
  });
  return _once[path];
}

export const getAwardOdds     = () => once('/predict/awards');
export const getAwardHistory  = () => once('/predict/awards/history');
export const getGamePredictor = () => once('/predict/games');
export const getTitleOdds     = () => once('/predict/title');
