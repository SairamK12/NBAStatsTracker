import React from 'react';
import { Link } from 'react-router-dom';
import PlayerCard from './PlayerCard';

export default function FavoritesPage({ favorites, isFavorite, onToggleFavorite }) {
  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">Your Collection</p>
      <h1 className="hi-search-title">
        Your <em>favourites.</em>
      </h1>

      {favorites.length === 0 ? (
        <div className="hi-no-results" style={{ paddingTop: 60 }}>
          <p>No favourites yet.</p>
          <Link to="/players" style={{ color: '#f97316', fontSize: 14, fontWeight: 600 }}>
            Search players and star them to save here →
          </Link>
        </div>
      ) : (
        <>
          <p className="hi-results-meta">{favorites.length} saved player{favorites.length !== 1 ? 's' : ''}</p>
          <div className="hi-player-grid">
            {favorites.map(player => (
              <PlayerCard
                key={player.id}
                player={player}
                isFavorite={isFavorite(player.id)}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
