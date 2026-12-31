import React, { useState } from 'react';
import {
  Bar, BarChart, Cell, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  DEFAULT_WEIGHTS, WEIGHT_META, listedOut, makeNormaliser, predict, predictSeries,
} from '../../predictor';
import { percent } from '../../awardOdds';
import { matchColors } from '../../teams';
import { Slider } from './shared';

const RADAR = [
  ['Offense',     t => t.off],
  ['Defense',     t => t.def, false],
  ['Net rating',  t => t.off - t.def],
  ['Recent form', t => t.off - t.def + t.form],
  ['Pace',        t => t.pace],
  ['Win %',       t => t.win_pct],
];

function Choice({ label, options, value, onChange }) {
  return (
    <div className="hi-choice" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {options.map(([v, text]) => (
          <button key={v} className={v === value ? 'on' : ''} aria-pressed={v === value}
            onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

function WinBar({ teamA, teamB, p, colors, label }) {
  return (
    <div className="hi-winbar">
      <p><b>{teamA.name}</b><span>{label}</span><b>{teamB.name}</b></p>
      <div>
        <i style={{ width: `${p * 100}%`, background: colors[0] }} />
        <i style={{ width: `${(1 - p) * 100}%`, background: colors[1] }} />
      </div>
      <p><strong>{percent(p)}</strong><strong>{percent(1 - p)}</strong></p>
    </div>
  );
}

function Squad({ team, outIds, onToggle }) {
  return (
    <div>
      <h4>{team.name}</h4>
      <ul>
        {team.players.filter(p => p.value >= 0.5 || p.out).map(p => (
          <li key={p.id}>
            <label className={outIds.has(p.id) ? 'out' : ''}>
              <input type="checkbox" checked={!outIds.has(p.id)} onChange={() => onToggle(p.id)} />
              <b>{p.name}</b>
              <small>{p.status ? `${p.status} · ` : ''}{p.pts} PTS</small>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FactorTip({ active, payload, teamA, teamB }) {
  if (!active || !payload?.length) return null;
  const { factor, value } = payload[0].payload;
  return (
    <div className="hi-tip">
      <b>{factor}</b>
      {value === 0 ? 'Even' : `Worth ${Math.abs(value).toFixed(1)} points to ${(value > 0 ? teamA : teamB).abbr}`}
    </div>
  );
}

export default function MatchupDetail({ teamA, teamB, teams, model, start }) {
  const [format, setFormat] = useState('game');
  const [home, setHome] = useState(start.home);
  const [sliders, setSliders] = useState(DEFAULT_WEIGHTS);
  const listed = [...listedOut(teamA), ...listedOut(teamB)];
  const [outIds, setOutIds] = useState(() => new Set(listed));
  const colors = matchColors(teamA.abbr, teamB.abbr);

  const args = { teamA, teamB, home, model, sliders, outIds, tiredA: start.tiredA, tiredB: start.tiredB };
  const game = predict(args);
  const series = format === 'series' ? predictSeries(args) : null;
  const winner = game.winner === 'A' ? teamA : teamB;

  const toggle = id => setOutIds(prev => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const edited = outIds.size !== listed.length || listed.some(id => !outIds.has(id));

  const radar = RADAR.map(([stat, get, high]) => {
    const norm = makeNormaliser(teams, get, high);
    return { stat, [teamA.abbr]: norm(teamA), [teamB.abbr]: norm(teamB) };
  });
  const factors = WEIGHT_META.map(m => ({ factor: m.label, value: Number(game.features[m.key].toFixed(2)) }));
  const reach = Math.max(1, Math.ceil(Math.max(...factors.map(f => Math.abs(f.value)))));
  const signed = v => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1));
  const rows = [
    ['Record', t => `${t.wins}-${t.losses}`],
    ['Last 10', t => t.l10],
    ['Points per game', t => t.ppg.toFixed(1)],
    ['Points allowed', t => t.opp_ppg.toFixed(1)],
    ['Offense per 100 possessions', t => t.off.toFixed(1)],
    ['Defense per 100 possessions', t => t.def.toFixed(1)],
    ['Net rating', t => signed(t.off - t.def)],
    ['Pace', t => t.pace.toFixed(1)],
  ];

  return (
    <div className="hi-matchup">
      <div className="hi-choices">
        <Choice label="Format" value={format} onChange={setFormat}
          options={[['game', 'Single game'], ['series', 'Best of 7']]} />
        <Choice label="Home court" value={home} onChange={setHome}
          options={[['A', teamA.abbr], ['B', teamB.abbr], ['neutral', 'Neutral']]} />
      </div>

      <div className="hi-result" aria-live="polite">
        <WinBar teamA={teamA} teamB={teamB} colors={colors} p={series ? series.winProbA : game.winProbA}
          label={series ? 'Chance to win the series' : 'Chance to win'} />
        {series ? (
          <div className="hi-table-wrap">
            <table className="hi-history hi-series">
              <thead><tr><th>Series ends in</th>{series.lengths.map(l => <th key={l.games}>{l.games} games</th>)}</tr></thead>
              <tbody>
                {[['A', teamA], ['B', teamB]].map(([k, t]) => (
                  <tr key={k}>
                    <td><b>{t.abbr} win</b></td>
                    {series.lengths.map(l => <td key={l.games}>{percent(l[k])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="hi-score">
            <span>{teamA.abbr} <b>{game.predictedA}</b></span>
            <span><b>{game.predictedB}</b> {teamB.abbr}</span>
            <small>{Math.abs(game.spread) < 1 ? 'Close to a coin flip' : `${winner.name} by about ${game.margin}`}</small>
          </p>
        )}
        {(start.tiredA || start.tiredB) && !series && (
          <p className="hi-note">
            {[start.tiredA && teamA.abbr, start.tiredB && teamB.abbr].filter(Boolean).join(' and ')} also
            played the day before.
          </p>
        )}
      </div>

      <details className="hi-adjust" open={listed.length > 0 || undefined}>
        <summary>Who’s playing{outIds.size ? ` (${outIds.size} out)` : ''}</summary>
        <p className="hi-fineprint">Players listed as out are already unchecked. Check or uncheck anyone to see the effect.</p>
        <div className="hi-squads">
          <Squad team={teamA} outIds={outIds} onToggle={toggle} />
          <Squad team={teamB} outIds={outIds} onToggle={toggle} />
        </div>
        <button className="hi-link" disabled={!edited} onClick={() => setOutIds(new Set(listed))}>
          Back to the injury report
        </button>
      </details>

      <details className="hi-adjust">
        <summary>Advanced: change what counts</summary>
        <div className="hi-sliders">
          {WEIGHT_META.map(m => (
            <Slider key={m.key} label={m.label} desc={m.desc} value={sliders[m.key]}
              onChange={v => setSliders(s => ({ ...s, [m.key]: v }))} />
          ))}
        </div>
        <button className="hi-link" onClick={() => setSliders(DEFAULT_WEIGHTS)}>Reset</button>
      </details>

      <div className="hi-charts">
        <figure>
          <figcaption>What decides it, in points</figcaption>
          <ResponsiveContainer width="100%" height={270}>
            <BarChart data={factors} layout="vertical" margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <XAxis type="number" domain={[-reach, reach]} tick={{ fill: '#8b919e', fontSize: 11 }}
                tickLine={false} axisLine={{ stroke: '#262b35' }} tickFormatter={v => Math.abs(v)} />
              <YAxis type="category" dataKey="factor" width={104} tick={{ fill: '#c8ced8', fontSize: 12 }}
                tickLine={false} axisLine={false} />
              <ReferenceLine x={0} stroke="#5e646f" />
              <Tooltip content={<FactorTip teamA={teamA} teamB={teamB} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey="value" radius={3} isAnimationActive={false}>
                {factors.map(f => <Cell key={f.factor} fill={f.value >= 0 ? colors[0] : colors[1]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <p><span>← helps {teamB.abbr}</span><span>helps {teamA.abbr} →</span></p>
        </figure>
        <figure>
          <figcaption>Compared with the league</figcaption>
          <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={radar} margin={{ top: 10, right: 30, bottom: 22, left: 30 }}>
              <PolarGrid stroke="#262b35" />
              <PolarAngleAxis dataKey="stat" tick={{ fill: '#c8ced8', fontSize: 12 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              {[teamA, teamB].map((t, i) => (
                <Radar key={t.abbr} name={t.abbr} dataKey={t.abbr} stroke={colors[i]} fill={colors[i]}
                  fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
              ))}
              <Legend wrapperStyle={{ bottom: -4 }} formatter={v => <span style={{ color: '#c8ced8' }}>{v}</span>} />
            </RadarChart>
          </ResponsiveContainer>
        </figure>
      </div>

      <div className="hi-table-wrap">
        <table className="hi-history hi-compare">
          <thead><tr><th>{teamA.abbr}</th><th>This season</th><th>{teamB.abbr}</th></tr></thead>
          <tbody>
            {rows.map(([label, get]) => (
              <tr key={label}><td><b>{get(teamA)}</b></td><td>{label}</td><td><b>{get(teamB)}</b></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
