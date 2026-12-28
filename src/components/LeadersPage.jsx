import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { photoUrl, CURRENT_SEASON } from '../api';

const CATS = [
  { key: 'PTS',  label: 'Points',      unit: 'PPG' },
  { key: 'REB',  label: 'Rebounds',    unit: 'RPG' },
  { key: 'AST',  label: 'Assists',     unit: 'APG' },
  { key: 'STL',  label: 'Steals',      unit: 'SPG' },
  { key: 'BLK',  label: 'Blocks',      unit: 'BPG' },
  { key: 'FG3M', label: '3-Pointers',  unit: '3PG' },
];

function PlayerRow({ rank, player, statKey, maxVal }) {
  const [imgFailed, setImgFailed] = useState(false);
  const navigate = useNavigate();
  const val = player[statKey];
  const barPct = maxVal > 0 ? (val / maxVal) * 100 : 0;
  const isTop3 = rank <= 3;

  return (
    <div
      className="flex items-center gap-4 px-5 py-4 border-b border-slate-700/40 hover:bg-slate-700/20 transition-colors last:border-0"
      style={{ cursor: 'pointer' }}
      onClick={() => navigate(`/player/${player.PLAYER_ID}`)}
    >
      {/* Rank */}
      <span
        className="flex-shrink-0 font-display font-800 text-xl w-7 text-center"
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 800,
          color: isTop3 ? 'var(--hi-ink-900)' : 'var(--hi-ink-400)',
        }}
      >
        {rank}
      </span>

      {/* Photo */}
      <div
        className="flex-shrink-0 rounded-full overflow-hidden"
        style={{ width: 44, height: 44, background: '#2a2e37' }}
      >
        {!imgFailed ? (
          <img
            src={photoUrl(player.PLAYER_ID)}
            alt={player.PLAYER}
            onError={() => setImgFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
          />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14, color: 'var(--hi-ink-400)' }}>
            {player.PLAYER?.split(' ').map(w => w[0]).slice(0,2).join('')}
          </div>
        )}
      </div>

      {/* Name + team */}
      <div className="flex-1 min-w-0">
        <p style={{ fontWeight: 600, fontSize: 15, color: 'var(--hi-ink-900)', margin: 0, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {player.PLAYER}
        </p>
        <p style={{ fontSize: 12, color: 'var(--hi-ink-400)', margin: 0, marginTop: 2 }}>
          {player.TEAM} · {player.GP} GP
        </p>
      </div>

      {/* Bar + value */}
      <div className="flex-shrink-0 flex items-center gap-3" style={{ width: 180 }}>
        <div style={{ flex: 1, height: 6, background: 'var(--hi-line)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ width: `${barPct}%`, height: '100%', background: isTop3 ? '#f97316' : '#64748b', borderRadius: 3, transition: 'width 0.6s ease' }} />
        </div>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 22, color: isTop3 ? '#f97316' : 'var(--hi-ink-900)', minWidth: 48, textAlign: 'right' }}>
          {typeof val === 'number' ? val.toFixed(1) : val}
        </span>
      </div>
    </div>
  );
}

export default function LeadersPage() {
  const [active, setActive] = useState('PTS');
  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    fetch('/api/leaders')
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, []);

  const cat       = CATS.find(c => c.key === active);
  const players   = data?.[active]?.players ?? [];
  const maxVal    = players.length > 0 ? players[0][active] : 1;

  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">{CURRENT_SEASON} Season</p>
      <h1 className="hi-search-title">Stats <em>Leaders.</em></h1>

      {/* Category pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 32 }}>
        {CATS.map(c => (
          <button
            key={c.key}
            onClick={() => setActive(c.key)}
            style={{
              padding: '10px 20px',
              borderRadius: 999,
              border: active === c.key ? 'none' : '1px solid var(--hi-line)',
              background: active === c.key ? '#f97316' : 'var(--hi-panel)',
              color: active === c.key ? '#fff' : 'var(--hi-ink-700)',
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 14,
              letterSpacing: '0.04em',
              cursor: 'pointer',
              boxShadow: active === c.key ? '0 4px 12px rgba(249,115,22,0.35)' : 'none',
              transition: 'all 0.15s',
            }}
          >
            {c.label.toUpperCase()}
          </button>
        ))}
      </div>

      {loading && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--hi-ink-400)' }}>
          <div style={{ width: 36, height: 36, border: '3px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
          Loading {cat?.label.toLowerCase()} leaders…
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {error && <p style={{ color: '#e55' }}>Failed to load: {error}</p>}

      {!loading && !error && (
        <>
          <p className="hi-results-meta">
            Top {players.length} in {cat?.label} · {cat?.unit} per game
          </p>
          <div style={{ background: 'var(--hi-panel)', border: '1px solid var(--hi-line)', borderRadius: 'var(--hi-radius)', overflow: 'hidden', maxWidth: 800 }}>
            {players.map((p, i) => (
              <PlayerRow
                key={p.PLAYER_ID}
                rank={i + 1}
                player={p}
                statKey={active}
                maxVal={maxVal}
              />
            ))}
            {players.length === 0 && (
              <p style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--hi-ink-400)' }}>
                No data available.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
