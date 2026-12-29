/**
 * NBA game outcome predictor.
 *
 * Model: logistic regression over 5 computed features.
 * Calibration: FiveThirtyEight-style — each point of predicted spread
 * corresponds to ~3.5% swing in win probability (k ≈ 0.16).
 *
 * Home advantage: historically worth 3.2 pts in the NBA.
 * Net rating: best single-season predictor of team quality.
 * Recent form (L10): captures hot/cold streaks not reflected in season totals.
 */

const HOME_PTS   = 3.2;   // home court advantage in points
const K          = 0.16;  // logistic calibration constant

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

export const WEIGHT_META = [
  {
    key: 'netRating',
    label: 'Net Rating',
    desc: 'Season-long points per 100 possessions advantage',
    default: 1.0,
  },
  {
    key: 'recentForm',
    label: 'Recent Form (L10)',
    desc: 'Win % over the last 10 games',
    default: 1.0,
  },
  {
    key: 'homeAdvantage',
    label: 'Home Court',
    desc: 'Historical ~3.2 pt home team boost',
    default: 1.0,
  },
  {
    key: 'offense',
    label: 'Offensive Rating',
    desc: 'Points scored per 100 possessions',
    default: 1.0,
  },
  {
    key: 'defense',
    label: 'Defensive Rating',
    desc: 'Points allowed per 100 possessions',
    default: 1.0,
  },
];

export const DEFAULT_WEIGHTS = Object.fromEntries(
  WEIGHT_META.map((m) => [m.key, m.default])
);

/**
 * @param {object} teamA - { NET_RATING, OFF_RATING, DEF_RATING, PACE, W_PCT, recentWinPct }
 * @param {object} teamB - same shape
 * @param {'A'|'B'|'neutral'} homeTeam
 * @param {object} weights - same shape as DEFAULT_WEIGHTS
 * @returns {{ spread, winProbA, winProbB, predictedA, predictedB, features }}
 */
export function predict({ teamA, teamB, homeTeam, weights }) {
  const features = {
    netRating: (teamA.NET_RATING - teamB.NET_RATING)
      * 0.5           // 10 pt net-rtg diff ≈ 5 pt spread historically
      * weights.netRating,

    recentForm: (teamA.recentWinPct - teamB.recentWinPct)
      * 14            // 100% vs 0% recent form ≈ 14 pt swing
      * weights.recentForm,

    homeAdvantage: (homeTeam === 'A' ? HOME_PTS : homeTeam === 'B' ? -HOME_PTS : 0)
      * weights.homeAdvantage,

    offense: (teamA.OFF_RATING - teamB.OFF_RATING)
      * 0.18          // relative offensive edge
      * weights.offense,

    defense: (teamB.DEF_RATING - teamA.DEF_RATING)
      * 0.18          // positive when A has better defense (B's def rating is higher)
      * weights.defense,
  };

  const spread = Object.values(features).reduce((a, b) => a + b, 0);
  const winProbA = sigmoid(K * spread);

  // Score prediction using a simple linear blending model.
  // League avg OFF_RATING ≈ 115 in 2025-26; each team's predicted output
  // rises above/below that based on their own offense and opponent's defense
  // (a higher DEF_RATING means more points allowed).
  const LEAGUE_AVG = 115;
  const scaleA = LEAGUE_AVG
    + (teamA.OFF_RATING - LEAGUE_AVG) * 0.4
    + (teamB.DEF_RATING - LEAGUE_AVG) * 0.3;
  const scaleB = LEAGUE_AVG
    + (teamB.OFF_RATING - LEAGUE_AVG) * 0.4
    + (teamA.DEF_RATING - LEAGUE_AVG) * 0.3;

  // Ratings set the combined score; the spread sets the margin, so the
  // predicted score always agrees with the win probability.
  const total = scaleA + scaleB;
  const predA = Math.round((total + spread) / 2);
  const predB = Math.round((total - spread) / 2);

  const winner = spread >= 0 ? 'A' : 'B';

  return {
    spread,
    winProbA,
    winProbB: 1 - winProbA,
    predictedA: predA,
    predictedB: predB,
    winner,
    features,
  };
}

/**
 * Given all teams data and a field name, return a function that normalises
 * any value to 0–100 for the radar chart.
 */
export function makeNormaliser(allTeams, field, higherIsBetter = true) {
  const vals = allTeams.map((t) => Number(t[field])).filter(isFinite);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (max === min) return () => 50;
  return (val) => {
    const pct = ((Number(val) - min) / (max - min)) * 100;
    return higherIsBetter ? pct : 100 - pct;
  };
}
