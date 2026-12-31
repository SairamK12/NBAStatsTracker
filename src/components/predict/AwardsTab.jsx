import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { getAwardOdds, CURRENT_SEASON } from '../../api';
import { useBallot, useLoad } from '../../hooks';
import { rankCandidates, percent } from '../../awardOdds';
import AwardDetail from './AwardDetail';
import Ballot from './Ballot';
import { Face, LoadState } from './shared';

export default function AwardsTab() {
  const odds = useLoad(getAwardOdds);
  const { ballot, pick, clear } = useBallot(CURRENT_SEASON);
  const [params, setParams] = useSearchParams();
  const open = key => setParams(key ? { award: key } : {});

  if (!odds.data) return <LoadState {...odds} what="award odds" />;
  const { awards, ready, season } = odds.data;
  if (!ready) {
    return (
      <p className="hi-no-results">
        Award odds open once every team has played 10 games of the {season} season.
      </p>
    );
  }

  const current = awards.find(a => a.key === params.get('award'));
  if (current) {
    return (
      <>
        <nav className="hi-pills" aria-label="Awards">
          <button onClick={() => open(null)}>← All awards</button>
          {awards.map(a => (
            <button key={a.key} className={a === current ? 'on' : ''}
              aria-current={a === current ? 'true' : undefined} onClick={() => open(a.key)}>
              {a.label}{ballot[a.key] ? ' ✓' : ''}
            </button>
          ))}
        </nav>
        <AwardDetail key={current.key} award={current} done={odds.data.done} picked={ballot[current.key]}
          onPick={c => pick(current.key, c)} />
      </>
    );
  }

  return (
    <>
      <h2 className="hi-section-title first">Make your predictions</h2>
      <p className="hi-lede">
        Pick who you think wins each award at the end of the season. The percentages are the model’s
        odds, based on past winners.
      </p>
      <Ballot awards={awards} ballot={ballot} onOpen={open} onClear={clear} />
      <div className="hi-award-grid">
        {awards.map(a => {
          const ranked = rankCandidates(a);
          const mine = ballot[a.key];
          const top = ranked.slice(0, 3);
          // A pick from outside the top three takes the last row, so it always shows.
          if (mine && !top.some(c => c.id === mine.id)) {
            top[Math.min(top.length, 2)] = ranked.find(c => c.id === mine.id) || { ...mine, chance: 0 };
          }
          return (
            <section key={a.key} className={`hi-award-card${mine ? ' done' : ''}`} aria-label={a.label}>
              <h3 className="hi-award-name">
                {a.label}
                {!a.official && <i>HoopIndex award, unofficial</i>}
              </h3>
              {top.length === 0 && <small className="hi-award-next">No one qualifies yet.</small>}
              <ul>
                {top.map(c => {
                  const on = mine?.id === c.id;
                  return (
                    <li key={c.id} className={on ? 'picked' : ''}>
                      <Face person={c} size={44} />
                      <span><b>{c.name}</b><small>{c.team} · {percent(c.chance)}</small></span>
                      <button className={`hi-btn${on ? ' on' : ''}`} aria-pressed={on}
                        aria-label={on ? `Remove ${c.name}` : `Pick ${c.name} for ${a.label}`}
                        onClick={() => pick(a.key, c)}>
                        {on ? 'Picked ✓' : 'Pick'}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button className="hi-link" onClick={() => open(a.key)}>
                {a.key === 'coy' ? 'More coaches, odds and past winners →' : 'More players, odds and past winners →'}
              </button>
            </section>
          );
        })}
      </div>
      <p className="hi-fineprint">
        Odds come from past winners and this season’s stats, records and injuries. They can’t see
        storylines or how voters feel. For fun, not betting advice.
      </p>
    </>
  );
}
