import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { photoUrl, CURRENT_SEASON } from '../api';
import { TEAM_THEMES } from './PlayerCard';
import GameList from './GameList';
import BoxScoreModal from './BoxScoreModal';

function RosterCard({ player, theme }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <Link to={`/player/${player.id}`} style={{ textDecoration: 'none' }}>
      <div
        style={{
          background: 'var(--hi-panel)',
          border: '1px solid var(--hi-line)',
          borderRadius: 'var(--hi-radius)',
          overflow: 'hidden',
          transition: 'transform 0.15s, box-shadow 0.15s',
          cursor: 'pointer',
        }}
        onMouseEnter={e => {
          e.currentTarget.style.transform = 'translateY(-3px)';
          e.currentTarget.style.boxShadow = '0 14px 32px -8px rgba(0,0,0,0.5)';
          e.currentTarget.style.borderColor = `color-mix(in srgb, ${theme.pop} 40%, transparent)`;
        }}
        onMouseLeave={e => {
          e.currentTarget.style.transform = '';
          e.currentTarget.style.boxShadow = '';
          e.currentTarget.style.borderColor = '';
        }}
      >
        {/* Photo strip */}
        <div style={{
          height: 120,
          background: `linear-gradient(160deg, ${theme.ink}, color-mix(in srgb, ${theme.ink} 75%, #000))`,
          position: 'relative',
          overflow: 'hidden',
        }}>
          {player.num && (
            <div style={{
              position: 'absolute', right: 4, bottom: -10,
              fontFamily: 'var(--font-display)', fontWeight: 800, fontStyle: 'italic',
              fontSize: 72, lineHeight: 1,
              color: `color-mix(in srgb, ${theme.pop} 18%, transparent)`,
              pointerEvents: 'none', userSelect: 'none',
            }}>
              {player.num}
            </div>
          )}
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            {!imgFailed ? (
              <img
                src={photoUrl(player.id)}
                alt={player.name}
                onError={() => setImgFailed(true)}
                style={{ height: '108%', width: 'auto', objectFit: 'contain', objectPosition: 'bottom center' }}
              />
            ) : (
              <div style={{
                fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 32,
                color: `color-mix(in srgb, ${theme.pop} 45%, transparent)`,
                paddingBottom: 10,
              }}>
                {player.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
              </div>
            )}
          </div>
        </div>

        {/* Info */}
        <div style={{ padding: '10px 12px 13px' }}>
          <div style={{
            fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15,
            color: 'var(--hi-ink-900)', lineHeight: 1.2, marginBottom: 3,
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {player.name}
          </div>
          <div style={{
            fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
            textTransform: 'uppercase', color: 'var(--hi-ink-400)',
          }}>
            {[player.position, player.num ? `#${player.num}` : ''].filter(Boolean).join(' · ')}
          </div>
          {(player.height || player.age) && (
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              {player.height && (
                <span style={{ fontSize: 11, color: 'var(--hi-ink-500)' }}>{player.height}</span>
              )}
              {player.age && (
                <span style={{ fontSize: 11, color: 'var(--hi-ink-500)' }}>{player.age} yrs</span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

function StatRow({ p, theme }) {
  return (
    <tr style={{ borderBottom: '1px solid var(--hi-line)' }}>
      <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
        <Link to={`/player/${p.PLAYER_ID}`} style={{ color: 'var(--hi-ink-900)', fontWeight: 600, textDecoration: 'none' }}>
          {p.PLAYER_NAME}
        </Link>
      </td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-500)' }}>{p.GP ?? '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-500)' }}>{p.MIN != null ? p.MIN.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 700, color: theme.ink }}>{p.PTS != null ? p.PTS.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.REB != null ? p.REB.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.AST != null ? p.AST.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.STL != null ? p.STL.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.BLK != null ? p.BLK.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.TOV != null ? p.TOV.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.FG_PCT != null ? `${(p.FG_PCT * 100).toFixed(1)}%` : '—'}</td>
      <td style={{ textAlign: 'right', padding: '9px 10px', color: 'var(--hi-ink-700)' }}>{p.FG3_PCT != null ? `${(p.FG3_PCT * 100).toFixed(1)}%` : '—'}</td>
    </tr>
  );
}

function StatsTable({ players, theme }) {
  if (!players || players.length === 0) {
    return <p style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--hi-ink-400)' }}>No season stats available yet.</p>;
  }
  const cols = ['Player', 'GP', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'FG%', '3P%'];
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 640 }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--hi-line)' }}>
            {cols.map((c, i) => (
              <th key={c} style={{ textAlign: i === 0 ? 'left' : 'right', padding: i === 0 ? '8px 12px' : '8px 10px', color: 'var(--hi-ink-400)', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {players.map(p => <StatRow key={p.PLAYER_ID} p={p} theme={theme} />)}
        </tbody>
      </table>
    </div>
  );
}

export default function TeamPage() {
  const { id } = useParams();
  const [tab, setTab]         = useState('roster');
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  const [stats, setStats]               = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError]     = useState(null);

  const [games, setGames]               = useState(null);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError]     = useState(null);

  const [activeGame, setActiveGame] = useState(null);

  useEffect(() => {
    setTab('roster');
    setLoading(true); setError(null); setData(null);
    setStats(null); setGames(null);
    fetch(`/api/team/${id}/roster`)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, [id]);

  useEffect(() => {
    if (tab === 'stats' && stats === null && !statsLoading) {
      setStatsLoading(true); setStatsError(null);
      fetch(`/api/team/${id}/stats`)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(d => { setStats(d); setStatsLoading(false); })
        .catch(e => { setStatsError(e.message); setStatsLoading(false); });
    }
    if (tab === 'schedule' && games === null && !gamesLoading) {
      setGamesLoading(true); setGamesError(null);
      fetch(`/api/team/${id}/games`)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(d => { setGames(d); setGamesLoading(false); })
        .catch(e => { setGamesError(e.message); setGamesLoading(false); });
    }
  }, [tab, id, stats, statsLoading, games, gamesLoading]);

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '80px 20px' }}>
      <div style={{
        width: 40, height: 40, border: '4px solid #f97316',
        borderTopColor: 'transparent', borderRadius: '50%',
        animation: 'spin 0.7s linear infinite', margin: '0 auto 12px',
      }} />
      <p style={{ color: 'var(--hi-ink-400)', fontSize: 14 }}>Loading roster…</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
  if (error) return <p style={{ padding: 40, color: '#e55' }}>Failed to load roster: {error}</p>;
  if (!data) return null;

  const { team, players } = data;
  const abbr  = team.abbreviation || '';
  const theme = TEAM_THEMES[abbr] || { ink: '#1a1a2e', pop: '#f97316', tint: '#f5f5f5' };
  const teamName = `${team.city || ''} ${team.nickname || ''}`.trim() || team.full_name || abbr;

  const sorted = [...players].sort((a, b) => {
    const na = parseInt(a.num) || 99;
    const nb = parseInt(b.num) || 99;
    return na - nb;
  });

  return (
    <div className="hi-search-screen">
      <Link
        to="/teams"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          fontSize: 13, fontWeight: 600, letterSpacing: '0.04em',
          color: 'var(--hi-ink-400)', marginBottom: 24, textDecoration: 'none',
        }}
      >
        ← All Teams
      </Link>

      {/* Team header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 20, marginBottom: 40,
        padding: '22px 28px',
        background: `linear-gradient(135deg, ${theme.ink}, color-mix(in srgb, ${theme.ink} 80%, #000))`,
        borderRadius: 'var(--hi-radius)',
        border: `1px solid color-mix(in srgb, ${theme.pop} 22%, transparent)`,
        boxShadow: `0 0 0 1px color-mix(in srgb, ${theme.pop} 10%, transparent) inset`,
      }}>
        <div style={{
          width: 60, height: 60, borderRadius: 14, flexShrink: 0,
          background: theme.pop, color: theme.ink,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16, letterSpacing: '0.02em',
        }}>
          {abbr}
        </div>
        <div>
          <h1 style={{
            margin: 0,
            fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: 'clamp(26px, 5vw, 48px)', textTransform: 'uppercase',
            color: '#fff', lineHeight: 0.95,
          }}>
            {teamName}
          </h1>
          <p style={{
            margin: '8px 0 0', fontSize: 12, fontWeight: 700,
            letterSpacing: '0.1em', textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.45)',
          }}>
            {sorted.length} players · {CURRENT_SEASON} Roster
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        {[
          { key: 'roster',   label: 'Roster' },
          { key: 'stats',    label: 'Player Stats' },
          { key: 'schedule', label: 'Schedule' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: '10px 22px', borderRadius: 999, cursor: 'pointer',
              border: tab === t.key ? 'none' : '1px solid var(--hi-line)',
              background: tab === t.key ? 'var(--hi-ink-900)' : 'var(--hi-panel)',
              color: tab === t.key ? 'var(--hi-panel)' : 'var(--hi-ink-700)',
              fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14,
              letterSpacing: '0.06em', transition: 'all 0.15s',
            }}
          >
            {t.label.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Roster grid */}
      {tab === 'roster' && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))',
          gap: 12,
        }}>
          {sorted.map(player => (
            <RosterCard key={player.id} player={player} theme={theme} />
          ))}
        </div>
      )}

      {/* Player season stats */}
      {tab === 'stats' && (
        <div style={{ background: 'var(--hi-panel)', border: '1px solid var(--hi-line)', borderRadius: 'var(--hi-radius)', overflow: 'hidden' }}>
          {statsLoading && (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--hi-ink-400)' }}>
              <div style={{ width: 32, height: 32, border: '3px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
              Loading stats…
            </div>
          )}
          {statsError && <p style={{ padding: 30, color: '#e55' }}>Failed to load stats: {statsError}</p>}
          {!statsLoading && !statsError && <StatsTable players={stats} theme={theme} />}
        </div>
      )}

      {/* Team schedule */}
      {tab === 'schedule' && (
        <div style={{ background: 'var(--hi-panel)', border: '1px solid var(--hi-line)', borderRadius: 'var(--hi-radius)', overflow: 'hidden', maxWidth: 680 }}>
          {gamesLoading && (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--hi-ink-400)' }}>
              <div style={{ width: 32, height: 32, border: '3px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
              Loading schedule…
            </div>
          )}
          {gamesError && <p style={{ padding: 30, color: '#e55' }}>Failed to load schedule: {gamesError}</p>}
          {!gamesLoading && !gamesError && (
            <>
              <GameList games={games} onSelectGame={setActiveGame} emptyLabel="No games found this season." />
              {games && games.length > 0 && (
                <p style={{ padding: '12px 20px', fontSize: 11, color: 'var(--hi-ink-400)', textAlign: 'center' }}>
                  {games.length} games · {CURRENT_SEASON} season · Click a finished game for the box score
                </p>
              )}
            </>
          )}
        </div>
      )}

      {activeGame && (
        <BoxScoreModal
          gameId={activeGame.game_id}
          fallbackGame={activeGame}
          onClose={() => setActiveGame(null)}
        />
      )}
    </div>
  );
}
