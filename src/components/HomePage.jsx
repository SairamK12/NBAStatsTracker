import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getHome, getLeaders, photoUrl } from '../api';
import { useLoad } from '../hooks';
import { startMotion, wantsMotion } from '../motion';
import { logoUrl, teamFill } from '../teams';
import BoxScoreModal from './BoxScoreModal';

const STATS = [['PTS', 'Points'], ['REB', 'Rebounds'], ['AST', 'Assists'], ['STL', 'Steals']];
const LABEL = Object.fromEntries(STATS);

const shortDate = date => new Date(`${date}T12:00:00`)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const Logo = ({ abbr, size }) => (
  <img className="hi-home-logo" src={logoUrl(abbr)} alt="" width={size} height={size} />
);
const colors = abbr => ({ '--team': teamFill(abbr) });

/** A number that counts up, then lands, the first time it's seen. */
function Count({ value, digits = 0 }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    // Changing the text in place doesn't count as new content to startMotion.
    const text = el.firstChild;
    if (!wantsMotion()) return undefined;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = now => {
        const t = Math.min(1, (now - start) / 800);
        text.data = (value * (1 - (1 - t) ** 3)).toFixed(digits);
        if (t < 1) frame = requestAnimationFrame(step);
        else el.classList.add('landed');
      };
      frame = requestAnimationFrame(step);
    }, { rootMargin: '0px 0px -12% 0px' });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      text.data = value.toFixed(digits);
    };
  }, [value, digits]);

  return <strong ref={ref}>{value.toFixed(digits)}</strong>;
}

function Photo({ id }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <span className="hi-home-photo" />
    : <img className="hi-home-photo" src={photoUrl(id)} alt="" onError={() => setFailed(true)} />;
}

function BoxScoreButton({ game, onOpen }) {
  return (
    <button className="hi-home-link" onClick={() => onOpen(game)}
      aria-label={`Box score, ${game.away.name} at ${game.home.name}`}>Box score</button>
  );
}

const sidesOf = game => [game.away, game.home]
  .map((t, i, both) => ({ ...t, won: t.score > both[1 - i].score }));

function TopGame({ game, onOpen }) {
  const margin = Math.abs(game.home.score - game.away.score);
  return (
    <article className="hi-home-top" data-piece data-tilt="4">
      <div className="hi-home-score">
        {sidesOf(game).map(t => (
          <div key={t.abbr} className={t.won ? 'won' : 'lost'} style={colors(t.abbr)}>
            <Logo abbr={t.abbr} size="84" />
            <p><b>{t.name}</b><span>{t.record}</span></p>
            <Count value={t.score} />
          </div>
        ))}
        <footer>
          <span>Final, {shortDate(game.date)}. Decided by {margin} {margin === 1 ? 'point' : 'points'}.</span>
          <BoxScoreButton game={game} onOpen={onOpen} />
        </footer>
      </div>
      {game.leaders.length > 0 && (
        <div className="hi-home-stars">
          {game.leaders.map(l => (
            <Link key={l.stat} to={`/player/${l.id}`} style={colors(l.team)}>
              <span><em>{LABEL[l.stat]}</em><Count value={l.value} /></span>
              <span><Photo id={l.id} /><span><b>{l.name}</b><small>{l.team}</small></span></span>
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}

function GameCard({ game, onOpen }) {
  return (
    <article className="hi-home-card" data-piece data-tilt="9">
      <header><span>Final, {shortDate(game.date)}</span><BoxScoreButton game={game} onOpen={onOpen} /></header>
      {sidesOf(game).map(t => (
        <p key={t.abbr} className={t.won ? 'won' : 'lost'} style={colors(t.abbr)}>
          <Logo abbr={t.abbr} size="42" /><b>{t.name} <small>{t.record}</small></b><Count value={t.score} />
        </p>
      ))}
      <ul>
        {game.leaders.map(l => (
          <li key={l.stat}>
            <span>{LABEL[l.stat]}</span>
            <Link to={`/player/${l.id}`}>{l.name} <small>{l.team}</small></Link>
            <strong>{l.value}</strong>
          </li>
        ))}
      </ul>
    </article>
  );
}

function Leaders({ stat, label, players }) {
  const [first, ...rest] = players.slice(0, 5);
  if (!first) return null;
  const line = p => <Link to={`/player/${p.PLAYER_ID}`}>{p.PLAYER} <small>{p.TEAM}</small></Link>;
  return (
    <section data-piece>
      <h3>{label} per game</h3>
      <div data-tilt="15" style={colors(first.TEAM)}>
        <Photo id={first.PLAYER_ID} /><Count value={first[stat]} digits={1} />
      </div>
      <ol>
        {[first, ...rest].map((p, i) => (
          <li key={p.PLAYER_ID}>
            <span>{i + 1}</span>{line(p)}{i > 0 && <strong>{p[stat].toFixed(1)}</strong>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Problem({ what, retry }) {
  return (
    <p className="hi-home-problem" role="alert">
      {what} didn’t load. <button className="hi-home-link" onClick={retry}>Try again</button>
    </p>
  );
}

const Loading = ({ what, height }) => (
  <p className="hi-home-loading" role="status" style={{ minHeight: height }}>Loading {what}…</p>
);

export default function HomePage() {
  const home = useLoad(getHome);
  const leaders = useLoad(getLeaders);
  const [open, setOpen] = useState(null);
  const page = useRef(null);
  const { featured = [], upcoming = [], today } = home.data || {};
  const [top, ...others] = featured;

  useLayoutEffect(() => startMotion(page.current), []);

  return (
    <div className="hi-home">
      <div className="hi-home-page" ref={page}>
        <section>
          <header><h1>Featured games</h1><Link to="/schedule">All scores</Link></header>
          {home.loading && <Loading what="games" height={700} />}
          {home.error && <Problem what="Games" retry={home.retry} />}
          {home.data && !top && <p className="hi-home-problem">No games have been played yet this season.</p>}
          {top && <TopGame game={top} onOpen={setOpen} />}
          {others.length > 0 && (
            <div className="hi-home-cards">
              {others.map(g => <GameCard key={g.game_id} game={g} onOpen={setOpen} />)}
            </div>
          )}
        </section>

        <section>
          <header><h2>Season leaders</h2><Link to="/stats">All stats</Link></header>
          {leaders.loading && <Loading what="leaders" height={400} />}
          {leaders.error && <Problem what="Season leaders" retry={leaders.retry} />}
          {leaders.data && (
            <div className="hi-home-leaders">
              {STATS.map(([stat, label]) => (
                <Leaders key={stat} stat={stat} label={label} players={leaders.data[stat]?.players || []} />
              ))}
            </div>
          )}
        </section>

        {upcoming.length > 0 && (
          <section>
            <header>
              <h2>{upcoming[0].date === today ? 'Today’s games' : `Next games, ${shortDate(upcoming[0].date)}`}</h2>
              <Link to="/predict?tab=games">Predictions</Link>
            </header>
            <ul className="hi-home-next">
              {upcoming.map(g => (
                <li key={g.game_id} data-piece>
                  <p>{[g.away, g.home].map(t => <span key={t} style={colors(t)}><Logo abbr={t} size="32" />{t}</span>)}</p>
                  <b className={g.live ? 'live' : ''}>
                    {g.live ? 'Live now' : new Date(g.time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                  </b>
                </li>
              ))}
            </ul>
            <p className="hi-home-small">Away team listed first. Times are in your time zone.</p>
          </section>
        )}
      </div>

      {open && (
        <BoxScoreModal
          gameId={open.game_id}
          fallbackGame={{ ...open, home_score: open.home.score, away_score: open.away.score }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
