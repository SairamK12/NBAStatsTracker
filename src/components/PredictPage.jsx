import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  BarChart, Bar, Cell, XAxis, YAxis, Tooltip, ReferenceLine,
  ResponsiveContainer, Legend,
} from 'recharts';
import { getTeamStats, CURRENT_SEASON } from '../api';
import { predict, makeNormaliser, WEIGHT_META, DEFAULT_WEIGHTS } from '../predictor';

// ─── NBA teams ───────────────────────────────────────────────────────────────

const NBA_TEAMS = [
  { id: 1610612737, name: 'Atlanta Hawks',         abbr: 'ATL' },
  { id: 1610612738, name: 'Boston Celtics',         abbr: 'BOS' },
  { id: 1610612751, name: 'Brooklyn Nets',          abbr: 'BKN' },
  { id: 1610612766, name: 'Charlotte Hornets',      abbr: 'CHA' },
  { id: 1610612741, name: 'Chicago Bulls',          abbr: 'CHI' },
  { id: 1610612739, name: 'Cleveland Cavaliers',    abbr: 'CLE' },
  { id: 1610612742, name: 'Dallas Mavericks',       abbr: 'DAL' },
  { id: 1610612743, name: 'Denver Nuggets',         abbr: 'DEN' },
  { id: 1610612765, name: 'Detroit Pistons',        abbr: 'DET' },
  { id: 1610612744, name: 'Golden State Warriors',  abbr: 'GSW' },
  { id: 1610612745, name: 'Houston Rockets',        abbr: 'HOU' },
  { id: 1610612754, name: 'Indiana Pacers',         abbr: 'IND' },
  { id: 1610612746, name: 'LA Clippers',            abbr: 'LAC' },
  { id: 1610612747, name: 'Los Angeles Lakers',     abbr: 'LAL' },
  { id: 1610612763, name: 'Memphis Grizzlies',      abbr: 'MEM' },
  { id: 1610612748, name: 'Miami Heat',             abbr: 'MIA' },
  { id: 1610612749, name: 'Milwaukee Bucks',        abbr: 'MIL' },
  { id: 1610612750, name: 'Minnesota Timberwolves', abbr: 'MIN' },
  { id: 1610612740, name: 'New Orleans Pelicans',   abbr: 'NOP' },
  { id: 1610612752, name: 'New York Knicks',        abbr: 'NYK' },
  { id: 1610612760, name: 'Oklahoma City Thunder',  abbr: 'OKC' },
  { id: 1610612753, name: 'Orlando Magic',          abbr: 'ORL' },
  { id: 1610612755, name: 'Philadelphia 76ers',     abbr: 'PHI' },
  { id: 1610612756, name: 'Phoenix Suns',           abbr: 'PHX' },
  { id: 1610612757, name: 'Portland Trail Blazers', abbr: 'POR' },
  { id: 1610612758, name: 'Sacramento Kings',       abbr: 'SAC' },
  { id: 1610612759, name: 'San Antonio Spurs',      abbr: 'SAS' },
  { id: 1610612761, name: 'Toronto Raptors',        abbr: 'TOR' },
  { id: 1610612762, name: 'Utah Jazz',              abbr: 'UTA' },
  { id: 1610612764, name: 'Washington Wizards',     abbr: 'WAS' },
].sort((a, b) => a.name.localeCompare(b.name));

const TEAM_COLORS = {
  ATL:'#C8102E', BOS:'#007A33', BKN:'#555', CHA:'#1D1160', CHI:'#CE1141',
  CLE:'#860038', DAL:'#00538C', DEN:'#FEC524', DET:'#C8102E', GSW:'#1D428A',
  HOU:'#CE1141', IND:'#FDBB30', LAC:'#C8102E', LAL:'#552583', MEM:'#5D76A9',
  MIA:'#98002E', MIL:'#00471B', MIN:'#0C2340', NOP:'#0C2340', NYK:'#F58426',
  OKC:'#EF3B24', ORL:'#0077C0', PHI:'#006BB6', PHX:'#E56020', POR:'#E03A3E',
  SAC:'#5A2D81', SAS:'#C4CED4', TOR:'#CE1141', UTA:'#002B5C', WAS:'#E31837',
};

// ─── Small sub-components ────────────────────────────────────────────────────

function TeamSelect({ label, value, onChange, exclude }) {
  return (
    <div className="flex-1 min-w-0">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{label}</p>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full bg-slate-700 border border-slate-600 text-white rounded-xl px-4 py-3 text-sm outline-none focus:border-orange-500 transition-colors cursor-pointer"
      >
        <option value="">— Select team —</option>
        {NBA_TEAMS.filter((t) => t.id !== exclude).map((t) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </select>
    </div>
  );
}

function WeightSlider({ meta, value, onChange }) {
  const pct = Math.round(value * 100);
  const colour = value > 1.2 ? 'text-orange-400' : value < 0.5 ? 'text-slate-500' : 'text-slate-300';
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-1.5">
        <div>
          <span className="text-sm font-medium text-white">{meta.label}</span>
          <span className="ml-2 text-xs text-slate-500">{meta.desc}</span>
        </div>
        <span className={`text-sm font-bold tabular-nums ${colour}`}>{pct}%</span>
      </div>
      <input
        type="range"
        min="0" max="2" step="0.05"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 rounded-full appearance-none cursor-pointer"
        style={{
          background: `linear-gradient(to right, #f97316 0%, #f97316 ${pct / 2}%, #334155 ${pct / 2}%, #334155 100%)`,
        }}
      />
      <div className="flex justify-between text-xs text-slate-600 mt-1">
        <span>Off</span><span>1×</span><span>2×</span>
      </div>
    </div>
  );
}

function WinProbBar({ teamA, teamB, probA, probB, colorA, colorB }) {
  const pctA = Math.round(probA * 100);
  const pctB = 100 - pctA;
  return (
    <div className="mb-6">
      <div className="flex justify-between text-sm font-semibold mb-2">
        <span style={{ color: colorA }}>{teamA.abbr}</span>
        <span className="text-slate-500 text-xs uppercase tracking-wider">Win Probability</span>
        <span style={{ color: colorB }}>{teamB.abbr}</span>
      </div>
      <div className="flex h-10 rounded-xl overflow-hidden shadow-lg">
        <div
          className="flex items-center justify-center text-white font-extrabold text-lg transition-all duration-700"
          style={{ width: `${pctA}%`, backgroundColor: colorA, minWidth: pctA > 10 ? undefined : '2px' }}
        >
          {pctA >= 15 ? `${pctA}%` : ''}
        </div>
        <div
          className="flex items-center justify-center text-white font-extrabold text-lg transition-all duration-700"
          style={{ width: `${pctB}%`, backgroundColor: colorB, minWidth: pctB > 10 ? undefined : '2px' }}
        >
          {pctB >= 15 ? `${pctB}%` : ''}
        </div>
      </div>
      <div className="flex justify-between mt-1 text-xs text-slate-400 font-medium">
        <span>{pctA}% chance</span>
        <span>{pctB}% chance</span>
      </div>
    </div>
  );
}

function PredictedScore({ teamA, teamB, scoreA, scoreB, winner, colorA, colorB }) {
  const winnerTeam = winner === 'A' ? teamA : teamB;
  const margin = Math.abs(scoreA - scoreB);
  return (
    <div className="bg-slate-700/50 rounded-2xl p-6 text-center mb-6">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
        Predicted Final Score
      </p>
      <div className="flex items-center justify-center gap-6">
        <div className="text-center">
          <p className="text-5xl font-extrabold" style={{ color: colorA }}>{scoreA}</p>
          <p className="text-slate-400 text-sm mt-1">{teamA.name}</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-slate-600">—</p>
        </div>
        <div className="text-center">
          <p className="text-5xl font-extrabold" style={{ color: colorB }}>{scoreB}</p>
          <p className="text-slate-400 text-sm mt-1">{teamB.name}</p>
        </div>
      </div>
      <p className="text-slate-400 text-sm mt-4">
        Predicted winner:{' '}
        <span className="text-white font-semibold">{winnerTeam.name}</span>
        {margin > 0 ? ` by ${margin} pts` : ' (too close to call)'}
      </p>
    </div>
  );
}

const RADAR_LABELS = {
  offRating:    'Offense',
  defRating:    'Defense',
  netRating:    'Net Rtg',
  recentForm:   'Form (L10)',
  pace:         'Pace',
  winPct:       'Win %',
};

function TeamRadar({ teamA, teamB, teamAInfo, teamBInfo, allTeams, colorA, colorB }) {
  const norm = {
    offRating:  makeNormaliser(allTeams, 'OFF_RATING',   true),
    defRating:  makeNormaliser(allTeams, 'DEF_RATING',   false),
    netRating:  makeNormaliser(allTeams, 'NET_RATING',   true),
    recentForm: makeNormaliser(allTeams, 'recentWinPct', true),
    pace:       makeNormaliser(allTeams, 'PACE',         true),
    winPct:     makeNormaliser(allTeams, 'W_PCT',        true),
  };

  const data = Object.entries(RADAR_LABELS).map(([key, label]) => ({
    stat: label,
    [teamAInfo.abbr]: Math.round(norm[key](teamA[key === 'offRating' ? 'OFF_RATING' : key === 'defRating' ? 'DEF_RATING' : key === 'netRating' ? 'NET_RATING' : key === 'recentForm' ? 'recentWinPct' : key === 'pace' ? 'PACE' : 'W_PCT'])),
    [teamBInfo.abbr]: Math.round(norm[key](teamB[key === 'offRating' ? 'OFF_RATING' : key === 'defRating' ? 'DEF_RATING' : key === 'netRating' ? 'NET_RATING' : key === 'recentForm' ? 'recentWinPct' : key === 'pace' ? 'PACE' : 'W_PCT'])),
  }));

  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">
        Team Comparison
      </p>
      <div className="bg-slate-800 border border-slate-700/50 rounded-xl p-4">
        <ResponsiveContainer width="100%" height={300}>
          <RadarChart data={data} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
            <PolarGrid stroke="#334155" />
            <PolarAngleAxis
              dataKey="stat"
              tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 500 }}
            />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar
              name={teamAInfo.abbr}
              dataKey={teamAInfo.abbr}
              stroke={colorA}
              fill={colorA}
              fillOpacity={0.2}
              strokeWidth={2}
            />
            <Radar
              name={teamBInfo.abbr}
              dataKey={teamBInfo.abbr}
              stroke={colorB}
              fill={colorB}
              fillOpacity={0.2}
              strokeWidth={2}
            />
            <Legend
              formatter={(val) => <span style={{ color: '#cbd5e1', fontSize: 13 }}>{val}</span>}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const FEATURE_LABELS = {
  netRating:     'Net Rating',
  recentForm:    'Recent Form (L10)',
  homeAdvantage: 'Home Advantage',
  offense:       'Offensive Rating',
  defense:       'Defensive Rating',
};

function FactorBreakdown({ features, teamAInfo, teamBInfo, colorA, colorB }) {
  const data = Object.entries(features).map(([key, val]) => ({
    factor: FEATURE_LABELS[key] || key,
    value: Number(val.toFixed(2)),
  }));

  const absMax = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const domain = [-Math.ceil(absMax * 1.2), Math.ceil(absMax * 1.2)];

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const v = payload[0].value;
    const favoured = v > 0 ? teamAInfo.abbr : v < 0 ? teamBInfo.abbr : 'Neither';
    return (
      <div className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-xs">
        <p className="text-white font-semibold">{payload[0].payload.factor}</p>
        <p className="text-slate-300">
          {Math.abs(v).toFixed(1)} pt advantage → {favoured}
        </p>
      </div>
    );
  };

  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">
        Factor Contributions (pts advantage for {teamAInfo.abbr})
      </p>
      <div className="bg-slate-800 border border-slate-700/50 rounded-xl p-4">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 5, right: 30, left: 110, bottom: 5 }}
          >
            <XAxis
              type="number"
              domain={domain}
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: '#334155' }}
              tickFormatter={(v) => (v > 0 ? `+${v}` : String(v))}
            />
            <YAxis
              type="category"
              dataKey="factor"
              tick={{ fill: '#94a3b8', fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={105}
            />
            <ReferenceLine x={0} stroke="#475569" strokeWidth={1.5} />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar dataKey="value" radius={[0, 4, 4, 0]}>
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.value >= 0 ? colorA : colorB} fillOpacity={0.85} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="flex justify-between text-xs text-slate-500 mt-1 px-2">
          <span style={{ color: colorB }}>← favours {teamBInfo.abbr}</span>
          <span style={{ color: colorA }}>favours {teamAInfo.abbr} →</span>
        </div>
      </div>
    </div>
  );
}

function StatRow({ label, a, b, higherIsBetter = true }) {
  const aNum = Number(a);
  const bNum = Number(b);
  const aWins = higherIsBetter ? aNum > bNum : aNum < bNum;
  const bWins = higherIsBetter ? bNum > aNum : bNum < aNum;
  return (
    <div className="flex items-center justify-between px-5 py-2.5 border-b border-slate-700/50 last:border-0 text-sm">
      <span className={`tabular-nums font-semibold ${aWins ? 'text-white' : 'text-slate-500'}`}>
        {typeof a === 'number' ? a.toFixed(1) : a}
      </span>
      <span className="text-slate-500 text-xs uppercase tracking-wide">{label}</span>
      <span className={`tabular-nums font-semibold ${bWins ? 'text-white' : 'text-slate-500'}`}>
        {typeof b === 'number' ? b.toFixed(1) : b}
      </span>
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function PredictPage() {
  const [teamAId, setTeamAId] = useState('');
  const [teamBId, setTeamBId] = useState('');
  const [homeTeam, setHomeTeam] = useState('A');
  const [weights, setWeights] = useState({ ...DEFAULT_WEIGHTS });

  const [teamStats, setTeamStats] = useState([]);   // array of team records
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [result, setResult]       = useState(null);

  // Load all-teams data from ESPN on mount (CORS-enabled, no proxy needed)
  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const stats = await getTeamStats();
        setTeamStats(stats);
      } catch (err) {
        setLoadError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Key by TEAM_ABBREVIATION for fast lookup
  const statsByAbbr = useMemo(
    () => Object.fromEntries(teamStats.map((t) => [t.TEAM_ABBREVIATION, t])),
    [teamStats]
  );

  const allTeamsArr = teamStats;

  const resultsRef = useRef(null);

  const teamAInfo = NBA_TEAMS.find((t) => t.id === teamAId);
  const teamBInfo = NBA_TEAMS.find((t) => t.id === teamBId);
  const colorA = teamAInfo ? (TEAM_COLORS[teamAInfo.abbr] || '#f97316') : '#f97316';
  const colorB = teamBInfo ? (TEAM_COLORS[teamBInfo.abbr] || '#3b82f6') : '#3b82f6';

  // Pure computation — call with overrides to preview new values before setState
  const computeResult = useCallback(
    ({ ht = homeTeam, w = weights } = {}) => {
      if (!teamAInfo || !teamBInfo) return null;
      const tA = statsByAbbr[teamAInfo.abbr];
      const tB = statsByAbbr[teamBInfo.abbr];
      if (!tA || !tB) return null;
      return { ...predict({ teamA: tA, teamB: tB, homeTeam: ht, weights: w }), tA, tB };
    },
    [teamAInfo, teamBInfo, homeTeam, weights, statsByAbbr]
  );

  // First-time click: run and scroll results into view
  function handlePredict() {
    const r = computeResult();
    if (!r) return;
    setResult(r);
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }

  // Slider / toggle changes: update live if a result already exists
  function updateWeight(key, v) {
    const w = { ...weights, [key]: v };
    setWeights(w);
    if (result) setResult(computeResult({ w }));
  }

  function updateHomeTeam(val) {
    setHomeTeam(val);
    if (result) setResult(computeResult({ ht: val }));
  }

  function resetWeights() {
    const w = { ...DEFAULT_WEIGHTS };
    setWeights(w);
    if (result) setResult(computeResult({ w }));
  }

  const canPredict = teamAId && teamBId && teamAId !== teamBId && !loading;

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Game Predictor</h1>
        <p className="text-slate-500 mt-1 text-sm">
          Logistic regression model trained on {CURRENT_SEASON} NBA team stats. Adjust factor weights to explore what drives outcomes.
        </p>
      </div>

      {loadError && (
        <div className="mb-6 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-red-400 text-sm">
          Failed to load team stats: {loadError}
        </div>
      )}

      {/* ── Team selectors ── */}
      <div className="bg-slate-800 border border-slate-700/50 rounded-2xl p-6 mb-6">
        <div className="flex flex-col sm:flex-row gap-4 items-end mb-6">
          <TeamSelect
            label="Team A"
            value={teamAId}
            onChange={(v) => { setTeamAId(v); setResult(null); }}
            exclude={teamBId}
          />
          <div className="flex-shrink-0 text-slate-500 font-bold text-xl pb-3 hidden sm:block">vs</div>
          <TeamSelect
            label="Team B"
            value={teamBId}
            onChange={(v) => { setTeamBId(v); setResult(null); }}
            exclude={teamAId}
          />
        </div>

        {/* Home court */}
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Home Court
          </p>
          <div className="flex gap-3">
            {[
              { val: 'A', label: teamAInfo?.name || 'Team A' },
              { val: 'B', label: teamBInfo?.name || 'Team B' },
              { val: 'neutral', label: 'Neutral Site' },
            ].map(({ val, label }) => (
              <button
                key={val}
                onClick={() => updateHomeTeam(val)}
                className={`flex-1 py-2 px-3 rounded-xl text-sm font-medium transition-colors truncate ${
                  homeTeam === val
                    ? 'bg-orange-500 text-white'
                    : 'bg-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Factor weights ── */}
      <div className="bg-slate-800 border border-slate-700/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-bold text-white">Factor Weights</h2>
          <button
            onClick={resetWeights}
            className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
          >
            Reset to defaults
          </button>
        </div>
        {WEIGHT_META.map((meta) => (
          <WeightSlider
            key={meta.key}
            meta={meta}
            value={weights[meta.key]}
            onChange={(v) => updateWeight(meta.key, v)}
          />
        ))}
      </div>

      {/* ── Predict button ── */}
      <button
        onClick={handlePredict}
        disabled={!canPredict}
        className="w-full py-4 rounded-2xl text-white font-bold text-lg transition-all mb-10 disabled:opacity-40 disabled:cursor-not-allowed"
        style={{
          background: canPredict
            ? `linear-gradient(135deg, ${colorA}, ${colorB})`
            : '#334155',
        }}
      >
        {loading ? 'Loading team data…' : '⚡ Predict Outcome'}
      </button>

      {/* ── Results ── */}
      {result && teamAInfo && teamBInfo && (
        <div ref={resultsRef}>
          <div className="flex items-center gap-3 mb-6">
            <div className="h-px flex-1 bg-slate-700" />
            <span className="text-slate-500 text-xs font-semibold uppercase tracking-widest">
              Prediction Results
            </span>
            <div className="h-px flex-1 bg-slate-700" />
          </div>

          {/* Win probability */}
          <WinProbBar
            teamA={teamAInfo}
            teamB={teamBInfo}
            probA={result.winProbA}
            probB={result.winProbB}
            colorA={colorA}
            colorB={colorB}
          />

          {/* Predicted score */}
          <PredictedScore
            teamA={teamAInfo}
            teamB={teamBInfo}
            scoreA={result.predictedA}
            scoreB={result.predictedB}
            winner={result.winner}
            colorA={colorA}
            colorB={colorB}
          />

          {/* Charts side by side (stacked on mobile) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <TeamRadar
              teamA={result.tA}
              teamB={result.tB}
              teamAInfo={teamAInfo}
              teamBInfo={teamBInfo}
              allTeams={allTeamsArr}
              colorA={colorA}
              colorB={colorB}
            />
            <FactorBreakdown
              features={result.features}
              teamAInfo={teamAInfo}
              teamBInfo={teamBInfo}
              colorA={colorA}
              colorB={colorB}
            />
          </div>

          {/* Key stats comparison table */}
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">
              Key Stats Comparison
            </p>
            <div className="bg-slate-800 border border-slate-700/50 rounded-xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-3 bg-slate-700/40 border-b border-slate-700">
                <span
                  className="text-sm font-extrabold"
                  style={{ color: colorA }}
                >
                  {teamAInfo.name}
                </span>
                <span className="text-slate-500 text-xs uppercase tracking-wide">Stat</span>
                <span
                  className="text-sm font-extrabold"
                  style={{ color: colorB }}
                >
                  {teamBInfo.name}
                </span>
              </div>
              <StatRow label="Wins"            a={result.tA.W}           b={result.tB.W} />
              <StatRow label="Win %"           a={`${(result.tA.W_PCT * 100).toFixed(1)}%`} b={`${(result.tB.W_PCT * 100).toFixed(1)}%`} higherIsBetter />
              <StatRow label="Off Rating"      a={result.tA.OFF_RATING}  b={result.tB.OFF_RATING} />
              <StatRow label="Def Rating"      a={result.tA.DEF_RATING}  b={result.tB.DEF_RATING} higherIsBetter={false} />
              <StatRow label="Net Rating"      a={result.tA.NET_RATING}  b={result.tB.NET_RATING} />
              <StatRow label="Pace"            a={result.tA.PACE}        b={result.tB.PACE} />
              <StatRow label="Pts/Game"        a={result.tA.PTS}         b={result.tB.PTS} />
              <StatRow label="Opp Pts/Game"    a={result.tA.OPP_PTS}     b={result.tB.OPP_PTS} higherIsBetter={false} />
              <StatRow label="Recent Form L10" a={`${(result.tA.recentWinPct * 100).toFixed(0)}%`} b={`${(result.tB.recentWinPct * 100).toFixed(0)}%`} higherIsBetter />
            </div>
          </div>

          <p className="text-center text-slate-600 text-xs mt-6">
            Model inputs: {CURRENT_SEASON} season stats from ESPN · Not financial or gambling advice
          </p>
        </div>
      )}
    </div>
  );
}

