/**
 * Turns the backend's candidate scores into chances.
 *
 * Each candidate has a score per slider group. A slider multiplies its group
 * for everyone, and the chances always add up to 100%.
 */

export const GROUPS = {
  scoring:      { label: 'Scoring',            desc: 'Points per game' },
  playmaking:   { label: 'Playmaking',         desc: 'Assists per game' },
  allround:     { label: 'All-around game',    desc: 'Rebounds, assists and other stats' },
  efficiency:   { label: 'Shooting efficiency', desc: 'Points for each shot taken' },
  winning:      { label: 'Team wins',          desc: "The team's record" },
  availability: { label: 'Games played',       desc: 'Staying on the court' },
  reputation:   { label: 'Recent winner',      desc: 'Won this award in the last three seasons' },
  blocks:       { label: 'Blocks',             desc: 'Shots blocked per game' },
  steals:       { label: 'Steals',             desc: 'Steals per game' },
  rebounding:   { label: 'Rebounds',           desc: 'Rebounds per game' },
  team:         { label: 'Team defense',       desc: 'Points the team allows, plus its record' },
  level:        { label: 'How good they are now', desc: 'Current scoring, not just the jump' },
  improvement:  { label: 'Improvement',        desc: 'Better record than last season' },
  bench:        { label: 'True bench role',    desc: 'Rarely starting games' },
  role:         { label: 'Playing time',       desc: 'Minutes per game' },
};

export const groupsOf = award =>
  Object.keys(award.candidates[0]?.groups ?? {}).filter(g => GROUPS[g]);

function softmax(scores) {
  const top = Math.max(...scores);
  const e = scores.map(s => Math.exp(s - top));
  const total = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / total);
}

/**
 * Allow for the 65-game rule: with chance 1 - c.qualify a candidate drops out,
 * and their share goes to everyone else.
 */
function applyRule(pool, chances) {
  const kept = chances.map((p, i) => p * (pool[i].qualify ?? 1));
  const odds = chances.map((p, i) => (p < 1 ? (p - kept[i]) / (1 - p) : 0));
  const spill = odds.reduce((a, b) => a + b, 0);
  const out = kept.map((k, i) => k + chances[i] * (spill - odds[i]));
  const total = out.reduce((a, b) => a + b, 0);
  return out.map(p => p / total);
}

/** Candidates with a `chance`, best first. */
export function rankCandidates(award, sliders = {}) {
  const score = c =>
    Object.entries(c.groups).reduce((sum, [g, v]) => sum + v * (sliders[g] ?? 1), 0);

  // Finals MVP: the team's title chance, shared among its players.
  const pools = new Map();
  for (const c of award.candidates) {
    const key = c.title === undefined ? 'all' : c.team;
    pools.set(key, [...(pools.get(key) || []), c]);
  }
  const ranked = [];
  for (const pool of pools.values()) {
    const chances = applyRule(pool, softmax(pool.map(score)));
    pool.forEach((c, i) => ranked.push({ ...c, chance: chances[i] * (c.title ?? 1) }));
  }
  return ranked.sort((a, b) => b.chance - a.chance);
}

export function percent(p) {
  if (p > 0.99) return '>99%';
  if (p < 0.01) return '<1%';
  return `${Math.round(p * 100)}%`;
}
