import React, { useState, useEffect, useRef } from 'react';
import { loadAllPlayers, filterPlayers, getPlayerSeasons, CURRENT_SEASON } from '../api';
import { useLoad } from '../hooks';
import PlayerCard from './PlayerCard';

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" />
    </svg>
  );
}

function SkeletonCard() {
  return (
    <div className="hi-skel-card">
      <div className="hi-skel-card-top hi-skeleton" />
      <div className="hi-skel-card-body">
        <div className="hi-skel-name hi-skeleton" />
        <div className="hi-skel-sub hi-skeleton" />
        <div className="hi-skel-stats">
          <div className="hi-skel-stat hi-skeleton" />
          <div className="hi-skel-stat hi-skeleton" />
          <div className="hi-skel-stat hi-skeleton" />
        </div>
      </div>
    </div>
  );
}

export default function PlayersPage({ favorites, isFavorite, onToggleFavorite }) {
  const [query, setQuery] = useState('');
  const [allPlayers, setAllPlayers] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const inputRef = useRef(null);
  const stats = useLoad(getPlayerSeasons);

  useEffect(() => {
    loadAllPlayers()
      .then(p => { setAllPlayers(p); setLoadingList(false); })
      .catch(err => { setLoadError(err.message); setLoadingList(false); });
  }, []);

  const trimmed = query.trim();
  const results = allPlayers && trimmed ? filterPlayers(allPlayers, trimmed) : [];
  const showSearch = trimmed.length > 0;
  const seasons = stats.data?.seasons || {};
  // Cards need the full player record; fall back to the basics if a list is a step behind.
  const byId = new Map((allPlayers || []).map(p => [p.id, p]));
  const top = (stats.data?.top || []).map(p => byId.get(p.id) || { id: p.id, fullName: p.name, teamAbbr: p.team });

  const cards = list => (
    <div className="hi-player-grid">
      {list.map(player => (
        <PlayerCard
          key={player.id}
          player={player}
          season={seasons[player.id]}
          isFavorite={isFavorite(player.id)}
          onToggleFavorite={onToggleFavorite}
        />
      ))}
    </div>
  );

  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">Player Index · {CURRENT_SEASON} Season</p>
      <h1 className="hi-search-title">
        Find any <em>player.</em>
      </h1>

      <div className="hi-search-bar">
        <SearchIcon />
        <input
          ref={inputRef}
          autoFocus
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={
            loadingList
              ? 'Loading players…'
              : 'Search players, teams, positions…'
          }
          disabled={loadingList}
        />
        {query && (
          <button className="hi-search-clear" onClick={() => setQuery('')} aria-label="Clear">
            ×
          </button>
        )}
      </div>

      {loadError && (
        <p style={{ marginTop: 20, color: '#e55', fontSize: 14 }}>
          Failed to load players: {loadError}
        </p>
      )}

      {loadingList && (
        <div className="hi-player-grid" style={{ marginTop: 36 }}>
          {Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      )}

      {!loadingList && showSearch && (results.length > 0 ? (
        <>
          <p className="hi-results-meta">{results.length} player{results.length !== 1 ? 's' : ''} matching "{query}"</p>
          {cards(results)}
        </>
      ) : (
        <div className="hi-no-results">
          No players found for "{query}". Try a name, team, or city.
        </div>
      ))}

      {!loadingList && !showSearch && (
        <>
          {stats.loading && <p className="hi-results-meta" role="status">Loading top players…</p>}
          {stats.error && (
            <p className="hi-results-meta" role="alert">
              Top players didn’t load. <button className="hi-text-btn" onClick={stats.retry}>Try again</button>
            </p>
          )}
          {top.length > 0 && (
            <section>
              <h2 className="hi-players-head">Top players</h2>
              <p className="hi-note">The {top.length} players producing the most per game this season, counting scoring, shooting, rebounds, passing and defense.</p>
              {cards(top)}
            </section>
          )}
          {favorites.length > 0 && (
            <section>
              <h2 className="hi-players-head">Your favourites</h2>
              {cards(favorites)}
            </section>
          )}
        </>
      )}
    </div>
  );
}
