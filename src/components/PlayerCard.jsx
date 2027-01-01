import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { photoUrl } from '../api';

// Full 30-team palette: ink (deep), pop (accent), tint (light wash)
export const TEAM_THEMES = {
  ATL: { ink: '#c8102e', pop: '#ffc72c', tint: '#fef0f3' },
  BOS: { ink: '#007a33', pop: '#ba9a5f', tint: '#edf5ee' },
  BKN: { ink: '#222222', pop: '#aaaaaa', tint: '#f5f5f5' },
  CHA: { ink: '#1d1160', pop: '#00788c', tint: '#eeedf5' },
  CHI: { ink: '#ce1141', pop: '#000000', tint: '#faeef1' },
  CLE: { ink: '#860038', pop: '#fdbb30', tint: '#f5eef2' },
  DAL: { ink: '#00538c', pop: '#b8c4ca', tint: '#eef3f8' },
  DEN: { ink: '#0e2240', pop: '#fec524', tint: '#eef1f5' },
  DET: { ink: '#c8102e', pop: '#1d42ba', tint: '#faeef1' },
  GSW: { ink: '#1d428a', pop: '#ffc72c', tint: '#eef2f8' },
  HOU: { ink: '#ce1141', pop: '#c4ced4', tint: '#faeef1' },
  IND: { ink: '#002d62', pop: '#fdbb30', tint: '#eeedf5' },
  LAC: { ink: '#c8102e', pop: '#1d428a', tint: '#faeef1' },
  LAL: { ink: '#552583', pop: '#fdb927', tint: '#f4eefb' },
  MEM: { ink: '#5d76a9', pop: '#12173f', tint: '#eef1f8' },
  MIA: { ink: '#98002e', pop: '#f9a01b', tint: '#f5eef2' },
  MIL: { ink: '#00471b', pop: '#eee1c6', tint: '#eef4ef' },
  MIN: { ink: '#0c2340', pop: '#78be20', tint: '#eef2f7' },
  NOP: { ink: '#0c2340', pop: '#c8aa6e', tint: '#eef2f7' },
  NYK: { ink: '#006bb6', pop: '#f58426', tint: '#eef3f8' },
  OKC: { ink: '#007ac1', pop: '#ef3b24', tint: '#eef4f8' },
  ORL: { ink: '#0077c0', pop: '#c4ced4', tint: '#eef4f8' },
  PHI: { ink: '#006bb6', pop: '#ed174c', tint: '#eef3f8' },
  PHX: { ink: '#1d1160', pop: '#e56020', tint: '#eeedf5' },
  POR: { ink: '#e03a3e', pop: '#f0ebd2', tint: '#faeef1' },
  SAC: { ink: '#5a2d81', pop: '#63727a', tint: '#f2eef8' },
  SAS: { ink: '#1d1d1d', pop: '#c4ced4', tint: '#f5f5f5' },
  TOR: { ink: '#ce1141', pop: '#b4975a', tint: '#faeef1' },
  UTA: { ink: '#002b5c', pop: '#f9a01b', tint: '#eeedf5' },
  WAS: { ink: '#002b5c', pop: '#e31837', tint: '#eeedf5' },
};

const SEASON_STATS = [
  ['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'], ['fg', 'FG%'],
];

/** `season` (optional) is this season's averages, shown on hover. */
export default function PlayerCard({ player, season, isFavorite, onToggleFavorite }) {
  const [imgFailed, setImgFailed] = useState(false);

  const abbr = player.teamAbbr || '';
  const theme = TEAM_THEMES[abbr] || { ink: '#1a1a2e', pop: '#f97316', tint: '#f5f5f5' };
  const teamFull = [player.teamCity, player.teamName].filter(Boolean).join(' ') || 'Free Agent';

  const initials = player.fullName
    ? player.fullName.split(' ').map(w => w[0]).slice(0, 2).join('')
    : '?';

  return (
    <div
      className="hi-pcard"
      style={{ '--pc-ink': theme.ink, '--pc-pop': theme.pop }}
    >
      <div className="hi-pcard-top">
        <span className="hi-pcard-abbr">{abbr}</span>
        <span className="hi-pcard-num">{player.jersey ?? ''}</span>

        {!imgFailed ? (
          <div className="hi-pcard-photo">
            <img
              src={photoUrl(player.id)}
              alt={player.fullName}
              onError={() => setImgFailed(true)}
            />
          </div>
        ) : (
          <div className="hi-pcard-initials">{initials}</div>
        )}

        <button
          className={`hi-pcard-fav${isFavorite ? ' on' : ''}`}
          onClick={() => onToggleFavorite(player)}
          aria-label={isFavorite ? 'Remove favourite' : 'Add favourite'}
        >
          <svg width="14" height="14" viewBox="0 0 24 24"
            fill={isFavorite ? 'currentColor' : 'none'}
            stroke="currentColor" strokeWidth="2">
            <polygon points="12 2 15 9 22.5 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 1.5 9.5 9 9" />
          </svg>
        </button>
      </div>

      <div className="hi-pcard-body">
        <h3 className="hi-pcard-name"><Link to={`/player/${player.id}`}>{player.fullName}</Link></h3>
        <p className="hi-pcard-sub">
          {teamFull}
          {player.position ? ` · ${player.position}` : ''}
          {player.jersey != null ? ` · #${player.jersey}` : ''}
        </p>
        {(player.ppg != null || player.rpg != null || player.apg != null) && (
          <div className="hi-pcard-stats">
            {player.ppg != null && (
              <span className="hi-pcard-stat">
                <b>{Number(player.ppg).toFixed(1)}</b><span>PPG</span>
              </span>
            )}
            {player.rpg != null && (
              <span className="hi-pcard-stat">
                <b>{Number(player.rpg).toFixed(1)}</b><span>RPG</span>
              </span>
            )}
            {player.apg != null && (
              <span className="hi-pcard-stat">
                <b>{Number(player.apg).toFixed(1)}</b><span>APG</span>
              </span>
            )}
          </div>
        )}
      </div>

      {season && (
        <div className="hi-pcard-season">
          <p>{season.gp} games, {season.min.toFixed(1)} minutes a game</p>
          <dl>
            {SEASON_STATS.map(([key, label]) => (
              <div key={key}><dt>{label}</dt><dd>{season[key]?.toFixed(1) ?? '–'}</dd></div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
