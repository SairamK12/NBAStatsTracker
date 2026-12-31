import React from 'react';
import { rankCandidates, percent } from '../../awardOdds';

export default function Ballot({ awards, ballot, onOpen, onClear }) {
  const made = awards.filter(a => ballot[a.key]).length;
  return (
    <section className="hi-ballot" aria-label="My predictions">
      <header>
        <h2>My predictions</h2>
        <span>{made} of {awards.length} picked</span>
        {made > 0 && <button className="hi-link" onClick={onClear}>Clear all</button>}
      </header>
      <ul>
        {awards.map(a => {
          const mine = ballot[a.key];
          const match = mine && rankCandidates(a).find(c => c.id === mine.id);
          return (
            <li key={a.key}>
              <button onClick={() => onOpen(a.key)}>
                <small>{a.label}</small>
                <b className={mine ? '' : 'empty'}>{mine ? mine.name : 'Not picked yet'}</b>
                {mine && <span>{match ? `${percent(match.chance)} chance` : 'Long shot'}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p>Your picks save in this browser.</p>
    </section>
  );
}
