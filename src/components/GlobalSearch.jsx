import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  loadAllPlayers, filterPlayers,
  loadAllTeams,   filterTeams,
  loadRecentGames, filterGames,
  photoUrl,
} from '../api';
import { TEAM_THEMES } from './PlayerCard';
import { useDebouncedValue } from '../hooks';

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent);

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" />
    </svg>
  );
}

function PlayerAvatar({ player }) {
  const [failed, setFailed] = useState(false);
  const initials = player.fullName ? player.fullName.split(' ').map(w => w[0]).slice(0, 2).join('') : '?';
  const theme = TEAM_THEMES[player.teamAbbr] || { ink: '#1a1a2e', pop: '#f97316' };
  if (failed) {
    return (
      <div className="hi-gs-avatar" style={{ background: theme.ink, color: theme.pop }}>
        {initials}
      </div>
    );
  }
  return (
    <div className="hi-gs-avatar">
      <img src={photoUrl(player.id)} alt="" onError={() => setFailed(true)} />
    </div>
  );
}

function TeamAvatar({ team }) {
  const theme = TEAM_THEMES[team.abbreviation] || { ink: '#1a1a2e', pop: '#f97316' };
  return (
    <div className="hi-gs-avatar" style={{ background: theme.ink, color: theme.pop, fontSize: 11 }}>
      {team.abbreviation || team.name.slice(0, 3).toUpperCase()}
    </div>
  );
}

function GameAvatar({ game }) {
  const homeTheme = TEAM_THEMES[game.home_abbr] || { ink: '#334155', pop: '#94a3b8' };
  const awayTheme = TEAM_THEMES[game.away_abbr] || { ink: '#334155', pop: '#94a3b8' };
  return (
    <div
      className="hi-gs-avatar"
      style={{ background: `linear-gradient(90deg, ${awayTheme.ink} 50%, ${homeTheme.ink} 50%)` }}
    />
  );
}

function formatGameDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function buildRows(players, teams, games) {
  const rows = [];
  players.forEach(p => rows.push({ type: 'player', key: `player-${p.id}`, data: p }));
  teams.forEach(t => rows.push({ type: 'team', key: `team-${t.id}`, data: t }));
  games.forEach(g => rows.push({ type: 'game', key: `game-${g.game_id}`, data: g }));
  return rows;
}

export default function GlobalSearch() {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const [allPlayers, setAllPlayers] = useState(null);
  const [allTeams, setAllTeams]     = useState(null);
  const [allGames, setAllGames]     = useState(null);
  const [loadError, setLoadError]   = useState(null);
  const dataRequested = useRef(false);

  const debouncedQuery = useDebouncedValue(query, 300);
  const trimmed = debouncedQuery.trim();

  const dataReady = allPlayers !== null && allTeams !== null && allGames !== null;
  const isLoadingData = isOpen && !dataReady && !loadError;
  const isPendingDebounce = query.trim() !== trimmed;
  const isSearching = trimmed.length > 0 && (isLoadingData || isPendingDebounce);

  // Load player/team/game lists once, the first time the search is opened.
  useEffect(() => {
    if (!isOpen || dataRequested.current) return;
    dataRequested.current = true;
    Promise.all([loadAllPlayers(), loadAllTeams(), loadRecentGames()])
      .then(([players, teams, games]) => {
        setAllPlayers(players);
        setAllTeams(teams);
        setAllGames(games);
      })
      .catch(err => setLoadError(err.message));
  }, [isOpen]);

  const playerResults = useMemo(
    () => (dataReady && trimmed ? filterPlayers(allPlayers, trimmed).slice(0, 5) : []),
    [dataReady, allPlayers, trimmed]
  );
  const teamResults = useMemo(
    () => (dataReady && trimmed ? filterTeams(allTeams, trimmed).slice(0, 4) : []),
    [dataReady, allTeams, trimmed]
  );
  const gameResults = useMemo(
    () => (dataReady && trimmed ? filterGames(allGames, trimmed).slice(0, 4) : []),
    [dataReady, allGames, trimmed]
  );

  const rows = useMemo(
    () => buildRows(playerResults, teamResults, gameResults),
    [playerResults, teamResults, gameResults]
  );
  const hasResults = rows.length > 0;
  const showEmpty = dataReady && !isSearching && trimmed.length > 0 && !hasResults;
  const showDropdown = isOpen && trimmed.length > 0;

  useEffect(() => { setActiveIndex(0); }, [rows.length, trimmed]);

  const select = useCallback(row => {
    if (!row) return;
    if (row.type === 'player') navigate(`/player/${row.data.id}`);
    else if (row.type === 'team') navigate(`/team/${row.data.id}`);
    else navigate('/schedule');
    setQuery('');
    setIsOpen(false);
    inputRef.current?.blur();
  }, [navigate]);

  // ⌘K / Ctrl+K opens search from anywhere.
  useEffect(() => {
    const onKeyDown = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen(true);
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Click outside closes the dropdown.
  useEffect(() => {
    if (!isOpen) return;
    const onMouseDown = e => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [isOpen]);

  const onInputKeyDown = e => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowDown') {
      if (!rows.length) return;
      e.preventDefault();
      setActiveIndex(i => (i + 1) % rows.length);
    } else if (e.key === 'ArrowUp') {
      if (!rows.length) return;
      e.preventDefault();
      setActiveIndex(i => (i - 1 + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      select(rows[activeIndex]);
    }
  };

  let rowCursor = -1;
  const renderRow = row => {
    rowCursor += 1;
    const idx = rowCursor;
    const active = idx === activeIndex;
    if (row.type === 'player') {
      const p = row.data;
      const teamFull = [p.teamCity, p.teamName].filter(Boolean).join(' ') || 'Free Agent';
      return (
        <div
          key={row.key}
          className={`hi-gs-row${active ? ' active' : ''}`}
          onMouseEnter={() => setActiveIndex(idx)}
          onMouseDown={e => e.preventDefault()}
          onClick={() => select(row)}
        >
          <PlayerAvatar player={p} />
          <div className="hi-gs-row-text">
            <p className="hi-gs-row-name">{p.fullName}</p>
            <p className="hi-gs-row-sub">{teamFull}{!p.isActive ? ' · Retired' : ''}</p>
          </div>
          <span className="hi-gs-row-stat">{p.teamAbbr || '—'}</span>
        </div>
      );
    }
    if (row.type === 'team') {
      const t = row.data;
      return (
        <div
          key={row.key}
          className={`hi-gs-row${active ? ' active' : ''}`}
          onMouseEnter={() => setActiveIndex(idx)}
          onMouseDown={e => e.preventDefault()}
          onClick={() => select(row)}
        >
          <TeamAvatar team={t} />
          <div className="hi-gs-row-text">
            <p className="hi-gs-row-name">{t.city} {t.name}</p>
            <p className="hi-gs-row-sub">{t.division} Division</p>
          </div>
          <span className="hi-gs-row-stat">{t.wins}-{t.losses}</span>
        </div>
      );
    }
    const g = row.data;
    const hasScore = g.home_score != null && g.away_score != null;
    return (
      <div
        key={row.key}
        className={`hi-gs-row${active ? ' active' : ''}`}
        onMouseEnter={() => setActiveIndex(idx)}
        onMouseDown={e => e.preventDefault()}
        onClick={() => select(row)}
      >
        <GameAvatar game={g} />
        <div className="hi-gs-row-text">
          <p className="hi-gs-row-name">{g.away_abbr} @ {g.home_abbr}</p>
          <p className="hi-gs-row-sub">{formatGameDate(g.date)}</p>
        </div>
        <span className="hi-gs-row-stat">{hasScore ? `${g.away_score}-${g.home_score}` : 'Scheduled'}</span>
      </div>
    );
  };

  return (
    <div className="hi-gs" ref={containerRef}>
      <div className={`hi-gs-bar${isOpen ? ' focused' : ''}`} onClick={() => inputRef.current?.focus()}>
        <SearchIcon />
        <input
          ref={inputRef}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onFocus={() => setIsOpen(true)}
          onKeyDown={onInputKeyDown}
          placeholder="Search players, teams, games…"
        />
        {!query && (
          <kbd className="hi-gs-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        )}
      </div>

      {showDropdown && (
        <div className="hi-gs-dropdown">
          {loadError && (
            <p className="hi-gs-empty">Search unavailable: {loadError}</p>
          )}

          {!loadError && isSearching && (
            <div className="hi-gs-loading">
              <span className="hi-gs-spinner" /> Searching…
            </div>
          )}

          {!loadError && !isSearching && showEmpty && (
            <p className="hi-gs-empty">No results for "{trimmed}"</p>
          )}

          {!loadError && !isSearching && hasResults && (
            <>
              {playerResults.length > 0 && (
                <div className="hi-gs-group">
                  <p className="hi-gs-group-label">Players</p>
                  {playerResults.map(p => renderRow({ type: 'player', key: `player-${p.id}`, data: p }))}
                </div>
              )}
              {teamResults.length > 0 && (
                <div className="hi-gs-group">
                  <p className="hi-gs-group-label">Teams</p>
                  {teamResults.map(t => renderRow({ type: 'team', key: `team-${t.id}`, data: t }))}
                </div>
              )}
              {gameResults.length > 0 && (
                <div className="hi-gs-group">
                  <p className="hi-gs-group-label">Recent Games</p>
                  {gameResults.map(g => renderRow({ type: 'game', key: `game-${g.game_id}`, data: g }))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
