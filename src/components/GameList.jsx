import React from 'react';
import { TEAM_THEMES } from './PlayerCard';

function GameRow({ game, onSelect }) {
  const homeTheme = TEAM_THEMES[game.home_abbr] || { ink: '#334155', pop: '#94a3b8' };
  const awayTheme = TEAM_THEMES[game.away_abbr] || { ink: '#334155', pop: '#94a3b8' };
  const hasScore  = game.home_score != null && game.away_score != null;
  const homeWon   = hasScore && game.home_score > game.away_score;
  const awayWon   = hasScore && game.away_score > game.home_score;

  return (
    <div
      onClick={() => hasScore && onSelect && onSelect(game)}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '14px 20px',
        borderBottom: '1px solid var(--hi-line)',
        cursor: hasScore && onSelect ? 'pointer' : 'default',
        transition: 'background 0.12s',
      }}
      onMouseEnter={e => { if (hasScore && onSelect) e.currentTarget.style.background = 'var(--hi-panel)'; }}
      onMouseLeave={e => { e.currentTarget.style.background = ''; }}
    >
      {/* Away team */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, justifyContent: 'flex-end' }}>
        <span style={{
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18,
          color: awayWon || !hasScore ? 'var(--hi-ink-900)' : 'var(--hi-ink-400)',
        }}>
          {game.away_abbr}
        </span>
        <div style={{
          width: 34, height: 34, borderRadius: 8, background: awayTheme.ink,
          color: awayTheme.pop, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 11,
        }}>
          {game.away_abbr}
        </div>
        {hasScore && (
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 26, minWidth: 40, textAlign: 'right', color: awayWon ? 'var(--hi-ink-900)' : 'var(--hi-ink-400)' }}>
            {game.away_score}
          </span>
        )}
      </div>

      {/* Divider */}
      <div style={{ textAlign: 'center', flexShrink: 0, width: 72 }}>
        {hasScore ? (
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#22c55e', background: 'rgba(34,197,94,0.12)', padding: '3px 8px', borderRadius: 5 }}>
            FINAL
          </span>
        ) : (
          <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: game.live ? '#fb8b3c' : 'var(--hi-ink-500)' }}>
            {game.live ? 'Live now' : game.time
              ? new Date(game.time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'TBD'}
          </span>
        )}
      </div>

      {/* Home team */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
        {hasScore && (
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 26, minWidth: 40, color: homeWon ? 'var(--hi-ink-900)' : 'var(--hi-ink-400)' }}>
            {game.home_score}
          </span>
        )}
        <div style={{
          width: 34, height: 34, borderRadius: 8, background: homeTheme.ink,
          color: homeTheme.pop, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 11,
        }}>
          {game.home_abbr}
        </div>
        <span style={{
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18,
          color: homeWon || !hasScore ? 'var(--hi-ink-900)' : 'var(--hi-ink-400)',
        }}>
          {game.home_abbr}
        </span>
      </div>
    </div>
  );
}

function DateGroup({ date, games, onSelect }) {
  const d = new Date(date + 'T12:00:00');
  const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <div>
      <div style={{ padding: '8px 20px', background: 'var(--hi-bg)', borderTop: '1px solid var(--hi-line)', borderBottom: '1px solid var(--hi-line)' }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--hi-ink-500)' }}>
          {label} · {games.length} game{games.length !== 1 ? 's' : ''}
        </span>
      </div>
      {games.map(g => <GameRow key={g.game_id} game={g} onSelect={onSelect} />)}
    </div>
  );
}

// Groups games by date (most recent first, unless soonestFirst) and renders them as clickable
// rows. Clicking a finished game calls onSelectGame(game) — callers wire
// that up to <BoxScoreModal />.
export default function GameList({ games, onSelectGame, emptyLabel = 'No games found.', soonestFirst = false }) {
  const byDate = {};
  (games || []).forEach(g => {
    if (!byDate[g.date]) byDate[g.date] = [];
    byDate[g.date].push(g);
  });
  const dateGroups = Object.entries(byDate).sort(([a], [b]) => (soonestFirst ? a.localeCompare(b) : b.localeCompare(a)));

  if (dateGroups.length === 0) {
    return (
      <p style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--hi-ink-400)' }}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <>
      {dateGroups.map(([date, gs]) => (
        <DateGroup key={date} date={date} games={gs} onSelect={onSelectGame} />
      ))}
    </>
  );
}
