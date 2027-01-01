import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getPlayerInfo, getCareerStats, getGameLog, getPlayerAwards, getShooting, getAdvancedSplits, getTeamSchedule, loadAllTeams, photoUrl, CURRENT_SEASON } from '../api';
import { useLoad } from '../hooks';
import { TEAM_THEMES } from './PlayerCard';
import ShotZoneChart from './ShotZoneChart';
import CareerHistorySection from './CareerHistorySection';

// ── helpers ──────────────────────────────────────────────────────────────────

function fmt(val, d = 1) {
  return val != null && val !== '' ? Number(val).toFixed(d) : '—';
}
function pct(val) {
  return val != null ? `${(val * 100).toFixed(1)}%` : '—';
}

function formatDate(isoOrNba) {
  if (!isoOrNba) return '';
  // NBA format: "OCT 28, 2024" or ISO
  try {
    return new Date(isoOrNba).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return isoOrNba; }
}

function computeAge(birthdate) {
  if (!birthdate) return null;
  const bd = new Date(birthdate);
  const now = new Date();
  let age = now.getFullYear() - bd.getFullYear();
  if (now < new Date(now.getFullYear(), bd.getMonth(), bd.getDate())) age--;
  return age;
}

// Build accolades list from awards data
function buildAccolades(otherAwards) {
  const list = [];

  const awdMap = otherAwards || {};
  const order = [
    'NBA Champion', 'Most Valuable Player', 'Finals MVP',
    'Defensive Player of the Year', 'Rookie of the Year',
    'Sixth Man of the Year', 'Most Improved Player',
    'All-NBA', 'All-Defensive Team', 'Scoring Champion',
  ];
  for (const key of order) {
    if (awdMap[key]) {
      list.push(`${awdMap[key].length}× ${key}`);
    }
  }
  // Any remaining awards not in the ordered list
  for (const [key, vals] of Object.entries(awdMap)) {
    if (!order.includes(key) && vals.length > 0) {
      list.push(`${vals.length > 1 ? vals.length + '× ' : ''}${key}`);
    }
  }
  return list;
}

// ── small icons ───────────────────────────────────────────────────────────────

function BackIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="14 6 8 12 14 18" />
    </svg>
  );
}
function StarIcon({ filled }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <polygon points="12 2 15 9 22.5 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 1.5 9.5 9 9" />
    </svg>
  );
}

// ── Next game ─────────────────────────────────────────────────────────────────

/** The team's current or next game, or null when none are left. */
async function loadNextGame(abbr) {
  const team = (await loadAllTeams()).find(t => t.abbreviation === abbr);
  if (!team) return null;
  return (await getTeamSchedule(team.id)).upcoming[0] || null;
}

function NextGame({ teamAbbr }) {
  const { data: game, loading, error, retry } = useLoad(useCallback(() => loadNextGame(teamAbbr), [teamAbbr]));

  if (loading) return <div className="hi-gc-next"><div className="no-game" role="status">Loading next game…</div></div>;
  if (error) return (
    <div className="hi-gc-next">
      <div className="no-game" role="alert">
        The next game didn’t load. <button className="hi-text-btn" onClick={retry}>Try again</button>
      </div>
    </div>
  );
  if (!game) return (
    <div className="hi-gc-next">
      <div className="no-game">{teamAbbr ? 'No games left on the schedule.' : 'This player isn’t on a team right now.'}</div>
    </div>
  );

  const day = new Date(game.time || `${game.date}T12:00:00`)
    .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const time = game.time
    ? new Date(game.time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : 'Time TBD';
  const logo = abbr => {
    const { ink, pop } = TEAM_THEMES[abbr] || { ink: '#5b616b', pop: '#fff' };
    return <div className="hi-gc-team"><span className="hi-gc-logo" style={{ background: ink, color: pop }}>{abbr}</span></div>;
  };

  return (
    <div className="hi-gc-next">
      <div className="hi-gc-label">{game.live ? 'Live now' : day}</div>
      <div className="hi-gc-score">
        {logo(game.away_abbr)}
        <div className="hi-gc-mid">
          <div className="hi-gc-final">{game.away_abbr} @ {game.home_abbr}</div>
          {!game.live && <div className="when" style={{ marginTop: 6 }}>{time}</div>}
        </div>
        {logo(game.home_abbr)}
      </div>
      <div className="venue" style={{ marginTop: 16 }}>
        <Link to={`/schedule/${teamAbbr}`}>Full team schedule</Link>
      </div>
    </div>
  );
}

// ── Game Card ─────────────────────────────────────────────────────────────────

function GameCard({ lastGame, teamAbbr, teamTheme }) {
  const [tab, setTab] = useState('last');

  const oppColor = '#5b616b';

  return (
    <div className="hi-gamecard">
      <div className="hi-gamecard-tabs">
        <button className={`hi-gamecard-tab${tab === 'last' ? ' active' : ''}`} onClick={() => setTab('last')}>
          Last Game
        </button>
        <button className={`hi-gamecard-tab${tab === 'next' ? ' active' : ''}`} onClick={() => setTab('next')}>
          Next Game
        </button>
      </div>

      <div className="hi-gamecard-body">
        {tab === 'last' ? (
          lastGame ? (
            <>
              <div className="hi-gc-label">Regular Season · {lastGame.date}</div>
              <div className="hi-gc-score">
                <div className="hi-gc-team">
                  <span className="hi-gc-logo" style={{ background: teamTheme.ink, color: teamTheme.pop }}>
                    {teamAbbr}
                  </span>
                </div>
                <div className="hi-gc-mid">
                  <div className="hi-gc-final">{lastGame.matchup}</div>
                  <span className={lastGame.result === 'W' ? 'hi-win-pill' : 'hi-loss-pill'}>
                    {lastGame.result === 'W' ? 'Win' : 'Loss'}
                  </span>
                </div>
                <div className="hi-gc-team">
                  <span className="hi-gc-logo" style={{ background: oppColor }}>
                    {lastGame.opp}
                  </span>
                </div>
              </div>
              <div className="hi-gc-perf">
                <div className="hi-gc-stat"><b>{lastGame.pts}</b><span>PTS</span></div>
                <div className="hi-gc-stat"><b>{lastGame.reb}</b><span>REB</span></div>
                <div className="hi-gc-stat"><b>{lastGame.ast}</b><span>AST</span></div>
                <div className="hi-gc-stat"><b>{lastGame.min}</b><span>MIN</span></div>
              </div>
            </>
          ) : (
            <div className="hi-gc-label" style={{ padding: '20px 0' }}>No recent games found.</div>
          )
        ) : (
          <NextGame teamAbbr={teamAbbr} />
        )}
      </div>
    </div>
  );
}

// ── Stat Card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, idx }) {
  const n = value != null ? Number(value) : null;
  return (
    <div className={`hi-statcard s${idx}`}>
      <div className="sc-label">{label}</div>
      <div className="sc-rule" />
      <div className="sc-val">
        {fmt(n)}
        {n != null && <sup>▲</sup>}
      </div>
    </div>
  );
}

// ── Loading skeleton ──────────────────────────────────────────────────────────

function LoadingState() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 16 }}>
      <div style={{ width: 40, height: 40, border: '4px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      <p style={{ color: 'var(--hi-ink-400)', fontSize: 14 }}>Loading player data…</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function PlayerPage({ isFavorite, onToggleFavorite }) {
  const { id } = useParams();
  const playerId = Number(id);

  const [info, setInfo]             = useState(null);
  const [headline, setHeadline]     = useState(null);
  const [gameLog, setGameLog]       = useState([]);
  const [otherAwards, setOtherAwards]   = useState({});
  const [seasons, setSeasons]           = useState([]);
  const [careerTotals, setCareerTotals] = useState(null);
  const [advancedSplits, setAdvancedSplits] = useState([]);
  const [shooting, setShooting]       = useState(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [imgFailed, setImgFailed]   = useState(false);

  // Scroll-driven animation — must be declared before early returns (Rules of Hooks).
  // Updates opacity/transform on every scroll frame so elements slide in/out
  // continuously with scroll position rather than snapping on first entry.
  useEffect(() => {
    if (!info) return;

    let raf = null;

    const update = () => {
      const sy = window.scrollY;
      const vh = window.innerHeight;

      // ── Hero photo: parallax (moves down at 22 % of scroll speed) ──
      const photo = document.querySelector('.hi-hero-photo-full');
      if (photo) {
        photo.style.transform = `translateX(-50%) translateY(${sy * 0.22}px)`;
      }

      // ── Name overlay: fades + drifts down as hero leaves viewport ──
      const nameEl = document.querySelector('.hi-hero-name-overlay');
      if (nameEl) {
        const t = Math.min(1, sy / (vh * 0.55));
        nameEl.style.opacity  = String(1 - t);
        nameEl.style.transform = `translateY(${sy * 0.16}px)`;
      }

      // ── Scroll cue: fades after first 160 px ──
      const cue = document.querySelector('.hi-scroll-cue');
      if (cue) cue.style.opacity = String(Math.max(0, 1 - sy / 160));

      // ── Reveal elements: appear from below, disappear upward ──
      document.querySelectorAll('.scroll-reveal').forEach(el => {
        const rect = el.getBoundingClientRect();

        // How far element has entered from the bottom (0 = just entering, 1 = fully in)
        const enterT = Math.max(0, Math.min(1, (vh - rect.top) / 200));
        // How far element has exited upward (0 = still visible, 1 = gone)
        const exitT  = Math.max(0, Math.min(1, -rect.bottom / 160));

        if (exitT > 0) {
          // Sliding up and out
          el.style.opacity   = String(1 - exitT);
          el.style.transform = `translateY(${-36 * exitT}px)`;
        } else {
          // Sliding up and in from below
          el.style.opacity   = String(enterT);
          el.style.transform = `translateY(${40 * (1 - enterT)}px)`;
        }
      });
    };

    const onScroll = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    update(); // set initial state

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [info]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null); setInfo(null);
    setHeadline(null); setGameLog([]); setImgFailed(false); setShooting(null);
    setSeasons([]); setCareerTotals(null); setAdvancedSplits([]);

    async function load() {
      try {
        const [profileRes, logRes, awardsRes, careerRes, shotRes, advRes] = await Promise.allSettled([
          getPlayerInfo(id),
          getGameLog(id),
          getPlayerAwards(id),
          getCareerStats(id),
          getShooting(id),
          getAdvancedSplits(id),
        ]);
        if (cancelled) return;

        if (profileRes.status === 'fulfilled') {
          setInfo(profileRes.value.info);
          setHeadline(profileRes.value.headline);
        } else {
          throw profileRes.reason;
        }
        if (logRes.status === 'fulfilled')    setGameLog(logRes.value);
        if (awardsRes.status === 'fulfilled') {
          setOtherAwards(awardsRes.value.otherAwards);
        }
        if (careerRes.status === 'fulfilled') {
          setSeasons(careerRes.value.seasons);
          setCareerTotals(careerRes.value.careerTotals);
        }
        if (shotRes.status === 'fulfilled' && !shotRes.value.error) setShooting(shotRes.value);
        if (advRes.status === 'fulfilled') setAdvancedSplits(advRes.value);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id]);

  if (loading) return <LoadingState />;
  if (error) return (
    <div style={{ textAlign: 'center', padding: '80px 20px', color: '#e55' }}>
      <p>{error}</p>
      <Link to="/players" style={{ color: '#f97316', marginTop: 16, display: 'inline-block' }}>← Back to Search</Link>
    </div>
  );
  if (!info) return null;

  // ── derive display values ──────────────────────────────────────────────────
  const abbr   = info.TEAM_ABBREVIATION || '';
  const theme  = TEAM_THEMES[abbr] || { ink: '#1a1a2e', pop: '#f97316', tint: '#f5f5f5' };
  const teamFull = [info.TEAM_CITY, info.TEAM_NAME].filter(Boolean).join(' ') || 'Free Agent';

  const ppg = headline?.PTS ?? null;
  const rpg = headline?.REB ?? null;
  const apg = headline?.AST ?? null;

  // Last game from game log
  let lastGame = null;
  if (gameLog.length > 0) {
    const g = gameLog[0];
    const isHome = g.MATCHUP?.includes('vs');
    const parts  = g.MATCHUP?.split(isHome ? 'vs.' : '@') ?? [];
    const opp    = (parts[1] ?? '').trim();
    lastGame = {
      result:  g.WL,
      matchup: g.MATCHUP,
      opp,
      pts: g.PTS,
      reb: g.REB,
      ast: g.AST,
      min: typeof g.MIN === 'string' ? g.MIN.split(':')[0] : g.MIN,
      date: g.GAME_DATE,
    };
  }

  // Bio fields
  const age     = computeAge(info.BIRTHDATE);
  const born    = info.BIRTHDATE ? formatDate(info.BIRTHDATE) : '—';
  const draftStr = info.DRAFT_YEAR && info.DRAFT_YEAR !== 'Undrafted'
    ? `${info.DRAFT_YEAR} · Rd ${info.DRAFT_ROUND}, Pick ${info.DRAFT_NUMBER}`
    : 'Undrafted';
  const expStr  = info.SEASON_EXP != null ? `${info.SEASON_EXP} Year${info.SEASON_EXP !== 1 ? 's' : ''}` : '—';

  const accolades = buildAccolades(otherAwards);

  const favoured = isFavorite(playerId);
  const favPlayer = {
    id: playerId,
    fullName: info.DISPLAY_FIRST_LAST,
    teamAbbr: abbr,
    teamCity: info.TEAM_CITY || '',
    teamName: info.TEAM_NAME || '',
    isActive: info.ROSTERSTATUS === 'Active',
    jersey: info.JERSEY,
    position: info.POSITION,
    ppg, rpg, apg,
  };

  return (
    <div
      className="hi-detail"
      style={{ '--ink': theme.ink, '--pop': theme.pop, '--tint': theme.tint }}
    >
      {/* ── FULL-VIEWPORT HERO ── */}
      <section className="hi-stage hi-stage-hero">
        {/* top bar */}
        <div className="hi-hero-topbar">
          <Link to="/players" className="hi-back-btn">
            <BackIcon /> All players
          </Link>
          <button
            className={`hi-fav-chip${favoured ? ' on' : ''}`}
            onClick={() => onToggleFavorite(favPlayer)}
          >
            <StarIcon filled={favoured} />
            {favoured ? 'Favourited' : 'Favourite'}
          </button>
        </div>

        {/* decorative background */}
        <div className="hi-stage-wordmark" aria-hidden="true">{info.TEAM_NAME}</div>
        <div className="hi-stage-ring"    aria-hidden="true" />
        <div className="hi-hero-jersey-bg" aria-hidden="true">
          {info.JERSEY ? `#${info.JERSEY}` : ''}
        </div>

        {/* player photo — large, bottom-anchored, centered */}
        <div className="hi-hero-photo-full" aria-hidden={imgFailed}>
          {!imgFailed ? (
            <img
              src={photoUrl(playerId)}
              alt={info.DISPLAY_FIRST_LAST}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div style={{
              height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
              fontFamily: 'var(--font-display)', fontWeight: 800, fontStyle: 'italic',
              fontSize: 'clamp(140px,18vw,220px)', color: 'color-mix(in srgb,var(--ink) 14%,transparent)',
              paddingBottom: '0.05em',
            }}>
              {info.JERSEY ?? ''}
            </div>
          )}
        </div>

        {/* bottom gradient + name overlay */}
        <div className="hi-hero-bottom-fade" aria-hidden="true" />
        <div className="hi-hero-name-overlay">
          <h1>
            <span>{info.FIRST_NAME}</span>
            <span>{info.LAST_NAME}</span>
          </h1>
          <div className="hi-hero-team-line">
            <span className="hi-team-badge">{abbr || '?'}</span>
            <b>{teamFull}</b>
            {info.POSITION && <span>· {info.POSITION}</span>}
            {info.JERSEY   && <span>· #{info.JERSEY}</span>}
          </div>
        </div>

        {/* scroll cue */}
        <div className="hi-scroll-cue" aria-hidden="true">
          <span>Scroll for stats</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </section>

      {/* ── POST-HERO: quick-stats bar ── */}
      <div style={{ background: 'var(--hi-bg)', padding: '48px clamp(20px,4vw,56px) 0' }}>
        <div style={{ maxWidth: 'var(--hi-maxw)', margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: 32 }}>

          {/* quick bio chips */}
          <div className="scroll-reveal" style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            {[
              { label: 'Height',   val: info.HEIGHT },
              { label: 'Weight',   val: info.WEIGHT ? `${info.WEIGHT} lbs` : null },
              { label: 'Age',      val: age != null ? `${age} yrs` : null },
              { label: 'Draft',    val: draftStr },
              { label: 'Experience', val: expStr },
            ].filter(({ val }) => val).map(({ label, val }) => (
              <div key={label} style={{ textAlign: 'center' }}>
                <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 20, color: 'var(--hi-ink-900)' }}>{val}</p>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--hi-ink-400)', marginTop: 4 }}>{label}</p>
              </div>
            ))}
          </div>

          {/* last game card */}
          <div className="scroll-reveal delay-1" style={{ flex: '1 1 320px', maxWidth: 420 }}>
            <GameCard lastGame={lastGame} teamAbbr={abbr} teamTheme={theme} />
          </div>
        </div>
      </div>

      {/* ── DECK ── */}
      <section className="hi-deck" style={{ marginTop: 56 }}>
        {/* stat trio */}
        <div className="hi-statrow scroll-reveal">
          <StatCard label="Points / Game"   value={ppg} idx={0} />
          <StatCard label="Rebounds / Game" value={rpg} idx={1} />
          <StatCard label="Assists / Game"  value={apg} idx={2} />
        </div>

        <div className="hi-deck-inner">
          {/* bio table */}
          <dl className="hi-bio-table scroll-reveal">
            <div className="hi-bio-row"><dt>Born</dt>      <dd>{born}</dd></div>
            <div className="hi-bio-row"><dt>Age</dt>       <dd>{age != null ? `${age} years` : '—'}</dd></div>
            <div className="hi-bio-row"><dt>Birthplace</dt><dd>{info.BIRTHPLACE || '—'}</dd></div>
            <div className="hi-bio-row"><dt>School</dt>    <dd>{info.SCHOOL  || '—'}</dd></div>
            <div className="hi-bio-row"><dt>Experience</dt><dd>{expStr}</dd></div>
            <div className="hi-bio-row"><dt>Draft</dt>     <dd>{draftStr}</dd></div>
          </dl>

          <div className="hi-deck-right scroll-reveal delay-1">
            {accolades.length > 0 && (
              <div className="hi-accolades">
                <h4>Career Accolades</h4>
                <ul>{accolades.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </div>
            )}
          </div>
        </div>

        {/* Shot zone chart — below bio/accolades */}
        <div className="scroll-reveal" style={{
          maxWidth: 520, margin: '56px auto 56px',
          background: 'var(--hi-panel)',
          border: '1px solid var(--hi-line)',
          borderRadius: 'var(--hi-radius)',
          padding: '28px 24px 24px',
        }}>
          <h3 style={{
            margin: '0 0 20px',
            fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18,
            textTransform: 'uppercase', letterSpacing: '0.04em',
            color: 'var(--hi-ink-900)',
          }}>
            Shooting by Range
          </h3>
          {shooting ? (
            <ShotZoneChart
              two={shooting.two}
              three={shooting.three}
              season={shooting.season}
              theme={theme}
            />
          ) : (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--hi-ink-400)', fontSize: 14 }}>
              No shooting data available.
            </div>
          )}
        </div>

        {/* Career stats history — every season on record */}
        <div className="scroll-reveal" style={{ maxWidth: 'var(--hi-maxw)', margin: '0 auto 56px' }}>
          <CareerHistorySection
            seasons={seasons}
            careerTotals={careerTotals}
            advancedSplits={advancedSplits}
            currentSeason={CURRENT_SEASON}
            theme={theme}
          />
        </div>
      </section>
    </div>
  );
}
