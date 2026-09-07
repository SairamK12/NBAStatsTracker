import React, { useState, useEffect } from 'react';
import { TEAM_THEMES } from './PlayerCard';
import { Link } from 'react-router-dom';

function fmtPct(v) {
  if (v == null || Number.isNaN(v)) return '—';
  return `${Math.round(v * 100)}%`;
}

const PLAYER_COLS = [
  { key: 'MIN', label: 'MIN' },
  { key: 'PTS', label: 'PTS' },
  { key: 'REB', label: 'REB' },
  { key: 'AST', label: 'AST' },
  { key: 'STL', label: 'STL' },
  { key: 'BLK', label: 'BLK' },
  { key: 'TO',  label: 'TOV' },
  { key: 'FG',  label: 'FG' },
  { key: 'FG3', label: '3PT' },
  { key: 'FT',  label: 'FT' },
  { key: 'PLUS_MINUS', label: '+/-' },
];

function playerRowValue(p, key) {
  if (key === 'FG')  return `${p.FGM ?? 0}-${p.FGA ?? 0}`;
  if (key === 'FG3') return `${p.FG3M ?? 0}-${p.FG3A ?? 0}`;
  if (key === 'FT')  return `${p.FTM ?? 0}-${p.FTA ?? 0}`;
  if (key === 'PLUS_MINUS') {
    const v = p.PLUS_MINUS;
    if (v == null || Number.isNaN(v)) return '—';
    return v > 0 ? `+${v}` : `${v}`;
  }
  const v = p[key];
  return v == null || v === '' ? '—' : v;
}

function TeamBoxTable({ team, isOpponentWinner }) {
  const theme = TEAM_THEMES[team.abbr] || { ink: '#1a1a2e', pop: '#f97316' };
  const players = [...team.players].sort((a, b) => (b.PTS ?? 0) - (a.PTS ?? 0));

  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 16px', borderRadius: 'var(--hi-radius) var(--hi-radius) 0 0',
        background: `linear-gradient(135deg, ${theme.ink}, color-mix(in srgb, ${theme.ink} 80%, #000))`,
      }}>
        <div style={{
          width: 34, height: 34, borderRadius: 8, background: theme.pop, color: theme.ink,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 12,
        }}>
          {team.abbr}
        </div>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16, color: '#fff', textTransform: 'uppercase' }}>
          {team.city} {team.name}
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 22, color: '#fff' }}>
          {team.totals?.PTS ?? '—'}
        </span>
      </div>

      <div style={{ overflowX: 'auto', border: '1px solid var(--hi-line)', borderTop: 'none', borderRadius: '0 0 var(--hi-radius) var(--hi-radius)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 620 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--hi-line)' }}>
              <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--hi-ink-400)', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Player</th>
              {PLAYER_COLS.map(c => (
                <th key={c.key} style={{ textAlign: 'right', padding: '8px 10px', color: 'var(--hi-ink-400)', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map(p => (
              <tr key={p.PLAYER_ID} style={{ borderBottom: '1px solid var(--hi-line)' }}>
                <td style={{ padding: '7px 12px', whiteSpace: 'nowrap' }}>
                  <Link to={`/player/${p.PLAYER_ID}`} style={{ color: 'var(--hi-ink-900)', fontWeight: 600, textDecoration: 'none' }}>
                    {p.PLAYER_NAME}
                  </Link>
                  {p.START_POSITION ? (
                    <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--hi-ink-400)', fontWeight: 700 }}>
                      {p.START_POSITION}
                    </span>
                  ) : null}
                </td>
                {PLAYER_COLS.map(c => (
                  <td key={c.key} style={{ textAlign: 'right', padding: '7px 10px', color: 'var(--hi-ink-700)', fontWeight: c.key === 'PTS' ? 700 : 400 }}>
                    {playerRowValue(p, c.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td style={{ padding: '9px 12px', fontWeight: 800, color: 'var(--hi-ink-900)' }}>Team Totals</td>
              <td />
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{team.totals?.PTS ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{team.totals?.REB ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{team.totals?.AST ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{team.totals?.STL ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{team.totals?.BLK ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{team.totals?.TO ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{(team.totals?.FGM ?? '—')}-{team.totals?.FGA ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{(team.totals?.FG3M ?? '—')}-{team.totals?.FG3A ?? '—'}</td>
              <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>{(team.totals?.FTM ?? '—')}-{team.totals?.FTA ?? '—'}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

export default function BoxScoreModal({ gameId, fallbackGame, onClose }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    if (!gameId) return;
    setLoading(true); setError(null); setData(null);
    fetch(`/api/game/${gameId}/boxscore`)
      .then(r => { if (!r.ok) return r.json().then(b => Promise.reject(new Error(b.error || r.status))); return r.json(); })
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, [gameId]);

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!gameId) return null;

  const headerLabel = fallbackGame
    ? `${fallbackGame.away_abbr} @ ${fallbackGame.home_abbr}`
    : 'Box Score';

  return (
    <div
      onMouseDown={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(10,12,16,0.6)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        onMouseDown={e => e.stopPropagation()}
        style={{
          background: 'var(--hi-bg)', borderRadius: 'var(--hi-radius)',
          border: '1px solid var(--hi-line)',
          width: '100%', maxWidth: 760, maxHeight: '88vh', overflowY: 'auto',
          padding: 24, position: 'relative',
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute', top: 16, right: 16, width: 32, height: 32,
            borderRadius: '50%', border: '1px solid var(--hi-line)', background: 'var(--hi-panel)',
            cursor: 'pointer', fontSize: 16, color: 'var(--hi-ink-700)', lineHeight: 1,
          }}
          aria-label="Close box score"
        >
          ×
        </button>

        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--hi-ink-400)', margin: '0 0 4px' }}>
          Box Score
        </p>
        <h2 style={{ margin: '0 0 20px', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, color: 'var(--hi-ink-900)' }}>
          {headerLabel}
        </h2>

        {loading && (
          <div style={{ textAlign: 'center', padding: '50px 0', color: 'var(--hi-ink-400)' }}>
            <div style={{ width: 32, height: 32, border: '3px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
            Loading box score…
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {error && !loading && (
          <p style={{ padding: '20px 0', color: '#e55' }}>
            {error === '404' || /not available/i.test(error)
              ? "Box score isn't available for this game yet."
              : `Failed to load box score: ${error}`}
          </p>
        )}

        {!loading && !error && data && (
          <>
            {data.teams.map(team => (
              <TeamBoxTable key={team.team_id} team={team} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
