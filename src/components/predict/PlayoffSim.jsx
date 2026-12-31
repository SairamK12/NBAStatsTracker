import React, { useEffect, useMemo, useState } from 'react';
import {
  CONFS, ROUNDS, bracketOf, currentRound, nextGame, playAll, playGame, playNight, playRound,
  playSeries, seriesChance, setUpPlayoffs,
} from '../../playoffs';
import { percent } from '../../awardOdds';
import { logoUrl } from '../../teams';

const SAVE_KEY = 'nba-tracker-playoff-sim';

/** Games played so far, kept in this browser while the seeds stay the same. */
function useRun(setup) {
  const [games, setGames] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      return saved?.key === setup.key ? saved.games : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ key: setup.key, games }));
  }, [setup, games]);
  return [games, setGames];
}

function statusOf(s) {
  const { a, b } = s.wins;
  if (s.winner) return s.single ? `${s.winner.abbr} win` : `${s.winner.abbr} win ${Math.max(a, b)}-${Math.min(a, b)}`;
  if (a === b) return `Tied ${a}-${b}`;
  return `${(a > b ? s.a : s.b).abbr} lead ${Math.max(a, b)}-${Math.min(a, b)}`;
}

function Side({ s, side, chance }) {
  const team = s[side];
  if (!team) return <p className="tbd"><em>–</em><b>To be decided</b></p>;
  const won = s.winner?.abbr === team.abbr;
  const score = s.single ? s.games[0]?.[side] : s.games.length ? s.wins[side] : '';
  return (
    <p className={won ? 'won' : s.winner ? 'lost' : ''}>
      <em>{team.seed}</em>
      <img src={logoUrl(team.abbr)} alt="" width="24" height="24" />
      <b title={team.name}>{team.abbr}</b>
      <span>{chance}</span>
      <strong>{score}</strong>
    </p>
  );
}

function Series({ s, setup, onGame, onSeries }) {
  const known = s.a && s.b;
  // Finished series show the chance they started with; live ones update.
  const chance = known ? seriesChance(setup, s, s.winner ? undefined : s.wins) : null;
  const upset = s.winner && (s.winner.abbr === s.a.abbr ? chance : 1 - chance) < 0.35;
  const next = s.ready ? nextGame(setup, s) : null;
  const name = known ? `${s.a.abbr} against ${s.b.abbr}` : '';
  return (
    <article className={`hi-po-series${s.winner ? ' played' : ''}${s.ready ? ' live' : ''}`} data-series={s.id}>
      {s.label && <small>{s.label}</small>}
      <Side s={s} side="a" chance={known ? percent(chance) : ''} />
      <Side s={s} side="b" chance={known ? percent(1 - chance) : ''} />
      {upset && <small className="upset">Upset</small>}
      {s.games.length > 0 && !s.single && (
        <details>
          <summary>{statusOf(s)}</summary>
          <ol>
            {s.games.map((g, i) => (
              <li key={i}>
                <span>Game {i + 1} at {(g.home === 'A' ? s.a : s.b).abbr}</span>
                <span>{s.a.abbr} {g.a}, {s.b.abbr} {g.b}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      {next && (
        <>
          {!s.single && (
            <small>
              Game {next.number} at {next.host.abbr}: {next.chanceA >= 0.5
                ? `${s.a.abbr} ${percent(next.chanceA)}` : `${s.b.abbr} ${percent(1 - next.chanceA)}`}
            </small>
          )}
          <div className="hi-po-sim">
            <button onClick={() => onGame(s.id)} aria-label={`Sim game, ${name}`}>Sim game</button>
            {!s.single && (
              <button onClick={() => onSeries(s.id)} aria-label={`Sim series, ${name}`}>Sim series</button>
            )}
          </div>
        </>
      )}
    </article>
  );
}

export default function PlayoffSim({ teams, model, season }) {
  const setup = useMemo(() => setUpPlayoffs({ teams, model, season }), [teams, model, season]);
  const [games, setGames] = useRun(setup);
  const [view, setView] = useState('East');   // phones show one bracket at a time
  const bracket = useMemo(() => bracketOf(setup, games), [setup, games]);
  const list = Object.values(bracket);
  const round = currentRound(setup, games);
  const { finals } = bracket;
  const started = Object.keys(games).length > 0;

  const update = next => {
    setGames(next);
    const now = currentRound(setup, next);
    if (now === 4 || now === null) setView('Finals');
  };
  const card = s => (
    <Series key={s.id} s={s} setup={setup}
      onGame={id => update(playGame(setup, games, id))}
      onSeries={id => update(playSeries(setup, games, id))} />
  );

  return (
    <div className="hi-po" data-view={view}>
      <p className="hi-lede">
        If the playoffs started today, this would be the bracket. Sim a game or series on its own
        card, or use the buttons below to move everyone along together.
      </p>

      <div className="hi-po-bar">
        <p><small>{round === null ? 'Season complete' : 'Now playing'}</small>
          <b>{round === null ? `${finals.winner.name} are champions` : ROUNDS[round]}</b></p>
        <div>
          {round === null
            ? <button className="hi-btn on" onClick={() => update(playAll(setup, {}))}>Sim again</button>
            : (
              <>
                <button className="hi-btn" onClick={() => update(playNight(setup, games))}>Sim next games</button>
                <button className="hi-btn" onClick={() => update(playRound(setup, games))}>Sim round</button>
                <button className="hi-btn on" onClick={() => update(playAll(setup, games))}>Sim playoffs</button>
              </>
            )}
          {started && (
            <button className="hi-link" onClick={() => { setGames({}); setView('East'); }}>Start over</button>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {finals.winner && (
          <div className="hi-po-champ">
            <img src={logoUrl(finals.winner.abbr)} alt="" width="72" height="72" />
            <p>
              <small>NBA champions</small>
              <b>{finals.winner.name}</b>
              <span>
                Beat the {finals.loser.name} {Math.max(finals.wins.a, finals.wins.b)}-{Math.min(finals.wins.a, finals.wins.b)} in the Finals
              </span>
            </p>
          </div>
        )}
      </div>

      <div className="hi-tabs hi-po-views" role="group" aria-label="Choose a bracket">
        {[...CONFS, 'Finals'].map(v => (
          <button key={v} className={v === view ? 'on' : ''} aria-pressed={v === view} onClick={() => setView(v)}>{v}</button>
        ))}
      </div>

      {CONFS.map(c => (
        <section key={c} className={`hi-po-conf ${c.toLowerCase()}`} aria-label={`${c}ern Conference bracket`}>
          <h3>{c}ern Conference</h3>
          <div className="hi-po-rounds">
            {[0, 1, 2, 3].map(r => (
              <div key={r} className={r === round ? 'now' : ''}>
                <h4>{ROUNDS[r]}</h4>
                <div className={`hi-po-col r${r}`}>
                  {list.filter(s => s.conf === c && s.round === r).map(s => <div key={s.id}>{card(s)}</div>)}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="hi-po-conf finals" aria-label="NBA Finals">
        <h3>NBA Finals</h3>
        {card(finals)}
      </section>

      <p className="hi-fineprint">
        Records set the seeds and home court. Each team’s offense and defense this season decide the
        chances, which update as a series goes on. Finished series show the chances they started with.
        Players expected to miss the playoffs are left out. The title odds below differ a little
        because they also play out the rest of the season. Your progress saves in this browser until
        the seeds change.
      </p>
    </div>
  );
}
