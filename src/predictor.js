/**
 * Game predictor maths.
 *
 * The weights arrive with /api/predict/games. They were fitted on past NBA
 * seasons by scripts/train_models.py: expected margin = sum(weight * difference),
 * and the spread of real results around that margin gives the win chance.
 */

export const WEIGHT_META = [
  { key: 'offense',  label: 'Offense',        desc: 'Points scored per 100 possessions' },
  { key: 'defense',  label: 'Defense',        desc: 'Points allowed per 100 possessions' },
  { key: 'form',     label: 'Recent form',    desc: 'Last 10 games compared with the full season' },
  { key: 'home',     label: 'Home court',     desc: 'The usual boost from playing at home' },
  { key: 'rest',     label: 'Rest',           desc: 'Playing on back-to-back days' },
  { key: 'injuries', label: 'Missing players', desc: 'What a team loses without the players who are out' },
];

export const DEFAULT_WEIGHTS = Object.fromEntries(WEIGHT_META.map(m => [m.key, 1]));

function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t
    + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
const normalCdf = x => 0.5 * (1 + erf(x / Math.SQRT2));

/** Total impact of the players in `outIds` who play for `team`. */
export function missingValue(team, outIds) {
  return team.players.reduce((sum, p) => sum + (outIds.has(p.id) ? p.value : 0), 0);
}

export const listedOut = team => team.players.filter(p => p.out).map(p => p.id);

/**
 * Predict one game from team A's side.
 * @param {'A'|'B'|'neutral'} home
 */
export function predict({ teamA, teamB, home, model, sliders = DEFAULT_WEIGHTS,
  outIds = new Set(), tiredA = false, tiredB = false }) {
  const w = model.weights;
  const raw = {
    offense:  teamA.off - teamB.off,
    defense:  teamB.def - teamA.def,
    form:     teamA.form - teamB.form,
    home:     home === 'A' ? 1 : home === 'B' ? -1 : 0,
    rest:     Number(tiredB) - Number(tiredA),
    injuries: missingValue(teamB, outIds) - missingValue(teamA, outIds),
  };
  const features = Object.fromEntries(
    Object.keys(raw).map(k => [k, raw[k] * w[k] * sliders[k]]));
  const spread = Object.values(features).reduce((a, b) => a + b, 0);
  const winProbA = normalCdf(spread / model.sd);

  const pace = (teamA.pace + teamB.pace) / 2;
  const base = ((teamA.off + teamB.off + teamA.def + teamB.def) / 2 / 100) * pace;
  const total = model.total[0] * base + model.total[1];

  // Round one score from the other so the favourite is never shown losing or tied.
  const margin = Math.max(1, Math.round(Math.abs(spread)));
  const loser = Math.round((total - margin) / 2);
  const aWins = spread >= 0;
  return {
    spread, winProbA, winProbB: 1 - winProbA, features,
    winner: aWins ? 'A' : 'B', margin,
    predictedA: aWins ? loser + margin : loser,
    predictedB: aWins ? loser : loser + margin,
  };
}

// Team with home court hosts games 1, 2, 5 and 7.
export const HOSTS = [true, true, false, false, true, false, true];

/** Best-of-7. `args.home` is the side with home court ('neutral' = no home games). */
export function predictSeries(args) {
  const chance = home => predict({ ...args, home, tiredA: false, tiredB: false }).winProbA;
  const other = { A: 'B', B: 'A', neutral: 'neutral' }[args.home];
  const p = HOSTS.map(own => chance(own ? args.home : other));

  let states = { '0-0': 1 };
  const lengths = [4, 5, 6, 7].map(games => ({ games, A: 0, B: 0 }));
  p.forEach((pA, i) => {
    const next = {};
    for (const [key, prob] of Object.entries(states)) {
      const [a, b] = key.split('-').map(Number);
      for (const [na, nb, q] of [[a + 1, b, pA], [a, b + 1, 1 - pA]]) {
        if (na === 4) lengths[i - 3].A += prob * q;
        else if (nb === 4) lengths[i - 3].B += prob * q;
        else next[`${na}-${nb}`] = (next[`${na}-${nb}`] || 0) + prob * q;
      }
    }
    states = next;
  });
  const winProbA = lengths.reduce((s, l) => s + l.A, 0);
  return { winProbA, winProbB: 1 - winProbA, lengths };
}

/** A function that maps a team stat to 0-100 across the league, for the radar chart. */
export function makeNormaliser(allTeams, get, higherIsBetter = true) {
  const vals = allTeams.map(get).filter(Number.isFinite);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (max === min) return () => 50;
  return team => {
    const pct = ((get(team) - min) / (max - min)) * 100;
    return Math.round(higherIsBetter ? pct : 100 - pct);
  };
}
