export const TEAM_COLORS = {
  ATL:'#C8102E', BOS:'#007A33', BKN:'#6b7280', CHA:'#00788C', CHI:'#CE1141',
  CLE:'#860038', DAL:'#00538C', DEN:'#C99700', DET:'#C8102E', GSW:'#1D428A',
  HOU:'#CE1141', IND:'#D99A00', LAC:'#C8102E', LAL:'#552583', MEM:'#5D76A9',
  MIA:'#98002E', MIL:'#00471B', MIN:'#236192', NOP:'#85714D', NYK:'#F58426',
  OKC:'#007AC1', ORL:'#0077C0', PHI:'#006BB6', PHX:'#E56020', POR:'#E03A3E',
  SAC:'#5A2D81', SAS:'#8A9399', TOR:'#CE1141', UTA:'#753BBD', WAS:'#E31837',
};

/** A team's colour, darkened just enough for white text to read on it (4.5:1). */
export function teamFill(abbr) {
  const hex = TEAM_COLORS[abbr] || '#475569';
  let rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const light = () => rgb
    .map(v => v / 255)
    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  while (1.05 / (light() + 0.05) < 4.5) rgb = rgb.map(v => v * 0.96);
  return `rgb(${rgb.map(Math.round).join(' ')})`;
}

function distance(a, b) {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(...x.map((v, i) => v - y[i]));
}

/** Two teams' colours, swapping the second for grey when they'd look alike. */
export function matchColors(a, b) {
  const [ca, cb] = [TEAM_COLORS[a] || '#f97316', TEAM_COLORS[b] || '#64748b'];
  return [ca, distance(ca, cb) < 90 ? '#7c8798' : cb];
}

// ESPN's logo files use its own short names for these teams.
const LOGO = { NOP: 'no', UTA: 'utah', GSW: 'gs', NYK: 'ny', SAS: 'sa', WAS: 'wsh' };
export const logoUrl = abbr =>
  `https://a.espncdn.com/i/teamlogos/nba/500-dark/${LOGO[abbr] || abbr.toLowerCase()}.png`;
