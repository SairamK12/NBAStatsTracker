import React, { useEffect, useState } from 'react';
import { photoUrl } from '../../api';
import { logoUrl } from '../../teams';

/** Player headshot, or the team logo for coaches. Falls back to initials. */
export function Face({ person, size = 48 }) {
  const [failed, setFailed] = useState(false);
  const src = person.coach ? logoUrl(person.team) : photoUrl(person.id);
  useEffect(() => setFailed(false), [src]);
  return (
    <span className={`hi-face${person.coach ? ' logo' : ''}`} style={{ width: size, height: size }}>
      {failed
        ? <b>{person.name.split(' ').map(w => w[0]).slice(0, 2).join('')}</b>
        : <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />}
    </span>
  );
}

export function Slider({ label, desc, value, onChange }) {
  const word = value === 0 ? 'Ignore' : value === 1 ? 'Normal' : `${Math.round(value * 100)}%`;
  return (
    <label className="hi-slider">
      <span><b>{label}</b><output>{word}</output></span>
      <small>{desc}</small>
      <input
        type="range" min="0" max="2" step="0.1" value={value} aria-valuetext={word}
        style={{ '--fill': `${value * 50}%` }}
        onChange={e => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function LoadState({ loading, error, retry, what }) {
  if (loading) {
    return (
      <div role="status">
        <p className="hi-results-meta">Loading {what}…</p>
        <div className="hi-award-grid">
          {[...Array(4)].map((_, i) => <div key={i} className="hi-skeleton" style={{ height: 150 }} />)}
        </div>
      </div>
    );
  }
  return (
    <div className="hi-no-results" role="alert">
      <p>Couldn’t load {what}. {error}</p>
      <button className="hi-btn" onClick={retry}>Try again</button>
    </div>
  );
}
