/**
 * Playoff simulator: today's standings set the seeds and home court, and the
 * game predictor's model decides each game from team ratings.
 *
 * The only state is the list of games played in each series, keyed by series id.
 * bracketOf() works out everything else, so any series can be played at any time.
 */
import { DEFAULT_WEIGHTS, HOSTS, predict } from './predictor.js';

export const ROUNDS = ['Play-In', 'First Round', 'Conference Semifinals', 'Conference Finals', 'NBA Finals'];
export const CONFS = ['East', 'West'];

// A hot or cold last 10 games in midseason says little about the playoffs.
const SLIDERS = { ...DEFAULT_WEIGHTS, form: 0 };

const byRecord = (x, y) => y.win_pct - x.win_pct || (x.seed || 99) - (y.seed || 99);

/** Seeds, model and injuries: everything that stays fixed during a run. */
export function setUpPlayoffs({ teams, model, season }) {
  // Leave out players who should still be hurt when the playoffs start.
  const start = `${Number(season.slice(0, 4)) + 1}-04-15`;
  const outIds = new Set(teams.flatMap(t =>
    t.players.filter(p => p.out && p.back && p.back > start).map(p => p.id)));
  const seeds = Object.fromEntries(CONFS.map(c => [c,
    teams.filter(t => t.conf === c).sort(byRecord).slice(0, 10).map((t, i) => ({ ...t, seed: i + 1 }))]));
  // Saved runs only make sense for the same seeds.
  const key = `${season}:${CONFS.map(c => seeds[c].map(t => t.abbr).join()).join('|')}`;
  return { model, outIds, seeds, key, cache: new Map() };
}

export function winsOf(games) {
  const a = games.filter(g => g.a > g.b).length;
  return { a, b: games.length - a };
}

/** Every series with its teams, games and winner. Team a has home court. */
export function bracketOf(setup, games) {
  const out = {};
  const add = (id, round, conf, x, y, extra = {}) => {
    const [a, b] = x && y && !extra.fixed && y.seed < x.seed ? [y, x] : [x, y];
    const played = a && b ? games[id] || [] : [];
    const w = winsOf(played);
    const need = extra.single ? 1 : 4;
    const over = w.a === need || w.b === need;
    out[id] = {
      id, round, conf, a, b, games: played, wins: w, ...extra,
      ready: Boolean(a && b && !over),
      winner: over ? (w.a > w.b ? a : b) : null, loser: over ? (w.a > w.b ? b : a) : null,
    };
    return out[id];
  };
  for (const c of CONFS) {
    const s = setup.seeds[c];
    const game = label => ({ single: true, fixed: true, label });
    const p1 = add(`${c}-p1`, 0, c, s[6], s[7], game('Winner is the 7 seed'));
    const p2 = add(`${c}-p2`, 0, c, s[8], s[9], game('Loser is out'));
    const p3 = add(`${c}-p3`, 0, c, p1.loser, p2.winner, game('Winner is the 8 seed'));
    const as = (t, seed) => t && { ...t, seed };
    const first = [[s[0], as(p3.winner, 8)], [s[3], s[4]], [s[1], as(p1.winner, 7)], [s[2], s[5]]]
      .map(([x, y], i) => add(`${c}-r${i}`, 1, c, x, y));
    const semis = [0, 1].map(i => add(`${c}-s${i}`, 2, c, first[2 * i].winner, first[2 * i + 1].winner));
    add(`${c}-f`, 3, c, semis[0].winner, semis[1].winner);
  }
  const [east, west] = CONFS.map(c => out[`${c}-f`].winner);
  const westHosts = east && west && byRecord(west, east) < 0;
  add('finals', 4, null, westHosts ? west : east, westHosts ? east : west, { fixed: true });
  return out;
}

const hostOf = s => (HOSTS[s.games.length] ? 'A' : 'B');

/** One game's forecast, remembered because a run asks for the same few often. */
function forecast(setup, s, home) {
  const key = `${s.a.abbr}-${s.b.abbr}-${home}`;
  if (!setup.cache.has(key)) {
    setup.cache.set(key, predict({
      teamA: s.a, teamB: s.b, home, model: setup.model, sliders: SLIDERS, outIds: setup.outIds,
    }));
  }
  return setup.cache.get(key);
}

/** The next game of a series: its number, host and team a's chance. */
export function nextGame(setup, s) {
  const home = hostOf(s);
  return { number: s.games.length + 1, host: home === 'A' ? s.a : s.b, chanceA: forecast(setup, s, home).winProbA };
}

/** Team a's chance to win the series from a given score (0-0 by default). */
export function seriesChance(setup, s, wins = { a: 0, b: 0 }) {
  const need = s.single ? 1 : 4;
  const from = (a, b) => {
    if (a === need) return 1;
    if (b === need) return 0;
    const p = forecast(setup, s, HOSTS[a + b] ? 'A' : 'B').winProbA;
    return p * from(a + 1, b) + (1 - p) * from(a, b + 1);
  };
  return from(wins.a, wins.b);
}

const gauss = rand => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

function simGame(setup, s, rand) {
  const home = hostOf(s);
  const { spread, predictedA, predictedB } = forecast(setup, s, home);
  const raw = spread + setup.model.sd * gauss(rand);
  const margin = Math.max(1, Math.round(Math.abs(raw)));
  const loser = Math.round((predictedA + predictedB + 12 * gauss(rand) - margin) / 2);
  return raw > 0 ? { a: loser + margin, b: loser, home } : { a: loser, b: loser + margin, home };
}

const all = (setup, games) => Object.values(bracketOf(setup, games));

/** The earliest round still being played, or null once there's a champion. */
export function currentRound(setup, games) {
  const open = all(setup, games).filter(s => !s.winner).map(s => s.round);
  return open.length ? Math.min(...open) : null;
}

/** Play the next game of one series. */
export function playGame(setup, games, id, rand = Math.random) {
  const s = bracketOf(setup, games)[id];
  return s.ready ? { ...games, [id]: [...s.games, simGame(setup, s, rand)] } : games;
}

/** Play one series to its end. */
export function playSeries(setup, games, id, rand = Math.random) {
  let next = games;
  while (bracketOf(setup, next)[id].ready) next = playGame(setup, next, id, rand);
  return next;
}

/** Play the next game of every series in the current round. */
export function playNight(setup, games, rand = Math.random) {
  const round = currentRound(setup, games);
  return all(setup, games).filter(s => s.ready && s.round === round)
    .reduce((g, s) => playGame(setup, g, s.id, rand), games);
}

/** Finish the current round. */
export function playRound(setup, games, rand = Math.random) {
  const round = currentRound(setup, games);
  let next = games;
  while (round !== null && currentRound(setup, next) === round) next = playNight(setup, next, rand);
  return next;
}

/** Play through to a champion. */
export function playAll(setup, games, rand = Math.random) {
  let next = games;
  while (currentRound(setup, next) !== null) next = playNight(setup, next, rand);
  return next;
}
