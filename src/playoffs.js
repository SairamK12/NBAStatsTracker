/**
 * Playoff simulator: today's standings set the seeds and home court, and the
 * game predictor's model decides each game from team ratings.
 */
import { DEFAULT_WEIGHTS, HOSTS, predict, predictSeries } from './predictor.js';

export const ROUNDS = ['Play-In', 'First Round', 'Conference Semifinals', 'Conference Finals', 'NBA Finals'];
const CONFS = ['East', 'West'];

// A hot or cold last 10 games in midseason says little about the playoffs.
const SLIDERS = { ...DEFAULT_WEIGHTS, form: 0 };

function gauss(rand) {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

/** Players whose injury should keep them out once the playoffs start. */
function outForPlayoffs(teams, season) {
  const start = `${Number(season.slice(0, 4)) + 1}-04-15`;
  return new Set(teams.flatMap(t =>
    t.players.filter(p => p.out && p.back && p.back > start).map(p => p.id)));
}

/** Team A always has home court. */
const makeSeries = (a, b, extra = {}) => ({ a, b, games: [], winner: null, ...extra });

const byRecord = (x, y) => y.win_pct - x.win_pct || (x.seed || 99) - (y.seed || 99);

/** A fresh bracket: the top 10 in each conference by record. */
export function newPlayoffs({ teams, model, season }) {
  const conf = {};
  for (const c of CONFS) {
    const seeds = teams.filter(t => t.conf === c).sort(byRecord).slice(0, 10)
      .map((t, i) => ({ ...t, seed: i + 1 }));
    conf[c] = {
      seeds,
      rounds: [
        [
          makeSeries(seeds[6], seeds[7], { single: true, label: 'Winner is the 7 seed' }),
          makeSeries(seeds[8], seeds[9], { single: true, label: 'Loser is out' }),
          makeSeries(null, null, { single: true, label: 'Winner is the 8 seed' }),
        ],
        [makeSeries(seeds[0], null), makeSeries(seeds[3], seeds[4]),
          makeSeries(seeds[1], null), makeSeries(seeds[2], seeds[5])],
        [makeSeries(null, null), makeSeries(null, null)],
        [makeSeries(null, null)],
      ],
    };
  }
  return { model, outIds: outForPlayoffs(teams, season), conf, finals: makeSeries(null, null), done: 0 };
}

const setup = (po, s, home) => ({
  teamA: s.a, teamB: s.b, home, model: po.model, sliders: SLIDERS, outIds: po.outIds,
});

/** Team A's chance to win a game or series that hasn't been played. */
export function chanceOfA(po, s) {
  return s.single ? predict(setup(po, s, 'A')).winProbA : predictSeries(setup(po, s, 'A')).winProbA;
}

function playGame(po, s, home, rand) {
  const { spread, predictedA, predictedB } = predict(setup(po, s, home));
  const raw = spread + po.model.sd * gauss(rand);
  const aWon = raw > 0;
  const margin = Math.max(1, Math.round(Math.abs(raw)));
  const loser = Math.round((predictedA + predictedB + 12 * gauss(rand) - margin) / 2);
  return { a: aWon ? loser + margin : loser, b: aWon ? loser : loser + margin, home };
}

export function winsOf(s) {
  const a = s.games.filter(g => g.a > g.b).length;
  return { a, b: s.games.length - a };
}

function play(po, s, rand) {
  const need = s.single ? 1 : 4;
  const done = { ...s, games: [] };
  for (;;) {
    const w = winsOf(done);
    if (w.a === need || w.b === need) {
      const chance = chanceOfA(po, s);
      return { ...done, chance, winner: w.a === need ? s.a : s.b, loser: w.a === need ? s.b : s.a };
    }
    done.games.push(playGame(po, s, HOSTS[done.games.length] ? 'A' : 'B', rand));
  }
}

const better = (x, y) => (x.seed < y.seed ? makeSeries(x, y) : makeSeries(y, x));

/** Play the next round and fill in the one after it. */
export function playRound(po, rand = Math.random) {
  if (po.done >= ROUNDS.length) return po;
  if (po.done === 4) return { ...po, finals: play(po, po.finals, rand), done: 5 };

  const conf = {};
  for (const c of CONFS) {
    const rounds = [...po.conf[c].rounds];
    if (po.done === 0) {
      const [first, second, last] = rounds[0];
      const g1 = play(po, first, rand);
      const g2 = play(po, second, rand);
      const g3 = play(po, { ...last, a: g1.loser, b: g2.winner }, rand);
      rounds[0] = [g1, g2, g3];
      const [one, four, two, three] = rounds[1];
      rounds[1] = [{ ...one, b: { ...g3.winner, seed: 8 } }, four,
        { ...two, b: { ...g1.winner, seed: 7 } }, three];
    } else {
      const played = rounds[po.done].map(s => play(po, s, rand));
      rounds[po.done] = played;
      if (po.done < 3) {
        rounds[po.done + 1] = rounds[po.done + 1].map((_, i) =>
          better(played[2 * i].winner, played[2 * i + 1].winner));
      }
    }
    conf[c] = { ...po.conf[c], rounds };
  }
  const next = { ...po, conf, done: po.done + 1 };
  if (next.done === 4) {
    const [east, west] = CONFS.map(c => conf[c].rounds[3][0].winner);
    next.finals = byRecord(east, west) <= 0 ? makeSeries(east, west) : makeSeries(west, east);
  }
  return next;
}

export function playAll(po, rand = Math.random) {
  let next = po;
  while (next.done < ROUNDS.length) next = playRound(next, rand);
  return next;
}
