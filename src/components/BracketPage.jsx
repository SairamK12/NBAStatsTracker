import React, { useState, useEffect } from 'react';
import { getPlayoffBracket } from '../api';
import { TEAM_THEMES } from './PlayerCard';

function TeamRow({ team, won }) {
  const theme = TEAM_THEMES[team.abbreviation] || { ink: '#334155', pop: '#94a3b8' };
  const faded = won === false;
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
      opacity: faded ? 0.45 : 1,
    }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--hi-ink-400)', width: 14, textAlign: 'center' }}>
        {team.seed || '–'}
      </span>
      <div style={{
        width: 26, height: 26, borderRadius: 6, flexShrink: 0,
        background: theme.ink, color: theme.pop,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 10,
      }}>
        {team.abbreviation}
      </div>
      <span style={{
        fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14, flex: 1,
        color: won ? 'var(--hi-ink-900)' : 'var(--hi-ink-500)',
      }}>
        {team.abbreviation}
      </span>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14, color: 'var(--hi-ink-900)' }}>
        {team.wins}
      </span>
    </div>
  );
}

function SeriesCard({ series, large }) {
  const { teamA, teamB, winner, isFinal } = series;
  return (
    <div style={{
      background: 'var(--hi-panel)', border: '1px solid var(--hi-line)',
      borderRadius: 10, marginBottom: 10, overflow: 'hidden',
      maxWidth: large ? 280 : 'none',
    }}>
      <TeamRow team={teamA} won={isFinal ? winner === teamA.abbreviation : null} />
      <div style={{ height: 1, background: 'var(--hi-line)' }} />
      <TeamRow team={teamB} won={isFinal ? winner === teamB.abbreviation : null} />
    </div>
  );
}

function ConferenceColumn({ label, rounds, side }) {
  return (
    <div style={{ flex: 1, minWidth: 220 }}>
      <p style={{
        fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase',
        color: 'var(--hi-ink-400)', margin: '0 0 14px', textAlign: side === 'right' ? 'right' : 'left',
      }}>
        {label}
      </p>
      {rounds.map(r => (
        <div key={r.name} style={{ marginBottom: 22 }}>
          <p style={{
            fontSize: 12, fontWeight: 700, color: 'var(--hi-ink-700)', margin: '0 0 8px',
            textAlign: side === 'right' ? 'right' : 'left',
          }}>
            {r.name}
          </p>
          {r.series.length === 0 ? (
            <p style={{ fontSize: 12, color: 'var(--hi-ink-400)' }}>TBD</p>
          ) : (
            r.series.map((s, i) => <SeriesCard key={i} series={s} />)
          )}
        </div>
      ))}
    </div>
  );
}

export default function BracketPage() {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    getPlayoffBracket()
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, []);

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '80px 20px' }}>
      <div style={{ width: 40, height: 40, border: '4px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
  if (error) return <p style={{ padding: 40, color: '#e55' }}>Failed to load bracket: {error}</p>;

  const { season, rounds } = data;
  const confRounds  = rounds.filter(r => r.name !== 'NBA Finals');
  const finalsRound = rounds.find(r => r.name === 'NBA Finals');
  const finals       = finalsRound?.finals?.[0];

  const westRounds = confRounds.map(r => ({ name: r.name, series: r.west }));
  const eastRounds = confRounds.map(r => ({ name: r.name, series: r.east }));

  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">{season} Season · Playoffs</p>
      <h1 className="hi-search-title">Playoff <em>Bracket.</em></h1>

      {finals && (
        <div style={{
          background: '#1a1a2e', borderRadius: 'var(--hi-radius)',
          padding: '24px 28px', margin: '24px 0', maxWidth: 480,
        }}>
          <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', margin: '0 0 8px' }}>
            {finals.isFinal ? 'NBA Champion' : 'NBA Finals — In Progress'}
          </p>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 28, color: '#fff', margin: 0 }}>
            {finals.isFinal ? finals.winner : `${finals.teamA.abbreviation} vs ${finals.teamB.abbreviation}`}
          </h2>
          {finals.isFinal && (
            <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, margin: '6px 0 0' }}>
              Defeated {finals.winner === finals.teamA.abbreviation ? finals.teamB.abbreviation : finals.teamA.abbreviation}{' '}
              {Math.max(finals.teamA.wins, finals.teamB.wins)}–{Math.min(finals.teamA.wins, finals.teamB.wins)}
            </p>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 48, marginTop: 24, flexWrap: 'wrap' }}>
        <ConferenceColumn label="Western Conference" rounds={westRounds} side="left" />
        <ConferenceColumn label="Eastern Conference" rounds={eastRounds} side="right" />
      </div>
    </div>
  );
}
