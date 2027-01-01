import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { useFavorites } from './hooks';
import Header from './components/Header';
import HomePage from './components/HomePage';
import PlayersPage from './components/PlayersPage';
import PlayerPage from './components/PlayerPage';
import FavoritesPage from './components/FavoritesPage';
import PredictPage    from './components/PredictPage';
import LeadersPage    from './components/LeadersPage';
import TeamsPage      from './components/TeamsPage';
import SchedulePage   from './components/SchedulePage';
import TeamPage       from './components/TeamPage';
import BracketPage    from './components/BracketPage';

export default function App() {
  const { favorites, isFavorite, toggleFavorite } = useFavorites();

  const shared = { favorites, isFavorite, onToggleFavorite: toggleFavorite };

  return (
    <div className="hi-shell">
      <Header favoriteCount={favorites.length} />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/players" element={<PlayersPage {...shared} />} />
          <Route path="/player/:id" element={<PlayerPage {...shared} />} />
          <Route path="/favorites" element={<FavoritesPage {...shared} />} />
          <Route path="/predict"   element={<PredictPage />} />
          <Route path="/stats"     element={<LeadersPage />} />
          <Route path="/teams"     element={<TeamsPage />} />
          <Route path="/schedule"  element={<SchedulePage />} />
          <Route path="/schedule/:team" element={<SchedulePage />} />
          <Route path="/bracket"   element={<BracketPage />} />
          <Route path="/team/:id"  element={<TeamPage />} />
        </Routes>
      </main>
    </div>
  );
}
