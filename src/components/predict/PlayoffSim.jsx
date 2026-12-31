import React, { useMemo, useState } from 'react';
import { ROUNDS, chanceOfA, newPlayoffs, playAll, playRound, winsOf } from '../../playoffs';
import { percent } from '../../awardOdds';
import { logoUrl } from '../../teams';

function Side({ team, wins, won, lost, note }) {
  if (!team) return <p className="tbd"><em>–</em><b>To be decided</b></p>;
  return (
    <p className={won ? 'won' : lost ? 'lost' : ''}>
      <em>{team.seed}</em>
      <img src={logoUrl(team.abbr)} alt="" width="24" height="24" />
      <b title={team.name}>{team.abbr}</b>
      <span>{note}</span>
      <strong>{wins}</strong>
    </p>
  );
}

function Series({ s, po }) {
  const known = s.a && s.b;
  const played = Boolean(s.winner);
  const chance = !known ? null : played ? s.chance : chanceOfA(po, s);
  const w = winsOf(s);
  const score = side => (!played ? '' : s.single ? s.games[0][side] : w[side]);
  const side = (key, p) => (
    <Side team={s[key]} won={played && s.winner.abbr === s[key].abbr}
      lost={played && s.winner.abbr !== s[key].abbr}
      wins={score(key)} note={known ? percent(p) : ''} />
  );
  const upset = played && (s.winner.abbr === s.a.abbr ? chance : 1 - chance) < 0.35;
  return (
    <div className={`hi-po-series${played ? ' played' : ''}`}>
      {s.label && <small>{s.label}</small>}
      {side('a', chance)}
      {side('b', 1 - chance)}
      {upset && <small className="upset">Upset</small>}
      {played && !s.single && (
        <details>
          <summary>{s.winner.abbr} in {s.games.length}</summary>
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
    </div>
  );
}

export default function PlayoffSim({ teams, model, season }) {
  const fresh = useMemo(() => newPlayoffs({ teams, model, season }), [teams, model, season]);
  const [po, setPo] = useState(fresh);
  const over = po.done === ROUNDS.length;
  const { finals } = po;
  const w = winsOf(finals);

  return (
    <div className="hi-po">
      <p className="hi-lede">
        If the playoffs started today: the top 6 in each conference are in, and 7 through 10 meet in
        the play-in. Every series after that is a best of 7. Results change each time you run it.
      </p>
      <div className="hi-po-actions">
        <button className="hi-btn on" onClick={() => setPo(playAll(over ? fresh : po))}>
          {over ? 'Simulate again' : po.done ? 'Finish the playoffs' : 'Simulate the playoffs'}
        </button>
        {!over && (
          <button className="hi-btn" onClick={() => setPo(playRound(po))}>
            Play one round: {ROUNDS[po.done]}
          </button>
        )}
        {po.done > 0 && <button className="hi-link" onClick={() => setPo(fresh)}>Start over</button>}
      </div>

      <div aria-live="polite">
        {over && (
          <div className="hi-po-champ">
            <img src={logoUrl(finals.winner.abbr)} alt="" width="72" height="72" />
            <p>
              <small>NBA champions</small>
              <b>{finals.winner.name}</b>
              <span>Beat the {finals.loser.name} {Math.max(w.a, w.b)}-{Math.min(w.a, w.b)} in the Finals</span>
            </p>
          </div>
        )}
      </div>

      {['East', 'West'].map(c => (
        <section key={c} aria-label={`${c}ern Conference`}>
          <h3 className="hi-section-title small">{c}ern Conference</h3>
          <div className="hi-po-rounds">
            {po.conf[c].rounds.map((round, i) => (
              <div key={ROUNDS[i]}>
                <h4>{ROUNDS[i]}</h4>
                {round.map((s, j) => <Series key={j} s={s} po={po} />)}
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="hi-po-finals" aria-label="NBA Finals">
        <h3 className="hi-section-title small">NBA Finals</h3>
        <Series s={finals} po={po} />
      </section>
      <p className="hi-fineprint">
        Records set the seeds and home court. Each team’s offense and defense this season set the
        percentages, which are the chances before a game or series is played. Players expected to
        miss the playoffs are left out. The title odds below differ a little because they also play out
        the rest of the season and allow for teams getting better or worse.
      </p>
    </div>
  );
}
