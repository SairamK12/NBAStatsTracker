import React, { useMemo, useState } from 'react';

// ── helpers ──────────────────────────────────────────────────────────────────

function fmt(val, d = 1) {
  return val != null && val !== '' ? Number(val).toFixed(d) : '—';
}
function pct(val) {
  return val != null ? `${(Number(val) * 100).toFixed(1)}%` : '—';
}
// "2024-25" -> "'24-25"
function shortSeason(seasonId) {
  if (!seasonId) return '—';
  const [start, end] = seasonId.split('-');
  return `'${start.slice(2)}-${end}`;
}

const TABS = [
  { key: 'scoring',  label: 'Scoring' },
  { key: 'shooting', label: 'Shooting' },
  { key: 'advanced', label: 'Advanced' },
];

const COLUMNS = {
  scoring:  [['PTS', 'PPG', v => fmt(v)], ['REB', 'RPG', v => fmt(v)], ['AST', 'APG', v => fmt(v)]],
  shooting: [['FG_PCT', 'FG%', pct], ['FG3_PCT', '3P%', pct], ['FT_PCT', 'FT%', pct]],
  advanced: [['PLUS_MINUS', '+/-', v => (v != null ? (v > 0 ? `+${fmt(v)}` : fmt(v)) : '—')]],
};

// ── Bar chart: PPG by season ──────────────────────────────────────────────────

function PpgBarChart({ rows, bestSeasonId, theme }) {
  const max = Math.max(1, ...rows.map(r => Number(r.PTS) || 0));
  const pop = theme?.pop || '#f97316';

  // oldest → newest, left to right
  const chrono = [...rows].sort((a, b) => a.SEASON_ID.localeCompare(b.SEASON_ID));

  return (
    <div className="hi-ch-chart">
      <div className="hi-ch-chart-bars">
        {chrono.map(r => {
          const v = Number(r.PTS) || 0;
          const isBest = r.SEASON_ID === bestSeasonId;
          return (
            <div className="hi-ch-bar-col" key={r.SEASON_ID} title={`${r.SEASON_ID}: ${fmt(v)} PPG`}>
              <div className="hi-ch-bar-track">
                <div
                  className={`hi-ch-bar${isBest ? ' best' : ''}`}
                  style={{
                    height: `${Math.max(2, (v / max) * 100)}%`,
                    background: isBest ? '#22c55e' : pop,
                  }}
                />
              </div>
              <span className="hi-ch-bar-label">{shortSeason(r.SEASON_ID)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main section ──────────────────────────────────────────────────────────────

export default function CareerHistorySection({ seasons, careerTotals, advancedSplits, currentSeason, theme }) {
  const [tab, setTab] = useState('scoring');

  // newest season first
  const sorted = useMemo(
    () => [...(seasons || [])].sort((a, b) => b.SEASON_ID.localeCompare(a.SEASON_ID)),
    [seasons]
  );

  // merge in +/- per season (advanced splits keyed by GROUP_VALUE, same "YYYY-YY" format)
  const advByYear = useMemo(() => {
    const m = new Map();
    for (const row of advancedSplits || []) m.set(row.GROUP_VALUE, row);
    return m;
  }, [advancedSplits]);

  const rows = useMemo(
    () => sorted.map(r => ({ ...r, PLUS_MINUS: advByYear.get(r.SEASON_ID)?.PLUS_MINUS ?? null })),
    [sorted, advByYear]
  );

  const bestSeasonId = useMemo(() => {
    if (!rows.length) return null;
    return rows.reduce((best, r) => (Number(r.PTS) > Number(best.PTS) ? r : best), rows[0]).SEASON_ID;
  }, [rows]);

  if (!rows.length) return null;

  const cols = COLUMNS[tab];
  const hasAdvanced = tab === 'advanced' && !advancedSplits?.length;

  return (
    <div className="hi-ch">
      <h3 className="hi-ch-title">Career Stats History</h3>

      <PpgBarChart rows={rows} bestSeasonId={bestSeasonId} theme={theme} />

      <div className="hi-ch-tabs">
        {TABS.map(t => (
          <button
            key={t.key}
            className={`hi-ch-tab${tab === t.key ? ' active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'advanced' && (
        <p className="hi-ch-note">
          PER isn't published by the NBA stats API — showing per-game +/- instead.
        </p>
      )}

      <div className="hi-ch-table-wrap">
        <table className="hi-ch-table">
          <thead>
            <tr>
              <th>Season</th>
              <th>Team</th>
              <th>GP</th>
              {cols.map(([key, label]) => <th key={key}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const isCurrent = r.SEASON_ID === currentSeason;
              return (
                <tr key={r.SEASON_ID} className={isCurrent ? 'hi-ch-row-current' : ''}>
                  <td>{r.SEASON_ID}</td>
                  <td>{r.TEAM_ABBREVIATION}</td>
                  <td>{r.GP ?? '—'}</td>
                  {cols.map(([key, label, format]) => {
                    const isBestPpg = tab === 'scoring' && key === 'PTS' && r.SEASON_ID === bestSeasonId;
                    return (
                      <td key={key} className={isBestPpg ? 'hi-ch-best' : ''}>
                        {key === 'PLUS_MINUS' && hasAdvanced ? '—' : format(r[key])}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          {careerTotals && (
            <tfoot>
              <tr className="hi-ch-row-career">
                <td colSpan={2}>Career</td>
                <td>{careerTotals.GP ?? '—'}</td>
                {cols.map(([key, label, format]) => (
                  <td key={key}>
                    {key === 'PLUS_MINUS' ? '—' : format(careerTotals[key])}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
