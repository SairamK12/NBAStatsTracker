import { useState, useEffect, useCallback } from 'react';
import { loadAllPlayers } from './api';

export function useDebouncedValue(value, delayMs) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

const FAVORITES_KEY = 'nba-tracker-favorites-v3';
// v2 favourites used stats.nba.com player ids; v3 uses ESPN ids.
const OLD_FAVORITES_KEY = 'nba-tracker-favorites-v2';
const nameKey = name =>
  (name || '').normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase();

export function useFavorites() {
  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);

  // Carry old favourites over once, matching players by name.
  useEffect(() => {
    const old = localStorage.getItem(OLD_FAVORITES_KEY);
    if (!old) return;
    loadAllPlayers()
      .then(players => {
        const names = new Set(JSON.parse(old).map(p => nameKey(p.fullName)));
        const matched = players.filter(p => names.has(nameKey(p.fullName)));
        setFavorites(prev => [
          ...prev,
          ...matched.filter(m => !prev.some(p => p.id === m.id)),
        ]);
        // Keep a backup: players no longer on a roster can't be matched.
        localStorage.setItem(`${OLD_FAVORITES_KEY}-backup`, old);
        localStorage.removeItem(OLD_FAVORITES_KEY);
      })
      .catch(() => {}); // keep the old list and retry on the next visit
  }, []);

  const isFavorite = useCallback(
    (playerId) => favorites.some((p) => p.id === playerId),
    [favorites]
  );

  const toggleFavorite = useCallback((player) => {
    setFavorites((prev) =>
      prev.some((p) => p.id === player.id)
        ? prev.filter((p) => p.id !== player.id)
        : [...prev, player]
    );
  }, []);

  return { favorites, isFavorite, toggleFavorite };
}

/** One pick per award, saved in this browser separately for each season. */
export function useBallot(season) {
  const key = `nba-tracker-ballot-${season}`;
  const [ballot, setBallot] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(ballot));
  }, [key, ballot]);

  const pick = useCallback((award, { id, name, team, coach }) => {
    setBallot(prev => {
      if (prev[award]?.id !== id) return { ...prev, [award]: { id, name, team, coach } };
      const { [award]: _, ...rest } = prev;
      return rest;
    });
  }, []);

  const clear = useCallback(() => setBallot({}), []);

  return { ballot, pick, clear };
}

/** Load once on mount: { data, error, loading, retry }. */
export function useLoad(load) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ data: null, error: null, loading: true });
    load()
      .then(data => live && setState({ data, error: null, loading: false }))
      .catch(e => live && setState({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
  }, [load, attempt]);

  return { ...state, retry: () => setAttempt(n => n + 1) };
}
