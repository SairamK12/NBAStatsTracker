import React, { useMemo, useRef, useState } from 'react';
import { getGamePredictor } from '../../api';
import { useLoad } from '../../hooks';
import { listedOut, predict } from '../../predictor';
import { percent } from '../../awardOdds';
import { matchColors, logoUrl } from '../../teams';
import MatchupDetail from './MatchupDetail';
import PlayoffSim from './PlayoffSim';
import TitleOdds from './TitleOdds';
import { LoadState } from './shared';

const dayName = date => new Date(`${date}T12:00:00`)
  .toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

function GameCard({ g, home, away, model, active, onOpen }) {
  const r = predict({
    teamA: away, teamB: home, home: g.neutral ? 'neutral' : 'B', model,
    outIds: new Set([...listedOut(home), ...listedOut(away)]),
    tiredA: g.awayTired, tiredB: g.homeTired,
  });
  const [ca, cb] = matchColors(away.abbr, home.abbr);
  return (
    <button className={`hi-game${active ? ' on' : ''}`} onClick={onOpen}>
      <small>{new Date(g.time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</small>
      {[[away, r.winProbA], [home, r.winProbB]].map(([t, p]) => (
        <span key={t.abbr} className={p >= 0.5 ? 'fav' : ''}>
          <img src={logoUrl(t.abbr)} alt="" width="24" height="24" />
          <b>{t.abbr}</b><em>{t.wins}-{t.losses}</em><strong>{percent(p)}</strong>
        </span>
      ))}
      <i style={{ background: `linear-gradient(90deg, ${ca} ${r.winProbA * 100}%, ${cb} 0)` }} />
    </button>
  );
}

function TeamSelect({ label, value, exclude, teams, onChange }) {
  return (
    <label className="hi-field">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>
        <option value="">Choose a team</option>
        {teams.filter(t => t.abbr !== exclude).map(t => (
          <option key={t.abbr} value={t.abbr}>{t.name}</option>
        ))}
      </select>
    </label>
  );
}

const EMPTY = { a: '', b: '', home: 'A', gameId: null, tiredA: false, tiredB: false };

export default function GamesTab() {
  const games = useLoad(getGamePredictor);
  const [match, setMatch] = useState(EMPTY);
  const detail = useRef(null);
  const byAbbr = useMemo(
    () => Object.fromEntries((games.data?.teams || []).map(t => [t.abbr, t])), [games.data]);

  if (!games.data) return <LoadState {...games} what="games" />;
  const { teams, upcoming, model, ready, season } = games.data;
  if (!ready) {
    return <p className="hi-no-results">Game predictions open once every team has played 10 games.</p>;
  }

  function openGame(g) {
    setMatch({
      a: g.away, b: g.home, home: g.neutral ? 'neutral' : 'B', gameId: g.id,
      tiredA: g.awayTired, tiredB: g.homeTired,
    });
    setTimeout(() => detail.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }
  const choose = change => setMatch(m => ({ ...EMPTY, a: m.a, b: m.b, ...change }));
  const teamA = byAbbr[match.a];
  const teamB = byAbbr[match.b];
  const days = [...new Set(upcoming.map(g => g.date))];
  const t = model.backtest;

  return (
    <>
      <nav className="hi-pills" aria-label="On this page">
        {[['playoffs', 'Playoff simulator'], ['title-odds', 'Title odds'], ['matchup', 'Any matchup']].map(([id, text]) => (
          <button key={id} onClick={() => document.getElementById(id).scrollIntoView({ behavior: 'smooth' })}>
            {text}
          </button>
        ))}
      </nav>
      <h2 className="hi-section-title">Upcoming games</h2>
      {days.length === 0 && <p className="hi-lede">No regular-season games are coming up. Try a custom matchup below.</p>}
      {days.map(d => (
        <div key={d}>
          <p className="hi-results-meta">{dayName(d)}</p>
          <div className="hi-games">
            {upcoming.filter(g => g.date === d).map(g => (
              <GameCard key={g.id} g={g} home={byAbbr[g.home]} away={byAbbr[g.away]} model={model}
                active={match.gameId === g.id} onOpen={() => openGame(g)} />
            ))}
          </div>
        </div>
      ))}

      <div ref={detail} id="matchup" className="hi-anchor">
        <h2 className="hi-section-title">Any matchup</h2>
        <div className="hi-matchup-pick">
          <TeamSelect label="First team" value={match.a} exclude={match.b} teams={teams}
            onChange={a => choose({ a })} />
          <span>vs</span>
          <TeamSelect label="Second team" value={match.b} exclude={match.a} teams={teams}
            onChange={b => choose({ b })} />
        </div>
        {teamA && teamB
          ? (
            <MatchupDetail key={`${match.a}-${match.b}-${match.gameId}`} teamA={teamA} teamB={teamB}
              teams={teams} model={model} start={match} />
          )
          : <p className="hi-lede">Choose two teams, or tap a game above.</p>}
      </div>

      <h2 id="playoffs" className="hi-section-title hi-anchor">Playoff simulator</h2>
      <PlayoffSim teams={teams} model={model} season={season} />

      <h2 id="title-odds" className="hi-section-title hi-anchor">Title odds</h2>
      <TitleOdds />
      <p className="hi-fineprint">
        Tested on {t.games.toLocaleString()} games from {t.seasons} past NBA seasons, the model picked the
        winner {Math.round(t.accuracy * 100)}% of the time. Always picking the home team was right{' '}
        {Math.round(t.home_baseline * 100)}% of the time. For fun, not betting advice.
      </p>
    </>
  );
}
