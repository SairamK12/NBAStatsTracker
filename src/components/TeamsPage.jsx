import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CURRENT_SEASON } from '../api';
import { TEAM_THEMES } from './PlayerCard';

const DIVISIONS = {
  East: ['Atlantic', 'Central', 'Southeast'],
  West: ['Pacific', 'Northwest', 'Southwest'],
};

function TeamCard({ team }) {
  const navigate = useNavigate();
  const theme = TEAM_THEMES[team.abbreviation] || { ink: '#1a1a2e', pop: '#f97316' };
  const record = `${team.wins}–${team.losses}`;
  const seed = team.playoff_seed > 0 ? `#${team.playoff_seed} Seed` : '';

  return (
    <div
      onClick={() => navigate(`/team/${team.id}`)}
      style={{
        background: 'var(--hi-panel)',
        border: '1px solid var(--hi-line)',
        borderRadius: 'var(--hi-radius)',
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'transform 0.15s, box-shadow 0.15s',
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.boxShadow = '0 12px 30px -10px rgba(15,18,24,0.3)'; }}
      onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
    >
      {/* Colour bar */}
      <div style={{ height: 4, background: `linear-gradient(90deg, ${theme.ink}, ${theme.pop})` }} />

      <div style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Team mark */}
          <div style={{
            width: 48, height: 48, borderRadius: 12, flexShrink: 0,
            background: theme.ink, color: theme.pop,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 14,
            letterSpacing: '0.02em',
          }}>
            {team.abbreviation || team.name.slice(0, 3).toUpperCase()}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, color: 'var(--hi-ink-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {team.city} {team.name}
            </p>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--hi-ink-400)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              {seed || team.division}
            </p>
          </div>

          {/* Record */}
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 20, color: 'var(--hi-ink-900)' }}>
              {record}
            </p>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--hi-ink-400)', fontWeight: 700 }}>
              {(team.win_pct * 100).toFixed(0)}%
            </p>
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 16, marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--hi-line)' }}>
          {[
            { label: 'PPG', val: team.ppg.toFixed(1) },
            { label: 'OPP', val: team.opp_ppg.toFixed(1) },
            { label: 'DIFF', val: (team.diff_ppg >= 0 ? '+' : '') + team.diff_ppg.toFixed(1) },
            { label: 'L10', val: team.l10 || '—' },
          ].map(({ label, val }) => (
            <div key={label} style={{ flex: 1, textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: label === 'DIFF' ? (team.diff_ppg >= 0 ? '#22c55e' : '#ef4444') : 'var(--hi-ink-900)' }}>
                {val}
              </p>
              <p style={{ margin: 0, fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--hi-ink-400)', marginTop: 2 }}>
                {label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DivisionGroup({ division, teams }) {
  if (!teams.length) return null;
  const sorted = [...teams].sort((a, b) => b.wins - a.wins);
  return (
    <div style={{ marginBottom: 32 }}>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--hi-ink-400)', margin: '0 0 12px' }}>
        {division} Division
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {sorted.map(t => <TeamCard key={t.id} team={t} />)}
      </div>
    </div>
  );
}

export default function TeamsPage() {
  const [teams, setTeams]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    fetch('/api/standings')
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { setTeams(d); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, []);

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '80px 20px' }}>
      <div style={{ width: 40, height: 40, border: '4px solid #f97316', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 12px' }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
  if (error) return <p style={{ padding: 40, color: '#e55' }}>Failed: {error}</p>;

  const byConf = { East: {}, West: {} };
  teams.forEach(t => {
    const conf = t.conference === 'East' ? 'East' : 'West';
    const div  = t.division;
    if (!byConf[conf][div]) byConf[conf][div] = [];
    byConf[conf][div].push(t);
  });

  const totalEast = teams.filter(t => t.conference === 'East').length;
  const totalWest = teams.filter(t => t.conference === 'West').length;

  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">{CURRENT_SEASON} Season · Standings</p>
      <h1 className="hi-search-title">NBA <em>Teams.</em></h1>

      <div className="teams-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, marginTop: 8 }}>
        {(['East', 'West']).map(conf => (
          <div key={conf}>
            {/* Conference header */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 24, paddingBottom: 14, borderBottom: '2px solid var(--hi-line)' }}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 28, textTransform: 'uppercase', color: 'var(--hi-ink-900)' }}>
                {conf === 'East' ? 'Eastern' : 'Western'} Conference
              </h2>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--hi-ink-400)' }}>
                {conf === 'East' ? totalEast : totalWest} teams
              </span>
            </div>

            {DIVISIONS[conf].map(div => (
              <DivisionGroup
                key={div}
                division={div}
                teams={byConf[conf][div] || []}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Mobile: single column */}
      <style>{`
        @media (max-width: 860px) {
          .teams-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
