import React, { useState, useEffect } from 'react';
import { CURRENT_SEASON } from '../api';
import GameList from './GameList';
import BoxScoreModal from './BoxScoreModal';

export default function SchedulePage() {
  const [tab, setTab]         = useState('regular');
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [activeGame, setActiveGame] = useState(null);

  useEffect(() => {
    fetch('/api/schedule')
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, []);

  const games = data ? (tab === 'playoffs' ? data.playoffs : data.regular) : [];

  const season = (tab === 'playoffs' && data?.playoffs_season) || CURRENT_SEASON;

  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">{season} Season</p>
      <h1 className="hi-search-title">Season <em>Schedule.</em></h1>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 28 }}>
        {[
          { key: 'regular',  label: 'Regular Season (Recent)' },
          { key: 'playoffs', label: 'Playoffs' },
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

      {loading && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--hi-ink-400)' }}>
          <div style={{ width: 36, height: 36, border: '3px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
          Loading schedule…
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}
      {error && <p style={{ color: '#e55' }}>Failed to load: {error}</p>}

      {!loading && !error && (
        <div style={{ background: 'var(--hi-panel)', border: '1px solid var(--hi-line)', borderRadius: 'var(--hi-radius)', overflow: 'hidden', maxWidth: 680 }}>
          <GameList games={games} onSelectGame={setActiveGame} />
          {games.length > 0 && (
            <p style={{ padding: '12px 20px', fontSize: 11, color: 'var(--hi-ink-400)', textAlign: 'center' }}>
              {tab === 'regular' ? 'Showing last ~100 regular season games' : `${games.length} playoff games`} · {season} season
              · Click a finished game for the box score
            </p>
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
