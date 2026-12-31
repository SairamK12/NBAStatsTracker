import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { filterPlayers, getAwardHistory, loadAllPlayers } from '../../api';
import { useLoad } from '../../hooks';
import { GROUPS, groupsOf, percent, rankCandidates } from '../../awardOdds';
import { Face, Slider } from './shared';

const SHOWN = 10;
const STAT_LABELS = { pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK' };
const STATS_FOR = { dpoy: ['blk', 'stl', 'reb'] };

function Candidate({ c, rank, award, picked, onPick, max }) {
  const stats = c.coach
    ? [['W-L', c.record]]
    : (STATS_FOR[award.key] || ['pts', 'reb', 'ast'])
      .filter(k => c.stats[k] !== undefined)
      .map(k => [STAT_LABELS[k], c.stats[k].toFixed(1)]);
  return (
    <li className={`hi-cand${picked ? ' picked' : ''}`}>
      <span className="hi-cand-rank">{rank}</span>
      <Face person={c} size={52} />
      <div className="hi-cand-main">
        <p>
          {c.coach ? <b>{c.name}</b> : <Link to={`/player/${c.id}`}>{c.name}</Link>}
          <span>{c.team}</span>
        </p>
        <ul>{c.reasons.map(r => <li key={r}>{r}</li>)}</ul>
        {c.warning && <p className="hi-warn">{c.warning}</p>}
      </div>
      <dl>{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="hi-cand-odds">
        <strong>{percent(c.chance)}</strong>
        <i><span style={{ width: `${max ? (c.chance / max) * 100 : 0}%` }} /></i>
      </div>
      <button className={`hi-btn${picked ? ' on' : ''}`} aria-pressed={picked}
        aria-label={picked ? `Remove ${c.name}` : `Pick ${c.name}`} onClick={() => onPick(c)}>
        {picked ? 'Picked ✓' : 'Pick'}
      </button>
    </li>
  );
}

function PickSearch({ award, ranked, picked, onPick }) {
  const [query, setQuery] = useState('');
  const [players, setPlayers] = useState([]);
  const [failed, setFailed] = useState(false);
  const isCoach = award.key === 'coy';
  useEffect(() => {
    if (!isCoach) loadAllPlayers().then(setPlayers).catch(() => setFailed(true));
  }, [isCoach]);

  const q = query.trim().toLowerCase();
  const found = q.length < 2 ? [] : isCoach
    ? ranked.filter(c => c.name.toLowerCase().includes(q))
    : filterPlayers(players, q).map(p => ({ id: p.id, name: p.fullName, team: p.teamAbbr }));
  return (
    <div className="hi-pick-search">
      <input type="search" value={query} onChange={e => setQuery(e.target.value)}
        placeholder={isCoach ? 'Pick another coach…' : 'Pick someone else…'}
        aria-label={isCoach ? 'Search coaches' : 'Search players'} />
      {failed && <p className="hi-warn">Player search isn’t available right now.</p>}
      {found.length > 0 && (
        <ul>
          {found.slice(0, 6).map(p => {
            const c = ranked.find(x => x.id === p.id);
            return (
              <li key={p.id}>
                <button onClick={() => { if (picked?.id !== p.id) onPick(p); setQuery(''); }}>
                  <Face person={p} size={32} /> <b>{p.name}</b>
                  <span>{p.team} · {c ? percent(c.chance) : 'not a contender'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q.length >= 2 && !failed && found.length === 0 && (isCoach || players.length > 0) && (
        <p>No match for “{query}”.</p>
      )}
    </div>
  );
}

function PastWinners({ award }) {
  const history = useLoad(getAwardHistory);
  const [all, setAll] = useState(false);
  if (history.loading) return <p className="hi-fineprint">Loading past winners…</p>;
  if (history.error) {
    return <p>Couldn’t load past winners. <button className="hi-link" onClick={history.retry}>Try again</button></p>;
  }
  const rows = history.data[award.key] || [];
  const line = l => !l ? '' : l.w !== undefined ? `${l.w}-${l.l}`
    : ['pts', 'reb', 'ast'].filter(k => l[k] !== undefined).map(k => `${l[k]} ${STAT_LABELS[k]}`).join(' · ');
  return (
    <>
      <div className="hi-table-wrap">
        <table className="hi-history">
          <thead><tr><th>Season</th><th>Winner</th><th>Season stats</th><th>Model’s chance</th></tr></thead>
          <tbody>
            {(all ? rows : rows.slice(0, 10)).map(r => (
              <tr key={r.season + r.name}>
                <td>{r.season}</td>
                <td><b>{r.name}</b><small>{r.team}</small></td>
                <td>{line(r.line)}</td>
                <td>
                  {r.chance === undefined ? '–' : percent(r.chance)}
                  {r.favorite && <small>Model favored {r.favorite}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <button className="hi-link" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </>
  );
}

const STAGES = { 0.25: 'a quarter of the way', 0.5: 'halfway', 0.75: 'three quarters of the way', '1.0': 'all the way' };

function TrackRecord({ award, done }) {
  if (!award.backtest) {
    return (
      <p className="hi-note">
        The NBA doesn’t give this award, so there are no past winners to learn from. These chances
        come from a set HoopIndex formula: scoring first, then playmaking and shooting efficiency.
      </p>
    );
  }
  // Compare with how the model did at this same point in past seasons.
  const stage = Object.keys(award.backtest)
    .sort((a, b) => Math.abs(a - done) - Math.abs(b - done))[0];
  const t = award.backtest[stage];
  const right = Math.round(t.top1 * t.seasons);
  return (
    <p className="hi-note">
      Tested on {t.seasons} past seasons it hadn’t seen, using stats from {STAGES[stage]} through,
      the model’s favorite won {right} times ({Math.round(t.top1 * 100)}%), and the winner was in its top three{' '}
      {Math.round(t.top3 * 100)}% of the time.
      {award.key === 'fmvp' && ' That test already knew which team won the title.'}
      {t.top1 < 0.5 && ' This award is hard to call, so treat the odds as a rough guide.'}
    </p>
  );
}

export default function AwardDetail({ award, done, picked, onPick }) {
  const [sliders, setSliders] = useState({});
  const [more, setMore] = useState(false);
  const ranked = useMemo(() => rankCandidates(award, sliders), [award, sliders]);
  const changed = Object.values(sliders).some(v => v !== 1);
  const shown = more ? ranked : ranked.slice(0, SHOWN);
  const outside = picked && !shown.some(c => c.id === picked.id);

  return (
    <section>
      <h2 className="hi-section-title">{award.label}</h2>
      {!award.official && <p className="hi-badge">HoopIndex award, unofficial</p>}
      <TrackRecord award={award} done={done} />

      <details className="hi-adjust">
        <summary>Adjust what matters{changed ? ' (changed)' : ''}</summary>
        <div className="hi-sliders">
          {groupsOf(award).map(g => (
            <Slider key={g} {...GROUPS[g]} value={sliders[g] ?? 1}
              onChange={v => setSliders(s => ({ ...s, [g]: v }))} />
          ))}
        </div>
        <button className="hi-link" disabled={!changed} onClick={() => setSliders({})}>Reset</button>
      </details>

      {outside && (
        <p className="hi-badge">
          Your pick: {picked.name} ({picked.team}){' '}
          <button className="hi-link" onClick={() => onPick(picked)}>Remove</button>
        </p>
      )}
      {ranked.length === 0 && <p className="hi-no-results">No one qualifies for this award yet.</p>}
      <ol className="hi-cands">
        {shown.map((c, i) => (
          <Candidate key={c.id} c={c} rank={i + 1} award={award} max={ranked[0].chance}
            picked={picked?.id === c.id} onPick={onPick} />
        ))}
      </ol>
      {ranked.length > SHOWN && (
        <button className="hi-link" onClick={() => setMore(!more)}>
          {more ? 'Show top 10' : `Show ${ranked.length - SHOWN} more`}
        </button>
      )}
      <PickSearch award={award} ranked={ranked} picked={picked} onPick={onPick} />

      {award.official && (
        <>
          <h3 className="hi-section-title small">Past winners</h3>
          <PastWinners award={award} />
        </>
      )}
    </section>
  );
}
