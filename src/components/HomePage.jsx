import React, { useState, useEffect, useRef } from 'react';
import { loadAllPlayers, filterPlayers, CURRENT_SEASON } from '../api';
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

export default function HomePage({ favorites, isFavorite, onToggleFavorite }) {
  const [query, setQuery] = useState('');
  const [allPlayers, setAllPlayers] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    loadAllPlayers()
      .then(p => { setAllPlayers(p); setLoadingList(false); })
      .catch(err => { setLoadError(err.message); setLoadingList(false); });
  }, []);

  const trimmed = query.trim();
  const results = allPlayers && trimmed ? filterPlayers(allPlayers, trimmed) : [];
  const showSearch = trimmed.length > 0;
  const showFavourites = !showSearch && favorites.length > 0;
  const showEmpty = !showSearch && favorites.length === 0;
  const displayList = showSearch ? results : showFavourites ? favorites : [];

  const count = displayList.length;
  const metaLabel = showSearch
    ? `${count} player${count !== 1 ? 's' : ''} matching "${query}"`
    : showFavourites
    ? `${count} favourite${count !== 1 ? 's' : ''}`
    : '';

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

      {!loadingList && metaLabel && <p className="hi-results-meta">{metaLabel}</p>}

      {!loadingList && showSearch && results.length === 0 && (
        <div className="hi-no-results">
          No players found for "{query}". Try a name, team, or city.
        </div>
      )}

      {!loadingList && displayList.length > 0 && (
        <div className="hi-player-grid">
          {displayList.map(player => (
            <PlayerCard
              key={player.id}
              player={player}
              isFavorite={isFavorite(player.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}

      {!loadingList && showEmpty && (
        <div className="hi-no-results" style={{ paddingTop: 80 }}>
          Search for a player to get started. Star them to save to favourites.
        </div>
      )}
    </div>
  );
}
